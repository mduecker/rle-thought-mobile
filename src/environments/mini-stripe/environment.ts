import type { EnvironmentConfig } from '@packages/rle/framework/types';
import type { StripeMockSeedData } from '@packages/rle/framework/environment/tools/stripe-mock';
import { randomUUID } from 'node:crypto';
import { createStripeMockTool } from '@packages/rle/framework/environment/tools/stripe-mock';
import { createMiniStripeAgent } from './agent';
import { MINI_STRIPE_SEED_DATA } from './data';

/**
 * Configuration options for mini-stripe environment
 */
export interface MiniStripeEnvironmentConfig {
  episodeId?: string;
  seedData?: StripeMockSeedData;
}

/**
 * Create Mini-Stripe Environment
 *
 * Example environment demonstrating Stripe-inspired payment API simulation.
 *
 * Features:
 * - Stateful customer, invoice, payment, and payment method management
 * - Business logic for invoice status transitions
 * - Payment processing with balance updates
 * - Comprehensive error handling
 *
 * @param config - Optional configuration
 * @returns Environment configuration
 */
export const createMiniStripeEnvironment = (config?: MiniStripeEnvironmentConfig): EnvironmentConfig => {
  const episodeId = config?.episodeId ?? randomUUID();

  // Create framework tool with seed data
  const toolFactory = createStripeMockTool({
    episodeId,
    seedData: config?.seedData ?? MINI_STRIPE_SEED_DATA,
    currency: 'usd',
    features: {
      enablePaymentMethods: true,
      enableTax: true,
    },
  });

  // Create agent with tools
  const agent = createMiniStripeAgent(toolFactory.tools);

  return {
    name: 'mini-stripe',
    agent,
    tools: toolFactory.tools,
    lifecycle: toolFactory.lifecycle,
    toolVerifiers: {},
    episodeId,
  };
};
