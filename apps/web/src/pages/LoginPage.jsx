import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Music2, Sparkles, Server, ArrowRight, UserCheck } from 'lucide-react';
import { useAuthStore } from '../stores/authStore';
import { useSettingsStore } from '../stores/settingsStore';
import { getGoogleClientId, loadGoogleGsiScript } from '../services/auth';

const DEMO_ACCOUNTS = [
  { name: 'Raj (Admin)', email: 'raj@ritualbox.local', googleSub: 'dev-raj-admin' },
  { name: 'Meera (Singer)', email: 'meera@ritualbox.local', googleSub: 'dev-meera-singer' },
  { name: 'Kabir (Editor)', email: 'kabir@ritualbox.local', googleSub: 'dev-kabir-editor' },
];

export function LoginPage() {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading, error, loginWithGoogle, devLogin, clearError } = useAuthStore();
  const { customHostUrl, setCustomHostUrl, deviceName, setDeviceName } = useSettingsStore();

  const googleBtnRef = useRef(null);
  const googleClientId = getGoogleClientId();
  const [gsiReady, setGsiReady] = useState(false);

  const [name, setName] = useState('Raj');
  const [email, setEmail] = useState('raj@ritualbox.local');
  const [showHostConfig, setShowHostConfig] = useState(false);
  const [hostInput, setHostInput] = useState(customHostUrl);
  const [deviceInput, setDeviceInput] = useState(deviceName);

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/groups', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    if (!googleClientId) return;
    let active = true;
    loadGoogleGsiScript()
      .then((google) => {
        if (!active || !google?.accounts?.id || !googleBtnRef.current) return;
        google.accounts.id.initialize({
          client_id: googleClientId,
          callback: async (response) => {
            if (response?.credential) {
              await loginWithGoogle(response.credential);
              navigate('/groups', { replace: true });
            }
          },
        });
        google.accounts.id.renderButton(googleBtnRef.current, {
          theme: 'filled_black',
          size: 'large',
          width: 320,
          text: 'signin_with',
          shape: 'pill',
        });
        setGsiReady(true);
      })
      .catch(() => setGsiReady(false));
    return () => {
      active = false;
    };
  }, [googleClientId, loginWithGoogle, navigate]);

  const handleDevSubmit = async (e) => {
    e.preventDefault();
    clearError();
    if (!email.trim() || !name.trim()) return;
    await devLogin({
      email: email.trim(),
      name: name.trim(),
      googleSub: `dev-${email.trim().toLowerCase()}`,
    });
    navigate('/groups', { replace: true });
  };

  const handleQuickDemo = async (preset) => {
    clearError();
    await devLogin(preset);
    navigate('/groups', { replace: true });
  };

  const handleSaveHostConfig = (e) => {
    e.preventDefault();
    setCustomHostUrl(hostInput);
    setDeviceName(deviceInput);
    setShowHostConfig(false);
  };

  return (
    <div className="min-h-[calc(100vh-3.5rem)] flex items-center justify-center px-4 py-10 bg-gradient-to-b from-zinc-950 via-zinc-950 to-zinc-900">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/15 text-amber-400 shadow-lg shadow-amber-500/10">
            <Music2 className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-100">Sangat Live</h1>
          <p className="text-sm text-zinc-400">
            Synchronized Marathi &amp; Hindi stage lyrics for live performances
          </p>
          <p className="devanagari-lyrics text-sm text-amber-300/80" lang="mr">
            सूर जुळले की शब्दही सोबत चालतात
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-6 shadow-xl space-y-5">
          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
              {error}
            </div>
          )}

          {googleClientId ? (
            <div className="space-y-3">
              <div className="text-xs font-medium uppercase tracking-wider text-zinc-400 text-center">
                Sign in with Google
              </div>
              <div ref={googleBtnRef} className="flex justify-center min-h-[44px]" />
              {!gsiReady && (
                <p className="text-center text-xs text-zinc-500">
                  Loading Google Identity Services…
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-amber-400">
                  <Sparkles className="h-3.5 w-3.5" />
                  Local Dev / Demo Google Sign-In
                </span>
                <span className="text-[11px] text-zinc-500">No Client ID set</span>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {DEMO_ACCOUNTS.map((acct) => (
                  <button
                    key={acct.email}
                    type="button"
                    disabled={isLoading}
                    onClick={() => handleQuickDemo(acct)}
                    className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/70 px-4 py-3 text-left hover:border-amber-500/40 hover:bg-zinc-800/70 transition-all disabled:opacity-50"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-500/15 text-xs font-semibold text-amber-300">
                        {acct.name.charAt(0)}
                      </div>
                      <div>
                        <div className="text-sm font-medium text-zinc-100">{acct.name}</div>
                        <div className="text-xs text-zinc-400">{acct.email}</div>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-zinc-500" />
                  </button>
                ))}
              </div>

              <div className="relative flex py-1 items-center">
                <div className="flex-grow border-t border-zinc-800" />
                <span className="shrink mx-3 text-xs text-zinc-500">or custom account</span>
                <div className="flex-grow border-t border-zinc-800" />
              </div>

              <form onSubmit={handleDevSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">Display Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Raj"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="raj@ritualbox.local"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
                >
                  <UserCheck className="h-4 w-4" />
                  {isLoading ? 'Signing in…' : 'Continue with Dev Google Account'}
                </button>
              </form>
            </div>
          )}

          <div className="pt-2 border-t border-zinc-800/80">
            <button
              type="button"
              onClick={() => setShowHostConfig((v) => !v)}
              className="flex w-full items-center justify-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
            >
              <Server className="h-3.5 w-3.5" />
              {showHostConfig ? 'Hide Device & Local Host Settings' : 'Device Name & Local Host (LAN) Settings'}
            </button>

            {showHostConfig && (
              <form onSubmit={handleSaveHostConfig} className="mt-3 space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">This Device Name</label>
                  <input
                    type="text"
                    value={deviceInput}
                    onChange={(e) => setDeviceInput(e.target.value)}
                    placeholder="e.g. Meera's iPad"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 focus:border-amber-500/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    Local Host URL (optional, leave empty for Cloud/default)
                  </label>
                  <input
                    type="url"
                    value={hostInput}
                    onChange={(e) => setHostInput(e.target.value)}
                    placeholder="http://192.168.1.20:5055"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 focus:border-amber-500/60 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-zinc-800 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
                >
                  Save Settings
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
