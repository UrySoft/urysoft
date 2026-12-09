const windowMs = 48 * 60 * 60 * 1000;
const displayPattern = /^(\d{4}-\d{2}-\d{2})_(\d{2})-(\d{2})-(\d{2})\.(\d{3})([+-]\d{2})(\d{2})_[\p{L}\p{M}\p{N}_-]{1,48}\.mp4$/u;

export function recordingPolicy(p, now) {
  if (!Object.hasOwn(p, 'retentionHours') && !Object.hasOwn(p, 'displayName')) return null;
  if (p.retentionHours !== 48 || typeof p.displayName !== 'string' || typeof p.name !== 'string' ||
      !/^\d{13}\.mp4$/.test(p.name)) throw new Error('recording');
  const match = displayPattern.exec(p.displayName);
  if (!match) throw new Error('recording');
  const [, date, hour, minute, second, ms, zoneHour, zoneMinute] = match;
  const capture = Number(p.name.slice(0, 13));
  if (Date.parse(`${date}T${hour}:${minute}:${second}.${ms}${zoneHour}:${zoneMinute}`) !== capture ||
      capture > now + 600000 || capture + windowMs <= now) throw new Error('recording');
  return {name:p.displayName, capture:String(capture), expires:capture + windowMs};
}

async function setup(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS camery_recording_expiry
    (file TEXT PRIMARY KEY, device TEXT NOT NULL, folder TEXT NOT NULL, capture TEXT NOT NULL,
     expires INTEGER NOT NULL, nextTry INTEGER NOT NULL)`).run();
  await db.prepare('CREATE INDEX IF NOT EXISTS camery_recording_due ON camery_recording_expiry(nextTry,expires)').run();
}
export async function registerRecording(db, file, device, folder, policy) {
  await setup(db);
  await db.prepare(`INSERT INTO camery_recording_expiry(file,device,folder,capture,expires,nextTry)
    VALUES(?,?,?,?,?,?) ON CONFLICT(file) DO NOTHING`)
    .bind(file,device,folder,policy.capture,policy.expires,policy.expires).run();
}

export function sameRecording(meta, entry) {
  const prop = meta.appProperties;
  return meta.id === entry.file && meta.mimeType === 'video/mp4' && meta.parents?.length === 1 &&
    meta.parents[0] === entry.folder && prop?.cameryRecording === '48h-v1' &&
    prop.cameryDevice === entry.device && prop.cameryCapture === entry.capture;
}

export async function sweepRecordings(db, now, accessFor, google) {
  await setup(db);
  // A single atomic lease bounds work from concurrent timers and public wakeups.
  await db.prepare('CREATE TABLE IF NOT EXISTS camery_retention_clock (id INTEGER PRIMARY KEY, nextRun INTEGER NOT NULL)').run();
  const lease = await db.prepare(`INSERT INTO camery_retention_clock(id,nextRun) VALUES(1,?)
    ON CONFLICT(id) DO UPDATE SET nextRun=excluded.nextRun WHERE camery_retention_clock.nextRun<=? RETURNING id`)
    .bind(now + 60000, now).first();
  if (!lease) return;
  const {results} = await db.prepare(`SELECT * FROM camery_recording_expiry WHERE nextTry<=? AND expires<=?
    ORDER BY expires LIMIT 12`).bind(now,now).all();
  const tokens = new Map();
  for (const entry of results) {
    try {
      if (!tokens.has(entry.device)) tokens.set(entry.device, await accessFor(entry));
      const access = tokens.get(entry.device);
      if (!access) {
        // The user disconnected this destination. Respect withdrawal of access.
        await db.prepare('DELETE FROM camery_recording_expiry WHERE file=?').bind(entry.file).run();
        continue;
      }
      const path = 'drive/v3/files/' + encodeURIComponent(entry.file);
      const get = await google(access, path + '?fields=id,trashed,mimeType,parents,appProperties');
      if (!get.ok && get.status !== 404) throw new Error('metadata');
      // A resumable upload may still complete after a first 404. Keep its file ID through the session lifetime.
      if (get.status === 404 && now < entry.expires + 7 * 86400000) {
        await db.prepare('UPDATE camery_recording_expiry SET nextTry=? WHERE file=?').bind(now+3600000,entry.file).run();
        continue;
      }
      if (get.ok) {
        const meta = await get.json();
        if (!meta.trashed && sameRecording(meta,entry)) {
          const trash = await google(access,path + '?fields=id,trashed',{
            method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify({trashed:true})
          });
          if (trash.status !== 404 && (!trash.ok || !(await trash.json()).trashed)) throw new Error('trash');
        }
      }
      await db.prepare('DELETE FROM camery_recording_expiry WHERE file=?').bind(entry.file).run();
    } catch {
      await db.prepare('UPDATE camery_recording_expiry SET nextTry=? WHERE file=?').bind(now+300000,entry.file).run();
    }
  }
}
