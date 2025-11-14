import type { StatefulToolFactory } from '@packages/rle/framework/types';
import type { ToolSet } from 'ai';
import type { ComposioConnection, ComposioToolOptions, ComposioToolState } from './types';
import { AuthScheme, Composio } from '@composio/core';
import { VercelProvider } from '@composio/vercel';
import { logger } from '@packages/telemetry';

export type { ComposioConnection, ComposioToolkitConfig, ComposioToolOptions, ComposioToolState } from './types';

const HAI_COMPOSIO_USER_ID = 'ai@joinhandshake.com';

/**
 * Create a Composio tool with lifecycle management (API Key & Bearer Token authentication only)
 *
 * This tool connects to Composio and makes authenticated tools from specified
 * toolkits available to the agent using API Key or Bearer Token authentication.
 *
 * @example
 * ```ts
 * // Polygon toolkit with API Key
 * const composioTools = createComposioTool({
 *   userId: HAI_COMPOSIO_USER_ID,
 *   toolkits: [
 *     {
 *       name: 'POLYGON',
 *       authType: 'api_key',
 *       authConfigId: 'ac_your_config_id',
 *       apiKey: process.env.POLYGON_API_KEY,
 *     },
 *   ],
 *   episodeId: 'abc123',
 * });
 *
 * // Gmail toolkit with Bearer Token
 * const composioTools = createComposioTool({
 *   userId: HAI_COMPOSIO_USER_ID,
 *   toolkits: [
 *     {
 *       name: 'GMAIL',
 *       authType: 'bearer_token',
 *       authConfigId: 'ac_gmail_config',
 *       bearerToken: process.env.GMAIL_BEARER_TOKEN,
 *     },
 *   ],
 *   episodeId: 'abc123',
 * });
 *
 * // Multiple toolkits
 * const composioTools = createComposioTool({
 *   userId: HAI_COMPOSIO_USER_ID,
 *   toolkits: [
 *     {
 *       name: 'POLYGON',
 *       authType: 'api_key',
 *       authConfigId: 'ac_polygon',
 *       apiKey: process.env.POLYGON_API_KEY,
 *     },
 *     {
 *       name: 'GMAIL',
 *       authType: 'bearer_token',
 *       authConfigId: 'ac_gmail',
 *       bearerToken: process.env.GMAIL_BEARER_TOKEN,
 *     },
 *   ],
 *   episodeId: 'abc123',
 * });
 * ```
 */
export const createComposioTool = (options: ComposioToolOptions): StatefulToolFactory<ComposioToolState> => {
  const { apiKey, userId, toolkits, autoAuthorize = true } = options;

  const stateContainer = { current: null as ComposioToolState | null };

  // Create tools object that will be populated during init
  const tools: ToolSet = {};

  return {
    tools,
    lifecycle: {
      init: async () => {
        try {
          // Initialize Composio client with Vercel AI SDK provider
          const composio = new Composio({
            apiKey: apiKey ?? process.env.COMPOSIO_API_KEY,
            provider: new VercelProvider(),
          });

          logger.info('[Composio] Initializing Composio client');

          const connections: ComposioConnection[] = [];
          const allTools: ToolSet = {};

          if (autoAuthorize) {
            // Authorize and get tools for each toolkit using API Key or Bearer Token authentication
            for (const config of toolkits) {
              try {
                logger.info(`[Composio] Authorizing toolkit: ${config.name} (auth type: ${config.authType})`);

                // Validate required parameters
                if (!config.authConfigId) {
                  throw new Error(`Auth config ID is required for ${config.name}`);
                }

                // Check if connection already exists for this user and auth config
                // This prevents multiple connection errors
                const connectionInfo = await (async (): Promise<ComposioConnection> => {
                  logger.info(`[Composio] Checking for existing connections for ${config.name}`);

                  const existingConnections = await composio.connectedAccounts.list({
                    userIds: [HAI_COMPOSIO_USER_ID],
                  });

                  // Find existing connection for this auth config
                  const existingConnection = existingConnections.items?.find(
                    conn => conn.authConfig.id === config.authConfigId
                  );
                  if (existingConnection) {
                    logger.info(
                      `[Composio] Found existing connection for ${config.name}. Reusing connection: ${existingConnection.id}`
                    );

                    return {
                      toolkit: config.name,
                      isConnected: existingConnection.status === 'ACTIVE',
                      connectionId: existingConnection.id ?? '',
                      status: existingConnection.status ?? 'UNKNOWN',
                    };
                  }

                  // No existing connection, create new one
                  logger.info(`[Composio] No existing connection found. Creating new connection for ${config.name}`);

                  switch (config.authType) {
                    case 'api_key': {
                      // API Key authentication (e.g., Polygon)
                      if (!config.apiKey && !config.genericApiKey) {
                        throw new Error(`API key is required for ${config.name}`);
                      }

                      logger.info(`[Composio] Using API Key authentication for ${config.name}`);
                      const authConfigParams = {
                        ...(config.genericApiKey ? { generic_api_key: config.genericApiKey } : {}),
                        ...(config.apiKey ? { api_key: config.apiKey } : {}),
                      };
                      const authConfig = AuthScheme.APIKey(authConfigParams);
                      const connectionRequest = await composio.connectedAccounts.initiate(userId, config.authConfigId, {
                        config: authConfig,
                      });

                      logger.info(
                        `[Composio] API Key authentication complete for ${config.name}. Status: ${connectionRequest.status}`
                      );

                      return {
                        toolkit: config.name,
                        isConnected: connectionRequest.status === 'ACTIVE',
                        connectionId: connectionRequest.id ?? '',
                        status: connectionRequest.status ?? 'UNKNOWN',
                      };
                    }
                    case 'bearer_token': {
                      const bearerToken = config.bearerToken;

                      // Bearer Token authentication (e.g., Gmail)
                      if (!bearerToken) {
                        throw new Error(`Bearer token is required for ${config.name}`);
                      }

                      logger.info(`[Composio] Using Bearer Token authentication for ${config.name}`);

                      const authConfig = AuthScheme.BearerToken({ token: bearerToken });
                      const connectionRequest = await composio.connectedAccounts.initiate(userId, config.authConfigId, {
                        config: authConfig,
                      });

                      logger.info(
                        `[Composio] Bearer Token authentication complete for ${config.name}. Status: ${connectionRequest.status}`
                      );

                      return {
                        toolkit: config.name,
                        isConnected: connectionRequest.status === 'ACTIVE',
                        connectionId: connectionRequest.id ?? '',
                        status: connectionRequest.status ?? 'UNKNOWN',
                      };
                    }
                    default:
                      throw new Error('Unsupported auth type', { cause: config });
                  }
                })();

                connections.push(connectionInfo);

                // Get tools for this toolkit
                logger.info(`[Composio] Fetching tools for ${config.name}`);
                const toolkitTools = await composio.tools.get(userId, { toolkits: [config.name] });

                // Add tools to the collection
                const toolKeys = Object.keys(toolkitTools);
                for (const toolKey of toolKeys) {
                  const tool = toolkitTools[toolKey];
                  if (!tool) continue;

                  // Check for name collision
                  if (toolKey in allTools) {
                    const prefixedKey = `${config.name.toLowerCase()}_${toolKey}`;
                    logger.warn(
                      `[Composio] Tool name collision: '${toolKey}' from ${config.name}. Prefixing as '${prefixedKey}'`
                    );
                    allTools[prefixedKey] = tool;
                  } else {
                    allTools[toolKey] = tool;
                  }
                }

                logger.info(`[Composio] Added ${toolKeys.length} tool(s) from ${config.name}`);
              } catch (error) {
                const errorMessage = error instanceof Error ? error.message : String(error);
                logger.error(`[Composio] Failed to authorize toolkit ${config.name}: ${errorMessage}`, undefined);

                // Add failed connection info
                connections.push({
                  toolkit: config.name,
                  isConnected: false,
                  connectionId: '',
                  status: 'FAILED',
                });
                // Continue with other toolkits even if one fails
              }
            }
          } else {
            logger.info(
              '[Composio] Auto-authorization disabled. Manual authorization not yet implemented for API Key/Bearer Token auth.'
            );
          }

          stateContainer.current = {
            composio,
            userId,
            connections,
            tools: allTools,
          };

          // Populate the tools object with all discovered tools
          Object.assign(tools, allTools);

          logger.info(`[Composio] Initialized with ${Object.keys(allTools).length} total tool(s)`);
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          logger.error(`[Composio] Failed to initialize: ${errorMessage}`, undefined);
          throw error;
        }
      },
      reset: async () => {
        if (!stateContainer.current) return;

        logger.info('[Composio] Resetting Composio tool state');

        stateContainer.current = null;

        // Clear the tools object
        for (const key of Object.keys(tools)) {
          delete tools[key];
        }

        logger.info('[Composio] Reset complete');
      },
      getState: () => Promise.resolve(stateContainer.current as ComposioToolState),
    },
  };
};
