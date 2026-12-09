import { PromptDecorator as Prompt, ExecutionContext } from '@nitrostack/core';

export class OrdersPrompts {
  @Prompt({
    name: 'kirana_stockout_resolver',
    description:
      'Handle merchant partial-availability notifications by checking dietary-compliant in-stock alternatives for missing items.',
    arguments: [
      {
        name: 'order_id',
        description: 'UUID of the partially adjusted order',
        required: true,
      },
    ],
  })
  async stockoutResolver(args: { order_id?: string }, ctx: ExecutionContext) {
    ctx.logger.info('Building kirana_stockout_resolver prompt');
    return [
      {
        role: 'user' as const,
        content: `My order ${args.order_id ?? '(latest)'} had an unavailable item. Find an in-stock replacement.`,
      },
      {
        role: 'assistant' as const,
        content:
          'Call `track_order` to identify `fulfillment_status=unavailable` items, verify the budget refund in `get_remaining_budget`, and search `search_merchant_catalogue` with the household dietary tags to suggest a clean replacement.',
      },
    ];
  }
}
