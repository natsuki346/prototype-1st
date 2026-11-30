import { useState, type FormEvent } from 'react';
import { useSession } from '../app/context';
import { ja } from '../i18n/ja';
import { DEMO_USERS } from '../lib/repoDemo';

export function LoginScreen({ signedInWithoutProfile }: { signedInWithoutProfile?: boolean }) {
  const { repo } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFailed(false);
    try {
      await repo.signIn(email.trim(), password);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page narrow">
      <h1 className="app-name">{ja.appName}</h1>
      {signedInWithoutProfile && (
        <>
          <p className="error" role="alert">{ja.login.noProfile}</p>
          <button className="secondary" onClick={() => repo.signOut()}>{ja.common.logout}</button>
        </>
      )}
      {!signedInWithoutProfile && repo.isDemo && (
        <div className="stack">
          <p className="demo-bar">{ja.login.demoNote}</p>
          {DEMO_USERS.map(u => (
            <button key={u.id} className="big" onClick={() => repo.signIn(u.id, '')}>
              {ja.login.demoAs}：{u.displayName}
            </button>
          ))}
        </div>
      )}
      {!signedInWithoutProfile && !repo.isDemo && (
        <form className="stack" onSubmit={submit}>
          <h2>{ja.login.title}</h2>
          <label>
            {ja.login.email}
            <input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} />
          </label>
          <label>
            {ja.login.password}
            <input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
          </label>
          {failed && <p className="error" role="alert">{ja.login.failed}</p>}
          <button className="big" type="submit" disabled={busy}>{ja.login.submit}</button>
        </form>
      )}
    </div>
  );
}
