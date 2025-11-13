import type { ToolSet } from 'ai';
import type { Agent } from './agent';
import type { Task } from './dataset';
import type { RunResult } from './result';
import type { ToolLifecycle } from './tools';
import type { VerifierSet } from './verifier';

/**
 * Environment configuration
 */
export type EnvironmentConfig = {
  name: string;
  agent: Agent;
  tools: ToolSet;
  lifecycle: ToolLifecycle;
  episodeId: string;
};

/**
 * Environment instance
 */
export type Environment = {
  name: string;
  agent: Agent;
  tools: ToolSet;
  verifiers: VerifierSet;
  lifecycle: ToolLifecycle;
  run: (task: Task) => Promise<RunResult>;
};
