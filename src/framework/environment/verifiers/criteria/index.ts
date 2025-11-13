import type { Criterion, CriterionEvaluationType } from '@packages/rle/framework/types';
import { createExactMatchCriterion } from './exact-match';
import { createLLMJudgeCriterion } from './llm-judge';

/**
 * Creates an output verifier criterion based on the evaluation type.
 * Automatically selects between exact-match and llm-judge based on the evaluationType parameter.
 *
 * @param id - Unique identifier for the criterion
 * @param evaluationType - Type of evaluation ('exact-match' or 'llm-judge')
 * @param criterionName - Human-readable name of the criterion
 * @param criterionDescription - Description of what this criterion evaluates (used for llm-judge)
 * @param expectedAnswer - The expected answer to match against
 * @returns A criterion function
 */
export const createOutputVerifierCriterion = (
  id: string,
  evaluationType: CriterionEvaluationType,
  criterionName: string,
  criterionDescription: string,
  expectedAnswer: string
): Criterion => {
  switch (evaluationType) {
    case 'exact-match':
      return createExactMatchCriterion(id, criterionName, expectedAnswer);

    case 'llm-judge':
      return createLLMJudgeCriterion(id, criterionName, criterionDescription, expectedAnswer);

    default:
      throw new Error(`Unsupported evaluation type: ${evaluationType}`);
  }
};

// Re-export individual criterion creators for direct use
export { createExactMatchCriterion } from './exact-match';
export { createLLMJudgeCriterion } from './llm-judge';
