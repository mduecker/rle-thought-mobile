import type { StatefulToolFactory } from '@packages/rle/framework/types';
import type { ToolSet } from 'ai';
import type { MCPToolOptions, MCPToolState } from './types';
import { logger } from '@packages/telemetry';
import { addServerTools, connectToServer, getServerErrorLabel, safeCloseClient } from './utils';

export type { MCPHttpConfig, MCPServerConfig, MCPStdioConfig, MCPToolOptions, MCPToolState } from './types';

/**
 * Create an MCP tool with lifecycle management for multiple HTTP MCP servers
 *
 * This tool connects to one or more MCP servers via HTTP and makes their tools
 * available to the agent. Uses schema discovery for automatic tool inference.
 *
 * Note: The experimental MCP SDK uses error union types. All operations are wrapped
 * in try-catch blocks to handle these properly, following the recommended pattern
 * from AI SDK v5 MCP documentation.
 *
 * @example
 * ```ts
 * // Simple usage with URLs only
 * const mcpTools = createMCPTool({
 *   servers: ['https://mcp-server.com/mcp'],
 *   episodeId: 'abc123',
 * });
 *
 * // With authentication headers
 * const mcpTools = createMCPTool({
 *   servers: [
 *     {
 *       url: 'https://mcp-server.com/mcp',
 *       headers: { 'Authorization': 'Bearer token' }
 *     }
 *   ],
 *   episodeId: 'abc123',
 * });
 *
 * // With query parameter auth (e.g., Smithery)
 * const mcpTools = createMCPTool({
 *   servers: [
 *     {
 *       url: 'https://server.smithery.ai/@user/server/mcp',
 *       queryParams: { 'api_key': 'YOUR_API_KEY' }
 *     }
 *   ],
 *   episodeId: 'abc123',
 * });
 *
 * // With STDIO transport (local servers, e.g., Docker)
 * const mcpTools = createMCPTool({
 *   servers: [
 *     {
 *       type: 'stdio',
 *       command: 'docker',
 *       args: ['run', '-i', '--rm', 'mcp-server:latest'],
 *       env: { API_KEY: 'value' }
 *     }
 *   ],
 *   episodeId: 'abc123',
 * });
 * ```
 */
/**
 * Connection result from a single server
 */
type ConnectionResult =
  | {
      readonly success: true;
      readonly client: MCPToolState['clients'][number];
      readonly tools: ToolSet;
    }
  | {
      readonly success: false;
    };

/**
 * Attempts to connect to a single server and returns a result
 */
const tryConnectToServer = async (serverConfig: MCPToolOptions['servers'][number]): Promise<ConnectionResult> => {
  try {
    const { client, tools } = await connectToServer(serverConfig);
    return { success: true, client, tools };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    const label = getServerErrorLabel(serverConfig);
    logger.error(`[MCP] Failed to connect to ${label}: ${errorMessage}`, undefined);
    return { success: false };
  }
};

/**
 * Initializes connections to all servers and returns combined state
 */
const initializeServers = async (servers: MCPToolOptions['servers']): Promise<MCPToolState> => {
  const results = await Promise.all(servers.map(serverConfig => tryConnectToServer(serverConfig)));

  // Separate successful connections using functional approach
  const { clients, toolsList } = results.reduce(
    (acc, result) => {
      if (result.success) {
        return {
          clients: [...acc.clients, result.client],
          toolsList: [...acc.toolsList, result.tools],
        };
      }
      return acc;
    },
    { clients: [], toolsList: [] } as { clients: MCPToolState['clients']; toolsList: ToolSet[] }
  );

  // Combine all tools, handling name collisions
  const allTools: ToolSet = {};
  toolsList.forEach((serverTools, index) => {
    addServerTools(serverTools, allTools, index, `server-${index}`);
  });

  logger.info(`[MCP] Initialized ${clients.length} client(s) with ${Object.keys(allTools).length} total tool(s)`);

  return { clients, tools: allTools };
};

/**
 * Closes all MCP clients safely
 */
const closeAllClients = async (clients: MCPToolState['clients']): Promise<void> => {
  await Promise.all(clients.map((client, index) => safeCloseClient(client, index)));
};

/**
 * Clears all tools from a ToolSet object
 */
const clearTools = (tools: ToolSet): void => {
  for (const key of Object.keys(tools)) {
    delete tools[key];
  }
};

export const createMCPTool = (options: MCPToolOptions): StatefulToolFactory<MCPToolState> => {
  const { servers } = options;

  // Create tools object that will be populated during init
  const tools: ToolSet = {};

  // State container using closure with getter/setter pattern
  const stateContainer = (() => {
    const state = { current: null as MCPToolState | null };
    return {
      get: (): MCPToolState | null => state.current,
      set: (newState: MCPToolState | null): void => {
        state.current = newState;
      },
    };
  })();

  return {
    tools,
    lifecycle: {
      init: async () => {
        const state = await initializeServers(servers);
        stateContainer.set(state);

        // Populate the tools object with all discovered tools
        Object.assign(tools, state.tools);
      },
      reset: async () => {
        const state = stateContainer.get();
        if (!state) return;

        // Close all MCP client connections
        await closeAllClients(state.clients);

        stateContainer.set(null);
        clearTools(tools);
      },
      getState: () => Promise.resolve(stateContainer.get() as MCPToolState),
    },
  };
};
