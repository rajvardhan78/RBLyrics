import Dexie from 'dexie';

export const db = new Dexie('SangatLiveDB');

db.version(1).stores({
  // Prepared show snapshots: key is showId
  snapshots: 'showId, contentVersion, preparedAt',
  // Signed show passes: key is showId
  showPasses: 'showId, expiresAt',
  // Pre-show checklist state per showId
  checklists: 'showId, updatedAt',
  // Cached groups & shows metadata for offline viewing
  showsMeta: 'id, groupId, updatedAt',
  // Device identity & local settings
  kv: 'key',
});

export async function savePreparedShow(showId, snapshotPayload, showPass) {
  const now = new Date().toISOString();
  await db.transaction('rw', db.snapshots, db.showPasses, async () => {
    await db.snapshots.put({
      showId,
      contentVersion: snapshotPayload.contentVersion,
      title: snapshotPayload.title,
      groupId: snapshotPayload.groupId,
      sessionMode: snapshotPayload.sessionMode || 'cloud',
      songs: snapshotPayload.songs || [],
      publishedAt: snapshotPayload.publishedAt,
      preparedAt: now,
      raw: snapshotPayload,
    });
    if (showPass) {
      await db.showPasses.put({
        showId,
        token: typeof showPass === 'string' ? showPass : showPass.token,
        expiresAt: typeof showPass === 'string' ? null : showPass.expiresAt,
        issuedAt: now,
        raw: showPass,
      });
    }
  });
}

export async function getPreparedShow(showId) {
  const [snapshot, pass] = await Promise.all([
    db.snapshots.get(showId),
    db.showPasses.get(showId),
  ]);
  return { snapshot: snapshot || null, showPass: pass || null };
}

export async function listPreparedShows() {
  return db.snapshots.toArray();
}

export async function saveChecklist(showId, items) {
  await db.checklists.put({
    showId,
    items,
    updatedAt: new Date().toISOString(),
  });
}

export async function getChecklist(showId) {
  const row = await db.checklists.get(showId);
  return row ? row.items : null;
}

export async function getOrCreateDeviceId() {
  const existing = await db.kv.get('deviceId');
  if (existing?.value) return existing.value;
  const generated =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  await db.kv.put({ key: 'deviceId', value: generated });
  return generated;
}

export async function getKv(key, fallback = null) {
  const row = await db.kv.get(key);
  return row ? row.value : fallback;
}

export async function setKv(key, value) {
  await db.kv.put({ key, value });
}
