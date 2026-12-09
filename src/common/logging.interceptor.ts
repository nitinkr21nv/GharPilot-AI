import { InterceptorInterface, ExecutionContext, Injectable } from '@nitrostack/core';

@Injectable()
export class AuditLoggingInterceptor implements InterceptorInterface {
  async intercept(context: ExecutionContext, next: () => Promise<unknown>): Promise<unknown> {
    const start = Date.now();
    const toolName = context.toolName || 'unknown';
    try {
      const result = await next();
      const durationMs = Date.now() - start;
      context.logger.info('MCP tool completed', {
        toolName,
        requestId: context.requestId,
        durationMs,
      });
      return result;
    } catch (error) {
      const durationMs = Date.now() - start;
      context.logger.error('MCP tool failed', {
        toolName,
        requestId: context.requestId,
        durationMs,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }
}
