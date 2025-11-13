import type {
  Criterion,
  CriterionResult,
  Rubric,
  RubricResult,
  Score,
  VerifierCtx,
  Weighted,
} from '@packages/rle/framework/types';
import { clamp01, weightedAverage } from './utils';

/**
 * Creates a criterion function that evaluates a specific aspect of agent performance.
 * Automatically clamps the score to [0, 1] and attaches the criterion ID.
 *
 * @param id - Unique identifier for the criterion
 * @param fn - Implementation function that evaluates the criterion and returns a score with optional reasons/evidence
 * @returns A criterion function that can be used in a rubric
 *
 * @example
 * ```ts
 * const checkOutput = criterion('output-valid', async ({ observation }) => ({
 *   score: isValid(observation) ? 1 : 0,
 *   reasons: ['Output matches expected format'],
 *   evidence: observation
 * }));
 * ```
 */
export const criterion =
  (
    id: string,
    fn: (ctx: VerifierCtx) => Promise<Omit<CriterionResult, 'id' | 'score'> & { score: Score }>
  ): Criterion =>
  async (ctx: VerifierCtx) => {
    const res = await fn(ctx);
    return { id, ...res, score: clamp01(res.score) };
  };

/**
 * Wraps an item with a weight for use in weighted calculations.
 * Higher weights give the item more influence in the final score.
 *
 * @param w - The weight value (typically 0-1, but any positive number is valid)
 * @returns A function that wraps an item with the specified weight
 *
 * @example
 * ```ts
 * const rubric = {
 *   id: 'task-evaluation',
 *   criteria: [
 *     weight(0.7)(criterionA), // 70% weight
 *     weight(0.3)(criterionB), // 30% weight
 *   ]
 * };
 * ```
 */
export const weight =
  <T>(w: number) =>
  (item: T): Weighted<T> => ({ item, weight: w });

/**
 * Runs a rubric and returns the result.
 * Evaluates each criterion in the rubric and calculates a weighted average score.
 *
 * @param rubric - The rubric to evaluate
 * @param ctx - The verification context containing the agent's trajectory and output
 * @returns The rubric result with the overall score and detailed criterion evaluations
 *
 * @example
 * ```ts
 * const ctx = {
 *   taskId: '123',
 *   taskPrompt: 'Solve the quadratic equation x^2 + 4x - 5 = 0',
 *   trajectory: [...],
 *   observation: { x: 1 },
 * };
 * const rubricResult = await runRubric(rubric, ctx);
 * console.log(rubricResult.score); // 0.85
 * console.log(rubricResult.criteria);
 * // [
 * //   { id: 'accuracy', score: 0.9, reasons: ['Correct solution found'], evidence: { x: 1 } },
 * //   { id: 'efficiency', score: 0.8, reasons: ['Solution found in 2 steps'], evidence: { steps: 2 } }
 * // ]
 * ```
 */
export const runRubric = async (rubric: Rubric, ctx: VerifierCtx): Promise<RubricResult> => {
  const results: CriterionResult[] = await Promise.all(
    rubric.criteria.map(async ({ item: criterion }: { item: Criterion }) => {
      return await criterion(ctx);
    })
  );

  const score = weightedAverage(
    rubric.criteria.map(({ weight }: { weight: number }, i: number) => ({
      item: results[i]!.score,
      weight,
    }))
  );

  return { rubricId: rubric.id, score, criteria: results };
};
