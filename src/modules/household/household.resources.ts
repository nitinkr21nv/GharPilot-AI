import { ResourceDecorator as Resource, UseGuards, ExecutionContext } from '@nitrostack/core';
import { HouseholdAuthGuard } from '../../common/auth.guard.js';
import { resolveOwnedHousehold } from '../../common/household-context.js';
import { estimateEssentialNeeds } from '../../domain/consumption.js';
import type { EssentialRecord } from '../../domain/types.js';

export class HouseholdResources {
  @Resource({
    uri: 'household://{householdId}/profile',
    name: 'Household Profile',
    description: 'Configured household size, dietary tags, INR budget limits, and vacation window.',
    mimeType: 'application/json',
  })
  @UseGuards(HouseholdAuthGuard)
  async getProfileResource(uri: string, ctx: ExecutionContext) {
    const match = uri.match(/^household:\/\/([^/]+)\/profile$/);
    const requestedId = match?.[1] && match[1] !== 'current' ? match[1] : undefined;
    const { household } = await resolveOwnedHousehold(ctx, requestedId);

    return {
      contents: [
        {
          uri,
          mimeType: 'application/json',
          text: JSON.stringify(household, null, 2),
        },
      ],
    };
  }

  @Resource({
    uri: 'household://{householdId}/pantry',
    name: 'Household Pantry & Burn Estimates',
    description: 'Essential staples list with EMA burn-rate cycles and days remaining.',
    mimeType: 'application/json',
  })
  @UseGuards(HouseholdAuthGuard)
  async getPantryResource(uri: string, ctx: ExecutionContext) {
    const match = uri.match(/^household:\/\/([^/]+)\/pantry$/);
    const requestedId = match?.[1] && match[1] !== 'current' ? match[1] : undefined;
    const { supabase, household } = await resolveOwnedHousehold(ctx, requestedId);

    const { data: essentials } = await supabase
      .from('household_essentials')
      .select('*')
      .eq('household_id', household.id);

    const estimates = estimateEssentialNeeds((essentials ?? []) as EssentialRecord[], {
      includeAll: true,
    });

    return {
      contents: [
        {
          uri,
          mimeType: 'application/json',
          text: JSON.stringify({ household_id: household.id, estimates }, null, 2),
        },
      ],
    };
  }
}
