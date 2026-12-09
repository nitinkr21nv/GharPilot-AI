import { ResourceDecorator as Resource, UseGuards, ExecutionContext } from '@nitrostack/core';
import { HouseholdAuthGuard } from '../../common/auth.guard.js';
import { resolveOwnedHousehold } from '../../common/household-context.js';
import { DomainError } from '../../common/errors.js';

export class OrdersResources {
  @Resource({
    uri: 'order://{orderId}/receipt',
    name: 'Order Receipt & Fulfillment',
    description: 'Immutable itemized order snapshot, delivery fee, and merchant fulfillment state.',
    mimeType: 'application/json',
  })
  @UseGuards(HouseholdAuthGuard)
  async getOrderReceipt(uri: string, ctx: ExecutionContext) {
    const match = uri.match(/^order:\/\/([^/]+)\/receipt$/);
    const orderId = match?.[1];
    if (!orderId) {
      throw new DomainError('ERR_VALIDATION', 'Invalid order receipt URI');
    }

    const { supabase, household } = await resolveOwnedHousehold(ctx);
    const { data: order, error } = await supabase
      .from('orders')
      .select('*, merchants(store_name, locality), order_items(*)')
      .eq('id', orderId)
      .eq('household_id', household.id)
      .maybeSingle();

    if (error || !order) {
      throw new DomainError('ERR_NOT_FOUND', 'Order receipt not found');
    }

    return {
      contents: [
        {
          uri,
          mimeType: 'application/json',
          text: JSON.stringify(order, null, 2),
        },
      ],
    };
  }
}
