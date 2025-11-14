import type { ToolSet } from 'ai';

/**
 * Episode context passed to tool factories
 */
export type EpisodeContext = {
  /** Unique identifier for this episode/run */
  id: string;
};

/**
 * Lifecycle hooks for stateful tools
 */
export type ToolLifecycle<TState = unknown> = {
  /**
   * Initialize tool state (create temp directories, load data, etc.)
   * Called once before the agent starts using the tools
   */
  init: () => Promise<void>;

  /**
   * Clean up tool state (remove temp directories, close connections, etc.)
   * Called after the agent finishes using the tools
   */
  reset: () => Promise<void>;

  /**
   * Optional: Export tool artifacts (files, logs, etc.)
   * Called after the episode completes but before reset
   */
  export?: (outputDir: string) => Promise<Array<{ filename: string; absolutePath: string }>>;

  /**
   * Optional: Get current state (for debugging/inspection)
   */
  getState?: () => Promise<TState>;
};

/**
 * Result of creating a stateful tool
 */
export type StatefulToolFactory<TState = unknown> = {
  /** AI SDK v5 compatible tools that can be passed to generateText() */
  tools: ToolSet;

  /** Lifecycle hooks for managing tool state */
  lifecycle: ToolLifecycle<TState>;
};

export type ToolStateManager<TState = unknown> = {
  getState: () => Promise<TState>;
  setState: (state: TState | ((prev: TState) => TState)) => void;
  export?: (outputDir: string) => Promise<Array<{ filename: string; absolutePath: string }>>;
  cleanup: () => Promise<void>;
};
