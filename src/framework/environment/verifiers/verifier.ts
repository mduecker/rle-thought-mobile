import type {
  ConsensusStrategy,
  Rubric,
  RubricResult,
  Verifier,
  VerifierCtx,
  VerifierKind,
  VerifierResult,
  VerifierSet,
  VerifierSetResult,
  WeightedVerifier,
} from '@packages/rle/framework/types';
import { withConsensus } from './consensus';
import { runRubric } from './rubric';
import { weightedAverage } from './utils';

/**
 * Creates a verifier that evaluates an agent's execution using multiple rubrics.
 *
 * The verifier runs all provided rubrics in parallel and computes a weighted average
 * of their scores to produce a final verification result.
 *
 * @param id - Unique identifier for this verifier
 * @param kind - The type of verifier (e.g., 'output', 'state', 'trajectory')
 * @param rubrics - Array of rubrics to evaluate the agent's execution against
 * @returns A verifier function that can be used to evaluate agent executions
 *
 * @example
 * ```ts
 * const myVerifier = createVerifier(
 *   'task-completion-verifier',
 *   'output',
 *   [accuracyRubric, completenessRubric]
 * );
 *
 * const result = await myVerifier(ctx);
 * console.log(result.score); // Weighted average of all rubric scores
 * ```
 */
export const createVerifier = (id: string, kind: VerifierKind, rubrics: Rubric[]): Verifier => {
  return async (ctx: VerifierCtx): Promise<VerifierResult> => {
    // Evaluate all rubrics in parallel for better performance
    const rubricResults: RubricResult[] = await Promise.all(rubrics.map(rubric => runRubric(rubric, ctx)));

    // Calculate weighted average score (currently all rubrics have equal weight)
    const score = weightedAverage(
      rubricResults.map(result => ({
        item: result.score,
        weight: 1,
      }))
    );

    return {
      id,
      kind,
      score,
      rubrics: rubricResults,
    };
  };
};

/**
 * Creates a VerifierSet that runs multiple verifiers with specified weights.
 * Weights are automatically normalized to sum to 1.0.
 * Each verifier can be run multiple times with a consensus strategy applied.
 *
 * @param weightedVerifiers - Array of verifiers with their weights
 * @param consensus - Consensus configuration (default: { n: 1, strategy: 'unanimous' })
 * @param consensus.n - Number of times to run each verifier for consensus
 * @param consensus.strategy - Consensus strategy to use ('unanimous', 'majority', 'average')
 * @returns A VerifierSet that can be run against agent executions
 *
 * @example
 * ```ts
 * const verifierSet = createVerifierSet(
 *   [
 *     { verifier: outputVerifier1, weight: 0.25 },
 *     { verifier: outputVerifier2, weight: 0.25 },
 *     { verifier: stateVerifier, weight: 0.5 }
 *   ],
 *   { n: 3, strategy: 'majority' }
 * );
 *
 * const result = await verifierSet.run(ctx);
 * console.log(result.score); // Weighted average of all verifier scores
 * console.log(result.verifiers); // Individual verifier results by id
 * ```
 */
export const createVerifierSet = (
  weightedVerifiers: WeightedVerifier[],
  consensus: { n: number; strategy: ConsensusStrategy } = { n: 1, strategy: 'unanimous' }
): VerifierSet => {
  // Normalize weights to sum to 1.0
  const totalWeight = weightedVerifiers.reduce((sum, wv) => sum + wv.weight, 0);
  const normalizedVerifiers = weightedVerifiers.map(wv => ({
    verifier: withConsensus(wv.verifier, consensus),
    weight: wv.weight / totalWeight,
  }));

  return {
    verifiers: normalizedVerifiers,
    consensus,
    run: async (ctx: VerifierCtx): Promise<VerifierSetResult> => {
      // Run all verifiers (already wrapped with consensus) in parallel
      const results = await Promise.all(
        normalizedVerifiers.map(async wv => ({
          result: await wv.verifier(ctx),
          weight: wv.weight,
        }))
      );

      // Calculate weighted average score
      const score = weightedAverage(
        results.map(({ result, weight }) => ({
          item: result.score,
          weight,
        }))
      );

      // Build verifiers map indexed by id
      const verifiers: Record<string, VerifierResult> = {};
      for (const { result } of results) {
        verifiers[result.id] = result;
      }

      return {
        score,
        verifiers,
      };
    },
  };
};
