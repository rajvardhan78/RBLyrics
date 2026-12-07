# Sangat Live: Synced Lyrics for the Stage

**Final MVP Specification**  
**Product:** Sangat Live  
**Built for:** RitualBox  
**Version:** 1.1  
**Date:** 3 December 2026  
**Status:** MVP decisions confirmed; Singer Shared Navigation and Local Host app choice added

---

## 1. Product summary

Sangat Live is a synchronized lyrics application for live musical performances. Singers use their own tablets or laptops to read the lyrics. One assigned controller moves the live position, and every connected device follows that position in sync. During Show Mode, Singers can also explicitly move the shared position for everyone without becoming the Controller or gaining controller-only permissions.

Lyrics are written and finalized before the performance. During the performance, devices use **Show Mode only**. No one edits lyrics while a show is live.

The application is web-first. The same React client runs in a browser or as an installable PWA on laptops and tablets. It can also be packaged inside a cross-platform mobile app using a Capacitor WebView, without building a separate React Native interface.

A show can run in either of two connection modes:

- **Cloud mode:** all devices connect to the hosted Sangat Live backend over the internet.
- **Local mode:** one laptop runs the Sangat Host server. Singers' tablets and the other laptops connect to that laptop over the same Wi-Fi network. Internet access is not required during the show.

The mode is selected for the venue before the show starts. A session uses one mode throughout; cloud and local clients are not mixed in the same live session.

**MVP goal:** complete a RitualBox rehearsal and live performance with approximately 6–8 connected devices, including singers' tablets, the host/controller laptop, Raj's laptop and the keyboardist's laptop, without performers losing their place in the lyrics.

### Success criteria

| # | Criterion | Target |
|---|---|---|
| 1 | Position sync latency in cloud mode | p95 under 300 ms |
| 2 | Position sync latency in local mode | p95 under 100 ms |
| 3 | Client loses its connection | Last lyrics remain visible; manual scrolling works; device catches up within 2 seconds after reconnecting |
| 4 | Cue delivery | Visible on all targeted connected devices within 300 ms under test conditions |
| 5 | Full-show soak test | 90 minutes without a crash or unintended screen sleep on supported, correctly configured devices |
| 6 | Devanagari rendering | Matras, conjuncts and half-letters render correctly on every supported test device |
| 7 | Controller reassignment | Admin can reassign control during a show; only the newly assigned device can send position updates |

---

## 2. Confirmed product and architecture decisions

### 2.1 Web-first application with a WebView mobile shell

- Build one responsive React application with Vite.
- The application must work directly in supported browsers and as an installable PWA.
- Package the same web client in a Capacitor shell for Android and iOS. The WebView is a container for the web application; it is not a second implementation of the UI.
- Laptop users open the web app in a supported browser or installed PWA. No native desktop application is required for ordinary clients.
- On Local Host, clients can join in their device's default browser/PWA or choose the installed Sangat Live mobile app when present. The Local Host QR/address flow must preserve a browser fallback and must not require the mobile app.
- The local server is a separate .NET process running on the designated host laptop. It is not a server running inside the browser or WebView.
- Validate browser/PWA behavior first. Add the Capacitor wrapper against the same frontend once the browser flow is working. App-store publication is outside the pilot requirement; an internal or sideloaded build is sufficient for testing.
- Android and iOS WebViews have platform-specific behavior. Full-screen, local-network access, HTTP connections, keyboard input and keep-awake behavior must be tested on real devices.

### 2.2 Local server host is a laptop

- In Local mode, one laptop runs **Sangat Host**, a self-contained application that starts the local web server and SignalR hub.
- The first host target is Windows x64.
- Singer tablets and all other laptops join as clients over the same local Wi-Fi network.
- The host laptop can also open Sangat Live in its own browser and act as a viewer or controller.
- Hosting and controlling are separate responsibilities. The host laptop does not automatically become the controller, and the controller does not have to be the host laptop.
- The local network may be provided by a venue router, a dedicated travel router or a phone hotspot. Internet access is not required in Local mode.

### 2.3 Lyrics are finalized before the performance

- Admins and Editors prepare songs and lyrics before the event.
- The Admin publishes a finalized show version. Every device prepares and caches that version before the performance.
- When Showtime starts, the published version becomes the authoritative, read-only show snapshot.
- Editing, importing and song reordering are unavailable during a live show.
- The live experience is Show Mode only: lyrics, connection state, cue strip and controller controls where authorized.

### 2.4 Choose cloud or local mode at the venue

The Admin checks the venue network during setup or soundcheck:

- Use **Cloud mode** when all required devices have reliable access to the hosted backend.
- Use **Local mode** when reliable internet access cannot be guaranteed, provided all devices can join the same local Wi-Fi network and reach the host laptop.
- The selected mode applies to the entire show. Mixed cloud/local sessions and automatic switching between modes during a live show are outside the MVP.
- If a device temporarily loses its connection, it continues displaying its cached lyrics and can be scrolled manually. It catches up when it reconnects to the selected session.

### 2.5 One controller at a time; Admin can assign control to any member

- There is exactly one active controller device at a time.
- The Admin can assign control to any approved member of the group, including a Singer or Editor.
- The Admin selects the member and, where that member has multiple connected devices, the device that will hold control.
- The active controller can hand control to another approved member/device.
- The Admin can take control or reassign it at any time.
- A controller assignment is a temporary live-show permission, not a permanent membership role.
- The server uses a controller epoch/lease so that a previous controller's delayed or stale messages are rejected after a handoff.
- Every approved Singer can explicitly request a shared lyric-position move during Show Mode. Ordinary Singer scrolling remains local.
- Singer shared navigation is authorized separately from controller navigation. It changes only the shared position and never changes the active controller or epoch, or grants cue, Showtime or handoff permission.

### 2.6 Language and interface

- The app interface is English in the MVP.
- Lyrics and cue text support Marathi and Hindi in Devanagari.
- The application should be structured for future interface translation, but a Marathi/Hindi app interface is outside the MVP.
- Google sign-in differs by client: browser/PWA clients use the supported web sign-in flow; Capacitor mobile clients must use the platform-native sign-in SDK or an external system-browser OAuth flow. Google sign-in must not be embedded inside the app's WebView.

---

## 3. Roles and permissions

Group membership roles are permanent until an Admin changes them. Controller is a temporary assignment for an active show.

| Action | Admin | Editor | Singer/member | Active controller |
|---|---:|---:|---:|---:|
| Manage group, members and join approvals | ✓ | — | — | — |
| Assign or revoke the active controller | ✓ | — | — | — |
| Create shows and manage songs | ✓ | ✓ | — | — |
| Edit lyrics before a show is published | ✓ | ✓ | — | — |
| Publish/finalize a show | ✓ | ✓ | — | — |
| Prepare/download a show on a device | ✓ | ✓ | ✓ | ✓ |
| View Show Mode | ✓ | ✓ | ✓ | ✓ |
| Start or end Showtime | ✓ | — | — | ✓ |
| Move the live position with controller controls | ✓ | — | — | ✓ |
| Request an explicit shared-position move in Show Mode | ✓ | — | ✓ | ✓ |
| Send or clear cues | ✓ | — | — | ✓ |
| Hand control to another member | — | — | — | ✓ |
| Take control or override a handoff | ✓ | — | — | — |
| Change local font size and theme | ✓ | ✓ | ✓ | ✓ |

**Important distinction:**

- **Admin** manages the group and has ultimate control over the live session.
- **Host laptop** runs the local server in Local mode. It is an infrastructure role, not a membership role.
- **Controller** is the one member/device currently assigned controller controls for navigation, cues and Showtime actions.
- **Singer/member** follows the show and may scroll locally. In Show Mode, a Singer can also explicitly request that all following devices move to the selected lyric block. This limited action does not assign the Controller role, change the controller epoch, or allow cue, start/end or handoff actions.

All permissions are checked by the server. Hiding a control in the UI is not considered authorization.

---

## 4. MVP scope

### 4.1 Must have

| ID | Feature | Description |
|---|---|---|
| F1 | Authentication | Google sign-in before the event |
| F2 | Group and membership | Group creation, permanent join code, join requests, Admin approval and member roles |
| F3 | Show and song management | Create, rename, reorder and delete shows/songs before publication |
| F4 | Lyrics editor | Block-based editor with autosave and Devanagari input |
| F5 | Finalize/publish show | Freeze a versioned show snapshot for the event |
| F6 | Show Mode | Full-screen or stage-focused lyrics view on every prepared device |
| F7 | Live position sync | Controller/Admin navigation and explicit Singer shared-position requests update all following devices |
| F8 | Controller controls | Buttons, scroll dashes and keyboard shortcuts |
| F9 | Dynamic controller assignment | Admin assigns control to any approved member/device; one controller at a time |
| F10 | Themes and text size | Dark/light theme and per-device font size |
| F11 | Connection and recovery states | Live, detached, offline and catching-up states |
| F12 | Cue strip | Flash cue to all devices or a selected device; clear/expiry support |
| F13 | Keep-awake support | Screen Wake Lock where available and native keep-awake support in the mobile wrapper where implemented |
| F14 | Pre-show checklist and ready board | Device readiness, cached version, connection and keep-awake status |
| F15 | Offline show cache | Each device stores the published show and can display it without a live connection |
| F16 | Cloud mode | Hosted ASP.NET Core API and SignalR real-time session |
| F17 | Local Host mode | Windows laptop runs Sangat Host; other devices connect over local Wi-Fi using a browser/PWA or their chosen installed Sangat Live app |
| F18 | Live edit lock | No lyric changes while Showtime is active |
| F19 | Presence | Admin/controller can see connected and disconnected devices |
| F20 | WebView-ready client | Same React client works in browsers/PWA and can be packaged with Capacitor |
| F21 | Singer Shared Navigation | A Singer can explicitly move all following devices to a selected lyric block during Show Mode without receiving Controller permissions |

### 4.2 Should have, if time allows

- Import lyrics from `.docx` or `.txt`.
- Editable cue presets.
- Version history with restore before the show is published.
- Six-digit local approval PIN for a device that does not have a prepared show pass.
- Mac version of Sangat Host.
- Android native keep-awake and immersive-mode integration in the Capacitor shell.

### 4.3 Not in the MVP

- Mixed cloud and local devices in one live session.
- Automatic cloud-to-LAN or LAN-to-cloud switching during a show.
- Editing or real-time co-editing during Showtime.
- Timed auto-scroll or automatic song timing.
- Metronome, tanpura, taal visualizer or other music modules.
- Singer-specific line colors, lyric filters or personalized line views.
- Roman transliteration or Roman-to-Devanagari typing.
- PDF export, analytics or post-show performance reports.
- Automatic discovery of the local host; clients use a QR code or local address.
- Mac/Linux local server host in the first release.
- Guaranteed automatic Do Not Disturb control from the web client.
- App-store launch as a requirement for the pilot.

---

## 5. User flows

### 5.1 One-time group setup

1. Admin signs in with Google and creates the group, for example `RitualBox`.
2. Sangat Live generates a 10-character join code, displayed in an easy-to-read format such as `abc-defg-hij`.
3. Each artist signs in, enters the code and submits a join request.
4. The Admin approves the request and assigns Admin, Editor or Singer membership.
5. Membership remains active until the Admin changes or removes it. Members do not need to re-enter the code for every show.

### 5.2 Prepare a show before the event

1. Admin or Editor creates a show and adds songs in performance order.
2. Lyrics are entered or imported, reviewed and finalized.
3. Admin or Editor publishes the show. Publishing creates an immutable content version for the event.
4. Every participating device opens the show and taps **Prepare device**.
5. The app downloads the show content, required fonts and a signed show pass. It stores the content locally.
6. Each device completes the pre-show checklist and displays its prepared content version and readiness state.
7. Admin opens the ready board and confirms that all required devices are ready.

### 5.3 Select the connection mode at the venue

1. Admin checks that every required device can reach the hosted backend reliably.
2. If internet access is reliable, Admin selects **Cloud mode**.
3. If internet access is unreliable, Admin selects **Local mode**, connects the host laptop and all client devices to the same Wi-Fi network, and starts Sangat Host on the laptop.
4. In Local mode, Sangat Host displays a QR code and a local address, for example `http://192.168.1.20:5055`.
5. Devices scan the QR code or enter the address. Each device can use its default browser/PWA or choose the installed Sangat Live mobile app when available; app choice does not change session mode.
6. Devices join the show using their prepared show pass.
7. The ready board confirms which devices have joined the selected session.

### 5.4 Assign the controller

1. Admin opens the live-show control assignment panel.
2. Admin selects any approved group member who is available.
3. Admin selects that member's connected device, if more than one device is online.
4. Sangat Live grants the controller lease to that device and shows the controller identity on the ready board.
5. Only that device can issue live position and cue commands. Admin can reassign or take control at any time.

### 5.5 Showtime

1. Participating devices are on the prepared **Waiting for show** screen.
2. Admin or the assigned Controller taps **Start Showtime**.
3. Each connected device enters Show Mode and displays the first song at the opening position.
4. Controller moves through lines, sections and songs. Following devices update in sync.
5. Singers may scroll locally if needed. Their device enters Detached state and does not move the group position. From a selected line or section, a Singer can explicitly choose **Move everyone here** to send a shared-position request. The accepted move updates all Live-Following devices and the initiating Singer's device; the initiating Singer returns to Live-Following.
6. A Singer shared-position request changes only the live lyric position. It does not change the assigned Controller, controller epoch, cue permissions or Showtime permissions. The Controller and Admin receive subtle attribution for the request.
7. Cues appear in the cue strip on the selected devices.
8. Admin or Controller taps **End show**. Devices return to the show lobby. The published lyrics remain unchanged.

### 5.6 Network interruption

1. A disconnected device keeps its last rendered lyrics visible.
2. The singer can continue scrolling manually using the cached show.
3. When connection returns, the device requests the latest state and shows a **Jump to live** action if the singer is still interacting.
4. Once the singer stops interacting, the device catches up to the server's current position.
5. The device returns to Live-Following state.

---

## 6. Feature specifications

### 6.1 Login, groups and access

- Browser/PWA clients use Google Identity Services for sign-in.
- Capacitor Android/iOS clients use the platform-native Google sign-in SDK or an external system-browser OAuth flow (for example, Chrome Custom Tabs on Android or the supported iOS browser authentication flow). Return to the app through the configured redirect/deep link.
- Do not run Google OAuth or Google Identity Services inside the embedded Android WebView or iOS WKWebView; Google does not support embedded WebView sign-in.
- API validates the Google ID token and issues Sangat Live access and refresh tokens.
- Access token lifetime: 1 hour. Refresh token lifetime: 30 days, with rotation.
- Group join code is 10 characters, generated from an unambiguous alphabet that excludes confusing characters such as `0/O` and `1/I/L`.
- The code is shown in a 3-4-3 format for readability.
- Entering the code creates a pending join request; the code alone never grants access.
- Admin approves each member and assigns Admin, Editor or Singer role.
- Attempts to submit join requests are rate-limited, initially 5 per minute per user and per IP.
- Admin can change a member's role, rotate the join code or remove a member.
- Removing a member revokes their access and disconnects their active session.

### 6.2 Show preparation and lyrics editor

The editor is used before the performance. It is not part of the live Show Mode interface.

**Layout**

- Song list on the left: add, rename, delete and drag to reorder.
- Block editor in the center.
- Inspector on the right for the selected block; collapsible on smaller screens.
- Preview toggle to see how the selected song will appear in Show Mode.

**Block types**

| Block | Purpose |
|---|---|
| Heading | Song title or major heading |
| Section label | Section such as मुखडा, अंतरा or कोरस |
| Line | One lyric line |
| Marker | Non-sung instruction such as इन्स्ट्रुमेंटल; displayed as a dim label |
| Spacer | Visual separation between blocks |

**Block styling**

- Size presets: S, M, L, XL and XXL.
- Bold toggle.
- Eight color presets, each with a dark- and light-theme variant.
- Left or center alignment.
- Bold and color formatting may also be applied to selected text.

**Editor interactions**

- Enter creates a new block.
- Backspace at the beginning of a block merges with the previous block where supported.
- `/` opens the block menu.
- Drag handle reorders blocks.
- Ctrl+Z and Ctrl+Shift+Z perform undo and redo.
- Pasting multi-line text creates separate Line blocks.
- Autosave runs 2 seconds after typing stops and displays a visible Saved state.
- Each saved revision increments the song version.
- No real-time multi-user co-editing is required in the MVP.

**Finalization**

- Publishing a show creates a read-only snapshot of its songs, order and formatting.
- Devices prepare against that exact snapshot and display its content version.
- A new edit after publication requires a new version to be published and devices to prepare again.
- Once Showtime begins, the live snapshot cannot be edited, replaced or reordered.

**Editor library**

- Preferred: BlockNote, subject to the Devanagari and IME proof in the first development spike.
- Fallback: TipTap with custom block nodes.
- The editor spike must test real Marathi/Hindi typing, paste, cursor movement, undo/redo and conjunct rendering on the target browsers.

### 6.3 Scroll dashes / section rail

A slim vertical rail appears at the right edge of the lyrics in Edit Preview and Show Mode.

- Each Section label is represented by a long dash.
- Each Line is represented by a short dash.
- The current line/position is highlighted.
- Idle rail is thin and semi-transparent.
- On desktop, hover expands the rail and shows section names.
- On touch devices, touch-and-hold expands the rail and shows section names.
- In the editor/preview, tapping a dash moves to the corresponding block.
- On the Controller device, tapping a dash changes the shared live position.
- On a Singer device, tapping a dash scrolls that device locally and enters Live-Detached state. It does not change the shared position.
- After a Singer selects a line or section, an explicit **Move everyone here** action sends a shared-position request. It is unavailable while disconnected; requests are never queued for later delivery.
- The server validates the active membership, device/session association, live-show state and target block in the published snapshot. It serializes accepted Singer requests with Controller and Admin position changes and assigns a strictly increasing sequence number.
- On acceptance, Live-Following devices move to the requested block and the requesting Singer returns to Live-Following. Other Detached devices remain detached and may use **Jump to live** rather than being moved during local interaction.
- The Controller and Admin see subtle attribution showing which Singer requested the move. A shared-position request never changes the controller assignment or epoch and grants no cue, Showtime or handoff permission.

### 6.4 Show Mode

Show Mode is the only mode used during the performance.

**Entry and display**

- Prepared devices display a Waiting for show screen before the event begins.
- A device must be armed by a user gesture before Showtime so browser full-screen restrictions do not block entry.
- Installed PWA and Capacitor builds should open in their stage-focused standalone view.
- A plain browser tab may require the user to enter full-screen manually; remote server commands cannot be assumed to grant full-screen permission.
- On show start, every connected device displays the current show and song.

**Reading layout**

- The current line sits approximately 35% from the top of the visible lyrics area.
- On a position update, the app smoothly scrolls to the new line in approximately 300 ms.
- Current line is highlighted.
- Past lines are dimmed to approximately 50% opacity.
- Upcoming lines remain at normal opacity.
- A compact header shows song title, connection state and Live/Detached status.
- Header controls auto-hide during performance.
- A bottom cue strip is reserved and never overlaps the reading area.

**Per-device settings**

- Dark theme is the default; light theme is available.
- Font size can be adjusted with A− and A+ controls before or during a show.
- Theme and font size are stored locally per device.
- Default lyric size is at least 28 px on supported stage devices.

**Touch guard**

- Normal Show Mode does not display navigation menus or editing controls.
- Device settings can be opened by a one-second long-press in the top-right corner.
- The show can be exited through a guarded action rather than an accidental single tap.

### 6.5 Controller controls

Only the device holding the active controller lease sees enabled show-control actions.

**Control bar**

- Previous section.
- Previous line.
- Next line (largest control).
- Next section.
- Next song.

**Keyboard shortcuts**

| Key | Action |
|---|---|
| Right arrow, Space or PageDown | Next line |
| Left arrow or PageUp | Previous line |
| Ctrl+Right | Next section |
| N | Next song |
| 1–9 | Send configured cue preset |

Foot pedals that send keyboard events should work without special integration.

**Controller assignment and handoff**

- Admin can assign control to any approved member and any one of that member's connected devices.
- Controller can hand control to another available approved member/device.
- Admin can take control immediately or assign a different controller.
- Every assignment increments the controller epoch.
- The server rejects position or cue messages from old controller epochs and devices that no longer hold the lease.
- If the controller disconnects, the existing live position remains active. Admin may assign another controller.
- When the old controller reconnects after a reassignment, it remains a viewer unless Admin assigns control again.

### 6.6 Network states and recovery

Every client is in one of the following states:

| State | Condition | User experience |
|---|---|---|
| Live-Following | Connected and following the shared position | Screen follows Controller. Green connection indicator. |
| Live-Detached | Connected, but singer has scrolled locally | Screen stays at the singer's position. A Jump to live control is visible. |
| Offline | Connection lost | Last lyrics remain visible. Manual scrolling works. Amber/red connection indicator and Offline label. |
| Catching up | Connection restored and latest state is loading | Client retrieves the current snapshot and moves to the live position when safe. |

**Catch-up rules**

- If the singer has touched or scrolled the screen in the last 2 seconds, the app does not move the text underneath them.
- The Jump to live control indicates that a newer live position is available.
- Once touch activity stops for 2 seconds, the device catches up unless the singer explicitly remains detached.
- A setting may control the automatic return-to-live delay; initial default is 10 seconds.
- On reconnect, clients request a complete StateSnapshot rather than trying to replay every missed position update.
- If the show ended while a device was offline, the client receives the Ended state and returns to the lobby.
- If a controller drops, the last accepted position remains authoritative. Its local screen can still be used manually, but its disconnected commands are not broadcast.
- If Admin reassigns control while the previous controller is offline, the previous controller's messages are rejected after it reconnects.

**Reconnect behavior**

- Retry immediately, then after 0.5 s, 1 s, 2 s and every 5 s thereafter.
- Send a heartbeat every 3 seconds.
- Mark a device Offline after 8 seconds without a heartbeat.

### 6.7 Cue strip

- Fixed strip at the bottom of Show Mode.
- Target height: approximately 12% of the screen, with a minimum height of 72 px.
- High contrast in both themes.
- Up to 48 characters, using a Devanagari-friendly font and an optional icon.
- Default cue presets:
  - हळू
  - जलद
  - पुन्हा
  - समाप्त करा
  - पुढचे गाणे
  - थांबा
- Controller can send a cue to all devices or select one device.
- Controller can clear the active cue.
- Cue flashes three times (300 ms on, 300 ms off), then remains steady.
- Default cue time-to-live is 6 seconds; a later cue replaces the previous cue.
- Cue strip does not capture touch focus and does not cover the lyric reading anchor.
- No sound or vibration in the MVP.
- A late-joining or reconnecting device receives the current cue only if it has not expired.
- Every cue is logged with sender, text, target devices and timestamp.

### 6.8 Keep-awake and notification preparation

**Keep-awake**

- In supported secure browser contexts, use the Screen Wake Lock API while Showtime is active.
- Re-request the wake lock when the app becomes visible again, because the browser may release it when the document is hidden.
- In the Capacitor mobile shell, use native keep-awake behavior where implemented and verified on the target OS.
- Plain HTTP pages served from a LAN IP are not secure contexts for the standard Screen Wake Lock API. Do not assume browser wake lock will work in Local mode over HTTP.
- If keep-awake cannot be confirmed, show a warning and mark the device as not fully ready on the Admin's ready board.
- The pre-show checklist remains mandatory even when a wake lock is active.

**No-notification preparation**

A web application cannot reliably turn on system Do Not Disturb or Focus on every platform. The MVP handles this through a checklist:

1. Turn on Do Not Disturb or Focus.
2. For Local mode, enable airplane mode only if Wi-Fi can remain on and the local network is still reachable. Otherwise leave airplane mode off and connect to the local Wi-Fi.
3. Set auto-lock/screen timeout appropriately.
4. Charge the device or confirm battery is above 50%.
5. Open the installed PWA or Capacitor app where available.
6. Lock orientation if required for the device stand.
7. Consider Android screen pinning or iOS Guided Access to prevent accidental exits.

The app itself sends no push notifications and suppresses its ordinary toasts during Showtime. Only essential connection state and the cue strip remain visible.

### 6.9 Marathi/Hindi rendering

- Self-host Noto Sans Devanagari as the primary font and Mukta as an alternate.
- Pre-cache both fonts before the show to avoid font loading changes on stage.
- Set the appropriate `lang` attribute (`mr` or `hi`) on lyric content where language is known.
- Use a minimum line height of 1.7.
- Do not apply letter spacing or justified alignment to lyric text.
- Normalize text to Unicode NFC on save.
- Preserve ZWJ and ZWNJ characters.
- Test at minimum the following strings: `क्ष`, `ज्ञ`, `श्र`, `द्ध`, `त्र`, `ड्ड`, `ऱ्ह`, `ऑ`, `ॐ`.
- Also test at least one real lyric line from five RitualBox songs.
- Use the device's Marathi/Hindi keyboard for input. Roman-to-Devanagari typing is outside the MVP.

### 6.10 Offline cache and prepared show

- Cache the app shell and fonts on supported PWA clients.
- Store the published show, songs, content version, member/session data and show pass locally using IndexedDB.
- Capacitor clients store the same prepared show using local application storage/IndexedDB.
- Each device confirms the exact content version it has prepared.
- The live show uses the published snapshot selected before the event.
- The app always renders lyrics from local data if the realtime connection is unavailable.
- A device that has not downloaded the show cannot be marked Ready for that show.
- The server remains the source of truth for live position and controller assignment whenever connected.

### 6.11 Ready board and presence

The Admin's ready board shows each participating device:

- Member name and device name.
- Connected / offline status.
- Selected session mode.
- Prepared show version.
- Show pass validity.
- Keep-awake status where detectable.
- Pre-show checklist acknowledgement.
- App/client version.
- Current role and controller assignment.

The Admin can identify a device that has not downloaded the current version or is not ready before starting Showtime.

---

## 7. Architecture

### 7.1 High-level architecture

**Cloud mode**

```text
Singer tablets / laptops / controller device
       React PWA or Capacitor WebView
                    |
             HTTPS + SignalR
                    |
       ASP.NET Core API + ShowHub
                    |
            SQL Server / storage
                    |
            Google sign-in
```

**Local mode**

```text
Singer tablets / Raj's laptop / keyboardist's laptop
       React PWA, browser or Capacitor WebView
                    |
        Local Wi-Fi / travel router / hotspot
                    |
      http://<host-laptop-ip>:5055
                    |
       Sangat Host on the host laptop
       Kestrel + same ShowHub logic
       Published show bundle + local state
```

In Local mode, the host laptop runs the server process. Every other device is a client. The host laptop may also open the client UI, but hosting alone does not grant Controller permission.

### 7.2 Technology stack

| Layer | Choice |
|---|---|
| Web client | React + Vite + JavaScript (JSX) |
| Styling | Tailwind CSS |
| Client state | Zustand |
| Editor | BlockNote; TipTap fallback |
| Realtime client | `@microsoft/signalr` |
| PWA/offline | `vite-plugin-pwa` / Workbox, Dexie (IndexedDB) |
| Drag and drop | `dnd-kit` |
| DOCX import (Should have) | `mammoth.js` |
| Mobile wrapper | Capacitor for Android and iOS, using the same web client |
| API and realtime | ASP.NET Core minimal APIs + SignalR, EF Core |
| Database | SQL Server |
| Authentication | Google Identity Services in browsers; native/system-browser Google sign-in for Capacitor; Sangat Live JWTs |
| Local host | Self-contained .NET application, Windows x64 first, embedding Kestrel and the shared ShowHub logic |
| Cloud hosting | Azure App Service with WebSockets enabled and no scale-to-zero behavior for live sessions |
| Cloud file storage | Azure Blob Storage for exported show bundles and retained revisions, if required |
| API logging | Serilog; Application Insights or equivalent for cloud diagnostics |
| Client error reporting | Sentry or equivalent, with lyric content excluded from diagnostic payloads by default |

**Mobile wrapper guidance**

- Capacitor is a thin native shell around the same React build.
- It may use native plugins for Google sign-in, keep-awake, status/navigation bar handling and other stage-specific device behavior.
- Google OAuth must open through a supported system-browser or native sign-in flow, never inside the embedded WebView.
- Local Host QR/address joining must support the browser/PWA route and an explicit open-in-installed-Sangat-Live-app route where the operating system supports it. The browser route remains available if the app is missing or cannot be opened.
- Do not create separate native screens for the lyrics editor or Show Mode in the MVP.
- The client must still work in a regular browser so laptops and unsupported devices can join without installing a native app.
- Validate local-network requests and WebSocket connections from both Android WebView and iOS WKWebView. Platform configuration may be required for local HTTP/network access.

### 7.3 Suggested monorepo layout

```text
apps/
  web/                  React + Vite web/PWA client
  mobile/               Capacitor Android/iOS shell
  host/                 Windows Sangat Host application

src/
  Sangat.Api/           ASP.NET Core HTTP API
  Sangat.Realtime/      SignalR hub and live-session logic
  Sangat.Domain/        Domain models and rules
  Sangat.Infrastructure/Database, storage and integrations

packages/
  protocol/             Shared event names and JSON protocol schemas
  ui/                   Shared React components, if useful

tests/
  Sangat.UnitTests/
  Sangat.IntegrationTests/
  Sangat.ClientTests/
```

The cloud API and Sangat Host must use the same domain and realtime-session logic. Local mode must not become a separate implementation with different controller or synchronization rules.

### 7.4 Data model

| Table/entity | Key fields |
|---|---|
| Users | id, googleSub, name, email, photoUrl |
| Groups | id, name, ownerId, joinCode, settings, createdAt |
| Memberships | groupId, userId, role (admin/editor/singer), status (pending/active/removed), joinedAt |
| Shows | id, groupId, title, status (draft/ready/live/ended), contentVersion, publishedAt, sessionMode, createdAt |
| Songs | id, showId, order, title, content (JSON blocks), version, updatedAt, updatedBy |
| SongVersions | id, songId, version, content, savedAt, savedBy |
| ShowSnapshots | id, showId, contentVersion, publishedContent, publishedAt, publishedBy |
| Devices | id, userId, deviceName, platform, appVersion, lastSeenAt |
| ShowDeviceReadiness | showId, deviceId, contentVersion, showPassStatus, checklistDone, keepAwakeStatus, readyAt |
| LiveSessions | showId, mode, hostInstanceId, status, startedAt, endedAt |
| ControllerAssignments | showId, userId, deviceId, epoch, assignedAt, assignedBy, revokedAt |
| CueLog | id, showId, senderId, text, targets, sentAt, expiresAt |

**Block model**

Blocks are stored as JSON in `Songs.content`. Each block has:

- `id`: stable ULID or equivalent.
- `type`: heading, section, line, marker or spacer.
- `text`: block text.
- `style`: size, bold, color and alignment.
- Inline formatting marks supported by the selected editor.

A published ShowSnapshot stores the exact song order and block content used by a live show. Live clients refer to stable song and block IDs, not pixel offsets.

### 7.5 Realtime protocol

SignalR hub name: `ShowHub`.

**Live state held by the server**

| Field | Meaning |
|---|---|
| status | idle, live or ended |
| showId | Active show |
| sessionMode | cloud or lan |
| songId, blockId | Current position; stable IDs, never pixel positions |
| seq | Increases with each accepted position change |
| controllerUserId | Member currently assigned as controller |
| controllerDeviceId | Device currently holding controller permission |
| controllerEpoch | Increases on assignment, handoff or Admin takeover |
| activeCue | Current cue and expiry time, if any |
| contentVersion | Published lyric snapshot in use |

**Client to server methods**

- `JoinShow`
- `RequestState`
- `StartShow`
- `EndShow`
- `SetPosition`
- `RequestSharedPosition`
- `SendCue`
- `ClearCue`
- `HandOffControl`
- `AssignController`
- `TakeControl`
- `Heartbeat`
- `SetDeviceReadiness`

**Server to client events**

- `StateSnapshot`
- `PositionChanged`
- `ShowStarted`
- `ShowEnded`
- `CueFlashed`
- `CueCleared`
- `ControllerChanged`
- `PresenceChanged`
- `DeviceReadinessChanged`

**Protocol rules**

1. Position is represented by stable song/block IDs. Each device maps that position to its own reading anchor.
2. Server is the source of truth for accepted live position and controller assignment.
3. Rapid position updates may be coalesced; clients need the latest position, not every intermediate tap.
4. `SetPosition` and cue requests require the current controller epoch and an authorized Controller or Admin. `RequestSharedPosition` is a separate method authorized for an approved show participant; it does not accept a client-supplied role or controller epoch.
5. Every accepted position change, regardless of source, is serialized by the server and receives a strictly increasing session sequence number. Repeated request IDs are idempotent; clients ignore messages with a sequence number at or below the last accepted sequence number.
6. The server validates the requester device/session, live-show state and target song/block against the published snapshot before accepting a shared-position request.
7. A shared-position request does not change the controller assignment or epoch and grants no controller-only actions. The position event identifies its source and requester so the Controller and Admin can see Singer attribution.
8. Every joining or reconnecting client receives a complete StateSnapshot.
9. Every hub method checks authorization and current show state on the server.
10. Position messages should remain compact (target under 200 bytes, excluding transport framing).
11. Show content version must match the published snapshot selected for the live session.

### 7.6 Sangat Host (Local mode)

- Sangat Host is a self-contained .NET application for Windows x64 in the first release.
- It embeds Kestrel, the same ShowHub/domain logic used by cloud mode, and the built web client so browser clients can open the local address.
- Admin loads a `.sangat` show bundle containing the published show snapshot, song assets/fonts if needed, member allowlist/show-pass verification data and the cloud public key used to verify signed passes.
- Admin chooses the network interface and starts the local session.
- Sangat Host displays a QR code, local IP address, session status and connected-device list.
- The host laptop can open the client UI at `http://localhost:5055` and may be assigned as the Controller device.
- Clients join over the same Wi-Fi network by scanning the QR code or entering the address.
- The Windows firewall must allow Sangat Host on the Private network. Do not enable broad Public-network access by default.
- Venue guest Wi-Fi may isolate connected devices. Use a dedicated travel router or phone hotspot if peer-to-peer access is blocked.
- Local mode requires no internet after the show bundle and passes have been prepared.
- Over plain HTTP on a LAN IP, browser secure-context APIs such as Screen Wake Lock and service workers may be unavailable. The client must show the actual readiness state instead of assuming these features work.
- Capacitor clients must be tested for local-network HTTP and WebSocket access on both mobile operating systems. The app may require platform-specific local-network/transport configuration.
- Each device must have a valid show pass prepared before the event. A pass is a cloud-signed token containing user, role, show and expiry, initially valid for 48 hours. Sangat Host verifies it offline using the public key in the bundle.
- Six-digit PIN approval for devices without a pass is a Should-have feature, not a requirement for the core pilot.
- Sangat Host persists live state to disk every 2 seconds.
- If the host process stops, clients retain the last displayed lyrics and can scroll manually. After the host restarts, clients reconnect and request the current state.
- Local-mode lyrics are read-only. Position, cues, presence and controller handoff work the same way as cloud mode.

### 7.7 Offline-safe authentication

- Google sign-in and show preparation happen before the event while the device has internet access.
- The device stores the prepared show and its signed show pass.
- Local Host validates the pass offline; it does not need a fresh Google sign-in.
- No fresh Google authentication is required during Showtime.
- A removed member or revoked pass must not be treated as valid on a newly prepared bundle. For a live local session, the Admin's active allowlist and the pass expiry govern access.

---

## 8. Non-functional requirements

### Performance

- First meaningful paint under 2 seconds on a mid-range Android tablet on a normal connection.
- Smooth scrolling, targeting 60 fps on supported devices.
- Position messages target under 200 bytes excluding transport framing.
- Meet the cloud and local synchronization latency targets in the success criteria under the defined test network.

### Reliability

- Lyrics are stored locally on every prepared device; a connection loss must never blank the lyrics screen.
- The live session uses one authoritative published content version.
- A client can keep operating as a local reader while disconnected.
- Host laptop should remain connected to power, with sleep/hibernation disabled for the duration of the show.
- A backup laptop and a tested show bundle are recommended for important performances; automatic host failover is not part of the MVP.

### Compatibility

- iOS/iPadOS Safari 16.4+ for the browser/PWA client, subject to testing on the actual target devices.
- Latest stable Chrome and Edge on Android and Windows.
- Current Safari and Chrome on macOS.
- Capacitor builds are tested on the supported Android and iOS versions selected for the pilot.
- Local Host runs on Windows x64 first; clients may use any supported browser or mobile wrapper.

### Security

- HTTPS for cloud traffic.
- Server-side role and controller-lease checks on every hub method.
- Validate and sanitize imported and edited content.
- Rate-limit authentication, join requests and sensitive actions.
- Restrict cloud CORS to approved origins.
- Store secrets in environment/configuration providers, never in the client bundle.
- Local show passes are signed and time-limited.
- Keep lyrics private to approved group members and prepared show participants.
- Do not include lyric text or authentication tokens in routine error telemetry.

### Accessibility and stage usability

- Default Show Mode text at least 28 px on target tablets.
- AA-level contrast or better for lyric text, current-line highlighting and cue strip.
- Minimum 48 px tap targets for primary stage controls.
- Controller actions must be usable without precise touch input; keyboard shortcuts are supported.
- Important live states must be distinguishable without color alone (label/icon plus color).

### Privacy

- Store only required account details: Google subject ID, name, email and optional photo URL.
- Provide an account deletion path.
- Retain cue logs only as long as needed for show troubleshooting or agreed product history.
- Do not collect microphone, camera or location data in the MVP.

---

## 9. Test plan

| ID | Scenario | Pass criteria |
|---|---|---|
| T1 | Six to eight devices follow one controller through a 20-song show | Cloud/local latency targets are met in their respective test modes |
| T2 | Singer device disconnects for 60 seconds, scrolls manually and reconnects | No blank screen; no jump while actively touching; catches up within 2 seconds after interaction stops |
| T3 | Controller disconnects for 30 seconds and returns without reassignment | Other devices retain the last accepted position; reconnect receives current state; no backward jump |
| T4 | Admin assigns a new controller while the old controller is offline | Old controller's stale updates are rejected; new controller can control; old controller returns as viewer |
| T5 | Admin assigns control to a Singer/member | Assignment succeeds; only the selected device can issue controller commands |
| T6 | Same member has two devices connected | Admin can select one device; second device cannot send controller commands |
| T7 | Device joins during a live song | It receives the current song, position, published content version and active unexpired cue |
| T8 | Admin or Editor attempts to edit a live show | Editing is unavailable; live snapshot remains unchanged |
| T9 | Cue sent to all devices and then to one selected device | Correct targets receive cue within 300 ms under test conditions; clear/expiry works |
| T10 | Local mode on a travel router without internet | All clients join by QR/address; T1–T7 behavior works without internet |
| T11 | Host laptop restarts after saving state | Clients retain lyrics while host is unavailable and reconnect to the restored state |
| T12 | 90-minute Showtime soak test | No app crash; no unintended sleep on devices reporting keep-awake success; memory remains stable |
| T13 | Devanagari test strings on four device classes | Matras, conjuncts and half-letters render correctly in browser and WebView clients |
| T14 | Local Host Windows Firewall and guest Wi-Fi isolation | Setup guide identifies blocked peer-to-peer networking; dedicated router path works |
| T15 | Android and iOS Capacitor clients connect to Local Host | Local HTTP and WebSocket access work with documented platform configuration |
| T16 | Browser/PWA and WebView full-screen/keep-awake checks | Each client reports actual capability; unsupported behavior is warned about before the show |
| T17 | Removed member attempts to rejoin a live show | Access is rejected and an existing cloud connection is disconnected promptly |
| T18 | Singer attempts controller-only hub methods | Start/end Showtime, controller `SetPosition`, cue and handoff actions are rejected server-side |
| T19 | Singer requests a shared position during Showtime | Valid request moves Live-Following devices with a strictly higher sequence; invalid membership/session/target is rejected; controller assignment and epoch remain unchanged; no controller-only permissions are granted |
| T20 | Two Singers request different shared positions nearly simultaneously | Server serializes requests with strictly increasing sequence numbers; all following clients converge on the last accepted position; retries do not duplicate a request |
| T21 | Device joins Local Host with and without the mobile app installed | QR/address offers the installed Sangat Live app when available and preserves browser/PWA joining; both routes join the same selected Local session |

Use browser/network throttling and manual Wi-Fi toggling to simulate weak networks and temporary disconnections. Run local tests with a dedicated router, not only the venue's guest Wi-Fi.

---

## 10. Development milestones

The original planning estimate is approximately 10 weeks. Actual timing depends on the number of target devices and the time available for on-site testing.

| Phase | Weeks | Deliverable and exit criteria |
|---|---:|---|
| 0. Technical spike | 1 | SignalR position-sync demo; Devanagari rendering and IME test; BlockNote typing test; browser/PWA and Capacitor WebView proof; Local Host connection and wake-lock feasibility test. Exit: core risks tested on real devices. |
| 1. Access and groups | 2–3 | Google login, group creation, join code, approval flow and membership roles. |
| 2. Show preparation | 3–5 | Show/song management, block editor, autosave, publish/finalize snapshot, scroll dashes and offline cache. |
| 3. Showtime and control | 5–7 | Show Mode, controller assignment/handoff, position sync, cue strip, connection states, ready board and pre-show checklist. |
| 4. Local Host and mobile shell | 7–9 | Windows Sangat Host, bundle import, offline show passes, QR join, Capacitor wrapper and local-network testing. |
| 5. Hardening and pilot | 9–10 | Full test plan, 90-minute soak test, venue network rehearsal and RitualBox pilot fixes. |

### Phase 0 is a release gate

Do not build the full editor before proving the following on actual target devices:

1. SignalR position updates are responsive and stable.
2. Marathi/Hindi typing and Devanagari rendering work in the chosen editor.
3. The same React view works in browser/PWA and the selected Capacitor WebViews.
4. Android/iOS WebViews and laptop browsers can connect to the Windows Local Host over the intended network.
5. Full-screen and keep-awake limitations are understood and accurately reported by each client.

If a platform fails a capability test, preserve the browser/PWA fallback and document the limitation rather than blocking the entire application.

---

## 11. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Venue Wi-Fi isolates devices from one another | Use a dedicated travel router or phone hotspot; run a client-to-host test at soundcheck |
| Internet is unreliable during the show | Choose Local mode before Showtime and run the server on the host laptop |
| Cloud connection drops during a Cloud-mode show | Keep cached lyrics visible and allow manual scrolling; reconnect to Cloud mode when possible; do not attempt automatic LAN switching |
| Host laptop sleeps, loses power or crashes | Keep it on power, disable sleep, save state periodically and keep a backup laptop/show bundle ready |
| Controller device becomes unavailable | Admin can assign control to any other approved member/device |
| Old controller sends delayed updates after handoff | Enforce controller epochs and device-level leases on the server |
| iOS/Android WebView differs from browser behavior | Test real Capacitor builds; keep web/PWA client as fallback; use native plugins only where needed |
| Local HTTP does not support browser wake lock or service workers | Pre-cache the show, use a native keep-awake implementation where available and require manual screen-timeout preparation otherwise |
| Do Not Disturb cannot be enabled by the web app | Mandatory pre-show checklist; do not promise automatic DND control |
| Editor has Devanagari/IME problems | Phase 0 proof; use TipTap custom blocks as fallback |
| Scope expands across platforms | Keep one web client; use Capacitor as a thin shell; Windows host first |

---

## 12. After the MVP

Possible future additions, subject to feedback from the RitualBox pilot:

- Singer-specific line colors or views.
- Timed auto-scroll and tap-to-time rehearsal.
- Metronome, tanpura, taal visualizer and other music tools.
- Roman transliteration and Roman-to-Devanagari typing.
- PDF export and post-show reports.
- Automatic local host discovery.
- HTTPS on the local network for stronger browser API support.
- Mac/Linux Sangat Host builds.
- More native Capacitor integrations for screen control and device management.
- Marathi/Hindi app interface.
- Automatic backup-host recovery.

---

## 13. Final operating rules

1. Lyrics are finalized and published before the event.
2. Every device prepares the same published show version before it is marked Ready.
3. Admin chooses Cloud or Local mode after checking the venue network.
4. Every device in a live session joins the same selected mode.
5. In Local mode, one laptop runs Sangat Host and every other participating device joins as a client.
6. The host laptop and controller device are separate concepts; one physical laptop may perform both roles.
7. Admin can assign control to any approved group member and choose the member's connected device.
8. Exactly one device holds controller permission at a time.
9. Admin can take control or reassign the controller at any time.
10. During Showtime, every participant uses Show Mode; lyrics cannot be edited.
11. A Singer can explicitly request a shared lyric-position move during Show Mode; this never grants Controller permissions or changes the controller assignment.
12. A Local Host client can join with the browser/PWA or choose its installed Sangat Live app where available; client-app choice never switches the session between Local and Cloud mode.
13. A disconnected device keeps showing its cached lyrics and can be scrolled manually. A shared-position request made while disconnected is not queued.
12. A live session does not switch between Cloud and Local mode automatically.

---

## 14. Immediate implementation steps

1. Create the React + Vite web client and a minimal ASP.NET Core + SignalR backend.
2. Run the Phase 0 technical spike on the actual singers' tablets and the laptops intended for the show.
3. Prove one controller can move a lyric block and synchronize all connected devices.
4. Verify the same client can connect through browser/PWA and Capacitor WebView.
5. Prove the Windows host laptop can serve a local session to all intended clients over a dedicated Wi-Fi network without internet access.
6. After the spike passes, implement group access, show preparation, publishing and the full Showtime flow.

---

## Technical references

- Capacitor documentation: https://capacitorjs.com/docs
- Apple WKWebView documentation: https://developer.apple.com/documentation/webkit/wkwebview
- Screen Wake Lock API: https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API
- Google OAuth best practices: https://developers.google.com/identity/protocols/oauth2/resources/best-practices
- Sign in with Google supported browsers/platforms: https://developers.google.com/identity/siwg/supported-browsers

These references support the web-first/WebView, browser wake-lock and platform-appropriate sign-in implementation approach. Platform behavior must still be verified on the actual devices selected for the pilot.
