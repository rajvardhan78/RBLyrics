# Sangat Host (`apps/host`)

Windows x64 self-contained .NET 10 local-network server for **Sangat Live Local Mode**.  
It embeds Kestrel, serves the built React PWA (`apps/web/dist`), and reuses the exact same `Sangat.Domain`, `Sangat.Infrastructure`, and `Sangat.Realtime` (`ShowHub`) synchronization and permission logic as Cloud mode.

---

## Running Locally (Development)

1. Build the React web client so `apps/web/dist` exists:
   ```powershell
   cd apps/web
   npm install
   npm run build
   ```
2. Export a `.sangat` show bundle from Cloud mode (Show Lobby -> Export `.sangat` bundle).
3. Run Sangat Host:
   ```powershell
   dotnet run --project apps/host -- --bundle path/to/show.sangat --port 5055
   ```

### CLI Options

| Flag | Default | Description |
|---|---|---|
| `--bundle`, `-b` | Auto-discover `*.sangat` or prompt | Path to the exported `.sangat` show bundle |
| `--port`, `-p` | `5055` | Listening HTTP/WebSocket port |
| `--ip` | Interactive selection / first LAN IPv4 | LAN IP address advertised in the QR code and `/api/local/session` |
| `--web-root` | Auto-detect `wwwroot` or `apps/web/dist` | Directory containing built `index.html` and static assets |
| `--state-file` | `.sangat-host-state-<showId>.json` next to bundle | Path for 2-second persisted live session state |
| `--no-prompt` | `false` | Skip interactive console prompts (useful for scripts/CI) |

---

## Building Self-Contained Windows x64 Binary

```powershell
dotnet publish apps/host/Sangat.Host.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -o dist/sangat-host-win-x64
```

Copy `apps/web/dist/*` into `dist/sangat-host-win-x64/wwwroot/` (or pass `--web-root`), then launch `Sangat.Host.exe --bundle myshow.sangat`.

---

## Startup & Join Flow

1. Sangat Host detects active IPv4 LAN interfaces and lets the operator pick the Wi-Fi / travel-router interface.
2. It prints an **ASCII QR code** and URLs:
   - Browser / PWA URL: `http://<lan-ip>:5055`
   - Capacitor Mobile Deep Link: `sangatlive://join?host=http%3A%2F%2F<lan-ip>%3A5055&showId=<showId>`
   - Host Operator Dashboard: `http://localhost:5055/host` (SVG QR code, bundle uploader, connected devices)
3. Devices verify their offline **48-hour ES256 ShowPass** against `bundle.verificationKey.publicKeyPem` and `bundle.allowlist`. Removed members are rejected with `AccessRevoked` / `403 Forbidden`.
4. Live session state (`songId`, `blockId`, `seq`, `controllerUserId`, `controllerDeviceId`, `controllerEpoch`, `status`, `readiness`, `cueLogs`) is persisted atomically to disk every **2 seconds** and automatically restored if the host laptop restarts.

---

## Venue Wi-Fi & Windows Firewall Notes

- Allow `Sangat.Host.exe` on **Private** networks in Windows Defender Firewall (do not open Public networks by default).
- Venue guest Wi-Fi often enables **AP/client isolation**, blocking tablet-to-laptop connections on port `5055`. Use a dedicated travel router or phone hotspot if peer-to-peer LAN traffic is blocked.
- Plain HTTP (`http://<lan-ip>:5055`) is not a secure browser context for Screen Wake Lock or Service Workers. Prepare devices (caching `ShowSnapshot` + `ShowPass` in IndexedDB and completing the pre-show checklist) before going offline, or use the Capacitor mobile app (`apps/mobile`) for native Keep-Awake over LAN HTTP.
