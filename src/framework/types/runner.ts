import type { RunResult } from './result';
import type { FunctionDefinition } from './tools';

/**
 * Configuration for running the environment
 */
export type RunConfig = {
  /** Number of times to run each task and pick the best result (default: 1) */
  passAtK?: number;
  /** Number of tasks to run in parallel (default: 1) */
  parallelization?: number;
  /** Callback for progress updates */
  onProgress?: (completed: number, total: number) => void;
  /** Callback for each task completion */
  onTaskComplete?: (result: TaskResult) => void;
  /** Callback for exporting artifacts after each task */
  onExportArtifacts?: (taskId: string, outputDir: string) => Promise<void>;
};

/**
 * Result for a single task
 */
export type TaskResult = {
  taskId: string;
  bestRun: RunResult;
  allRuns: RunResult[];
  passAtKRuns: number;
};

/**
 * Result of running the environment on a dataset
 */
export type DatasetRunResult = {
  /** Total number of tasks in the dataset */
  totalTasks: number;
  /** Number of tasks completed */
  completedTasks: number;
  /** Number of tasks that failed */
  failedTasks: number;
  /** Average reward across all tasks */
  averageReward: number;
  /** Results for each task */
  taskResults: TaskResult[];
  /** Metadata about the run */
  metadata: {
    startTime: number;
    endTime: number;
    durationMs: number;
    passAtK: number;
    parallelization: number;
    availableTools: FunctionDefinition[];
  };
};
