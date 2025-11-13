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

/**
 * Configuration for a state verifier (placeholder for future implementation).
 * State verifiers check environment state changes.
 */
export const stateVerifierConfigSchema = z.object({
  /** Unique identifier for the verifier */
  id: z.string(),
  /** Type discriminator */
  kind: z.literal('state'),
  /** Configuration specific to state verification */
  config: z.unknown(),
});
export type StateVerifierConfig = z.infer<typeof stateVerifierConfigSchema>;

/**
 * Configuration for a trajectory verifier (placeholder for future implementation).
 * Trajectory verifiers analyze the agent's action sequence.
 */
export const trajectoryVerifierConfigSchema = z.object({
  /** Unique identifier for the verifier */
  id: z.string(),
  /** Type discriminator */
  kind: z.literal('trajectory'),
  /** Configuration specific to trajectory verification */
  config: z.unknown(),
});
export type TrajectoryVerifierConfig = z.infer<typeof trajectoryVerifierConfigSchema>;

/**
 * Union type for all verifier configurations.
 * Currently only output verifiers are fully implemented.
 */
export const verifierConfigSchema = z.discriminatedUnion('kind', [
  outputVerifierConfigSchema,
  stateVerifierConfigSchema,
  trajectoryVerifierConfigSchema,
]);
export type VerifierConfig = z.infer<typeof verifierConfigSchema>;

/**
 * Configuration for a weighted verifier in a VerifierSet.
 * Contains all information needed to build and weight the verifier.
 */
export const weightedVerifierConfigSchema = z.object({
  /** The verifier configuration with all necessary data */
  verifier: verifierConfigSchema,
  /** Weight of this verifier in the set (will be normalized) */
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
export const verifierSetConfigSchema = z.object({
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
export type VerifierSetConfig = z.infer<typeof verifierSetConfigSchema>;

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
export type VerifierCtx = {
  /** Unique identifier for the task being evaluated */
  taskId: string;
  /** The original prompt/instructions given to the agent */
  taskPrompt: string;

  /**
   * Complete sequence of the agent's interactions, including:
   * - System/user/assistant messages
   * - Tool calls with arguments, results, and any errors
   */
  trajectory: Array<StepResult<ToolSet>>;

  /** The final output produced by the agent, considered its answer to the task */
  observation: string;

  // TODO: Add state data for verifiers to use
};

/**
 * The result of evaluating a single criterion.
 */
export type CriterionResult = {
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
 * A function that evaluates a single criterion against the verification context.
 */
export type Criterion = (ctx: VerifierCtx) => Promise<CriterionResult>;

/**
 * A collection of weighted criteria used to evaluate agent performance.
 */
export type Rubric = {
  /** Unique identifier for the rubric */
  id: string;
  /** Weighted criteria to evaluate */
  criteria: Array<Weighted<Criterion>>;
};

/**
 * The result of running a verifier against an agent's execution.
 */
export type VerifierResult = {
  /** Unique identifier for this verification run */
  id: string;
  /** Type of verifier (added by output-verifier.ts) */
  kind?: VerifierKind;
  /** Overall score between 0 and 1, where 0 is complete failure and 1 is perfect success */
  score: Score;
  /** Detailed results from each rubric evaluation */
  rubrics: RubricResult[];
};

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
export type Verifier = (ctx: VerifierCtx) => Promise<VerifierResult>;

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
export type VerifierSetResult = {
  /** Final aggregated score across all verifiers */
  score: Score;
  /** Individual verifier results indexed by their id */
  verifiers: Record<string, VerifierResult>;
};

/**
 * A set of weighted verifiers that can be run together to produce an aggregated score.
 */
export type VerifierSet = {
  verifiers: WeightedVerifier[];
  consensus: {
    n: number;
    strategy: ConsensusStrategy;
  };
  run: (ctx: VerifierCtx) => Promise<VerifierSetResult>;
};
