import type { StepResult, ToolSet } from 'ai';
import type { VerifierSetResult } from './verifier';

/**
 * Result of a single run stored in the result.jsonl file
 */
export type RunResult = {
  runId: string;
  trajectory: Array<StepResult<ToolSet>>;
  observation: string;
  error: string | null;
  reward: number;
  verifiers: VerifierSetResult;
};

/**
 * Metadata for the run result stored in the metadata.json file
 */
export type ResultMetadata = {
  id: string;
  taskId: string;
  environment: string;
  agent: string;
  provider: string;
  model: string;
  tools: unknown[];
  verifiers: Record<string, unknown>;
  config: {
    passAtK: number;
    consensus: {
      n: number;
      strategy: 'unanimous' | 'majority';
    };
  };
  timestamp: number;
};
