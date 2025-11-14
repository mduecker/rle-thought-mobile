import type { ToolSet } from 'ai';
import type { Agent } from './agent';
import type { Task } from './dataset';
import type { RunResult } from './result';
import type { ToolLifecycle } from './tools';
import type { ToolVerifiers } from './verifier';
/**
 * Environment configuration
 */
export type EnvironmentConfig = {
  name: string;
  agent: Agent;
  tools: ToolSet;
  lifecycle: ToolLifecycle;
  episodeId: string;
  toolVerifiers: Record<string, ToolVerifiers<unknown>>;
};

/**
 * Environment instance
 */
export type Environment = {
  episodeId: string;
  name: string;
  agent: Agent;
  tools: ToolSet;
  toolVerifiers: Record<string, ToolVerifiers<unknown>>;
  lifecycle: ToolLifecycle;
  run: (task: Task) => Promise<RunResult>;
};
