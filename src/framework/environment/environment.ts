import type { Agent, RunResult, Task, ToolLifecycle, VerifierSet } from '@packages/rle/framework/types';
import type { ToolSet } from 'ai';
import { randomUUID } from 'node:crypto';
import { createRunResult } from './result';

export const environment = (
  name: string,
  {
    agent,
    tools,
    verifiers,
    lifecycle,
  }: {
    agent: Agent;
    tools: ToolSet;
    verifiers: VerifierSet;
    lifecycle: ToolLifecycle;
  }
) => {
  return {
    name,
    agent,
    tools,
    verifiers,
    lifecycle,
    /**
     * Runs the evaluation k times (default 1) and aggregates results
     */
    run: async (task: Task): Promise<RunResult> => {
      const id = randomUUID();

      // Run the agent for this task
      const result = await agent.run(task);

      // Run the verifier set
      const verifierResult = await verifiers.run({
        taskId: id,
        taskPrompt: task.prompt,
        trajectory: result.trajectory,
        observation: result.text,
      });

      return createRunResult({
        runId: id,
        trajectory: result.trajectory,
        observation: result.text,
        error: null,
        reward: verifierResult.score,
        verifiers: verifierResult,
      });
    },
  };
};
