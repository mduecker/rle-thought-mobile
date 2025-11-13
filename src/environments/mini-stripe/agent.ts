import { createOpenAI } from '@ai-sdk/openai';
import type { LanguageModelV1 } from 'ai';

/**
 * Create agent for mini-stripe environment
 *
 * Uses GPT-4o for reliable financial operations and calculations
 */
export const createMiniStripeAgent = (): LanguageModelV1 => {
  const openai = createOpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });

  return openai('gpt-4o', {
    structuredOutputs: true,
  });
};
