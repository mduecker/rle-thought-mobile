import { createMCPTool } from '../../framework/environment/tools';

/**
 * Create tools for travel-search environment
 *
 * To use MCP servers, configure them below with their URLs and optional auth headers.
 *
 * Example configurations:
 *
 * 1. Public MCP server (no auth):
 *    servers: ['https://public-mcp-server.com/mcp']
 *
 * 2. Authenticated MCP server:
 *    servers: [{
 *      url: 'https://server.smithery.ai/@punitarani/fli/mcp',
 *      headers: { 'Authorization': 'Bearer YOUR_API_KEY' }
 *    }]
 *
 * 3. Multiple servers:
 *    servers: [
 *      'https://public-server.com/mcp',
 *      { url: 'https://auth-server.com/mcp', headers: { 'Authorization': 'Bearer KEY' } }
 *    ]
 */
export const createTravelSearchTools = (episodeId: string) => {
  // Configure MCP servers - using Smithery Fli flight search server with API key from env
  const servers = [];

  // Add Smithery Fli flight search server if API key is available
  const smitheryApiKey = process.env.SMITHERY_API_KEY;
  if (smitheryApiKey) {
    servers.push({
      type: 'http' as const,
      url: 'https://server.smithery.ai/@punitarani/fli/mcp',
      queryParams: {
        api_key: smitheryApiKey,
      },
    });
  }

  const mcpTools = createMCPTool({
    servers,
    episodeId,
  });

  // Return the tools object directly (not spread) so it gets populated during init
  return {
    tools: mcpTools.tools,
    lifecycle: {
      init: async () => {
        await mcpTools.lifecycle.init();
      },
      reset: async () => {
        await mcpTools.lifecycle.reset();
      },
    },
  };
};
