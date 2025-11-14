import type { Criterion, CriterionResult, GraderCtx, Score } from '@packages/rle/framework/types';
import { clamp01 } from '@packages/rle/framework/environment/utils/verifier-utils';

export const criterion =
  (id: string, fn: (ctx: GraderCtx) => Promise<Omit<CriterionResult, 'id' | 'score'> & { score: Score }>): Criterion =>
  async (ctx: GraderCtx) => {
    const res = await fn(ctx);
    return { id, ...res, score: clamp01(res.score) };
  };
