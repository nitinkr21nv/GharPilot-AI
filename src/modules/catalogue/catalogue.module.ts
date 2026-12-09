import { Module } from '@nitrostack/core';
import { CatalogueTools } from './catalogue.tools.js';
import { CatalogueResources } from './catalogue.resources.js';

@Module({
  name: 'catalogue',
  description: 'Participating local kirana catalogue lookup and resources',
  controllers: [CatalogueTools, CatalogueResources],
})
export class CatalogueModule {}
