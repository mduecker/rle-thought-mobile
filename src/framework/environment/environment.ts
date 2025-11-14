import type { Agent, Grader, RunResult, Task, ToolLifecycle } from '@packages/rle/framework/types';
import type { ToolSet } from 'ai';
import { randomUUID } from 'node:crypto';
import { createRunResult } from './result';

export const environment = (
  name: string,
  {
    agent,
    tools,
    grader,
    lifecycle,
  }: {
    agent: Agent;
    tools: ToolSet;
    grader: Grader;
    lifecycle: ToolLifecycle;
  }
) => {
  return {
    name,
    agent,
    tools,
    grader,
    lifecycle,
    /**
     * Runs the evaluation k times (default 1) and aggregates results
     */
    run: async (task: Task): Promise<RunResult> => {
      const id = randomUUID();

      // Capture initial states from lifecycle (after init has been called)
      const initialStates = lifecycle.getState ? await lifecycle.getState() : {};
      // console.log('Initial states: \n', JSON.stringify(initialStates, null, 2));

      // Run the agent for this task
      const result = await agent.run(task);

      // Capture final states after agent execution
      const finalStates = lifecycle.getState ? await lifecycle.getState() : {};
      // console.log('Final states: \n', JSON.stringify(finalStates, null, 2));

      const graderResult = await grader.run({
        taskId: id,
        taskPrompt: task.prompt,
        trajectory: result.trajectory,
        observation: result.text,
        initialStates: initialStates as unknown as Record<string, unknown>,
        finalStates: finalStates as unknown as Record<string, unknown>,
      });

      // console.log('Grader result: \n', JSON.stringify(graderResult, null, 2));

      return createRunResult({
        runId: id,
        trajectory: result.trajectory,
        observation: result.text,
        error: null,
        reward: graderResult.score,
        verifiers: graderResult,
      });
    },
  };
};
