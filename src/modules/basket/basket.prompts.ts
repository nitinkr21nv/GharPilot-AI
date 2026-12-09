import { PromptDecorator as Prompt, ExecutionContext } from '@nitrostack/core';

export class BasketPrompts {
  @Prompt({
    name: 'weekly_replenishment_copilot',
    description:
      'Standard safe replenishment workflow: verify vacation mode, check remaining budget, generate smart basket, optimize if needed, and pause for human approval.',
    arguments: [
      {
        name: 'budget_override_inr',
        description: 'Optional custom budget cap in INR for this cycle',
        required: false,
      },
    ],
  })
  async weeklyCopilot(args: { budget_override_inr?: string }, ctx: ExecutionContext) {
    ctx.logger.info('Building weekly_replenishment_copilot prompt');
    return [
      {
        role: 'user' as const,
        content: `Prepare my upcoming household replenishment basket${args.budget_override_inr ? ` within ₹${args.budget_override_inr}` : ''}.`,
      },
      {
        role: 'assistant' as const,
        content:
          'Follow this exact sequence: 1) Call `get_household_profile` and `get_remaining_budget`. 2) If vacation is inactive, call `generate_smart_basket`. 3) If total exceeds budget cap, call `optimize_basket_budget`. 4) Present the interactive smart-basket widget and NEVER call `place_approved_order` until the user explicitly approves.',
      },
    ];
  }

  @Prompt({
    name: 'budget_rescue_advisor',
    description:
      'Explain why a basket exceeded the monthly/cycle cap and present deterministic value swaps without dropping must-have nutrition essentials.',
    arguments: [
      {
        name: 'basket_id',
        description: 'UUID of the smart basket to rescue',
        required: true,
      },
    ],
  })
  async budgetRescue(args: { basket_id?: string }, ctx: ExecutionContext) {
    ctx.logger.info('Building budget_rescue_advisor prompt');
    return [
      {
        role: 'user' as const,
        content: `Help bring smart basket ${args.basket_id ?? '(current)'} within budget while keeping must-have essentials.`,
      },
      {
        role: 'assistant' as const,
        content:
          'Call `optimize_basket_budget` on the basket, inspect `notes` (Phase A1 value swaps, Phase A2 pack downsizes, Phase B optional deferrals), and clearly explain each rupee saved in INR.',
      },
    ];
  }
}
