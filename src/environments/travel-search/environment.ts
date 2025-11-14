import type { EnvironmentConfig } from '@packages/rle/framework/types';
import { randomUUID } from 'node:crypto';
import { createTravelAssistantAgent } from './agent';
import { createTravelSearchTools } from './tools';

/**
 * Create Travel Search Environment
 *
 * Tests an AI agent's ability to search for flights using MCP tools
 *
 * The environment is dataset-independent. Verifiers are defined per-task in the dataset.
 *
 * @param episodeId - Optional episode ID for tool isolation. If not provided, generates a unique ID.
 */
export const createTravelSearchEnvironment = (episodeId?: string): EnvironmentConfig => {
  const id = episodeId ?? randomUUID();

  // Create tools with lifecycle management (MCP flight search)
  const toolFactory = createTravelSearchTools(id);

  // Create agent with tools
  const agent = createTravelAssistantAgent(toolFactory.tools);

  return {
    name: 'travel-search',
    agent,
    tools: toolFactory.tools,
    lifecycle: toolFactory.lifecycle,
    toolVerifiers: {},
    episodeId: id,
  };
};
