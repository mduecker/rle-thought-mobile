import type { LanguageModelV2 } from '@ai-sdk/provider';
import type { StepResult, ToolSet } from 'ai';
import type { Task } from './dataset';

/**
 * Agent to be used in the environment
 */
export type Agent = {
  model: LanguageModelV2;
  tools: ToolSet;
  prompts: {
    system: string;
  };
  run: (task: Task) => Promise<{
    id: string;
    text: string;
    trajectory: Array<StepResult<ToolSet>>;
  }>;
};
