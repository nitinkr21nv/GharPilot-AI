import 'dotenv/config';
import { McpApplicationFactory } from '@nitrostack/core';
import { AppModule } from './app.module.js';

/**
 * GharPilot AI — MCP Server Entry Point
 *
 * Development (NODE_ENV=development): STDIO transport
 * Production (NODE_ENV=production): Dual transport (STDIO + HTTP SSE)
 */
async function bootstrap() {
  const server = await McpApplicationFactory.create(AppModule);
  const prodHost = process.env.NODE_ENV === 'production' ? process.env.HOST || '0.0.0.0' : undefined;
  await server.start(prodHost ? { host: prodHost } : undefined);
}

bootstrap().catch((error) => {
  console.error('Failed to start GharPilot AI MCP server:', error);
  process.exit(1);
});
