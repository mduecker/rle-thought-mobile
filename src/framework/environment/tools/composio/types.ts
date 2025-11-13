import type { Composio } from '@composio/core';
import type { VercelProvider } from '@composio/vercel';
import type { ToolSet } from 'ai';

/**
 * Configuration for a Composio toolkit
 */
export type ComposioToolkitConfig =
  | {
      /** Name of the toolkit (e.g., 'POLYGON') */
      name: string;
      /** Auth config ID from Composio dashboard (required, e.g., 'ac_...') */
      authConfigId: string;
      /** Authentication type: 'api_key' */
      authType: 'api_key';
      /** API key for the toolkit */
      apiKey?: string;
      /** Generic API key for the toolkit */
      genericApiKey?: string;
    }
  | {
      /** Name of the toolkit (e.g., 'GMAIL', 'LINEAR', 'GITHUB') */
      name: string;
      /** Auth config ID from Composio dashboard (required, e.g., 'ac_...') */
      authConfigId: string;
      /** Authentication type: 'bearer_token' */
      authType: 'bearer_token';
      /** Bearer token for the toolkit (required for 'bearer_token' auth type like Gmail) */
      bearerToken: string;
    };

/**
 * Options for creating Composio tool
 */
export type ComposioToolOptions = {
  /** Composio API key (defaults to COMPOSIO_API_KEY env var) */
  apiKey?: string;
  /** User ID for tool authorization */
  userId: string;
  /** Array of toolkit names or configurations to authorize and use */
  toolkits: Array<ComposioToolkitConfig>;
  /** Unique identifier for this episode/run */
  episodeId: string;
  /** Whether to automatically start authorization flow during init (default: true) */
  autoAuthorize?: boolean;
};

/**
 * Connection information for a toolkit
 */
export type ComposioConnection = {
  /** Toolkit name */
  toolkit: string;
  /** Whether the connection is active */
  isConnected: boolean;
  /** Connection ID */
  connectionId: string;
  /** Connection status from Composio */
  status: string;
};

/**
 * Internal state for Composio tool
 */
export type ComposioToolState = {
  /** Composio client instance */
  composio: Composio<VercelProvider>;
  /** User ID for this session */
  userId: string;
  /** Connection information for each toolkit */
  connections: ComposioConnection[];
  /** Combined tools from all toolkits */
  tools: ToolSet;
};
