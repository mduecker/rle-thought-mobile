import type { LanguageModelV2 } from '@ai-sdk/provider';
import type { Agent, Task } from '@packages/rle/framework/types';
import type { ToolSet } from 'ai';
import { randomUUID } from 'node:crypto';
import { generateText, stepCountIs } from 'ai';

/**
 * Create an agent with the given model, tools, and system prompt
 */
export const createAgent = ({
  model,
  tools,
  prompts,
}: {
  model: LanguageModelV2;
  tools: ToolSet;
  prompts: {
    system: string;
  };
}): Agent => {
  return {
    /**
     * Agent model information
     */
    model,
    /**
     * Agent tools
     */
    tools,
    /**
     * Agent Prompts
     */
    prompts,
    /**
     * Run the agent with the given input
     * @param task - The task to execute
     * @returns The output of the agent
     */
    run: async (task: Task) => {
      const id = randomUUID();

      const { text, steps } = await generateText({
        model,
        tools,
        system: prompts.system,
        prompt: task.prompt,
        stopWhen: stepCountIs(100),
        experimental_telemetry: {
          isEnabled: true,
          functionId: `agent-run-${id}`,
          metadata: {
            runId: [id],
            llm: [model.provider, model.modelId],
          },
        },
      });

      return {
        id,
        text,
        trajectory: steps,
      };
    },
  };
};
