import { Module } from '@nitrostack/core';
import { BasketTools } from './basket.tools.js';
import { BasketPrompts } from './basket.prompts.js';

@Module({
  name: 'basket',
  description: 'Smart basket generation, deterministic 3-phase budget optimization, modification, and approval',
  controllers: [BasketTools, BasketPrompts],
})
export class BasketModule {}
