import { McpApp, Module, ConfigModule } from '@nitrostack/core';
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
export class AppModule {}
