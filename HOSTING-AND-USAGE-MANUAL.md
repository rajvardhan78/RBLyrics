# Sangat Live — Hosting & Usage Manual

**Synchronized Stage Lyrics for Live Performances**  
Tailored for **Admin & Keyboardist (Laptops)** and **Singers (Android Tablets)**.

---

## Quick Overview: Roles & Devices

| Person / Device | Typical Hardware | Primary Role | Key Responsibilities |
|---|---|---|---|
| **Admin** | Windows / Mac Laptop | `admin` | Manages group, approves members, edits/publishes shows, checks Ready Board, starts/ends Showtime, and shares live scroll & cue sync with everyone. |
| **Keyboardist** | Windows / Mac Laptop (optional foot pedal) | `editor` or `singer` | Scrolls or uses keyboard/foot-pedal shortcuts (`Space`/`ArrowRight`/`PageDown`) in Show Mode so all band devices smoothly glide in sync, and can send cues. |
| **Singers / Artists** | Android Tablets (PWA or Capacitor app) | `singer` | Everyone approved in the group has live scroll sync access — scroll smoothly on any tablet to move everyone in sync, or read offline if disconnected. |
| **Host Laptop** *(Local Mode only)* | Windows x64 Laptop | Infrastructure only (`Sangat.Host`) | Runs the local web/SignalR server on Wi-Fi port `5055`. |

> **Important:** A show runs in **one mode** for the entire live session — either **Local Mode** or **Cloud Mode**. Never mix Cloud and Local clients in the same live session.

---

## 1. Hosting Options

### Option A: Local Mode (No Venue Internet — Recommended for Live Shows)

Use **Local Mode** whenever venue internet is unreliable or unavailable. One Windows laptop runs **Sangat Host** (`apps/host`), and all laptops and Android tablets connect over the same local Wi-Fi network.

#### Step 1 — Pre-Event Preparation (While Still on Internet)
1. On **Cloud Mode**, finalize and **Publish Snapshot** for the show in **Show Lobby** (`/shows/<showId>/lobby`).
2. **Every participating device** (all Singers' Android tablets, Keyboardist's laptop, Admin's laptop) must open the show while online and tap **Prepare Device**.
   - This caches the exact published `ShowSnapshot`, self-hosted Devanagari fonts (`Noto Sans Devanagari` and `Mukta`), and a **48-hour ES256-signed `ShowPass`** in IndexedDB.
3. On the Admin/Host laptop, click **Export `.sangat` Bundle** in Show Lobby (calls `GET /api/shows/{showId}/bundle`) and save the `.sangat` file to the Windows host laptop.

#### Step 2 — Run Sangat Host on the Windows Laptop

First, ensure the React web client is built (`apps/web/dist` exists):
```powershell
cd apps/web
npm install
npm run build
cd ..\..
```

**Run from source (development / soundcheck):**
```powershell
dotnet run --project apps/host -- --bundle path\to\show.sangat --port 5055
```

**Or build a self-contained Windows x64 executable (no .NET SDK needed on venue laptop):**
```powershell
dotnet publish apps/host/Sangat.Host.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -o dist\sangat-host-win-x64
xcopy /E /I /Y apps\web\dist dist\sangat-host-win-x64\wwwroot
```
Then launch on the venue laptop:
```powershell
.\dist\sangat-host-win-x64\Sangat.Host.exe --bundle path\to\show.sangat --port 5055
```

**Sangat Host CLI Flags (`apps/host`):**

| Flag | Default | Purpose |
|---|---|---|
| `--bundle`, `-b` | Auto-discovers `*.sangat` or prompts | Path to the exported `.sangat` show bundle |
| `--port`, `-p` | `5055` | HTTP + SignalR listening port (`0.0.0.0:<port>`) |
| `--ip` | Interactive menu / first active IPv4 LAN IP | Specific LAN IP address printed in the QR code |
| `--web-root` | Auto-detects `wwwroot` or `apps/web/dist` | Directory containing the built `index.html` and assets |
| `--state-file` | `.sangat-host-state-<showId>.json` next to bundle | Path for 2-second atomic live state persistence |
| `--no-prompt` | `false` | Skip interactive console prompts (for scripts) |

#### Step 3 — Venue Networking & Windows Firewall
- **Windows Defender Firewall:** Allow `Sangat.Host.exe` (or port `5055` TCP) on **Private** networks. Do not open Public networks by default.
- **Avoid Venue Guest Wi-Fi Isolation:** Many venue/hotel guest Wi-Fi networks enable **AP/client isolation**, which silently blocks tablets from reaching `http://<laptop-ip>:5055`. Always bring a **dedicated travel router** or use a **phone hotspot** (with Wi-Fi tested during soundcheck).
- **Power & Sleep:** Plug the host laptop into AC power and set Windows sleep/hibernation to **Never** for the duration of the show.

#### Step 4 — Joining Devices in Local Mode
On startup, Sangat Host:
1. Shows a **LAN IP selection menu** (if multiple network adapters are active).
2. Prints an **ASCII QR code**, browser URL (`http://<laptop-ip>:5055`), and Capacitor deep link (`sangatlive://join?host=...&showId=...`).
3. Opens an Operator Dashboard on the host laptop at **`http://localhost:5055/host`** (shows SVG QR code, live connected devices, and an upload form to load/replace a `.sangat` bundle via `POST /api/local/bundle`).
4. **Clients join by:**
   - Scanning the QR code or opening `http://<laptop-ip>:5055` in Chrome/Edge/Safari, **or**
   - Opening the **Sangat Live mobile app** (`apps/mobile`) via the `sangatlive://join` deep link, **or**
   - Setting `Local Host URL` to `http://<laptop-ip>:5055` under **Device Name & Local Host (LAN) Settings** on `/login`.
5. **Security & Crash Recovery:**
   - Sangat Host verifies each device's 48-hour `ShowPass` offline against `bundle.verificationKey.publicKeyPem` and `bundle.allowlist` (removed members are rejected with `AccessRevoked` / `403`).
   - Live session state (`songId`, `blockId`, `blockProgress`, `scrollProgress`, `seq`, `status`, readiness, cue logs) is saved atomically to disk **every 2 seconds** and automatically restored if Sangat Host restarts.
   - Lyrics are strictly **read-only** in Local Mode (`409 Conflict` on edit/publish routes).

---

### Option B: Cloud Mode (Internet / Rehearsal / Remote Prep)

Use **Cloud Mode** when all devices have reliable internet access (rehearsals, remote lyric preparation, or venues with solid Wi-Fi).

#### Local / Self-Hosted Dev Run
1. **Start the ASP.NET Core API (`src/Sangat.Api`):**
   ```powershell
   dotnet run --project src/Sangat.Api
   ```
   - Default URL: `http://localhost:5000`
   - Default database: SQLite (`Sangat.db` via `ConnectionStrings:DefaultConnection = "Data Source=Sangat.db"`).
   - For SQL Server, set `Database:Provider` to `"SqlServer"` and `ConnectionStrings:DefaultConnection` to your SQL Server connection string.
2. **Start the React Vite dev server (`apps/web`):**
   ```powershell
   cd apps/web
   npm install
   npm run dev
   ```
   - Opens at `http://localhost:5173` and automatically proxies `/api` and `/hubs` to `http://localhost:5000` (see `apps/web/vite.config.js`).

#### LAN Browser Session (One Laptop Hosts the App)

For a same-Wi-Fi rehearsal using the browser app, keep both processes above running on the host laptop. Vite is configured with `host: true`, so the laptop and tablets can open `http://<host-lan-ip>:5173` (for example, `http://192.168.0.103:5173`). Keep **Local Host URL** empty on every client: API and SignalR traffic uses the same browser origin and Vite proxies it to the API on the laptop at `127.0.0.1:5000`. The API does not need to be exposed directly to Wi-Fi.

To start the LAN session without opening terminals, double-click **`Sangat Live Launcher.exe`** in the repository root. It stops any previous Sangat server instances on its ports, starts the API and Vite in the background, waits for them to respond, and opens the app in your browser. It displays the current LAN URL(s) for the tablets. An Admin can also copy the current Wi-Fi URL from the **Share this host on your Wi-Fi** panel on **Groups & Shows**. You can right-click the EXE and pin it to Start. Double-click **`Stop Sangat Live.vbs`** when finished to stop the servers started by the launcher. The `Start Sangat Live.vbs` file is also available as a script-based fallback. Rebuild the EXE with `tools\SangatLauncher\Build-SangatLauncher.ps1` if needed.

- Allow Node/Vite or TCP port `5173` through Windows Defender Firewall on **Private** networks.
- Confirm the Wi-Fi permits devices to reach each other. Guest Wi-Fi with client/AP isolation blocks tablets from reaching the laptop even when they show the same network name.
- Each device must connect to this same host URL; each login joins the same API database and SignalR hub, so approved members can share live lyric position and cues.

#### Production Cloud Deployment (e.g., Azure App Service)
- **WebSockets & Always On:** Enable **WebSockets** for SignalR (`/hubs/show`) and enable **Always On** (disable scale-to-zero) so live show state and connections never drop mid-performance.
- **Serving Static Client:** Build `apps/web` (`npm run build`) and deploy `apps/web/dist` into `Sangat.Api`'s `wwwroot` (or host separately with `Cors:AllowedOrigins` configured in `appsettings.json` / environment variables).
- **HTTPS Required:** Cloud Mode **must** use HTTPS so browsers allow:
  - **PWA installation** (Workbox Service Worker precaches app shell and Devanagari fonts).
  - **Screen Wake Lock API** (`navigator.wakeLock.request('screen')`).
- **Google OAuth Configuration:**
  - Set `Auth:GoogleClientId` in `Sangat.Api` configuration (and set a strong 32+ byte `Auth:SigningKey`, plus `Auth:AllowDevLogin = false` in production).
  - Build `apps/web` with `VITE_GOOGLE_CLIENT_ID=<your-google-web-client-id>` (and `VITE_API_BASE_URL` if the API is on a separate origin).

---

## 2. Cross-Platform Device Setup

### Laptops (Admin & Keyboardist)
- **Browser / PWA:** Use **Chrome** or **Microsoft Edge**. Over HTTPS (or `localhost`), click **Install Sangat Live** in the address bar to run in a clean standalone window.
- **Show Mode Keyboard Shortcuts & Foot Pedals:** Every approved group member connected to Show Mode can navigate with keyboard shortcuts or USB/Bluetooth foot pedals:

| Key | Action | Notes |
|---|---|---|
| `ArrowRight`, `Space`, or `PageDown` | Next line | Standard USB/Bluetooth foot pedals mapped to `PageDown`, `ArrowRight`, or `Space` work with zero extra config. |
| `ArrowLeft` or `PageUp` | Previous line | Standard foot pedal reverse key. |
| `Ctrl + ArrowRight` | Next section | Jumps to next Section label (`मुखडा`, `अंतरा`, etc.). |
| `Ctrl + ArrowLeft` | Previous section | Jumps to previous Section label. |
| `N` | Next song | Moves to opening block of next song in the setlist. |
| `1` – `6` | Send cue preset | `1`: `हळू`, `2`: `जलद`, `3`: `पुन्हा`, `4`: `समाप्त करा`, `5`: `पुढचे गाणे`, `6`: `थांबा`. |

> **Tip:** Tap **Arm device / Enter Fullscreen** on the *Waiting for show* screen before Showtime starts so your browser grants fullscreen and Wake Lock permission via user gesture.

---

### Android Tablets (Singers)

You can run Sangat Live on Android tablets in two ways:

#### Path 1: Chrome PWA (Zero Build Required)
1. Connect to Cloud Mode over **HTTPS** and open Sangat Live in **Chrome**.
2. Tap Chrome menu (`⋮`) -> **Install app** (or **Add to Home screen**) so the app shell and Devanagari fonts (`Noto Sans Devanagari`, `Mukta`) are precached offline.
3. Open your show -> tap **Prepare Device** -> complete the **7-item Pre-Show Checklist**.
4. **Important Local Mode Caveat:** Plain HTTP LAN pages (`http://<laptop-ip>:5055`) are not secure contexts in Chrome, so browser `navigator.wakeLock` and Service Worker registration will report unsupported (`insecure_http`) on the Ready Board. Before going on stage in Local Mode over Chrome, manually set Android **Settings -> Display -> Screen timeout** to its maximum (or **Keep screen on while charging**).

#### Path 2: Capacitor Android App (`apps/mobile` — Recommended for Native Keep-Awake on LAN)
The Capacitor wrapper packages `apps/web/dist` with native plugins for Keep-Awake (`@capacitor-community/keep-awake`), deep links (`@capacitor/app`), external-browser / native Google Sign-In (`@codetrix-studio/capacitor-google-auth` + `@capacitor/browser`), and local LAN HTTP/WS support:

```powershell
# 1. Build web bundle first
cd apps/web
npm install
npm run build

# 2. Sync Capacitor Android project
cd ..\mobile
npm install
npx cap add android
npx cap sync
```
Then apply the templates in `apps/mobile/native-templates/android/`:
- Merge `AndroidManifest.xml` (`INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `WAKE_LOCK`, `android:usesCleartextTraffic="true"`, `android:networkSecurityConfig="@xml/network_security_config"`, and `sangatlive://` deep-link intent filter).
- Copy `res/xml/network_security_config.xml` into `android/app/src/main/res/xml/`.
- Note: Google Sign-In **never** runs inside an embedded WebView; `apps/mobile/src/nativeBridge.js` uses the native Google Sign-In SDK or external system browser (Chrome Custom Tabs) returning via `sangatlive://auth`.

#### Mandatory 7-Item Pre-Show Tablet Checklist (In Show Lobby)
1. **Do Not Disturb / Focus enabled** — Silence calls, alerts, and notifications.
2. **Wi-Fi / Airplane mode verified** — In Local Mode, enable airplane mode only if Wi-Fi stays connected to the host router/hotspot.
3. **Screen timeout / auto-lock configured** — Set display auto-lock to maximum or Never.
4. **Battery above 50% or plugged in** — Confirm enough power for a 90-minute show.
5. **Opened in installed PWA / Sangat app** — Use standalone PWA or Capacitor app for stage-focused fullscreen.
6. **Screen orientation locked** — Lock portrait or landscape to match your tablet stand.
7. **Screen pinning / Guided Access ready** — Enable Android Screen Pinning (or iPad Guided Access) to prevent accidental home-button exits on stage.

---

## 3. Step-by-Step Usage Manual

### Step 1: Sign In (`/login`)
- **Password-Protected Dev Admin:** Enter the configured Dev Admin password and click **Continue as Dev Admin (Raj)** (`POST /api/auth/dev-admin`) to sign in as the built-in admin account (`raj@ritualbox.local`) and manage groups, approvals, and shows. The password is configured through `Auth:DevAdminPassword` in `src/Sangat.Api/appsettings.json` or the `Auth__DevAdminPassword` environment variable.
- **Name-Only Onboarding (Recommended for Band Members):** Enter **Your Name** (e.g. `Meera`) — no Gmail popup or email required — and click **Continue** (`POST /api/auth/name-login`).
- **Optional Google Sign-In:** When `VITE_GOOGLE_CLIENT_ID` is configured, an optional **Sign in with Google** button also appears below the name form.
- Optionally expand **Device Name & Local Host (LAN) Settings** to give this tablet/laptop a recognizable name on the Ready Board (e.g., `Meera's Tab S9` or `Keyboardist Laptop`) or set a custom `Local Host URL`.

### Step 2: Create or Join a Group (`/groups`)
- **Admin:** Enter a group name and click **Create Group**. Sangat Live generates a permanent **10-character unambiguous join code** formatted as `xxx-xxxx-xxx` (excludes confusing `0/O`, `1/I/L`). Share this code with the band.
- **Singers & Keyboardist:** Enter the `xxx-xxxx-xxx` code and click **Request to Join** (rate-limited to 5 attempts/minute per user and IP; entering the code creates a *Pending* request only).
- **Admin Approval & Roles:** While viewing an active group, the Admin view refreshes automatically every 5 seconds so new join requests appear promptly. Approve each pending member as:
  - `Admin` — Full group, show, and Showtime (`Start`/`End`) authority, plus live scroll & cue sync.
  - `Editor` — Can create/edit/publish songs and shows before Showtime, plus live scroll & cue sync.
  - `Singer` — Read-only lyrics prep, plus live scroll & cue sync during Showtime.
- Admin can change roles, rotate the join code, or remove a member anytime (removing a member revokes access and immediately disconnects active SignalR sessions).

### Step 3: Edit & Publish Lyrics (`/shows/:showId/editor`)
Create a show (`Cloud` or `Local` mode) in `/groups`, open **Show Lobby** (`/shows/:showId/lobby`), and click **Edit Lyrics** (Admin/Editor only; editing is locked with `409 Conflict` once a show is live).

- **Song List (Left):** Add songs, rename, delete, or drag to reorder. You can also import `.txt` or `.docx` files.
- **Block Editor (Center) — Stanza & Line Rules:**
  - **`Enter` (without Shift):** Creates a **new block** below (or splits the current block at the cursor).
  - **`Shift + Enter`:** Inserts a **line break inside the same block** so an entire multi-line stanza stays together as one synchronized unit!
  - **Pasting Lyrics / Stanzas:**
    - Pasting multi-line text **without blank lines** (e.g., a 4-line stanza copied from Google) keeps all lines inside **one single block**.
    - Pasting multiple stanzas separated by **blank lines** automatically creates **one block per stanza**.
  - **Slash Menu (`/`):** Type `/` at the start of a block (or click `+`) to switch block type: `Heading 1/2/3`, `Section label` (e.g., `मुखडा`, `अंतरा`), `Lyric line`, `Marker` (e.g., `इन्स्ट्रुमेंटल`), or `Spacer`.
  - **Drag Handle (`⋮⋮`):** Drag blocks to reorder within a song.
  - **Undo / Redo & Autosave:** `Ctrl+Z` / `Ctrl+Shift+Z` (or `Ctrl+Y`). Changes autosave **2 seconds** after typing stops with **Unicode NFC normalization** preserving Devanagari `ZWJ`/`ZWNJ` conjuncts (`क्ष`, `ज्ञ`, `श्र`, `द्ध`, `त्र`, `ड्ड`, `ऱ्ह`, `ऑ`, `ॐ`).
- **Inspector (Right):** Set block size (`S`, `M`, `L`, `XL`, `XXL`), Bold, Alignment (`left` / `center`), 8 dark/light color presets, and inline selection bold/color.
- **Auto Cue Sequence (Pre-Programmed Stage Cues):** Click the **Bell** icon on any block (or enable **Add to Cue Sequence** in the right Inspector's **Auto Cue Sequence** panel) to queue an automatic cue on that block. Configure the cue text (up to 48 characters, custom or Devanagari presets, or use the block's first line), how many blocks before it triggers (`leadBlocks`, e.g. `0` = on that block, `1` = 1 block before), and duration (`ttlSeconds`, default `6s`). Queued blocks show a cue badge and appear in the Inspector's **Song Cue Sequence** list, and fire in **Preview** when you click through preceding blocks.
- **Version History & Preview:** Restore prior saved song revisions anytime before Showtime, toggle **Preview** to inspect the exact Show Mode layout + Scroll Dashes rail (including dynamic lyric-matched highlight colors and Auto Cue Strip previews), then click **Publish Snapshot** to freeze an immutable version (`v1`, `v2`, ...).

### Step 4: Prepare Devices & Ready Board (`/shows/:showId/lobby` & `/ready`)
1. Every band member opens `/shows/:showId/lobby` and taps **Prepare Device** (downloads snapshot + 48h `ShowPass` into IndexedDB) and checks off the **7-item Pre-Show Checklist**.
2. Admin opens **Ready Board** (`/shows/:showId/ready`) to verify every device shows:
   - Online status, matching published `vN`, valid `ShowPass`, Keep-Awake capability, and Checklist complete.
3. **Everyone-Synced Live Access:** There is no single-controller lock or controller assignment monitor — **everyone approved in the group has live scroll sync access** during Showtime.

### Step 5: Showtime (`/shows/:showId/live`)
1. Before start, prepared devices sit on **Waiting for show**; tap **Arm device / Enter Fullscreen** on each tablet/laptop.
2. When Admin taps **Start Showtime**, every connected participant **automatically enters Show Mode** at the opening block of song 1.
3. **Clean Zero-Overlap Reading Layout & Dynamic Highlight Colors:**
   - The top header (`ShowHeader`), middle lyrics reader (`LyricsReader`), and bottom Cue Strip (`CueStrip`) sit in a clean flex column with **zero overlap** (no bottom `Next Line >` button bar).
   - The active block at the ~35% reading anchor wears a **dynamic highlight box matching its own lyric color** (e.g., white highlight for default white lyrics, red for `rose`, yellow for `amber`/`gold`, blue for `sky`, etc., including inline text color). Past blocks dim to ~50% opacity; upcoming blocks stay normal opacity.
   - **Scroll Dashes Rail (Right Edge):** Long dashes = Section labels; short dashes = Lines (active dash tinted to match the block's color). Hover (laptop) or touch-and-hold (tablet) to expand section names.
   - Header shows song title with compact `< Prev | Title | Next >` song buttons, connection badge, **`All Synced`** pill (`Synced by <Name>` flash on updates), and a compact **Cue** popover button.
4. **Everyone-Synced Smooth Scrolling:**
   - **Every connected group member** (Admin, Editor, Singer) can scroll smoothly on their laptop or tablet.
   - As you scroll (trackpad, touch swipe, mouse wheel, keyboard, or foot pedal), your device measures the block at the 35% anchor (`blockProgress` + `scrollProgress`) and broadcasts smooth updates (~60 ms throttle); all other connected devices smoothly glide (`requestAnimationFrame` chase) to the exact same position!
   - A 250 ms local-input guard prevents remote updates from fighting your finger while you are actively scrolling, and self-echoes from your own `senderDeviceId` are ignored.
   - Tapping any lyric block or scroll dash smoothly scrolls there and syncs everyone.
5. **Stage Cues & Auto Cue Sequence (Bottom Strip):**
   - **Manual Cues:** Any connected participant can press `1`–`6` or open the header **Cue** popover (or **Quick Cues** inside Settings) to flash presets (`हळू`, `जलद`, `पुन्हा`, `समाप्त करा`, `पुढचे गाणे`, `थांबा`) or custom text (up to 48 chars) to **all devices** or **one specific device**.
   - **Auto Cue Sequence:** Any block queued in the Editor's Cue Sequence automatically flashes in the Cue Strip (labeled **AUTO CUE**) as soon as the shared scroll position moves within its configured `leadBlocks` window — works seamlessly with continuous smooth scroll, without duplicating while stepping into the block, and automatically re-arms if the band repeats an earlier section or song.
   - Cues flash **3 times** (300 ms on/off) and remain visible for their TTL (default **6 seconds**) or until cleared.
6. **Per-Device Settings & Touch Guard:**
   - **Long-press for 1 second** on the top-right corner (or tap the corner gear button) to open **Stage Device Settings**: Dark/Light theme, `A−` / `A+` font size (`>= 28 px` default), Font Family, Wake Lock status, Fullscreen toggle, Quick Cues, **End Show** (Admin), and guarded **Exit Show Mode**.
7. **Network Drops & Ending the Show:**
   - If Wi-Fi drops, cached lyrics stay visible and manually scrollable offline; on reconnect the device requests `StateSnapshot` and catches up safely.
   - When Admin taps **End Showtime**, all connected devices return to the Show Lobby with lyrics preserved.

---

> **In-App Quick Reference:** You can also open **`/guide`** (via the **Guide** link in the top navigation bar) inside Sangat Live at any time for a compact on-device reference.
