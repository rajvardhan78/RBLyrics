import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { useLiveStore } from '../../stores/liveStore';
import { useAuthStore } from '../../stores/authStore';

export function GlobalLiveListener() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);

  const {
    autoNavigateTarget,
    endedRedirectTarget,
    accessRevokedReason,
    clearAutoNavigate,
    clearEndedRedirect,
    setCurrentUserId,
  } = useLiveStore();

  useEffect(() => {
    setCurrentUserId(user?.id || null);
  }, [user?.id, setCurrentUserId]);

  useEffect(() => {
    if (autoNavigateTarget) {
      if (location.pathname !== autoNavigateTarget) {
        navigate(autoNavigateTarget);
      }
      clearAutoNavigate();
    }
  }, [autoNavigateTarget, location.pathname, navigate, clearAutoNavigate]);

  useEffect(() => {
    if (endedRedirectTarget) {
      if (location.pathname.endsWith('/live')) {
        navigate(endedRedirectTarget);
      }
      clearEndedRedirect();
    }
  }, [endedRedirectTarget, location.pathname, navigate, clearEndedRedirect]);

  if (!accessRevokedReason) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-red-500/40 bg-zinc-900 p-6 shadow-2xl">
        <div className="flex items-center gap-3 text-red-400 mb-3">
          <AlertTriangle className="h-6 w-6 shrink-0" />
          <h2 className="text-lg font-semibold">Access Revoked</h2>
        </div>
        <p className="text-sm text-zinc-300 mb-5">{accessRevokedReason}</p>
        <button
          type="button"
          onClick={() => {
            useLiveStore.setState({ accessRevokedReason: null });
            navigate('/groups');
          }}
          className="w-full rounded-xl bg-zinc-800 py-2.5 text-sm font-medium text-zinc-100 hover:bg-zinc-700"
        >
          Return to Groups
        </button>
      </div>
    </div>
  );
}
