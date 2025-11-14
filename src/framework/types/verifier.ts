import type { StepResult, ToolSet } from 'ai';
import { z } from 'zod';

/**
 * ============================================================================
 * Configuration Schemas (for external data validation)
 * ============================================================================
 */

/**
 * The evaluation strategy for a rubric criterion.
 * - 'llm-judge': Use an LLM to evaluate by comparing observation to expected answer
 * - 'exact-match': Check if observation exactly matches expected answer
 */
export const criterionEvaluationTypeSchema = z.enum(['llm-judge', 'exact-match']);
export type CriterionEvaluationType = z.infer<typeof criterionEvaluationTypeSchema>;

/**
 * Configuration for a single rubric criterion.
 * Each criterion evaluates a specific aspect of the agent's performance.
 */
export const rubricCriterionConfigSchema = z.object({
  /** Unique identifier for the criterion */
  id: z.string(),
  /** Human-readable name of the criterion */
  name: z.string(),
  /** Description of what this criterion evaluates */
  description: z.string().optional(),
  /** Weight of this criterion in the rubric (will be normalized) */
  weight: z.number().positive(),
  /** How this criterion should be evaluated */
  evaluationType: criterionEvaluationTypeSchema,
});
export type RubricCriterionConfig = z.infer<typeof rubricCriterionConfigSchema>;

/**
 * Configuration for a rubric used by an output verifier.
 * A rubric is a collection of weighted criteria.
 */
export const rubricConfigSchema = z.object({
  /** Unique identifier for the rubric */
  id: z.string(),
  /** Human-readable name of the rubric */
  name: z.string(),
  /** Description of what this rubric evaluates */
  description: z.string().optional(),
  /** Array of criteria with their weights */
  criteria: z.array(rubricCriterionConfigSchema),
});
export type RubricConfig = z.infer<typeof rubricConfigSchema>;

/**
 * Configuration for an output verifier.
 * Output verifiers use LLMs to evaluate agent output quality.
 */
export const outputVerifierConfigSchema = z.object({
  /** Unique identifier for the verifier */
  id: z.string(),
  /** Type discriminator */
  kind: z.literal('output'),
  /** Expected answer string to compare against the LLM output */
  answer: z.string(),
  /** Rubric configuration with weighted criteria */
  rubric: rubricConfigSchema,
});

export type OutputVerifierConfig = z.infer<typeof outputVerifierConfigSchema>;

export const trajectoryVerifierConfigSchema = z.object({
  id: z.string(),
  kind: z.literal('trajectory'),
  config: z.unknown(),
});
export type TrajectoryVerifierConfig = z.infer<typeof trajectoryVerifierConfigSchema>;

/**
 * Configuration for a single state check criterion.
 * Each criterion verifies a specific aspect of tool state.
 */
export const stateCheckCriterionConfigSchema = z.object({
  id: z.string(),
  /** Human-readable name of the criterion */
  name: z.string(),
  /** Description of what this criterion verifies */
  description: z.string().optional(),
  /** Weight of this criterion in the rubric (will be normalized) */
  weight: z.number().positive(),
  /** The name of the tool whose state to verify (e.g., 'email', 'file_explorer') */
  toolName: z.string(),
  /** The name of the verifier function to call from the tool's verifiers */
  verifierFunctionName: z.string(),
  /** Parameters to pass to the verifier function */
  parameters: z.record(z.string(), z.unknown()).optional().default({}),
  /** Expected result from the verifier function */
  expectedResult: z.unknown(),
  /** Comparison strategy - only 'strict' (===) supported for now */
  comparison: z.literal('strict').optional().default('strict'),
});
export type StateCheckCriterionConfig = z.infer<typeof stateCheckCriterionConfigSchema>;

/**
 * Configuration for a state rubric used by a state verifier.
 * A state rubric is a collection of weighted state check criteria.
 */
export const stateRubricConfigSchema = z.object({
  /** Unique identifier for the rubric */
  id: z.string(),
  /** Human-readable name of the rubric */
  name: z.string(),
  /** Description of what this rubric verifies */
  description: z.string().optional(),
  /** Array of state check criteria with their weights */
  criteria: z.array(stateCheckCriterionConfigSchema),
});
export type StateRubricConfig = z.infer<typeof stateRubricConfigSchema>;

export const stateCheckVerifierConfigSchema = z.object({
  id: z.string(),
  kind: z.literal('state'),
  /** Rubric configuration with weighted state check criteria */
  rubric: stateRubricConfigSchema,
});
export type StateCheckVerifierConfig = z.infer<typeof stateCheckVerifierConfigSchema>;

/**
 * Union type for all verifier configurations.
 * Currently only output verifiers are fully implemented.
 */
export const verifierConfigSchema = z.discriminatedUnion('kind', [
  outputVerifierConfigSchema,
  stateCheckVerifierConfigSchema,
  trajectoryVerifierConfigSchema,
]);
export type VerifierConfig = z.infer<typeof verifierConfigSchema>;

/**
 * Configuration for a weighted verifier in a VerifierSet.
 * Contains all information needed to build and weight the verifier.
 */
export const weightedVerifierConfigSchema = z.object({
  verifier: verifierConfigSchema,
  weight: z.number().positive(),
});
export type WeightedVerifierConfig = z.infer<typeof weightedVerifierConfigSchema>;

/**
 * Consensus strategy for running verifiers multiple times
 */
export const consensusStrategySchema = z.enum(['unanimous', 'majority']);
export type ConsensusStrategy = z.infer<typeof consensusStrategySchema>;

/**
 * Serializable configuration for a VerifierSet.
 * Can be stored in JSON and contains all data needed to reconstruct verifiers.
 */
export const graderConfigSchema = z.object({
  /** Array of verifier configurations with their weights */
  verifiers: z.array(weightedVerifierConfigSchema),
  /** Consensus configuration for running verifiers multiple times */
  consensus: z
    .object({
      n: z.number().int().positive(),
      strategy: consensusStrategySchema,
    })
    .optional(),
});
export type GraderConfig = z.infer<typeof graderConfigSchema>;

/**
 * ============================================================================
 * Runtime Types (for function signatures and internal use)
 * ============================================================================
 */

/**
 * A score value between 0 and 1, where 0 is complete failure and 1 is perfect success.
 */
export type Score = number;

/**
 * The type of verification being performed.
 * - 'output': LLM-based evaluation of agent output quality
 * - 'state': Verification of environment state changes
 * - 'trajectory': Analysis of the agent's action sequence
 */
export type VerifierKind = 'output' | 'state' | 'trajectory';

/**
 * Context provided to verifiers containing all information about an agent's execution.
 */
export type GraderCtx = {
  taskId: string;
  taskPrompt: string;
  trajectory: Array<StepResult<ToolSet>>;

  /** The final output produced by the agent, considered its answer to the task */
  observation: string;

  /** Initial state of tools captured at lifecycle.init() */
  initialStates: Record<string, unknown>;

  /** Final state of tools captured after agent execution */
  finalStates: Record<string, unknown>;
};

/**
 * The result of evaluating a single output criterion.
 */
export type OutputCriterionResult = {
  /** Unique identifier for the criterion */
  id: string;
  /** Score between 0 and 1 */
  score: Score;
  /** Optional explanations for the score */
  reasons?: string[];
  /** Optional supporting data used in evaluation */
  evidence?: unknown;
};

/**
 * The result of evaluating a single state check criterion.
 */
export type StateCheckCriterionResult = {
  /** Unique identifier for the criterion */
  id: string;
  /** Score between 0 and 1 */
  score: Score;
  /** The actual result returned by the verifier function */
  actualResult: unknown;
  /** The expected result that was compared against */
  expectedResult: unknown;
};

/**
 * Union type for criterion results.
 */
export type CriterionResult = OutputCriterionResult | StateCheckCriterionResult;

/**
 * The result of evaluating a rubric (collection of criteria).
 */
export type RubricResult = {
  /** Unique identifier for the rubric */
  rubricId: string;
  /** Weighted average score of all criteria */
  score: Score;
  /** Results from each criterion evaluation */
  criteria: CriterionResult[];
};

/**
 * Wraps an item with an associated weight for weighted calculations.
 */
export type Weighted<T> = { item: T; weight: number };

/**
 * A function that evaluates a single output criterion against the verification context.
 */
export type OutputCriterion = (ctx: GraderCtx) => Promise<OutputCriterionResult>;

/**
 * A function that evaluates a single state check criterion against the verification context.
 */
export type StateCheckCriterion = (ctx: GraderCtx) => Promise<StateCheckCriterionResult>;

/**
 * Union type for criterion functions.
 */
export type Criterion = OutputCriterion | StateCheckCriterion;

/**
 * A collection of weighted output criteria used to evaluate agent performance.
 */
export type OutputRubric = {
  /** Unique identifier for the rubric */
  id: string;
  /** Weighted criteria to evaluate */
  criteria: Array<Weighted<OutputCriterion>>;
};

/**
 * A collection of weighted state check criteria used to verify tool state changes.
 */
export type StateRubric = {
  /** Unique identifier for the rubric */
  id: string;
  /** Weighted state check criteria to evaluate */
  criteria: Array<Weighted<StateCheckCriterion>>;
};

/**
 * Union type for rubrics.
 */
export type Rubric = OutputRubric | StateRubric;

export type BaseVerifierResult = {
  score: Score;
  verifierConfig: VerifierConfig;
};

export type OutputVerifierResult = BaseVerifierResult & {
  criteriaResults?: OutputCriterionResult[];
  /** Optional: All criterion results from each consensus run */
  consensusRunsCriteria?: OutputCriterionResult[][];
};

export type StateVerifierResult = BaseVerifierResult & {
  criteriaResults?: StateCheckCriterionResult[];
  /** Optional: All criterion results from each consensus run */
  consensusRunsCriteria?: StateCheckCriterionResult[][];
};

export type TrajectoryVerifierResult = BaseVerifierResult & {
  // trajectoryResults?: TrajectoryResult[];
};

export type VerifierResult = OutputVerifierResult | StateVerifierResult | TrajectoryVerifierResult;

/**
 * A function that evaluates an agent's execution and returns a scored result.
 * Verifiers can use any combination of the agent's output, state, and trajectory to determine success.
 *
 * @param ctx - The verification context containing the agent's execution details
 * @returns A promise resolving to the verification result with score and detailed rubric evaluations
 *
 * @example
 * ```ts
 * const myVerifier: Verifier = async (ctx) => {
 *   const rubricResult = await runRubric(myRubric, ctx);
 *   return {
 *     id: 'my-verifier',
 *     kind: 'output',
 *     score: rubricResult.score,
 *     rubrics: [rubricResult]
 *   };
 * };
 * ```
 */
export type Verifier = (ctx: GraderCtx) => Promise<VerifierResult>;

/**
 * A verifier with an associated weight for use in a VerifierSet.
 */
export type WeightedVerifier = {
  verifier: Verifier;
  weight: number;
};

/**
 * The result of running a VerifierSet, containing the aggregated score
 * and individual verifier results indexed by their id.
 */
export type GraderResult = {
  /** Final aggregated score across all verifiers */
  score: Score;
  /** Individual verifier results indexed by their id */
  verifierResults: VerifierResult[];
};

export type Grader = {
  run: (ctx: GraderCtx) => Promise<GraderResult>;
};

/**
 * A pure verifier function that operates on tool state snapshots.
 * These functions receive initial and final states and return a result.
 *
 * @param initialState - The tool state captured at lifecycle.init()
 * @param finalState - The tool state captured after agent execution
 * @param params - Optional parameters passed to the verifier function
 * @returns The result of the verification (boolean, number, or any other value)
 */
export type StateVerifierFunction<TState> = (
  initialState: TState,
  finalState: TState,
  params?: Record<string, unknown>
) => unknown | Promise<unknown>;

/**
 * A collection of pure verifier functions for a specific tool.
 * Each tool exports its own verifiers with the correct state type.
 *
 * @example
 * ```typescript
 * export const EmailToolVerifiers: ToolVerifiers<EmailToolState> = {
 *   checkEmailSent: (initial, final) => final.sentEmails.length > initial.sentEmails.length,
 *   getEmailsSentCount: (initial, final) => final.sentEmails.length - initial.sentEmails.length
 * };
 * ```
 */
export type ToolVerifiers<TState = unknown> = Record<string, StateVerifierFunction<TState>>;
