/**
 * Provision Demo Personas Credentials (Priya Consumer & Ramesh Merchant)
 * Usage: node scripts/provision-demo-auth.mjs
 * Requires SUPABASE_URL and SUPABASE_SECRET_KEY (or legacy SUPABASE_SERVICE_ROLE_KEY) in root .env.
 * Generates fresh cryptographically random passwords and writes them ONLY to
 * gitignored .env and web/.env.local without printing any secrets.
 */
import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !secretKey) {
  console.error('Missing SUPABASE_URL or SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY in .env');
  process.exit(1);
}

const admin = createClient(url, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const priyaId = '99999999-1111-4111-8111-111111111111';
const rameshId = '99999999-2222-4222-8222-222222222222';
const priyaPassword = crypto.randomBytes(20).toString('base64url') + '!A9';
const rameshPassword = crypto.randomBytes(20).toString('base64url') + '!M9';

const r1 = await admin.auth.admin.updateUserById(priyaId, {
  password: priyaPassword,
  email_confirm: true,
});
if (r1.error) {
  console.error('Failed updating Priya demo user:', r1.error.message);
  process.exit(1);
}

const r2 = await admin.auth.admin.updateUserById(rameshId, {
  password: rameshPassword,
  email_confirm: true,
});
if (r2.error) {
  console.error('Failed updating Ramesh demo user:', r2.error.message);
  process.exit(1);
}

function upsertEnvFile(filePath, updates) {
  const existing = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  const lines = existing.split(/\r?\n/).filter((l) => l.length > 0);
  const map = new Map();
  for (const line of lines) {
    if (line.startsWith('#') || !line.includes('=')) continue;
    const idx = line.indexOf('=');
    map.set(line.slice(0, idx), line.slice(idx + 1));
  }
  for (const [k, v] of Object.entries(updates)) {
    map.set(k, v);
  }
  const out = Array.from(map.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('\n') + '\n';
  fs.writeFileSync(filePath, out, 'utf8');
}

const cronSecret = process.env.CRON_SECRET && process.env.CRON_SECRET.length >= 24
  ? process.env.CRON_SECRET
  : crypto.randomBytes(32).toString('base64url');

const rootDir = process.cwd();
upsertEnvFile(path.join(rootDir, '.env'), {
  CRON_SECRET: cronSecret,
  DEMO_CONSUMER_EMAIL: 'priya.demo@gharpilot.app',
  DEMO_CONSUMER_PASSWORD: priyaPassword,
  DEMO_MERCHANT_EMAIL: 'ramesh.kirana@gharpilot.app',
  DEMO_MERCHANT_PASSWORD: rameshPassword,
});

const webUpdates = {
  CRON_SECRET: cronSecret,
  DEMO_CONSUMER_EMAIL: 'priya.demo@gharpilot.app',
  DEMO_CONSUMER_PASSWORD: priyaPassword,
  DEMO_MERCHANT_EMAIL: 'ramesh.kirana@gharpilot.app',
  DEMO_MERCHANT_PASSWORD: rameshPassword,
};
if (process.env.SUPABASE_SECRET_KEY) {
  webUpdates.SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;
}
if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
  webUpdates.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
}

upsertEnvFile(path.join(rootDir, 'web', '.env.local'), webUpdates);

console.log('CRON_SECRET, Supabase secret key, and demo credentials synced to gitignored .env and web/.env.local.');
