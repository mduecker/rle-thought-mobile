import type { Rubric, RubricResult, Verifier, VerifierCtx } from '@packages/rle/framework/types';
import { runRubric } from './rubric';
import { weightedAverage } from './utils';

/**
 * Builds an output verifier that evaluates an agent's output using multiple rubrics.
 *
 * @param id - Unique identifier for this verifier
 * @param rubrics - Array of rubrics to evaluate the agent's output against
 * @returns A verifier function that can be used to evaluate agent outputs
 *
 * @example
 * ```ts
 * const verifier = buildOutputVerifier('task-completion', [rubric1, rubric2]);
 * const result = await verifier(ctx);
 * console.log(result.score); // Weighted average of all rubric scores
 * ```
 */
export const buildOutputVerifier =
  (id: string, rubrics: Rubric[]): Verifier =>
  async (ctx: VerifierCtx) => {
    // Evaluate all rubrics in parallel
    const rubricResults: RubricResult[] = await Promise.all(rubrics.map(r => runRubric(r, ctx)));

    // Calculate weighted average score
    const score = weightedAverage(rubricResults.map(r => ({ item: r.score, weight: 1 })));

    // Return the verifier result
    return { id, kind: 'output', score, rubrics: rubricResults };
  };
