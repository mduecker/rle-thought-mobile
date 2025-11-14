import type {
  DataPoint,
  DatasetRunResult,
  EnvironmentConfig,
  RunConfig,
  RunResult,
  TaskResult,
} from '@packages/rle/framework/types';
import type { StepResult, ToolSet } from 'ai';
import { parallel } from 'radash';
import { createRubricGrader, validateDatasetVerifiers } from './grader';
import { environment } from './index';
import { createRunResult } from './result';

/**
 * Runs a single task k times and returns all results
 */
const runTaskWithPassAtK = async (env: EnvironmentConfig, dataPoint: DataPoint, k: number): Promise<RunResult[]> => {
  const results: RunResult[] = [];

  for (let i = 0; i < k; i++) {
    try {
      validateDatasetVerifiers(dataPoint.verifiers, env.toolVerifiers);
      // Initialize environment tools
      await env.lifecycle.init();

      // Build verifiers from the task's configuration
      const grader = createRubricGrader(dataPoint.verifiers, env.toolVerifiers);

      // Create environment instance for this task with the verifiers
      const taskEnv = environment(env.name, {
        agent: env.agent,
        tools: env.tools,
        grader,
        lifecycle: env.lifecycle,
      });

      // Run the task
      const result = await taskEnv.run({ prompt: dataPoint.prompt });
      results.push(result);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      const errorResult = createRunResult({
        runId: `${dataPoint.taskId}-${i}-error`,
        trajectory: [] as Array<StepResult<ToolSet>>,
        observation: '',
        error: errorMessage,
        reward: 0,
        verifiers: { score: 0, verifierResults: [] },
      });
      results.push(errorResult);
    } finally {
      // Clean up environment tools
      await env.lifecycle.reset();
    }
  }

  return results;
};

/**
 * Selects the best run from multiple runs based on reward
 */
const selectBestRun = (runs: RunResult[]): RunResult => {
  return runs.reduce((best, current) => (current.reward > best.reward ? current : best));
};

/**
 * Runs an environment on a dataset with comprehensive configuration options.
 * This is the main entry point for running evaluations.
 *
 * Each task in the dataset can have its own verifier configuration, making the
 * environment truly dataset-independent.
 *
 * @param env - The environment to run (includes agent, tools, and lifecycle)
 * @param dataset - Array of data points to evaluate
 * @param config - Configuration options for the run
 * @param config.passAtK - Number of times to run each task and pick the best result (default: 1)
 * @param config.parallelization - Number of tasks to run in parallel (default: 1)
 * @param config.onProgress - Callback for progress updates
 * @param config.onTaskComplete - Callback for each task completion
 * @returns Aggregated results for the entire dataset
 *
 * @example
 * ```ts
 * // Run with defaults (1 task at a time, 1 run per task)
 * const results = await run(environment, dataset);
 *
 * // Run with pass@3 and 5 tasks in parallel
 * const results = await run(environment, dataset, {
 *   passAtK: 3,
 *   parallelization: 5,
 *   onProgress: (completed, total) => console.log(`${completed}/${total}`),
 *   onTaskComplete: (result) => console.log(`Task ${result.taskId}: ${result.bestRun.reward}`)
 * });
 * ```
 */
export const run = async (
  env: EnvironmentConfig,
  dataset: DataPoint[],
  config: RunConfig = {}
): Promise<DatasetRunResult> => {
  const passAtK = config.passAtK ?? 1;
  const parallelization = config.parallelization ?? 1;
  const startTime = Date.now();

  let completedCount = 0;

  // Run tasks in parallel with the specified parallelization limit
  const taskResults = await parallel(parallelization, dataset, async (dataPoint: DataPoint) => {
    // Run the task k times
    const allRuns = await runTaskWithPassAtK(env, dataPoint, passAtK);

    // Select the best run
    const bestRun = selectBestRun(allRuns);

    const taskResult: TaskResult = {
      taskId: dataPoint.taskId,
      bestRun,
      allRuns,
      passAtKRuns: passAtK,
    };

    // Call progress callbacks
    completedCount++;
    config.onProgress?.(completedCount, dataset.length);
    config.onTaskComplete?.(taskResult);

    return taskResult;
  });

  const endTime = Date.now();

  // Calculate statistics
  const completedTasks = taskResults.filter(r => r.bestRun.error === null).length;
  const failedTasks = taskResults.filter(r => r.bestRun.error !== null).length;
  const totalReward = taskResults.reduce((sum, r) => sum + r.bestRun.reward, 0);
  const averageReward = totalReward / taskResults.length;

  return {
    totalTasks: dataset.length,
    completedTasks,
    failedTasks,
    averageReward,
    taskResults,
    metadata: {
      startTime,
      endTime,
      durationMs: endTime - startTime,
      passAtK,
      parallelization,
    },
  };
};

/**
 * Runs an agent in an environment with a single prompt, no verifiers.
 * This is useful for quick interactive testing.
 *
 * @param env - The environment to run (includes agent, tools, and lifecycle)
 * @param prompt - The user prompt to execute
 * @returns The agent's response text
 *
 * @example
 * ```ts
 * const response = await runPrompt(environment, "What is the weather today?");
 * console.log(response);
 * ```
 */
export const runPrompt = async (env: EnvironmentConfig, prompt: string): Promise<string> => {
  try {
    // Initialize environment tools
    await env.lifecycle.init();

    // Run the agent directly without verifiers
    const result = await env.agent.run({ prompt });

    return result.text;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    throw new Error(`Failed to run prompt: ${errorMessage}`);
  } finally {
    // Clean up environment tools
    await env.lifecycle.reset();
  }
};
