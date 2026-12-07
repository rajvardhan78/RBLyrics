namespace Sangat.Host;

public static class HostDashboardHtml
{
    public static string Render(string hostUrl, string lanIp, int port)
    {
        return $$"""
<!doctype html>
<html lang="en" class="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Sangat Host — Local Mode</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: #09090b; color: #f4f4f5; }
    .wrap { max-width: 920px; margin: 0 auto; padding: 24px 16px 48px; }
    .card { background: #18181b; border: 1px solid #27272a; border-radius: 16px; padding: 20px; margin-bottom: 16px; }
    .row { display: flex; flex-wrap: wrap; gap: 20px; align-items: center; }
    .qr { background: #09090b; border: 1px solid #27272a; border-radius: 12px; padding: 12px; width: 220px; height: 220px; display: flex; align-items: center; justify-content: center; }
    .qr img { width: 100%; height: 100%; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; background: #14532d; color: #86efac; }
    .badge.warn { background: #451a03; color: #fcd34d; }
    .btn { display: inline-block; padding: 10px 16px; border-radius: 10px; background: #f59e0b; color: #09090b; font-weight: 700; text-decoration: none; border: 0; cursor: pointer; font-size: 14px; }
    .btn.secondary { background: #27272a; color: #f4f4f5; }
    code { background: #09090b; border: 1px solid #27272a; padding: 2px 6px; border-radius: 6px; font-size: 13px; word-break: break-all; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; margin-top: 8px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #27272a; }
    th { color: #a1a1aa; font-weight: 600; }
    .muted { color: #a1a1aa; font-size: 14px; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="row" style="justify-content: space-between; margin-bottom: 16px;">
      <div>
        <h1 style="margin:0 0 4px;">Sangat Host <span style="color:#f59e0b;">Local Mode</span></h1>
        <div class="muted">Offline LAN Server &bull; Port {{port}} &bull; Host IP <code>{{lanIp}}</code></div>
      </div>
      <div style="display:flex; gap:10px; flex-wrap:wrap;">
        <a class="btn" href="/">Open Client UI</a>
        <a id="deepLinkBtn" class="btn secondary" href="sangatlive://join?host={{Uri.EscapeDataString(hostUrl)}}">Open in Mobile App</a>
      </div>
    </div>

    <div class="card">
      <div class="row">
        <div class="qr">
          <img src="/api/local/qr.svg" alt="Join QR Code" />
        </div>
        <div style="flex:1; min-width:260px;">
          <div style="margin-bottom:10px;">
            <span id="bundleBadge" class="badge warn">Checking bundle...</span>
          </div>
          <h2 id="showTitle" style="margin:0 0 6px;">No .sangat bundle loaded</h2>
          <div class="muted" id="showMeta">Load a .sangat bundle below or start with <code>--bundle path/to/show.sangat</code>.</div>
          <p style="margin:14px 0 6px;"><strong>Browser / PWA Join URL:</strong><br/><code>{{hostUrl}}</code></p>
          <p style="margin:8px 0 0;"><strong>Capacitor Mobile App Deep Link:</strong><br/><code id="deepLinkCode">sangatlive://join?host={{Uri.EscapeDataString(hostUrl)}}</code></p>
        </div>
      </div>
    </div>

    <div class="card">
      <h3 style="margin:0 0 8px;">Load or Replace <code>.sangat</code> Show Bundle</h3>
      <p class="muted" style="margin:0 0 12px;">Export the <code>.sangat</code> bundle from Cloud Show Lobby before leaving internet access, then upload it here.</p>
      <div class="row">
        <input id="bundleFile" type="file" accept=".sangat,.json" style="color:#d4d4d8;" />
        <button id="uploadBtn" class="btn" type="button">Load Bundle</button>
        <span id="uploadStatus" class="muted"></span>
      </div>
    </div>

    <div class="card">
      <h3 style="margin:0 0 8px;">Connected Devices (<span id="deviceCount">0</span>)</h3>
      <table>
        <thead>
          <tr><th>Member</th><th>Device</th><th>Role</th><th>Platform</th><th>Status</th></tr>
        </thead>
        <tbody id="deviceRows">
          <tr><td colspan="5" class="muted">No devices connected yet.</td></tr>
        </tbody>
      </table>
    </div>
  </div>

  <script>
    async function refreshSession() {
      try {
        const res = await fetch('/api/local/session');
        const data = await res.json();
        const badge = document.getElementById('bundleBadge');
        const title = document.getElementById('showTitle');
        const meta = document.getElementById('showMeta');
        const deepCode = document.getElementById('deepLinkCode');
        const deepBtn = document.getElementById('deepLinkBtn');

        if (data.bundleLoaded) {
          badge.className = 'badge';
          badge.textContent = 'Bundle Loaded • ' + (data.status || 'idle').toUpperCase();
          title.textContent = data.title || 'Loaded Show';
          meta.textContent = `Show ${data.showId} • Version v${data.contentVersion} • Seq ${data.seq} • Epoch ${data.controllerEpoch}` +
            (data.controllerUserName ? ` • Controller: ${data.controllerUserName}` : '');
        } else {
          badge.className = 'badge warn';
          badge.textContent = 'Waiting for Bundle';
          title.textContent = 'No .sangat bundle loaded';
          meta.textContent = 'Upload a .sangat bundle file exported from Cloud mode.';
        }

        if (data.deepLink) {
          deepCode.textContent = data.deepLink;
          deepBtn.href = data.deepLink;
        }

        const devices = data.connectedDevices || [];
        document.getElementById('deviceCount').textContent = String(devices.length);
        const tbody = document.getElementById('deviceRows');
        if (devices.length === 0) {
          tbody.innerHTML = '<tr><td colspan="5" class="muted">No devices connected yet.</td></tr>';
        } else {
          tbody.innerHTML = devices.map(d =>
            `<tr><td>${escapeHtml(d.userName)}</td><td>${escapeHtml(d.deviceName)}</td><td>${escapeHtml(d.role)}</td><td>${escapeHtml(d.platform)}</td><td>${d.isOnline ? 'Online' : 'Offline'}</td></tr>`
          ).join('');
        }
      } catch (e) {
        console.error(e);
      }
    }

    function escapeHtml(s) {
      return String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
    }

    document.getElementById('uploadBtn').addEventListener('click', async () => {
      const input = document.getElementById('bundleFile');
      const status = document.getElementById('uploadStatus');
      const file = input.files?.[0];
      if (!file) { status.textContent = 'Select a .sangat file first.'; return; }
      status.textContent = 'Loading...';
      try {
        const text = await file.text();
        const res = await fetch('/api/local/bundle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: text
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || 'Failed to load bundle');
        status.textContent = `Loaded "${body.title}" (v${body.contentVersion})`;
        refreshSession();
      } catch (err) {
        status.textContent = 'Error: ' + err.message;
      }
    });

    refreshSession();
    setInterval(refreshSession, 2000);
  </script>
</body>
</html>
""";
    }
}
