# Sangat Live Protocol Specification (v1.0)

This document defines the shared REST API, Block JSON model, `.sangat` bundle format, and SignalR `ShowHub` contract between the .NET 10 backend (`Sangat.Api`), Windows Local Host (`Sangat.Host`), React web/PWA client (`apps/web`), and Capacitor mobile wrapper (`apps/mobile`).

---

## 1. Base URLs & Transports

- **Cloud API Base:** `/api` (Vite dev proxy -> `http://localhost:5000/api`)
- **SignalR Hub:** `/hubs/show`
- **Local Host Default:** `http://<host-lan-ip>:5055` (serves static web client + `/api/*` + `/hubs/show`)
- **Authentication Header:** `Authorization: Bearer <accessToken>`
- **SignalR Auth:**
  - Cloud mode: `?access_token=<accessToken>` (standard SignalR JWT query param / Bearer header)
  - Local mode (offline): `?show_pass=<showPassToken>` or passed in `JoinShowRequest.showPass`

---

## 2. Unicode & Content Rules

- All song titles, block `text`, block `html`, and cue `text` are normalized to **Unicode NFC** on save.
- **ZWJ (`U+200D`)** and **ZWNJ (`U+200C`)** are explicitly preserved.
- Editing, reordering, restoring versions, or deleting songs/shows is **rejected with HTTP `409 Conflict`** while `show.status === "live"`.

---

## 3. Block JSON Schema

Stored as a JSON array in `Songs.content` and inside `ShowSnapshot.publishedContent`.

```json
{
  "id": "01JABCDEF1234567890",
  "type": "heading | section | line | marker | spacer",
  "level": 1,
  "text": "मुखडा",
  "html": "<p>मुखडा</p>",
  "style": {
    "size": "S | M | L | XL | XXL",
    "bold": false,
    "color": "default | amber | sky | emerald | rose | violet | slate | gold",
    "align": "left | center"
  },
  "cue": {
    "enabled": false,
    "text": "हळू",
    "leadBlocks": 1,
    "ttlSeconds": 6
  }
}
```

- `level`: `1 | 2 | 3` (used when `type === "heading"`, optional/null otherwise).
- `html`: optional sanitized inline HTML (for inline bold/color marks).
- `style`: defaults to `{ "size": "L", "bold": false, "color": "default", "align": "left" }`.
- `cue`: optional Auto Cue Sequence configuration (`enabled`, NFC-normalized `text` max 48 chars, `leadBlocks` 0..5, `ttlSeconds` 1..30 default 6). When live position enters `[j - leadBlocks, j]`, the server automatically broadcasts `CueFlashed` with `senderName: "Auto Cue"`.

---

## 4. REST Endpoints

### 4.1 Auth & Users (`/api/auth`)

| Method | Path | Auth | Request Body | Response |
|---|---|---|---|---|
| POST | `/api/auth/google` | Anonymous | `{ idToken, deviceName?, platform?, appVersion? }` | `AuthResponse` |
| POST | `/api/auth/name-login` | Anonymous (`AllowNameLogin` default true) | `{ name, deviceId?, deviceName?, platform?, appVersion? }` | `AuthResponse` |
| POST | `/api/auth/dev-admin` | Anonymous (Dev or empty Google ClientId) | `{ password, deviceId?, deviceName?, platform?, appVersion? }` | `AuthResponse` (password-protected `dev-raj-admin`) |
| POST | `/api/auth/dev-login` | Anonymous (Dev or empty Google ClientId) | `{ email?, name, googleSub?, deviceName?, platform?, appVersion? }` | `AuthResponse` |
| POST | `/api/auth/refresh` | Anonymous | `{ refreshToken, deviceId? }` | `AuthResponse` |
| POST | `/api/auth/logout` | Auth | `{ refreshToken? }` | `204 No Content` |
| GET | `/api/auth/me` | Auth | — | `UserDto` |
| DELETE | `/api/auth/me` | Auth | — | `204 No Content` |

`AuthResponse`:
```json
{
  "accessToken": "eyJ...",
  "refreshToken": "rt_...",
  "expiresAt": "2026-12-07T16:00:00Z",
  "deviceId": "dev-uuid",
  "user": {
    "id": "usr-uuid",
    "googleSub": "sub-123",
    "name": "Raj",
    "email": "raj@example.com",
    "photoUrl": null
  }
}
```
- Access JWT lifetime: **1 hour**.
- Refresh token lifetime: **30 days** (rotated on every `/api/auth/refresh` call).

### 4.2 Groups & Memberships (`/api/groups`)

- Join code alphabet: `abcdefghjkmnpqrstuvwxyz23456789` (10 characters, excludes `0`, `O`, `1`, `I`, `L`).
- Display format: `xxx-xxxx-xxx` (e.g., `abc-defg-hij`). Input accepts with or without hyphens, case-insensitive.
- `POST /api/groups/join` is rate-limited to **5 requests/minute per user and per IP**.

| Method | Path | Auth / Role | Request Body | Response |
|---|---|---|---|---|
| POST | `/api/groups` | Auth | `{ name, settings? }` | `GroupDto` |
| GET | `/api/groups` | Auth | — | `GroupDto[]` |
| GET | `/api/groups/{groupId}` | Active member | — | `GroupDetailDto` |
| POST | `/api/groups/join` | Auth (5/min) | `{ joinCode }` | `{ groupId, groupName, status: "pending" }` |
| POST | `/api/groups/{groupId}/members/{userId}/approve` | Admin | `{ role: "admin" \| "editor" \| "singer" }` | `MembershipDto` |
| PATCH | `/api/groups/{groupId}/members/{userId}/role` | Admin | `{ role: "admin" \| "editor" \| "singer" }` | `MembershipDto` |
| POST | `/api/groups/{groupId}/rotate-code` | Admin | — | `{ joinCode, formattedJoinCode }` |
| DELETE | `/api/groups/{groupId}/members/{userId}` | Admin | — | `204 No Content` (revokes passes & disconnects SignalR) |

### 4.3 Shows, Songs, Snapshots & Readiness

| Method | Path | Auth / Role | Request Body | Response |
|---|---|---|---|---|
| GET | `/api/groups/{groupId}/shows` | Active member | — | `ShowDto[]` |
| POST | `/api/groups/{groupId}/shows` | Admin / Editor | `{ title, sessionMode?: "cloud" \| "lan" }` | `ShowDto` |
| GET | `/api/shows/{showId}` | Active member | — | `ShowDetailDto` |
| PATCH | `/api/shows/{showId}` | Admin / Editor (not live) | `{ title?, sessionMode? }` | `ShowDto` |
| DELETE | `/api/shows/{showId}` | Admin / Editor (not live) | — | `204 No Content` |
| POST | `/api/shows/{showId}/songs` | Admin / Editor (not live) | `{ title, content?: Block[] }` | `SongDto` |
| PUT | `/api/shows/{showId}/songs/reorder` | Admin / Editor (not live) | `{ songIds: string[] }` | `SongDto[]` |
| PATCH | `/api/songs/{songId}` | Admin / Editor (not live) | `{ title?, content?: Block[] }` | `SongDto` |
| DELETE | `/api/songs/{songId}` | Admin / Editor (not live) | — | `204 No Content` |
| GET | `/api/songs/{songId}/versions` | Active member | — | `SongVersionDto[]` |
| POST | `/api/songs/{songId}/versions/{versionId}/restore` | Admin / Editor (not live) | — | `SongDto` |
| POST | `/api/shows/{showId}/publish` | Admin / Editor (not live) | — | `PublishShowResponse` |
| GET | `/api/shows/{showId}/snapshot` | Active member | query `?deviceId=...` | `{ snapshot: ShowSnapshotPayload, showPass: ShowPassDto }` |
| GET | `/api/shows/{showId}/bundle` | Admin / Editor | — | `SangatBundle` (`.sangat` JSON) |
| POST | `/api/shows/{showId}/readiness` | Active member | `ReadinessRequest` | `ShowDeviceReadinessDto` |
| GET | `/api/shows/{showId}/readiness` | Active member | — | `ShowDeviceReadinessDto[]` |
| GET | `/api/shows/{showId}/cues` | Active member | — | `CueLogDto[]` |
| GET | `/api/health` | Anonymous | — | `{ status, mode, time }` |
| GET | `/api/local/session` | Anonymous (Local Host) | — | `{ showId, title, contentVersion, status, sessionMode, bundleLoaded }` |

`ShowPassDto`:
```json
{
  "token": "eyJ...",
  "expiresAt": "2026-12-09T15:00:00Z",
  "showId": "show-uuid",
  "userId": "usr-uuid",
  "deviceId": "dev-uuid",
  "role": "singer",
  "contentVersion": 3
}
```
Signed with **ECDSA P-256 (`ES256`)**; valid for **48 hours**.

---

## 5. SignalR `ShowHub` (`/hubs/show`)

### 5.1 Client-to-Server Methods (13)

1. `JoinShow({ showId, deviceId, deviceName?, platform?, appVersion?, showPass? })`
2. `RequestState(showId)`
3. `StartShow({ showId, requestId? })` — Admin or active Controller
4. `EndShow({ showId, requestId? })` — Admin or active Controller
5. `SetPosition({ showId, songId, blockId, controllerEpoch?, requestId?, blockProgress?, scrollProgress? })` — Any active approved group member (`admin`, `editor`, `singer`); smooth scroll coordinates (`0..1`) + `senderDeviceId` broadcast
6. `RequestSharedPosition({ showId, songId, blockId, requestId?, blockProgress?, scrollProgress? })` — Any active approved group member (`admin`, `editor`, `singer`)
7. `SendCue({ showId, text, icon?, targetDeviceIds?, ttlSeconds?, controllerEpoch?, requestId? })` — Any active approved group member; max 48 chars; default `ttlSeconds = 6`
8. `ClearCue({ showId, controllerEpoch?, requestId? })` — Any active approved group member
9. `HandOffControl({ showId, targetUserId, targetDeviceId, controllerEpoch })` — Active Controller or Admin
10. `AssignController({ showId, targetUserId, targetDeviceId })` — Admin only
11. `TakeControl({ showId, deviceId? })` — Admin only
12. `Heartbeat({ showId, deviceId })` — Any joined participant; 8s timeout marks device offline
13. `SetDeviceReadiness({ showId, deviceId, deviceName, platform, appVersion, contentVersion, showPassStatus, checklistDone, keepAwakeStatus })` — Any joined participant

### 5.2 Server-to-Client Events (9 + `AccessRevoked`)

1. `StateSnapshot(LiveShowStateDto)`
   ```json
   {
     "showId": "...",
     "status": "idle | live | ended",
     "sessionMode": "cloud | lan",
     "contentVersion": 3,
     "songId": "...",
     "blockId": "...",
     "blockProgress": 0.0,
     "scrollProgress": 0.0,
     "senderDeviceId": "...",
     "seq": 12,
     "controllerUserId": "...",
     "controllerUserName": "...",
     "controllerDeviceId": "...",
     "controllerEpoch": 2,
     "activeCue": {
       "id": "...",
       "text": "हळू",
       "icon": null,
       "senderId": "...",
       "senderName": "...",
       "targetDeviceIds": [],
       "sentAt": "...",
       "expiresAt": "..."
     },
     "presence": [
       {
         "userId": "...",
         "userName": "...",
         "role": "singer",
         "deviceId": "...",
         "deviceName": "iPad Air",
         "platform": "web",
         "isOnline": true,
         "lastHeartbeatAt": "..."
       }
     ],
     "readiness": []
   }
   ```
2. `PositionChanged({ showId, songId, blockId, seq, source, requestedByUserId, requestedByName, controllerEpoch, requestId, updatedAt, blockProgress, scrollProgress, senderDeviceId })`
   - `source`: `"controller" | "shared_request" | "show_start"`
3. `ShowStarted({ showId, songId, blockId, seq, contentVersion, controllerUserId, controllerDeviceId, controllerEpoch, startedAt })`
4. `ShowEnded({ showId, endedAt })`
5. `CueFlashed({ id, showId, text, icon, senderId, senderName, targetDeviceIds, sentAt, expiresAt })`
6. `CueCleared({ showId, clearedAt })`
7. `ControllerChanged({ showId, controllerUserId, controllerUserName, controllerDeviceId, controllerEpoch, assignedByUserId })`
8. `PresenceChanged({ showId, presence: DevicePresenceDto[] })`
9. `DeviceReadinessChanged({ showId, readiness: ShowDeviceReadinessDto })`
10. `AccessRevoked({ groupId, showId?, reason })`
