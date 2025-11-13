import type { Score, Weighted } from '@packages/rle/framework/types';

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
