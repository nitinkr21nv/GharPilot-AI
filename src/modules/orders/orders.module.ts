import { Module } from '@nitrostack/core';
import { OrdersTools } from './orders.tools.js';
import { OrdersResources } from './orders.resources.js';
import { OrdersPrompts } from './orders.prompts.js';

@Module({
  name: 'orders',
  description: 'Idempotent order placement, order tracking, cancellation, and merchant fulfillment updates',
  controllers: [OrdersTools, OrdersResources, OrdersPrompts],
})
export class OrdersModule {}
