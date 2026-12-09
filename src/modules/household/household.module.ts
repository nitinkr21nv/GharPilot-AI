import { Module } from '@nitrostack/core';
import { HouseholdTools } from './household.tools.js';
import { HouseholdResources } from './household.resources.js';
import { HouseholdPrompts } from './household.prompts.js';

@Module({
  name: 'household',
  description: 'Household preferences, consumption estimation, replenishment scheduling, and vacation mode',
  controllers: [HouseholdTools, HouseholdResources, HouseholdPrompts],
})
export class HouseholdModule {}
