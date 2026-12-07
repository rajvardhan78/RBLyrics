import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Music2, LogOut, Trash2, Server, Users, ChevronDown, BookOpen } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { useLiveStore } from '../../stores/liveStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { ConnectionBadge } from './ConnectionBadge';

export function Navbar() {
  const navigate = useNavigate();
  const { user, isAuthenticated, logout, deleteAccount } = useAuthStore();
  const { showId, connectionState } = useLiveStore();
  const { customHostUrl, deviceName } = useSettingsStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    navigate('/login');
  };

  const handleDeleteAccount = async () => {
    setMenuOpen(false);
    setConfirmDelete(false);
    await deleteAccount();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-4">
          <Link
            to={isAuthenticated ? '/groups' : '/login'}
            className="flex items-center gap-2.5 text-zinc-100 hover:text-amber-400 transition-colors"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400">
              <Music2 className="h-4 w-4" />
            </div>
            <span className="font-semibold tracking-tight text-base">Sangat Live</span>
          </Link>

          <nav className="flex items-center gap-1 ml-1 sm:ml-2">
            {isAuthenticated && (
              <Link
                to="/groups"
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-sm text-zinc-300 hover:bg-zinc-800/70 hover:text-zinc-100 transition-colors"
              >
                <Users className="h-4 w-4 text-zinc-400" />
                <span className="hidden sm:inline">Groups</span>
              </Link>
            )}
            <Link
              to="/guide"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-sm text-zinc-300 hover:bg-zinc-800/70 hover:text-zinc-100 transition-colors"
            >
              <BookOpen className="h-4 w-4 text-amber-400" />
              <span>Guide</span>
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          {customHostUrl && (
            <span
              className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-300"
              title={`Local Host: ${customHostUrl}`}
            >
              <Server className="h-3.5 w-3.5" />
              LAN Host
            </span>
          )}

          {showId && <ConnectionBadge connectionState={connectionState} compact />}

          {isAuthenticated && user && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900/80 px-2.5 py-1.5 text-sm text-zinc-200 hover:border-zinc-700 hover:bg-zinc-900 transition-colors"
              >
                {user.photoUrl ? (
                  <img
                    src={user.photoUrl}
                    alt={user.name}
                    className="h-6 w-6 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500/20 text-xs font-semibold text-amber-300">
                    {(user.name || user.email || 'U').charAt(0).toUpperCase()}
                  </div>
                )}
                <span className="hidden sm:inline max-w-[140px] truncate">{user.name}</span>
                <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
              </button>

              {menuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => {
                      setMenuOpen(false);
                      setConfirmDelete(false);
                    }}
                  />
                  <div className="absolute right-0 z-50 mt-2 w-64 rounded-xl border border-zinc-800 bg-zinc-900 p-2 shadow-2xl">
                    <div className="border-b border-zinc-800 px-3 py-2 mb-1">
                      <p className="text-sm font-medium text-zinc-100 truncate">{user.name}</p>
                      <p className="text-xs text-zinc-400 truncate">{user.email}</p>
                      <p className="mt-1 text-[11px] text-zinc-500 truncate">Device: {deviceName}</p>
                    </div>

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100 transition-colors"
                    >
                      <LogOut className="h-4 w-4 text-zinc-400" />
                      Sign out
                    </button>

                    {!confirmDelete ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-400 hover:bg-red-500/10 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                        Delete account
                      </button>
                    ) : (
                      <div className="mt-1 rounded-lg border border-red-500/30 bg-red-500/10 p-2">
                        <p className="text-xs text-red-200 mb-2">
                          Permanently delete your account and memberships?
                        </p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={handleDeleteAccount}
                            className="flex-1 rounded bg-red-600 px-2 py-1 text-xs font-medium text-white hover:bg-red-500"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(false)}
                            className="flex-1 rounded bg-zinc-800 px-2 py-1 text-xs text-zinc-300 hover:bg-zinc-700"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
