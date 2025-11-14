import type {
  GraderCtx,
  OutputCriterion,
  OutputRubric,
  OutputVerifierConfig,
  RubricConfig,
  RubricCriterionConfig,
  RubricResult,
  Verifier,
} from '@packages/rle/framework/types';

import { weightedAverage } from '@packages/rle/framework/environment/utils/verifier-utils';
import { weight } from '../state-verifiers';
import { createExactMatchCriterion } from './exact-match';
import { createLLMJudgeCriterion } from './llm-judge';

export const runOutputRubric = async (rubric: OutputRubric, ctx: GraderCtx): Promise<RubricResult> => {
  const results = await Promise.all(
    rubric.criteria.map(async ({ item: criterion }) => {
      return await criterion(ctx);
    })
  );

  const score = weightedAverage(
    rubric.criteria.map(({ weight }, i) => ({
      item: results[i]!.score,
      weight,
    }))
  );

  return { rubricId: rubric.id, score, criteria: results };
};

const buildCriterionFromConfig = (criterionConfig: RubricCriterionConfig, expectedAnswer: string) => {
  const { id, evaluationType, name, description = '' } = criterionConfig;

  switch (evaluationType) {
    case 'llm-judge':
      return createLLMJudgeCriterion(id, name, description, expectedAnswer);
    case 'exact-match':
      return createExactMatchCriterion(id, name, expectedAnswer);
    default: {
      // Exhaustive check in case new types are added without implementation
      const _never: never = evaluationType;
      throw new Error(`Unsupported evaluationType: ${_never as unknown as string}`);
    }
  }
};

const buildRubricFromConfig = (rubricConfig: RubricConfig, expectedAnswer: string): OutputRubric => {
  const criteria = rubricConfig.criteria.map((c: RubricCriterionConfig) => {
    const criterion = buildCriterionFromConfig(c, expectedAnswer);
    return weight<OutputCriterion>(c.weight)(criterion);
  });

  return {
    id: rubricConfig.id,
    criteria,
  };
};
export const buildOutputVerifier = (config: OutputVerifierConfig): Verifier => {
  return async (ctx: GraderCtx) => {
    const rubric = buildRubricFromConfig(config.rubric, config.answer);
    const { score, criteria: criteriaResults } = await runOutputRubric(rubric, ctx);

    return {
      score,
      verifierConfig: config,
      criteriaResults,
    };
  };
};
