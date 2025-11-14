import type { EnvironmentConfig } from '@packages/rle/framework/types';
import { randomUUID } from 'node:crypto';
import { createFinancialAnalystAgent } from './agent';
import { createFinancialAnalystTools } from './tools';

/**
 * Create Financial Analyst Environment
 *
 * Tests an AI agent's ability to analyze SEC filings using MCP tools
 *
 * The environment is dataset-independent. Verifiers are defined per-task in the dataset.
 *
 * @param episodeId - Optional episode ID for tool isolation. If not provided, generates a unique ID.
 */
export const createFinancialAnalystEnvironment = (episodeId?: string): EnvironmentConfig => {
  const id = episodeId ?? randomUUID();

  // Create tools with lifecycle management (SEC Edgar MCP)
  const toolFactory = createFinancialAnalystTools(id);

  // Create agent with tools
  const agent = createFinancialAnalystAgent(toolFactory.tools);

  return {
    name: 'financial-analyst',
    agent,
    tools: toolFactory.tools,
    lifecycle: toolFactory.lifecycle,
    toolVerifiers: {},
    episodeId: id,
  };
};
