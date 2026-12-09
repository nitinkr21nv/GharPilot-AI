import { PromptDecorator as Prompt, ExecutionContext } from '@nitrostack/core';

export class HouseholdPrompts {
  @Prompt({
    name: 'household_onboarding_extractor',
    description:
      'Guide extraction of structured household profile, dietary rules, and monthly budget from a conversational user description.',
    arguments: [
      {
        name: 'household_summary',
        description: 'Plain-language description of family members, dietary habits, and grocery budget',
        required: true,
      },
    ],
  })
  async onboardingExtractor(args: { household_summary?: string }, ctx: ExecutionContext) {
    ctx.logger.info('Building household_onboarding_extractor prompt');
    const summary = args.household_summary ?? '4-person vegetarian household in Bengaluru, ₹12,000 monthly grocery budget, weekly Sunday delivery';

    return [
      {
        role: 'user' as const,
        content: `Set up my GharPilot AI household profile from this description: ${summary}`,
      },
      {
        role: 'assistant' as const,
        content:
          'Call `update_household_preferences` with `natural_language_description`, then call `search_merchant_catalogue` to confirm matching staple SKUs, and finally call `schedule_replenishment` keeping `authorize_autopilot=false` unless the user explicitly provides a spending cap.',
      },
    ];
  }
}
