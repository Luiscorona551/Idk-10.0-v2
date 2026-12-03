// Identity without accounts: every browser that finished setup owns a stable,
// server-verified identity derived from its setup session cookie. No sign-in,
// no passwords, no account creation. The social backends (Messenger, Calls,
// Friends, the app store) key off this identity instead of an account system.
import { Pool } from 'pg';
import { createHash, createHmac, randomBytes, timingSafeEqual, randomUUID } from 'node:crypto';

const databaseURL = process.env.DATABASE_URL || process.env.DATABASE_PUBLIC_URL || process.env.DATABASE_PRIVATE_URL;
const pool = databaseURL ? new Pool({ connectionString: databaseURL, ssl: { rejectUnauthorized: false } }) : null;

export function accountDbEnabled() { return Boolean(pool); }
export function getAccountPool() { return pool; }

// The setup cookie token is signed and lasts ten years, so hashing it gives a
// stable per-browser id without storing any credentials.
function sessionToken(req) {
  const cookies = String(req.headers.cookie || '').split(';').map(part => part.trim());
  const match = cookies.find(entry => entry.startsWith('ugs_setup='));
  if (!match) return null;
  try { return decodeURIComponent(match.slice('ugs_setup='.length)); } catch { return null; }
}

function uuidFromSeed(seed) {
  const digest = createHash('sha256').update(`idk-identity:${seed}`).digest('hex');
  return `${digest.slice(0, 8)}-${digest.slice(8, 12)}-4${digest.slice(13, 16)}-a${digest.slice(17, 20)}-${digest.slice(20, 32)}`;
}

export function accountUserId(req) {
  const token = sessionToken(req);
  if (!token) return null;
  const [expiry, digest] = token.split('.');
  if (!expiry || !digest) return null;
  const expected = createHmac('sha256', process.env.SESSION_SECRET || 'idk-session').update(expiry).digest('hex');
  try { return timingSafeEqual(Buffer.from(digest), Buffer.from(expected)) ? uuidFromSeed(token) : null; } catch { return null; }
}

export async function initAccountDb() {
  if (!pool) return;
  await pool.query(`CREATE TABLE IF NOT EXISTS idk_users (id UUID PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, avatar TEXT, recovery_codes JSONB NOT NULL DEFAULT '[]'::jsonb, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());`);
  await pool.query(`CREATE TABLE IF NOT EXISTS idk_state (user_id UUID PRIMARY KEY REFERENCES idk_users(id) ON DELETE CASCADE, desktop JSONB NOT NULL DEFAULT '{}'::jsonb, games JSONB NOT NULL DEFAULT '[]'::jsonb, files JSONB NOT NULL DEFAULT '[]'::jsonb, messenger JSONB NOT NULL DEFAULT '{}'::jsonb, sheets JSONB NOT NULL DEFAULT '{}'::jsonb, cards JSONB NOT NULL DEFAULT '[]'::jsonb, feature_state JSONB NOT NULL DEFAULT '{}'::jsonb, schema_version INTEGER NOT NULL DEFAULT 2, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());`);
  await pool.query(`CREATE TABLE IF NOT EXISTS idk_programs (user_id UUID NOT NULL REFERENCES idk_users(id) ON DELETE CASCADE, program_id TEXT NOT NULL, name TEXT NOT NULL, icon TEXT, file_name TEXT, content BYTEA NOT NULL, installed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY(user_id, program_id));`);
  await pool.query(`CREATE TABLE IF NOT EXISTS idk_public_programs (program_id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'Other', icon TEXT, author TEXT, content TEXT NOT NULL, published_at TIMESTAMPTZ NOT NULL DEFAULT NOW());`);
  await pool.query(`CREATE TABLE IF NOT EXISTS idk_public_program_versions (program_id TEXT NOT NULL REFERENCES idk_public_programs(program_id) ON DELETE CASCADE, version TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', manifest JSONB NOT NULL DEFAULT '{}'::jsonb, content_hash TEXT NOT NULL DEFAULT '', content TEXT NOT NULL, publisher_id UUID REFERENCES idk_users(id) ON DELETE SET NULL, published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY(program_id, version));`);
  await pool.query(`CREATE TABLE IF NOT EXISTS idk_public_program_ratings (id UUID PRIMARY KEY, program_id TEXT NOT NULL REFERENCES idk_public_programs(program_id) ON DELETE CASCADE, rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());`);
  await pool.query(`CREATE TABLE IF NOT EXISTS idk_public_program_reports (id UUID PRIMARY KEY, program_id TEXT NOT NULL REFERENCES idk_public_programs(program_id) ON DELETE CASCADE, reason TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());`);
  await pool.query(`CREATE TABLE IF NOT EXISTS idk_files (user_id UUID NOT NULL REFERENCES idk_users(id) ON DELETE CASCADE, file_id TEXT NOT NULL, name TEXT NOT NULL, mime TEXT, size BIGINT, content BYTEA NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY(user_id, file_id));`);
  await pool.query(`CREATE TABLE IF NOT EXISTS idk_room_messages (id UUID PRIMARY KEY, room_code TEXT NOT NULL, sender_user_id UUID REFERENCES idk_users(id) ON DELETE SET NULL, sender_name TEXT NOT NULL, target_user_id UUID REFERENCES idk_users(id) ON DELETE SET NULL, text TEXT NOT NULL, private BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());`);
  await pool.query(`CREATE TABLE IF NOT EXISTS idk_rooms (room_code TEXT PRIMARY KEY, name TEXT NOT NULL, theme TEXT NOT NULL DEFAULT 'midnight', read_only_guests BOOLEAN NOT NULL DEFAULT FALSE, password_hash TEXT NOT NULL DEFAULT '', invite_expires_at TIMESTAMPTZ, shared_state JSONB NOT NULL DEFAULT '{}'::jsonb, owner_user_id UUID REFERENCES idk_users(id) ON DELETE SET NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW());`);
  await pool.query(`CREATE TABLE IF NOT EXISTS idk_room_bans (room_code TEXT NOT NULL REFERENCES idk_rooms(room_code) ON DELETE CASCADE, name_key TEXT NOT NULL, user_id UUID REFERENCES idk_users(id) ON DELETE SET NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY(room_code,name_key));`);
}

export function identityRoutes(app) {
  app.get('/api/identity', (req, res) => {
    const id = accountUserId(req);
    if (!id || !pool) return res.json({ ok: true, name: null });
    pool.query('SELECT username FROM idk_users WHERE id=$1', [id])
      .then(result => res.json({ ok: true, name: result.rows[0]?.username || null }))
      .catch(() => res.json({ ok: true, name: null }));
  });

  app.post('/api/identity', async (req, res) => {
    if (!pool) return res.status(503).json({ ok: false, error: 'Persistent database is not configured.' });
    const id = accountUserId(req);
    if (!id) return res.status(403).json({ ok: false, error: 'Finish setup first.' });
    const name = String(req.body?.name || '').trim().slice(0, 24);
    if (!name) return res.status(400).json({ ok: false, error: 'A name is required.' });
    const unusable = randomBytes(32).toString('hex');
    try {
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const candidate = attempt === 0 ? name : `${name}-${attempt + 1}`;
        try {
          await pool.query(
            `INSERT INTO idk_users (id, username, password_hash, avatar) VALUES ($1, $2, $3, 'profile-1.jpg')
             ON CONFLICT (id) DO UPDATE SET username = EXCLUDED.username, updated_at = NOW()`,
            [id, candidate, unusable]
          );
          return res.json({ ok: true, name: candidate });
        } catch (error) {
          if (String(error.code) === '23505') continue; // username taken; try the next suffix
          throw error;
        }
      }
      return res.status(409).json({ ok: false, error: 'That name is taken. Try another.' });
    } catch (error) {
      console.error('Identity registration failed:', error);
      res.status(500).json({ ok: false, error: 'Could not save your name.' });
    }
  });
}
