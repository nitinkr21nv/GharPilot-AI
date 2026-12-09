import { McpApp, Module, ConfigModule, DIContainer, NitroStackServer } from '@nitrostack/core';
import { CatalogueModule } from './modules/catalogue/catalogue.module.js';
import { HouseholdModule } from './modules/household/household.module.js';
import { BasketModule } from './modules/basket/basket.module.js';
import { OrdersModule } from './modules/orders/orders.module.js';
import { InsightsModule } from './modules/insights/insights.module.js';
import { SystemHealthCheck } from './health/system.health.js';

@McpApp({
  module: AppModule,
  server: {
    name: 'gharpilot-ai',
    version: '1.0.0',
    // Pin official sessionful 2025-06-18 engine so both POST /mcp and GET /sse work reliably.
    protocolVersion: '2025-06-18',
  },
  logging: {
    level: 'info',
  },
})
@Module({
  name: 'app',
  description:
    'GharPilot AI — Intelligent household essentials replenishment and budget optimization MCP server',
  imports: [
    ConfigModule.forRoot(),
    CatalogueModule,
    HouseholdModule,
    BasketModule,
    OrdersModule,
    InsightsModule,
  ],
  providers: [SystemHealthCheck],
})
export class AppModule {
  onApplicationBootstrap() {
    // Runs after HttpTransport is constructed and before /sse routes are mounted.
    // Emit SSE keep-alive comment frames every 25s so reverse proxies keep idle sessions alive.
    try {
      const server = DIContainer.getInstance().resolve(NitroStackServer) as unknown as {
        _httpTransport?: { getApp?: () => { use?: (path: string, fn: Function) => void } };
      };
      const app = server?._httpTransport?.getApp?.();
      app?.use?.(
        '/sse',
        (
          req: { setTimeout?: (ms: number) => void },
          res: {
            setTimeout?: (ms: number) => void;
            writableEnded?: boolean;
            write: (chunk: string) => void;
            on: (ev: string, cb: () => void) => void;
          },
          next: () => void
        ) => {
          req.setTimeout?.(0);
          res.setTimeout?.(0);
          const heartbeat = setInterval(() => {
            if (!res.writableEnded) {
              res.write(': keep-alive\n\n');
            }
          }, 25_000);
          heartbeat.unref?.();
          res.on('close', () => clearInterval(heartbeat));
          next();
        }
      );
    } catch {
      // Non-HTTP (STDIO-only) execution has no Express app
    }
  }
}
