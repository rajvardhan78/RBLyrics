import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Cloud,
  Edit3,
  Keyboard,
  Laptop,
  Radio,
  Server,
  ShieldCheck,
  Smartphone,
  Tablet,
  Wifi,
  ArrowRight,
} from 'lucide-react';
import { useAuthStore } from '../stores/authStore';

const TABS = [
  { id: 'hosting', label: 'Hosting Modes', icon: Server },
  { id: 'devices', label: 'Laptops & Tablets', icon: Tablet },
  { id: 'editor', label: 'Stanza Editor', icon: Edit3 },
  { id: 'showmode', label: 'Show Mode & Sync', icon: Radio },
];

export function GuidePage() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [activeTab, setActiveTab] = useState('hosting');

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/75 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400">
            <BookOpen className="h-4 w-4" />
            In-App Quick Reference
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
            Sangat Live — Hosting &amp; Usage Guide
          </h1>
          <p className="text-sm text-zinc-400">
            Practical setup for Admin &amp; Keyboardist laptops and Singers&apos; Android tablets.
          </p>
        </div>

        <Link
          to={isAuthenticated ? '/groups' : '/login'}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors shrink-0"
        >
          {isAuthenticated ? 'Go to Groups' : 'Sign In'}
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Guide sections">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                  : 'border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Hosting Modes */}
      {activeTab === 'hosting' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="rounded-2xl border border-amber-500/30 bg-zinc-900/75 p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
                <Wifi className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-zinc-100">
                  Local Mode (Sangat Host on Laptop)
                </h2>
                <p className="text-xs text-amber-300">Recommended for live venues without reliable internet</p>
              </div>
            </div>

            <ol className="space-y-2.5 text-sm text-zinc-300 list-decimal list-inside">
              <li>
                While online, Admin/Editor publishes the show and clicks{' '}
                <strong className="text-zinc-100">Export .sangat Bundle</strong> in the Show Lobby.
              </li>
              <li>
                Every singer&apos;s tablet opens the show online beforehand and taps{' '}
                <strong className="text-zinc-100">Prepare Device</strong> to cache the snapshot and 48h signed ShowPass.
              </li>
              <li>
                Connect the Windows host laptop and all tablets to a{' '}
                <strong className="text-zinc-100">dedicated travel router or phone hotspot</strong>{' '}
                (venue guest Wi-Fi often blocks device-to-device traffic).
              </li>
              <li>
                Start <code className="rounded bg-zinc-950 px-1.5 py-0.5 text-xs text-amber-300">Sangat.Host</code> on port <code className="rounded bg-zinc-950 px-1.5 py-0.5 text-xs text-amber-300">5055</code>:
                <pre className="mt-1.5 overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-950 p-2.5 text-xs text-zinc-200">
                  dotnet run --project apps/host -- --bundle show.sangat --port 5055
                </pre>
              </li>
              <li>
                Allow <code className="text-xs text-zinc-200">Sangat.Host</code> on{' '}
                <strong className="text-zinc-100">Private</strong> Windows Defender Firewall networks.
              </li>
              <li>
                Singers scan the QR code or open{' '}
                <code className="rounded bg-zinc-950 px-1.5 py-0.5 text-xs text-amber-300">
                  http://&lt;laptop-ip&gt;:5055
                </code>{' '}
                in Chrome/PWA or the mobile app. Host operator console is at{' '}
                <code className="rounded bg-zinc-950 px-1.5 py-0.5 text-xs text-zinc-300">/host</code>.
              </li>
            </ol>
          </div>

          <div className="rounded-2xl border border-sky-500/30 bg-zinc-900/75 p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400 border border-sky-500/30">
                <Cloud className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-zinc-100">
                  Cloud Mode (Hosted API &amp; SignalR)
                </h2>
                <p className="text-xs text-sky-300">Best for rehearsals, remote prep, and venues with strong Wi-Fi</p>
              </div>
            </div>

            <ul className="space-y-2.5 text-sm text-zinc-300 list-disc list-inside">
              <li>
                Run <code className="rounded bg-zinc-950 px-1.5 py-0.5 text-xs text-sky-300">Sangat.Api</code> (default port <code className="text-xs">5000</code>) serving <code className="text-xs">apps/web/dist</code> or Vite dev (<code className="text-xs">5173</code>).
              </li>
              <li>
                In production (e.g., Azure App Service), enable <strong className="text-zinc-100">WebSockets</strong> and <strong className="text-zinc-100">Always On</strong> so live SignalR sessions never scale to zero.
              </li>
              <li>
                Join in seconds with just <strong className="text-zinc-100">Your Name</strong> (no Gmail popup needed), or use the password-protected <strong className="text-zinc-100">Dev Admin</strong> sign-in for local administration. Optional Google Sign-In works when <code className="rounded bg-zinc-950 px-1.5 py-0.5 text-xs text-sky-300">VITE_GOOGLE_CLIENT_ID</code> is set.
              </li>
              <li>
                HTTPS enables full <strong className="text-zinc-100">PWA offline installation</strong> and browser <strong className="text-zinc-100">Screen Wake Lock</strong>.
              </li>
              <li>
                Create a group to get a 10-character code (<code className="font-mono text-xs text-amber-300">xxx-xxxx-xxx</code>). Singers enter their name and the code; Admin approves and assigns <strong className="text-zinc-100">Admin</strong>, <strong className="text-zinc-100">Editor</strong>, or <strong className="text-zinc-100">Singer</strong> roles (with 5s auto-refresh on the Groups view).
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* Tab 2: Cross-Platform Device Setup */}
      {activeTab === 'devices' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/75 p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <Laptop className="h-5 w-5 text-amber-400" />
              <h2 className="text-base font-semibold text-zinc-100">
                Laptops (Admin &amp; Keyboardist)
              </h2>
            </div>

            <ul className="space-y-2 text-sm text-zinc-300 list-disc list-inside">
              <li>Open in Chrome or Edge (install as PWA for clean standalone stage window).</li>
              <li>Keep the host laptop plugged into power with Windows sleep/hibernation disabled.</li>
              <li>
                On the <strong className="text-zinc-100">Ready Board</strong>, verify every device&apos;s snapshot version, ShowPass, and checklist — everyone in the group automatically gets live scroll sync access during Showtime.
              </li>
            </ul>

            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400">
                <Keyboard className="h-4 w-4" />
                Controller Keyboard &amp; Foot Pedal Shortcuts
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-zinc-300">
                <div><kbd className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-100">Right</kbd> / <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-100">Space</kbd> / <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-100">PgDn</kbd></div>
                <div className="text-zinc-400">Next block / line</div>
                <div><kbd className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-100">Left</kbd> / <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-100">PgUp</kbd></div>
                <div className="text-zinc-400">Previous block / line</div>
                <div><kbd className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-100">Ctrl + Right</kbd></div>
                <div className="text-zinc-400">Next section</div>
                <div><kbd className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-100">N</kbd></div>
                <div className="text-zinc-400">Next song</div>
                <div><kbd className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-100">1</kbd> – <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-100">9</kbd></div>
                <div className="text-zinc-400">Flash cue preset</div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/75 p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <Smartphone className="h-5 w-5 text-emerald-400" />
              <h2 className="text-base font-semibold text-zinc-100">
                Android Tablets (Singers)
              </h2>
            </div>

            <ul className="space-y-2.5 text-sm text-zinc-300 list-disc list-inside">
              <li>
                In Chrome over HTTPS, tap menu → <strong className="text-zinc-100">Install app / Add to Home screen</strong> (or use the Capacitor Android app in <code className="text-xs text-zinc-200">apps/mobile</code>).
              </li>
              <li>
                Tap <strong className="text-zinc-100">Prepare Device</strong> in the Show Lobby before going to the venue to store lyrics, Devanagari fonts, and your 48h ShowPass offline.
              </li>
              <li>
                <strong className="text-zinc-100">Keep-Awake Note:</strong> Plain HTTP LAN URLs (<code className="text-xs">http://192.168.x.x:5055</code>) cannot use Browser Screen Wake Lock. Set tablet Display Timeout to maximum / Never, or use the Capacitor mobile shell for native Keep-Awake.
              </li>
            </ul>

            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                <ShieldCheck className="h-4 w-4" />
                7-Item Pre-Show Stage Checklist
              </div>
              <p className="text-xs text-zinc-300">
                Do Not Disturb ON • Wi-Fi verified • Screen timeout set • Battery &gt; 50% • PWA/app opened • Orientation locked • Android Screen Pinning enabled.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Stanza & Block Editor */}
      {activeTab === 'editor' && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/75 p-6 space-y-5">
          <h2 className="text-lg font-semibold text-zinc-100">
            Notion-Style Stanza &amp; Lyrics Editor
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-2">
              <h3 className="text-sm font-semibold text-amber-300">
                Enter vs Shift+Enter (Stanza Blocks)
              </h3>
              <ul className="space-y-2 text-sm text-zinc-300">
                <li>
                  <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 text-xs text-zinc-100">Enter</kbd>{' '}
                  creates a <strong className="text-zinc-100">new block</strong> below so you can navigate or highlight block-by-block in Show Mode.
                </li>
                <li>
                  <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 text-xs text-zinc-100">Shift + Enter</kbd>{' '}
                  inserts a line break <strong className="text-zinc-100">inside the same block</strong> — ideal for keeping a 2- or 4-line stanza together as one highlighted unit.
                </li>
                <li>
                  <strong className="text-zinc-100">Pasting Stanzas:</strong> Pasting multi-line lyrics keeps single line breaks inside <strong className="text-zinc-100">one single block</strong>. Separate stanzas with a <strong className="text-zinc-100">blank line</strong> to split them into multiple blocks automatically.
                </li>
              </ul>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-2">
              <h3 className="text-sm font-semibold text-sky-300">
                Blocks, Styling &amp; Safety
              </h3>
              <ul className="space-y-2 text-sm text-zinc-300">
                <li>
                  Type <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 text-xs text-zinc-100">/</kbd> at the start of a block for Heading 1–3, Section Label (<span className="devanagari-lyrics" lang="mr">मुखडा / अंतरा</span>), Lyric Line, Marker (<span className="devanagari-lyrics" lang="mr">इन्स्ट्रुमेंटल</span>), or Spacer.
                </li>
                <li>
                  Use the left <code className="text-zinc-200">⋮⋮</code> handle to drag-reorder blocks or songs, and the right Inspector for sizes S–XXL, bold, left/center alignment, and 8 theme colors.
                </li>
                <li>
                  Autosave runs 2s after typing stops (Unicode NFC normalized, preserving ZWJ/ZWNJ). Import <code className="text-xs">.txt</code> / <code className="text-xs">.docx</code>, restore versions, Preview with Scroll Dashes, then click <strong className="text-zinc-100">Publish Snapshot</strong>.
                </li>
                <li>
                  <strong className="text-amber-300">Auto Cue Sequence:</strong> Click the Bell button on a block (or enable <strong className="text-zinc-100">Add to Cue Sequence</strong> in the right Inspector) to set cue text, lead distance (0–3 blocks before), and duration (4–15s) so it flashes automatically as the block approaches in Show Mode.
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Show Mode & Artist Sync-Scroll */}
      {activeTab === 'showmode' && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/75 p-6 space-y-5">
          <h2 className="text-lg font-semibold text-zinc-100">
            Show Mode, Synced Scrolling &amp; Cues
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-2">
              <h3 className="text-sm font-semibold text-emerald-300">
                Starting &amp; Following Together
              </h3>
              <ul className="space-y-2 text-sm text-zinc-300">
                <li>
                  Before showtime, devices open the <strong className="text-zinc-100">Waiting for show</strong> screen and tap <strong className="text-zinc-100">Arm Device / Enter Fullscreen</strong>.
                </li>
                <li>
                  When Admin taps <strong className="text-zinc-100">Start Showtime</strong>, every connected device automatically enters Show Mode together at Song 1.
                </li>
                <li>
                  The active block sits at ~35% from the top, highlighted dynamically in the <strong className="text-zinc-100">color of its lyrics</strong> (white lyrics get a white highlight, red gets red, amber gets amber); past blocks dim to ~50% opacity.
                </li>
                <li>
                  If connection drops, cached lyrics stay visible and scrollable; on reconnect, the device catches up automatically (unless touched in the last 2s).
                </li>
              </ul>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-2">
              <h3 className="text-sm font-semibold text-amber-300">
                Artist Sync-Scroll, Rail &amp; Cues
              </h3>
              <ul className="space-y-2 text-sm text-zinc-300">
                <li>
                  <strong className="text-zinc-100">Everyone Syncs Smoothly:</strong> Anyone approved in the group can scroll or tap any lyric block / Scroll Dash — every connected screen glides smoothly in real time to match your exact scroll position without any &quot;Next Line&quot; button bar or single-controller lock.
                </li>
                <li>
                  <strong className="text-zinc-100">Scroll Dashes Rail:</strong> Slim rail on the right edge (long dashes = Sections, short dashes = Lines; hover or touch-and-hold to see section names).
                </li>
                <li>
                  <strong className="text-zinc-100">Cue Strip &amp; Auto Cues:</strong> Any group member can trigger manual cues (<span className="devanagari-lyrics" lang="mr">हळू, जलद, पुन्हा, समाप्त करा, पुढचे गाणे, थांबा</span>) from the header Cue menu or keys <kbd className="rounded bg-zinc-800 px-1 py-0.5 text-xs text-zinc-100">1–9</kbd>, and blocks queued in the Editor&apos;s <strong className="text-zinc-100">Auto Cue Sequence</strong> automatically flash with an <code className="text-xs text-amber-300">AUTO CUE</code> badge when the live scroll comes near them. Long-press the top-right corner for 1s to open Theme, A−/A+, or guarded Exit.
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
