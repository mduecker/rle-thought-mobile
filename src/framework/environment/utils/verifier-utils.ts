import type { Criterion, CriterionResult, GraderCtx, Score, Weighted } from '@packages/rle/framework/types';

/**
 * Clamps a number to the range [0, 1].
 * @param x - The number to clamp
 * @returns The clamped value between 0 and 1
 */
export const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);

/**
 * Calculates the weighted average of scores.
 * Returns 0 if total weight is 0.
 * @param items - Array of weighted score items
 * @returns The weighted average score (0 - 1)
 */
export const weightedAverage = (items: Array<Weighted<Score>>): Score => {
  // Sum the weights of the items
  const totalW: number = items.reduce((a: number, b: Weighted<Score>) => {
    return a + b.weight;
  }, 0);
  if (totalW === 0) {
    return 0;
  }

  // Sum the products of the items and their weights
  const sum: number = items.reduce((a: number, b: Weighted<Score>) => {
    return a + b.item * b.weight;
  }, 0);

  // Clamp the result to [0, 1]
  return clamp01(sum / totalW);
};

export const criterion =
  (id: string, fn: (ctx: GraderCtx) => Promise<Omit<CriterionResult, 'id' | 'score'> & { score: Score }>): Criterion =>
  async (ctx: GraderCtx) => {
    const res = await fn(ctx);
    return { id, ...res, score: clamp01(res.score) };
  };

/**
 * Calculates the mean (average) of an array of numbers.
 * Returns 0 if the array is empty.
 * @param numbers - Array of numbers
 * @returns The mean value
 */
export const mean = (numbers: number[]): number => {
  if (numbers.length === 0) return 0;
  const sum = numbers.reduce((a, b) => a + b, 0);
  return sum / numbers.length;
};

/**
 * Returns the minimum value from an array of numbers.
 * @param numbers - Array of numbers
 * @returns The minimum value, or 0 if array is empty
 */
export const minimum = (numbers: number[]): number => {
  if (numbers.length === 0) return 0;
  return Math.min(...numbers);
};

/**
 * Wraps an item with a weight for use in weighted calculations.
 */
export const weight =
  <T>(w: number) =>
  (item: T): Weighted<T> => ({ item, weight: w });
