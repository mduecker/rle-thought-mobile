import type { RunResult, VerifierSetResult } from '@packages/rle/framework/types';
import type { StepResult, ToolSet } from 'ai';

export const createRunResult = (result: {
  runId: string;
  trajectory: Array<StepResult<ToolSet>>;
  observation: string;
  error: string | null;
  reward: number;
  verifiers: VerifierSetResult;
}): RunResult => {
  // TODO: return an object to handle the result data as well
  // Such as writers
  return result;
};
