import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { SessionProvider, useSession } from './app/context';
import { ja } from './i18n/ja';
import type { Repo } from './lib/repo';
import { LoginScreen } from './screens/LoginScreen';
import { ParentRecordEdit, ParentRecordList, ParentRecordScreen, ParentStart } from './screens/parent/ParentScreens';
import { StaffCameraScreen, StaffRecordDetail, StaffSignList, StaffStart } from './screens/staff/StaffScreens';

function Routed() {
  const { profile, signedIn, loading } = useSession();
  if (loading) return <p className="page muted">{ja.common.loading}</p>;
  if (!profile) return <LoginScreen signedInWithoutProfile={signedIn} />;

  const canParent = profile.role === 'parent' || profile.role === 'admin';
  const canStaff = profile.role === 'staff' || profile.role === 'admin';
  const home = profile.role === 'parent' ? '/parent' : '/staff';

  return (
    <Routes>
      {canParent && (
        <>
          <Route path="/parent" element={<ParentStart />} />
          <Route path="/parent/:personId" element={<ParentRecordScreen />} />
          <Route path="/parent/:personId/records" element={<ParentRecordList />} />
          <Route path="/parent/:personId/edit/:recordId" element={<ParentRecordEdit />} />
        </>
      )}
      {canStaff && (
        <>
          <Route path="/staff" element={<StaffStart />} />
          <Route path="/staff/:personId" element={<StaffCameraScreen />} />
          <Route path="/staff/:personId/signs" element={<StaffSignList />} />
          <Route path="/staff/:personId/record/:recordId" element={<StaffRecordDetail />} />
        </>
      )}
      <Route path="*" element={<Navigate to={home} replace />} />
    </Routes>
  );
}

export default function App({ repo }: { repo: Repo }) {
  return (
    <SessionProvider repo={repo}>
      <HashRouter>
        <Routed />
      </HashRouter>
    </SessionProvider>
  );
}
