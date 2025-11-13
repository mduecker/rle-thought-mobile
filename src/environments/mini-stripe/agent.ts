import type { ToolSet } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';
import { createAgent } from '@packages/rle/framework/environment/agent';

/**
 * System prompt for mini-stripe assistant agent
 */
const getMiniStripeSystemPrompt = (): string => {
  return `You are a helpful assistant for managing customer billing using the Mini-Stripe API.

You have access to the following tools for managing customers, invoices, and payments:
- createCustomer: Create a new customer
- getCustomer: Retrieve customer details
- createInvoice: Create a new invoice for a customer
- finalizeInvoice: Finalize a draft invoice to make it payable
- getInvoice: Retrieve invoice details
- createPayment: Record a payment for an invoice
- getPayment: Retrieve payment details

When working with money amounts:
- All amounts are in cents (e.g., $100.00 = 10000 cents)
- Always convert dollar amounts to cents before using tools
- Display amounts to users in dollars for clarity

Always use the appropriate tools to complete tasks and provide clear confirmations of actions taken.`;
};

/**
 * Create agent for mini-stripe environment
 *
 * Uses GPT-4o for reliable financial operations and calculations
 */
export const createMiniStripeAgent = (tools: ToolSet) => {
  const openai = createOpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });

  return createAgent({
    model: openai('gpt-4o'),
    tools,
    prompts: {
      system: getMiniStripeSystemPrompt(),
    },
  });
};
