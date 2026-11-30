// Runs supabase/migrations/0001_init.sql against a real Postgres with a minimal
// stand-in for Supabase's auth schema, then checks the access rules.
// Run with: npm run test:rls   (skipped when PG_TEST_URL is not set)
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.PG_TEST_URL;
const d = url ? describe : describe.skip;

const U = {
  admin1: '11111111-0000-0000-0000-000000000001',
  staff1: '11111111-0000-0000-0000-000000000002',
  parentA: '11111111-0000-0000-0000-000000000003',
  parentB: '11111111-0000-0000-0000-000000000004',
  admin2: '22222222-0000-0000-0000-000000000001',
  staff2: '22222222-0000-0000-0000-000000000002',
};

d('row-level security', () => {
  const db = new Client({ connectionString: url });
  let f1 = '', f2 = '', personA = '', personB = '', personC = '';

  /** Run SQL as a logged-in Supabase user (role "authenticated", auth.uid() = uid). */
  async function as<T = any>(uid: string, sql: string, params: unknown[] = []): Promise<T[]> {
    await db.query('begin');
    try {
      await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid]);
      await db.query('set local role authenticated');
      const r = await db.query(sql, params);
      await db.query('commit');
      return r.rows as T[];
    } catch (e) {
      await db.query('rollback');
      throw e;
    }
  }

  beforeAll(async () => {
    await db.connect();
    // Minimal Supabase stand-in
    await db.query(`
      create role anon nologin; create role authenticated nologin;
      create schema auth;
      create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to authenticated, anon;
      grant usage on schema public to authenticated, anon;
      alter default privileges in schema public grant all on tables to authenticated, anon;
      alter default privileges in schema public grant execute on functions to authenticated, anon;
    `);
    const dir = resolve(__dirname, '../supabase/migrations');
    for (const f of readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) {
      await db.query(readFileSync(resolve(dir, f), 'utf8'));
    }

    // Seed as superuser (operator)
    for (const id of Object.values(U)) await db.query('insert into auth.users values ($1)', [id]);
    f1 = (await db.query(`insert into facilities (name) values ('F1') returning id`)).rows[0].id;
    f2 = (await db.query(`insert into facilities (name) values ('F2') returning id`)).rows[0].id;
    const prof = `insert into profiles (id, facility_id, role, display_name) values ($1,$2,$3,$4)`;
    await db.query(prof, [U.admin1, f1, 'admin', 'admin1']);
    await db.query(prof, [U.staff1, f1, 'staff', 'staff1']);
    await db.query(prof, [U.parentA, f1, 'parent', 'parentA']);
    await db.query(prof, [U.parentB, f1, 'parent', 'parentB']);
    await db.query(prof, [U.admin2, f2, 'admin', 'admin2']);
    await db.query(prof, [U.staff2, f2, 'staff', 'staff2']);
    const ppl = `insert into people (facility_id, display_name) values ($1,$2) returning id`;
    personA = (await db.query(ppl, [f1, 'A'])).rows[0].id;
    personB = (await db.query(ppl, [f1, 'B'])).rows[0].id;
    personC = (await db.query(ppl, [f2, 'C'])).rows[0].id;
    await db.query(`insert into person_guardians values ($1,$2),($3,$4)`, [personA, U.parentA, personB, U.parentB]);
  });

  afterAll(async () => { await db.end(); });

  const insertRecord = (person: string, by: string, extra = '') =>
    `insert into records (person_id, sign_text, meaning, what_helps, created_by${extra ? ', facility_id' : ''})
     values ('${person}', '目をこすって左を向く', '眠い', '静かな場所へ', '${by}'${extra ? `, '${extra}'` : ''}) returning *`;

  it('staff see only their own facility', async () => {
    const rows = await as(U.staff1, 'select display_name from people order by display_name');
    expect(rows.map(r => r.display_name)).toEqual(['A', 'B']);
    const rows2 = await as(U.staff2, 'select display_name from people');
    expect(rows2.map(r => r.display_name)).toEqual(['C']);
  });

  it('parents see only the person they are linked to', async () => {
    const rows = await as(U.parentA, 'select display_name from people');
    expect(rows.map(r => r.display_name)).toEqual(['A']);
  });

  it('parent can add a record; facility_id cannot be spoofed', async () => {
    const [r] = await as(U.parentA, insertRecord(personA, U.parentA, f2));
    expect(r.facility_id).toBe(f1);
  });

  it('parent cannot add a record for another family, or as someone else', async () => {
    await expect(as(U.parentA, insertRecord(personB, U.parentA))).rejects.toThrow(/row-level security/);
    await expect(as(U.parentA, insertRecord(personA, U.parentB))).rejects.toThrow(/row-level security/);
  });

  it('other parent in the same facility cannot read the record', async () => {
    expect(await as(U.parentB, 'select * from records')).toHaveLength(0);
  });

  it('staff read records but cannot write or edit them', async () => {
    expect(await as(U.staff1, 'select * from records')).toHaveLength(1);
    await expect(as(U.staff1, insertRecord(personA, U.staff1))).rejects.toThrow(/row-level security/);
    const updated = await as(U.staff1, `update records set meaning = 'x' returning id`);
    expect(updated).toHaveLength(0);
    const deleted = await as(U.staff1, `delete from records returning id`);
    expect(deleted).toHaveLength(0);
  });

  it('other facility sees no records', async () => {
    expect(await as(U.staff2, 'select * from records')).toHaveLength(0);
    expect(await as(U.admin2, 'select * from records')).toHaveLength(0);
  });

  it('parent can edit their record but not move it to another person', async () => {
    const [r] = await as(U.parentA, `update records set meaning = '眠いとき', person_id = '${personB}' returning *`);
    expect(r.meaning).toBe('眠いとき');
    expect(r.person_id).toBe(personA);
  });

  it('staff log uses only for their own facility, and only with a matching record', async () => {
    const [rec] = await as(U.staff1, 'select id from records');
    const [log] = await as(U.staff1,
      `insert into usage_log (staff_id, person_id, event_type, input_mode, chosen_record_id)
       values ($1, $2, 'lookup', 'list', $3) returning *`, [U.staff1, personA, rec.id]);
    expect(log.facility_id).toBe(f1);
    await expect(as(U.staff2,
      `insert into usage_log (staff_id, person_id, event_type) values ($1, $2, 'lookup')`, [U.staff2, personA]))
      .rejects.toThrow(/row-level security/);
    await expect(as(U.staff1,
      `insert into usage_log (staff_id, person_id, event_type, chosen_record_id) values ($1, $2, 'lookup', $3)`,
      [U.staff1, personB, rec.id])).rejects.toThrow(/does not belong/);
    await expect(as(U.parentA,
      `insert into usage_log (staff_id, person_id, event_type) values ($1, $2, 'lookup')`, [U.parentA, personA]))
      .rejects.toThrow(/row-level security/);
  });

  it('every attempt starts a row; only its own staff can write the outcome', async () => {
    const [row] = await as(U.staff1,
      `insert into usage_log (staff_id, person_id, event_type, input_mode) values ($1, $2, 'lookup', 'photo') returning id, outcome`,
      [U.staff1, personA]);
    expect(row.outcome).toBeNull();
    const [done] = await as(U.staff1, `update usage_log set outcome = 'no_face' where id = $1 returning outcome`, [row.id]);
    expect(done.outcome).toBe('no_face');
    const [rec] = await as(U.staff1, 'select id from records');
    const [retake] = await as(U.staff1,
      `update usage_log set outcome = 'retake', shown_record_ids = $2 where id = $1 returning outcome, shown_record_ids`,
      [row.id, [rec.id]]);
    expect(retake).toEqual({ outcome: 'retake', shown_record_ids: [rec.id] });
    await expect(as(U.staff1, `update usage_log set outcome = 'great' where id = $1`, [row.id])).rejects.toThrow(/check/);
    expect(await as(U.admin1, `update usage_log set outcome = 'chosen' where id = $1 returning id`, [row.id])).toHaveLength(0);
    expect(await as(U.parentA, 'select * from usage_log')).toHaveLength(0);
    await db.query('delete from usage_log where id = $1', [row.id]);
  });

  it('admin sees all logs in the facility; staff see only their own', async () => {
    expect(await as(U.admin1, 'select * from usage_log')).toHaveLength(1);
    expect(await as(U.admin2, 'select * from usage_log')).toHaveLength(0);
  });

  it('delete_person_data: staff and other facilities refused; admin removes everything', async () => {
    await expect(as(U.staff1, 'select delete_person_data($1)', [personA])).rejects.toThrow(/not allowed/);
    await expect(as(U.admin2, 'select delete_person_data($1)', [personA])).rejects.toThrow(/not allowed/);
    await as(U.admin1, 'select delete_person_data($1)', [personA]);
    const left = await db.query(
      `select (select count(*) from records where person_id=$1) r,
              (select count(*) from usage_log where person_id=$1) l,
              (select count(*) from people where id=$1) p`, [personA]);
    expect(left.rows[0]).toEqual({ r: '0', l: '0', p: '0' });
  });

  it('delete_facility_data: only that facility’s admin', async () => {
    await expect(as(U.admin2, 'select delete_facility_data($1)', [f1])).rejects.toThrow(/not allowed/);
    await as(U.admin2, 'select delete_facility_data($1)', [f2]);
    const left = await db.query('select count(*) from people where id = $1', [personC]);
    expect(left.rows[0].count).toBe('0');
  });

  it('anonymous users see nothing', async () => {
    await db.query('begin; set local role anon');
    const r = await db.query('select * from people');
    await db.query('rollback');
    expect(r.rows).toHaveLength(0);
  });

  it('schema has nowhere to store images (no binary columns)', async () => {
    const r = await db.query(
      `select table_name, column_name from information_schema.columns
       where table_schema = 'public' and data_type in ('bytea', 'oid')`);
    expect(r.rows).toEqual([]);
  });
});
