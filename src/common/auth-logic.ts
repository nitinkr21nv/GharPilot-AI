import type { ExecutionContext } from '@nitrostack/core';
import {
  resolveDemoSession,
  verifySupabaseBearerToken,
} from './supabase.js';

export function extractBearerToken(context: ExecutionContext): string | null {
  const meta = context.metadata as Record<string, unknown> | undefined;
  const rawAuth =
    (typeof meta?.authorization === 'string' && meta.authorization) ||
    (typeof meta?.Authorization === 'string' && meta.Authorization) ||
    (typeof meta?.['x-supabase-token'] === 'string' && `Bearer ${meta['x-supabase-token']}`);

  if (rawAuth && rawAuth.startsWith('Bearer ')) {
    const token = rawAuth.slice(7).trim();
    return token.length > 0 ? token : null;
  }
  return null;
}

export async function authorizeHouseholdContext(context: ExecutionContext): Promise<boolean> {
  const token = extractBearerToken(context);
  if (token) {
    const verified = await verifySupabaseBearerToken(token);
    context.auth = {
      subject: verified.userId,
      scopes: [verified.role],
      claims: { role: verified.role, isDemoSession: false, token },
    };
    return true;
  }

  if (process.env.MCP_DEMO_MODE === 'true') {
    const demo = await resolveDemoSession('consumer');
    context.auth = {
      subject: demo.userId,
      scopes: ['consumer'],
      claims: { role: 'consumer', isDemoSession: true, token: demo.accessToken },
    };
    return true;
  }

  return false;
}

export async function authorizeMerchantContext(context: ExecutionContext): Promise<boolean> {
  const token = extractBearerToken(context);
  if (token) {
    const verified = await verifySupabaseBearerToken(token);
    if (verified.role !== 'merchant' && verified.role !== 'admin') {
      return false;
    }
    context.auth = {
      subject: verified.userId,
      scopes: [verified.role],
      claims: { role: verified.role, isDemoSession: false, token },
    };
    return true;
  }

  if (process.env.MCP_DEMO_MODE === 'true') {
    const demo = await resolveDemoSession('merchant');
    context.auth = {
      subject: demo.userId,
      scopes: ['merchant'],
      claims: { role: 'merchant', isDemoSession: true, token: demo.accessToken },
    };
    return true;
  }

  return false;
}
