import { HealthCheck, HealthCheckInterface, HealthCheckResult } from '@nitrostack/core';
import { getSupabaseClient } from '../common/supabase.js';

@HealthCheck({
  name: 'system',
  description: 'System runtime and Supabase connectivity check',
  interval: 30,
})
export class SystemHealthCheck implements HealthCheckInterface {
  private readonly startTime = Date.now();

  async check(): Promise<HealthCheckResult> {
    const uptimeSeconds = Math.floor((Date.now() - this.startTime) / 1000);
    const memory = process.memoryUsage();
    const heapUsedMB = Math.round(memory.heapUsed / 1024 / 1024);

    let supabaseStatus: 'connected' | 'unconfigured' | 'error' = 'unconfigured';
    let activeMerchants = 0;

    try {
      if (process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY) {
        const supabase = getSupabaseClient();
        const { count, error } = await supabase
          .from('merchants')
          .select('*', { count: 'exact', head: true })
          .eq('is_active', true);

        if (error) {
          supabaseStatus = 'error';
        } else {
          supabaseStatus = 'connected';
          activeMerchants = count ?? 0;
        }
      }
    } catch {
      supabaseStatus = 'error';
    }

    return {
      status: supabaseStatus === 'error' ? 'degraded' : 'up',
      message:
        supabaseStatus === 'connected'
          ? 'GharPilot AI MCP server & Supabase healthy'
          : 'GharPilot AI MCP server running',
      details: {
        uptime: `${uptimeSeconds}s`,
        heapUsedMB,
        nodeVersion: process.version,
        supabase: supabaseStatus,
        activeMerchants,
      },
    };
  }
}
