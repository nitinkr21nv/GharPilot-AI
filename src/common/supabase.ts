import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { DomainError } from './errors.js';

let cachedPublicClient: SupabaseClient | null = null;

interface CachedDemoSession {
  accessToken: string;
  userId: string;
  expiresAtMs: number;
}

const demoSessionCache: Record<'consumer' | 'merchant', CachedDemoSession | null> = {
  consumer: null,
  merchant: null,
};

function getSupabaseEnv(): { url: string; anonKey: string } {
  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new DomainError('ERR_INTERNAL', 'Missing SUPABASE_URL or SUPABASE_ANON_KEY');
  }
  return { url, anonKey };
}

export function getPublicSupabaseClient(): SupabaseClient {
  if (cachedPublicClient) return cachedPublicClient;
  const { url, anonKey } = getSupabaseEnv();
  cachedPublicClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cachedPublicClient;
}

export const getSupabaseClient = getPublicSupabaseClient;

export function getAuthenticatedSupabaseClient(accessToken: string): SupabaseClient {
  const { url, anonKey } = getSupabaseEnv();
  return createClient(url, anonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function resolveDemoSession(
  role: 'consumer' | 'merchant'
): Promise<{ accessToken: string; userId: string }> {
  if (process.env.MCP_DEMO_MODE !== 'true') {
    throw new DomainError('ERR_UNAUTHORIZED', 'Bearer token required when demo mode is disabled');
  }

  const cached = demoSessionCache[role];
  if (cached && cached.expiresAtMs > Date.now() + 60_000) {
    return { accessToken: cached.accessToken, userId: cached.userId };
  }

  const email =
    role === 'consumer' ? process.env.DEMO_CONSUMER_EMAIL : process.env.DEMO_MERCHANT_EMAIL;
  const password =
    role === 'consumer' ? process.env.DEMO_CONSUMER_PASSWORD : process.env.DEMO_MERCHANT_PASSWORD;

  if (!email || !password) {
    throw new DomainError(
      'ERR_UNAUTHORIZED',
      `No Bearer token provided and demo ${role} credentials are not configured`
    );
  }

  const client = getPublicSupabaseClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session || !data.user) {
    throw new DomainError('ERR_UNAUTHORIZED', 'Demo authentication failed');
  }

  const expiresAtMs = (data.session.expires_at ?? Math.floor(Date.now() / 1000) + 3600) * 1000;
  demoSessionCache[role] = {
    accessToken: data.session.access_token,
    userId: data.user.id,
    expiresAtMs,
  };

  return { accessToken: data.session.access_token, userId: data.user.id };
}

export async function verifySupabaseBearerToken(token: string): Promise<{
  userId: string;
  role: string;
}> {
  const client = getPublicSupabaseClient();
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) {
    throw new DomainError('ERR_UNAUTHORIZED', 'Invalid or expired access token');
  }

  const authed = getAuthenticatedSupabaseClient(token);
  const { data: profile } = await authed
    .from('profiles')
    .select('role')
    .eq('id', data.user.id)
    .maybeSingle();

  return {
    userId: data.user.id,
    role: profile?.role ?? 'consumer',
  };
}
