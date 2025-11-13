import type { experimental_MCPClient as MCPClient } from '@ai-sdk/mcp';
import type { ToolSet } from 'ai';
import type { MCPHttpConfig, MCPServerConfig, MCPStdioConfig } from './types';
import { experimental_createMCPClient as createMCPClient } from '@ai-sdk/mcp';
import { Experimental_StdioMCPTransport } from '@ai-sdk/mcp/mcp-stdio';
import { logger } from '@packages/telemetry';

/**
 * Result of connecting to an MCP server
 */
type ServerConnectionResult = {
  client: MCPClient;
  tools: ToolSet;
  serverLabel: string;
};

/**
 * Normalizes a server config (string or object) into a standard MCPServerConfig
 */
export const normalizeServerConfig = (config: string | MCPServerConfig): MCPServerConfig => {
  return typeof config === 'string' ? { type: 'http' as const, url: config } : config;
};

/**
 * Creates a server label for logging purposes
 */
export const createServerLabel = (config: MCPServerConfig): string => {
  return config.type === 'stdio' ? `${config.command} ${config.args.join(' ')}` : config.url;
};

/**
 * Builds a complete URL with query parameters if provided
 */
const buildHttpUrl = (config: MCPHttpConfig): string => {
  const { url: baseUrl, queryParams } = config;

  if (!queryParams || Object.keys(queryParams).length === 0) {
    return baseUrl;
  }

  const url = new URL(baseUrl);
  for (const [key, value] of Object.entries(queryParams)) {
    url.searchParams.set(key, value);
  }
  return url.toString();
};

/**
 * Creates an MCP client for STDIO transport
 */
const createStdioClient = async (config: MCPStdioConfig): Promise<MCPClient> => {
  const transport = new Experimental_StdioMCPTransport({
    command: config.command,
    args: config.args,
    env: config.env,
  });

  return await createMCPClient({ transport });
};

/**
 * Creates an MCP client for HTTP transport
 */
const createHttpClient = async (config: MCPHttpConfig): Promise<MCPClient> => {
  const serverUrl = buildHttpUrl(config);

  return await createMCPClient({
    transport: {
      type: 'http',
      url: serverUrl,
      ...(config.headers ? { headers: config.headers } : {}),
    },
  });
};

/**
 * Creates an MCP client based on the transport type
 */
export const createMCPClientForConfig = async (config: MCPServerConfig): Promise<MCPClient> => {
  return config.type === 'stdio' ? await createStdioClient(config) : await createHttpClient(config);
};

/**
 * Resolves tool name conflicts by prefixing with server index
 */
export const resolveToolName = (
  toolKey: string,
  existingTools: ToolSet,
  serverIndex: number,
  serverLabel: string
): string => {
  if (!(toolKey in existingTools)) {
    return toolKey;
  }

  const prefixedKey = `mcp${serverIndex}_${toolKey}`;
  logger.warn(`[MCP] Tool name collision: '${toolKey}' from ${serverLabel}. Prefixing as '${prefixedKey}'`);
  return prefixedKey;
};

/**
 * Adds tools from a server to the combined tools object, handling name collisions
 */
export const addServerTools = (
  serverTools: ToolSet,
  allTools: ToolSet,
  serverIndex: number,
  serverLabel: string
): void => {
  const toolKeys = Object.keys(serverTools);

  for (const toolKey of toolKeys) {
    const tool = serverTools[toolKey];
    if (!tool) continue;

    const resolvedKey = resolveToolName(toolKey, allTools, serverIndex, serverLabel);
    allTools[resolvedKey] = tool;
  }
};

/**
 * Connects to a single MCP server and returns the client and tools
 */
export const connectToServer = async (serverConfig: string | MCPServerConfig): Promise<ServerConnectionResult> => {
  const config = normalizeServerConfig(serverConfig);
  const serverLabel = createServerLabel(config);

  logger.info(`[MCP] Connecting to ${config.type === 'stdio' ? 'STDIO' : 'HTTP'} server: ${serverLabel}`);

  const client = await createMCPClientForConfig(config);
  const tools = await client.tools();

  logger.info(`[MCP] Connected to ${serverLabel} with ${Object.keys(tools).length} tool(s)`);

  return { client, tools: tools as ToolSet, serverLabel };
};

/**
 * Safely closes an MCP client with error handling
 */
export const safeCloseClient = async (client: MCPClient, _clientIndex: number): Promise<void> => {
  try {
    await client.close();
    logger.info(`[MCP] Closed client ${_clientIndex}`);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.warn(`[MCP] Failed to close client ${_clientIndex}: ${errorMessage}`);
  }
};

/**
 * Gets error label from server config for error logging
 */
export const getServerErrorLabel = (serverConfig: string | MCPServerConfig): string => {
  if (typeof serverConfig === 'string') {
    return serverConfig;
  }
  return serverConfig.type === 'stdio' ? `${serverConfig.command} (STDIO)` : serverConfig.url;
};
