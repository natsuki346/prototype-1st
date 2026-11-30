-- Ability pilot — initial schema
-- Target: Supabase Postgres, project region ap-northeast-1 (Tokyo).
-- Hard rules reflected here:
--   * No image/video columns and no storage buckets. Face data is numbers only (real[]).
--   * A facility only sees its own data (RLS on every table).
--   * Records are always the parent's words: staff cannot insert/update records.
--   * Delete-all functions for a person and for a whole facility.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.facilities (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  created_at  timestamptz not null default now()
);

create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  facility_id   uuid not null references public.facilities (id) on delete cascade,
  role          text not null check (role in ('parent', 'staff', 'admin')),
  display_name  text not null,
  created_at    timestamptz not null default now()
);

-- People receiving care. Nickname only: no full name, birth date or diagnosis.
create table public.people (
  id            uuid primary key default gen_random_uuid(),
  facility_id   uuid not null references public.facilities (id) on delete cascade,
  display_name  text not null,
  created_at    timestamptz not null default now()
);

create table public.person_guardians (
  person_id   uuid not null references public.people (id) on delete cascade,
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  primary key (person_id, profile_id)
);

create table public.records (
  id              uuid primary key default gen_random_uuid(),
  person_id       uuid not null references public.people (id) on delete cascade,
  facility_id     uuid not null references public.facilities (id) on delete cascade, -- set by trigger
  sign_text       text not null check (length(trim(sign_text)) between 1 and 200),
  meaning         text not null check (length(trim(meaning)) between 1 and 1000),
  what_helps      text not null default '' check (length(what_helps) <= 1000),
  -- Milestone 3: numeric face features computed on device. Never an image.
  face_features   real[] check (face_features is null or cardinality(face_features) <= 4096),
  features_model  text,
  created_by      uuid not null references public.profiles (id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index records_person_idx on public.records (person_id);

-- Milestone 2: every staff use. This is the pilot's data.
create table public.usage_log (
  id                uuid primary key default gen_random_uuid(),
  facility_id       uuid not null references public.facilities (id) on delete cascade, -- set by trigger
  staff_id          uuid not null references public.profiles (id),
  person_id         uuid not null references public.people (id) on delete cascade,
  event_type        text not null check (event_type in ('lookup', 'wish_alert')),
  input_mode        text check (input_mode in ('photo', 'list', 'text')),
  shown_record_ids  uuid[] not null default '{}',
  chosen_record_id  uuid references public.records (id) on delete set null,
  none_fit          boolean not null default false,
  action_text       text check (action_text is null or length(action_text) <= 1000),
  helped            text check (helped in ('yes', 'partly', 'no')),
  note              text check (note is null or length(note) <= 1000),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index usage_log_facility_time_idx on public.usage_log (facility_id, created_at);

-- ---------------------------------------------------------------------------
-- Helper functions (security definer so policies don't recurse through RLS)
-- ---------------------------------------------------------------------------

create or replace function public.my_facility_id() returns uuid
language sql stable security definer set search_path = public as $$
  select facility_id from public.profiles where id = auth.uid()
$$;

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_guardian(p_person uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.person_guardians
    where person_id = p_person and profile_id = auth.uid()
  )
$$;

create or replace function public.person_facility(p_person uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select facility_id from public.people where id = p_person
$$;

-- ---------------------------------------------------------------------------
-- Triggers: facility_id always derived from the person; immutable fields
-- ---------------------------------------------------------------------------

create or replace function public.records_before_write() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.person_id  := old.person_id;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  new.facility_id := public.person_facility(new.person_id);
  new.updated_at  := now();
  return new;
end $$;

create trigger records_before_write
before insert or update on public.records
for each row execute function public.records_before_write();

create or replace function public.usage_log_before_write() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.staff_id   := old.staff_id;
    new.person_id  := old.person_id;
    new.created_at := old.created_at;
  end if;
  new.facility_id := public.person_facility(new.person_id);
  if new.chosen_record_id is not null and not exists (
    select 1 from public.records r
    where r.id = new.chosen_record_id and r.person_id = new.person_id
  ) then
    raise exception 'chosen_record_id does not belong to this person';
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger usage_log_before_write
before insert or update on public.usage_log
for each row execute function public.usage_log_before_write();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.facilities       enable row level security;
alter table public.profiles         enable row level security;
alter table public.people           enable row level security;
alter table public.person_guardians enable row level security;
alter table public.records          enable row level security;
alter table public.usage_log        enable row level security;

-- facilities: see your own
create policy facilities_select on public.facilities for select to authenticated
  using (id = public.my_facility_id());

-- profiles: see yourself; admin sees everyone in the facility (for export names).
-- No insert/update/delete policies: profiles are created by the operator (seed SQL).
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or (public.my_role() = 'admin' and facility_id = public.my_facility_id())
  );

-- people: staff/admin see everyone in the facility; parents see only their own person(s)
create policy people_select on public.people for select to authenticated
  using (
    facility_id = public.my_facility_id()
    and (public.my_role() in ('staff', 'admin') or public.is_guardian(id))
  );

-- person_guardians: your own links; admin sees the facility's links
create policy guardians_select on public.person_guardians for select to authenticated
  using (
    profile_id = auth.uid()
    or (public.my_role() = 'admin' and public.person_facility(person_id) = public.my_facility_id())
  );

-- records: read = staff/admin of the facility, or a guardian of the person
create policy records_select on public.records for select to authenticated
  using (
    facility_id = public.my_facility_id()
    and (public.my_role() in ('staff', 'admin') or public.is_guardian(person_id))
  );

-- records: write = guardians only (the parent's own words)
create policy records_insert on public.records for insert to authenticated
  with check (public.is_guardian(person_id) and created_by = auth.uid());

create policy records_update on public.records for update to authenticated
  using (public.is_guardian(person_id))
  with check (public.is_guardian(person_id));

create policy records_delete on public.records for delete to authenticated
  using (public.is_guardian(person_id));

-- usage_log: staff/admin log their own uses for people in their facility
create policy usage_insert on public.usage_log for insert to authenticated
  with check (
    staff_id = auth.uid()
    and public.my_role() in ('staff', 'admin')
    and public.person_facility(person_id) = public.my_facility_id()
  );

create policy usage_select on public.usage_log for select to authenticated
  using (
    staff_id = auth.uid()
    or (public.my_role() = 'admin' and facility_id = public.my_facility_id())
  );

create policy usage_update on public.usage_log for update to authenticated
  using (staff_id = auth.uid())
  with check (staff_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Delete-all (data deletion on request)
-- ---------------------------------------------------------------------------

-- Removes a person and everything about them (records, links, log rows).
-- Allowed: admin of the person's facility, or a linked parent.
create or replace function public.delete_person_data(p_person uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (
    (public.my_role() = 'admin' and public.person_facility(p_person) = public.my_facility_id())
    or public.is_guardian(p_person)
  ) then
    raise exception 'not allowed';
  end if;
  delete from public.usage_log        where person_id = p_person;
  delete from public.records          where person_id = p_person;
  delete from public.person_guardians where person_id = p_person;
  delete from public.people           where id = p_person;
end $$;

-- Removes every row belonging to a facility (end of pilot). Admin only.
-- Auth users (logins) are removed separately in the Supabase dashboard.
create or replace function public.delete_facility_data(p_facility uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.my_role() = 'admin' and public.my_facility_id() = p_facility) then
    raise exception 'not allowed';
  end if;
  delete from public.usage_log where facility_id = p_facility;
  delete from public.records   where facility_id = p_facility;
  delete from public.person_guardians
    where person_id in (select id from public.people where facility_id = p_facility);
  delete from public.people    where facility_id = p_facility;
  delete from public.profiles  where facility_id = p_facility;
  delete from public.facilities where id = p_facility;
end $$;

revoke all on function public.delete_person_data(uuid)   from public, anon;
revoke all on function public.delete_facility_data(uuid) from public, anon;
grant execute on function public.delete_person_data(uuid)   to authenticated;
grant execute on function public.delete_facility_data(uuid) to authenticated;
