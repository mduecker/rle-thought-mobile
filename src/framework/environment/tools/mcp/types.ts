import type { experimental_MCPClient as MCPClient } from '@ai-sdk/mcp';
import type { ToolSet } from 'ai';

/**
 * STDIO transport configuration for local MCP servers
 */
export type MCPStdioConfig = {
  type: 'stdio';
  /** Command to execute (e.g., 'docker', 'node', 'python') */
  command: string;
  /** Arguments for the command */
  args: string[];
  /** Optional environment variables */
  env?: Record<string, string>;
};

/**
 * HTTP transport configuration for remote MCP servers
 */
export type MCPHttpConfig = {
  type: 'http';
  /** HTTP MCP server URL */
  url: string;
  /** Optional HTTP headers for authentication */
  headers?: Record<string, string>;
  /** Optional URL query parameters for authentication (e.g., api_key) */
  queryParams?: Record<string, string>;
};

/**
 * Configuration for a single MCP server
 */
export type MCPServerConfig = MCPStdioConfig | MCPHttpConfig;

/**
 * Options for creating MCP tool
 */
export type MCPToolOptions = {
  /** Array of MCP server configurations (HTTP URLs or STDIO configs) */
  servers: Array<string | MCPServerConfig>;
  /** Unique identifier for this episode/run */
  episodeId: string;
};

/**
 * Internal state for MCP tool
 */
export type MCPToolState = {
  /** MCP clients for each server */
  clients: MCPClient[];
  /** Combined tools from all servers */
  tools: ToolSet;
};
