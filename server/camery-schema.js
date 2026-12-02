// Every table is isolated from other UrySoft applications on the shared database.
export const SQL = `CREATE TABLE IF NOT EXISTS camery_devices (
 device_id TEXT PRIMARY KEY, account_id TEXT, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS camery_challenges (
 code_hash TEXT PRIMARY KEY, device_id TEXT NOT NULL, mode TEXT NOT NULL, lang TEXT NOT NULL DEFAULT 'es',
 account_id TEXT, expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS camery_challenge_expiry ON camery_challenges(expires_at);
CREATE TABLE IF NOT EXISTS camery_checkouts (
 account_id TEXT PRIMARY KEY, request_id TEXT NOT NULL UNIQUE,
 subscription_id TEXT UNIQUE, plan_id TEXT, approval_url TEXT, created_at INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'CREATING', paid_until INTEGER NOT NULL DEFAULT 0,
 verified_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS camery_webhooks (
 event_id TEXT PRIMARY KEY, processed_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS camery_limits (
 bucket TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS camery_agreements (
 request_id TEXT PRIMARY KEY,
 account_id TEXT NOT NULL,
 terms_version TEXT NOT NULL,
 privacy_version TEXT NOT NULL,
 accepted_at INTEGER NOT NULL,
 lang TEXT NOT NULL,
 annual_amount_cents INTEGER NOT NULL,
 currency TEXT NOT NULL,
 automatic_renewal INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS camery_receipt_sessions (
 token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL, request_id TEXT NOT NULL,
 expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS camery_receipt_session_expiry ON camery_receipt_sessions(expires_at);
CREATE TABLE IF NOT EXISTS camery_confirmations (
 request_id TEXT PRIMARY KEY, account_id TEXT NOT NULL, subscription_id TEXT NOT NULL,
 created_at INTEGER NOT NULL, document_html TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS camery_catalog (name TEXT PRIMARY KEY, paypal_id TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS camery_challenge_device ON camery_challenges(device_id);
CREATE TABLE IF NOT EXISTS camery_reversals (subscription_id TEXT NOT NULL, sale_id TEXT NOT NULL, PRIMARY KEY(subscription_id,sale_id));
CREATE TABLE IF NOT EXISTS camery_sales (sale_id TEXT PRIMARY KEY, subscription_id TEXT NOT NULL);`;

const migrations=new WeakMap();
export async function ensureSchema(db){
  if(!migrations.has(db)){
    const statements=SQL.split(';').map(s=>s.trim()).filter(Boolean);
    const ready=db.batch(statements.map(sql=>db.prepare(sql))).catch(error=>{
      migrations.delete(db);
      throw error;
    });
    migrations.set(db,ready);
  }
  return migrations.get(db);
}
