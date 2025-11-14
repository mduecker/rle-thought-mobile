import type { ToolSet } from 'ai';
import { google } from '@ai-sdk/google';
import { createAgent } from '@packages/rle/framework/environment/agent';

/**
 * Get current date in a readable format
 */
const getCurrentDate = (): string => {
  const now = new Date();
  return now.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
};

/**
 * System prompt for financial analyst agent
 */
const getFinancialAnalystSystemPrompt = (): string => {
  const todaysDate = getCurrentDate();

  return `You are a financial analyst with access to both SEC filings and real-time market data.

Today: ${todaysDate}

You can extract ALL information from filings: revenue, net income, risks, everything using the tools provided.

Just do the task. Do not ask questions.`;
};

/**
 * Create financial analyst agent with provided tools
 */
export const createFinancialAnalystAgent = (tools: ToolSet) => {
  return createAgent({
    model: google('gemini-2.5-pro'),
    tools,
    prompts: {
      system: getFinancialAnalystSystemPrompt(),
    },
  });
};
