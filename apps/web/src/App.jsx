import { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useAuthStore } from './stores/authStore';
import { useSettingsStore } from './stores/settingsStore';
import { Navbar } from './components/common/Navbar';
import { GlobalLiveListener } from './components/common/GlobalLiveListener';
import { LoginPage } from './pages/LoginPage';
import { GroupsPage } from './pages/GroupsPage';
import { ShowLobbyPage } from './pages/ShowLobbyPage';
import { ReadyBoardPage } from './pages/ReadyBoardPage';
import { GuidePage } from './pages/GuidePage';
import { getPreparedShow } from './services/db';

const EditorPage = lazy(() =>
  import('./pages/EditorPage.jsx').then((m) => ({ default: m.default || m.EditorPage }))
);
const ShowModePage = lazy(() =>
  import('./pages/ShowModePage.jsx').then((m) => ({ default: m.default || m.ShowModePage }))
);

function RequireAuth({ children }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function RequireAuthOrShowPass({ children }) {
  const { showId } = useParams();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [checking, setChecking] = useState(!isAuthenticated);
  const [hasPass, setHasPass] = useState(false);

  useEffect(() => {
    if (isAuthenticated || !showId) {
      setChecking(false);
      return;
    }
    let active = true;
    getPreparedShow(showId)
      .then((res) => {
        if (active) {
          setHasPass(Boolean(res?.snapshot && res?.showPass?.token));
          setChecking(false);
        }
      })
      .catch(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, showId]);

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-950 text-zinc-400 text-sm">
        Checking prepared show pass…
      </div>
    );
  }
  if (!isAuthenticated && !hasPass) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function AppShell() {
  const location = useLocation();
  const initAuth = useAuthStore((s) => s.init);
  const theme = useSettingsStore((s) => s.theme);

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const isShowModeRoute = /^\/shows\/[^/]+\/live\/?$/.test(location.pathname);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <GlobalLiveListener />
      {!isShowModeRoute && <Navbar />}
      <Suspense
        fallback={
          <div className="flex min-h-[60vh] items-center justify-center text-sm text-zinc-400">
            Loading view…
          </div>
        }
      >
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/guide" element={<GuidePage />} />
          <Route
            path="/groups"
            element={
              <RequireAuth>
                <GroupsPage />
              </RequireAuth>
            }
          />
          <Route
            path="/shows/:showId/lobby"
            element={
              <RequireAuth>
                <ShowLobbyPage />
              </RequireAuth>
            }
          />
          <Route
            path="/shows/:showId/ready"
            element={
              <RequireAuth>
                <ReadyBoardPage />
              </RequireAuth>
            }
          />
          <Route
            path="/shows/:showId/editor"
            element={
              <RequireAuth>
                <EditorPage />
              </RequireAuth>
            }
          />
          <Route
            path="/shows/:showId/live"
            element={
              <RequireAuthOrShowPass>
                <ShowModePage />
              </RequireAuthOrShowPass>
            }
          />
          <Route path="/" element={<Navigate to="/groups" replace />} />
          <Route path="*" element={<Navigate to="/groups" replace />} />
        </Routes>
      </Suspense>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}

export default App;
