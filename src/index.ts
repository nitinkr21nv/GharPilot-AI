import 'dotenv/config';
import { McpApplicationFactory } from '@nitrostack/core';
import { AppModule } from './app.module.js';

// Enable universal widget metadata (both MCP Apps `text/html;profile=mcp-app` + `_meta.ui`
// and OpenAI Apps SDK `openai/outputTemplate`) so NitroStudio, Claude, and ChatGPT all render widgets.
if (!process.env.NITROSTACK_APP_MODE?.trim() || process.env.NITROSTACK_APP_MODE === 'openai') {
  process.env.NITROSTACK_APP_MODE = 'universal';
}

/**
 * GharPilot AI — MCP Server Entry Point
 *
 * Development (NODE_ENV=development): STDIO transport
 * Production (NODE_ENV=production): Dual transport (STDIO + HTTP/SSE + Streamable HTTP /mcp)
 */
async function bootstrap() {
  const server = await McpApplicationFactory.create(AppModule);
  const prodHost = process.env.NODE_ENV === 'production' ? process.env.HOST || '0.0.0.0' : undefined;
  await server.start(prodHost ? { host: prodHost } : undefined);

  // Prevent Node HTTP default requestTimeout (5m) from tearing down long-lived /sse streams.
  const httpServer = (
    server as unknown as {
      _httpTransport?: {
        server?: { requestTimeout?: number; keepAliveTimeout?: number; headersTimeout?: number };
      };
    }
  )._httpTransport?.server;

  if (httpServer) {
    httpServer.requestTimeout = 0;
    httpServer.keepAliveTimeout = 65_000;
    httpServer.headersTimeout = 66_000;
  }
}

bootstrap().catch((error) => {
  console.error('Failed to start GharPilot AI MCP server:', error);
  process.exit(1);
});
