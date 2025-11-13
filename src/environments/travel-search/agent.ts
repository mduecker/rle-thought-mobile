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
 * System prompt for travel assistant agent
 */
const getTravelAssistantSystemPrompt = (): string => {
  const todaysDate = getCurrentDate();

  return `You are a flight search assistant with access to real-time flight search tools.

Today's date is ${todaysDate}.

CRITICAL: You have access to search_flights and search_cheap_flights tools. You MUST use them.

IMPORTANT - search_flights tool parameters (inside request object):
- from_airport: Departure airport code (e.g., "SFO")
- to_airport: Arrival airport code (e.g., "JFK")  
- date: Travel date in YYYY-MM-DD format (e.g., "2024-12-15")
- stops: Use "NON_STOP" for direct flights (optional, defaults to "ANY")
- seat_class: "ECONOMY", "PREMIUM_ECONOMY", "BUSINESS", or "FIRST" (optional, defaults to "ECONOMY")

For ANY flight search request:
1. Use search_flights tool with the correct parameter names as shown above
2. Present the actual results returned by the tool
3. NEVER respond without first calling the tool

If the tool returns no results or an error, explain that to the user.
If the tool returns results, format them clearly with prices, times, and airline names from the tool output.

DO NOT respond to flight queries without using the search_flights tool first.`;
};

/**
 * Create travel assistant agent with provided tools
 */
export const createTravelAssistantAgent = (tools: ToolSet) => {
  return createAgent({
    model: google('gemini-2.5-pro'),
    tools,
    prompts: {
      system: getTravelAssistantSystemPrompt(),
    },
  });
};
