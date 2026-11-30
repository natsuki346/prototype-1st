import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../app/context';
import { ja } from '../i18n/ja';
import type { CareRecord, Person } from '../lib/types';

/** One compact bar: back link or title (or person picker) on the left, menu on the right. */
export function Header({ title, back, mode, people, personId, onPerson }: {
  title?: string;
  back?: string;
  mode?: 'parent' | 'staff';
  people?: Person[];
  personId?: string;
  onPerson?: (id: string) => void;
}) {
  const nav = useNavigate();
  const { repo, profile } = useSession();
  const other = mode === 'parent' ? 'staff' : 'parent';
  const current = people?.find(p => p.id === personId);
  return (
    <header className="header">
      <div className="header-row">
        {back && <button className="link" onClick={() => nav(back)}>← {ja.common.back}</button>}
        {people && people.length > 1 && onPerson ? (
          <select className="person-select" value={personId} onChange={e => onPerson(e.target.value)}>
            {people.map(p => <option key={p.id} value={p.id}>{ja.common.san(p.displayName)}</option>)}
          </select>
        ) : (
          <strong className="title">{title ?? (current ? ja.common.san(current.displayName) : '')}</strong>
        )}
        <span className="spacer" />
        {profile?.role === 'admin' && mode && (
          <button className="link small" onClick={() => nav(`/${other}`)}>{ja.mode.goTo(ja.mode[other])}</button>
        )}
        <button className="link small" onClick={() => repo.signOut()}>{ja.common.logout}</button>
      </div>
      {repo.isDemo && <div className="demo-bar">{ja.login.demoNote}</div>}
    </header>
  );
}

export function Page({ children }: { children: ReactNode }) {
  return <div className="page">{children}</div>;
}

export function Status({ loading, error }: { loading: boolean; error: string | null }) {
  if (loading) return <p className="muted">{ja.common.loading}</p>;
  if (error) return <p className="error" role="alert">{ja.common.error}</p>;
  return null;
}

export function formatDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}

/** The parent's record, laid out to be read in ~30 seconds. Shows the parent's words only. */
export function RecordCard({ record, children }: { record: CareRecord; children?: ReactNode }) {
  return (
    <article className="record-card">
      <div className="label">{ja.common.parentRecord}</div>
      <h2 className="sign">{record.signText}</h2>
      <section>
        <h3>{ja.staff.meaning}</h3>
        <p>{record.meaning}</p>
      </section>
      {record.whatHelps && (
        <section>
          <h3>{ja.staff.helps}</h3>
          <p>{record.whatHelps}</p>
        </section>
      )}
      {children}
    </article>
  );
}
