import { Guard, ExecutionContext, Injectable } from '@nitrostack/core';
import { getAuthenticatedSupabaseClient } from './supabase.js';
import { authorizeHouseholdContext, authorizeMerchantContext } from './auth-logic.js';
import { DomainError } from './errors.js';

export interface AuthState {
  subject: string;
  role: 'consumer' | 'merchant' | 'admin';
  token: string;
  isDemoSession: boolean;
}

export function getRequestAuth(context: ExecutionContext): AuthState {
  const auth = context.auth;
  const claims = (auth?.claims ?? {}) as Record<string, unknown>;
  const token = typeof claims.token === 'string' ? claims.token : null;
  if (!auth?.subject || !token) {
    throw new DomainError('ERR_UNAUTHORIZED', 'Authenticated household or merchant context required');
  }
  return {
    subject: auth.subject,
    token,
    role: (claims.role as AuthState['role']) ?? 'consumer',
    isDemoSession: Boolean(claims.isDemoSession),
  };
}

export function getScopedSupabase(context: ExecutionContext) {
  const auth = getRequestAuth(context);
  return getAuthenticatedSupabaseClient(auth.token);
}

@Injectable()
export class HouseholdAuthGuard implements Guard {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    return authorizeHouseholdContext(context);
  }
}

@Injectable()
export class MerchantAuthGuard implements Guard {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    return authorizeMerchantContext(context);
  }
}
