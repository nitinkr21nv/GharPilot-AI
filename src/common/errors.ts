export type ErrorCode =
  | 'ERR_UNAUTHORIZED'
  | 'ERR_NOT_FOUND'
  | 'ERR_VALIDATION'
  | 'ERR_BUDGET_EXCEEDED'
  | 'ERR_MIN_ORDER_NOT_MET'
  | 'ERR_STOCK_INSUFFICIENT'
  | 'ERR_PRICE_CHANGED'
  | 'ERR_BASKET_ALREADY_ORDERED'
  | 'ERR_BASKET_NOT_APPROVED'
  | 'ERR_VACATION_ACTIVE'
  | 'ERR_AUTOPILOT_NOT_AUTHORIZED'
  | 'ERR_INTERNAL';

export class DomainError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: Record<string, unknown>
  ) {
    super(`${code}: ${message}`);
    this.name = 'DomainError';
  }
}

export function mapPgError(error: { message: string; code?: string }): DomainError {
  const msg = error.message || 'Database operation failed';
  const knownCodes: ErrorCode[] = [
    'ERR_UNAUTHORIZED',
    'ERR_NOT_FOUND',
    'ERR_BUDGET_EXCEEDED',
    'ERR_MIN_ORDER_NOT_MET',
    'ERR_STOCK_INSUFFICIENT',
    'ERR_PRICE_CHANGED',
    'ERR_BASKET_ALREADY_ORDERED',
    'ERR_BASKET_NOT_APPROVED',
    'ERR_VACATION_ACTIVE',
    'ERR_AUTOPILOT_NOT_AUTHORIZED',
  ];
  for (const code of knownCodes) {
    if (msg.includes(code)) {
      return new DomainError(code, msg.replace(`${code}: `, ''));
    }
  }
  if (error.code === '23505') {
    return new DomainError('ERR_BASKET_ALREADY_ORDERED', 'Duplicate constraint violation: ' + msg);
  }
  return new DomainError('ERR_INTERNAL', msg);
}
