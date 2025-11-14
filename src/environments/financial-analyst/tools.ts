import { logger } from '@packages/telemetry';
import { createComposioTool, createMCPTool } from '../../framework/environment/tools';

/**
 * Create tools for financial-analyst environment
 *
 * Combines:
 * - SEC Edgar MCP server via Docker for SEC filing access
 * - Massive (Polygon) via Composio for market data
 */
export const createFinancialAnalystTools = (episodeId: string) => {
  // SEC Edgar tools via MCP
  const mcpTools = createMCPTool({
    servers: [
      {
        type: 'stdio',
        command: 'docker',
        args: [
          'run',
          '-i',
          '--rm',
          '-e',
          'SEC_EDGAR_USER_AGENT=Handshake AI (ai@joinhandshake.com)',
          'stefanoamorelli/sec-edgar-mcp:latest',
        ],
      },
    ],
    episodeId,
  });

  // Polygon (Massive) tools via Composio
  // Requires MASSIVE_API_KEY and POLYGON_AUTH_CONFIG_ID environment variables
  const massiveApiKey = process.env.MASSIVE_API_KEY;
  const polygonAuthConfigId = process.env.COMPOSIO_POLYGON_AUTH_CONFIG_ID;
  const userId = 'ai@joinhandshake.com'; // Use consistent user ID for authentication

  const composioTools = (() => {
    if (!massiveApiKey) {
      logger.warn('[Financial Analyst] MASSIVE_API_KEY not found. Polygon tools will not be available.');
      return null;
    }
    if (!polygonAuthConfigId) {
      logger.warn(
        '[Financial Analyst] COMPOSIO_POLYGON_AUTH_CONFIG_ID not found. Polygon tools will not be available.'
      );
      return null;
    }

    logger.info('[Financial Analyst] Initializing Polygon (Massive) tools via Composio');
    return createComposioTool({
      userId,
      toolkits: [
        {
          name: 'POLYGON',
          authType: 'api_key',
          authConfigId: polygonAuthConfigId,
          apiKey: massiveApiKey,
        },
      ],
      episodeId,
      autoAuthorize: true,
    });
  })();

  return {
    tools: mcpTools.tools,
    lifecycle: {
      init: async () => {
        // Initialize SEC Edgar MCP tools
        await mcpTools.lifecycle.init();

        // Initialize Polygon Composio tools if available
        if (composioTools) {
          await composioTools.lifecycle.init();

          // Merge Polygon tools into the main tools object
          Object.assign(mcpTools.tools, composioTools.tools);

          // Log available Polygon tools
          const polygonToolCount = Object.keys(composioTools.tools).length;
          logger.info(`[Financial Analyst] Added ${polygonToolCount} Polygon tool(s)`);
        }
      },
      reset: async () => {
        // Reset MCP tools
        await mcpTools.lifecycle.reset();

        // Reset Composio tools if available
        if (composioTools) {
          await composioTools.lifecycle.reset();
        }
      },
    },
  };
};
