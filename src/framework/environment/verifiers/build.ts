import type {
  Criterion,
  Rubric,
  RubricConfig,
  RubricCriterionConfig,
  VerifierSet,
  VerifierSetConfig,
  WeightedVerifier,
} from '@packages/rle/framework/types';
import { createOutputVerifierCriterion } from './criteria';
import { buildOutputVerifier } from './output-verifier';
import { weight } from './rubric';
import { createVerifierSet } from './verifier';

/**
 * Builds a criterion from configuration.
 * Creates a criterion function based on the evaluation type specified in the config.
 *
 * @param criterionConfig - The configuration for the criterion
 * @param expectedAnswer - The expected answer to compare against (from the verifier config)
 * @returns A criterion function that can be used in a rubric
 */
const buildCriterionFromConfig = (criterionConfig: RubricCriterionConfig, expectedAnswer: string): Criterion => {
  const { id, evaluationType, name, description = '' } = criterionConfig;
  return createOutputVerifierCriterion(id, evaluationType, name, description, expectedAnswer);
};

/**
 * Builds a rubric from configuration.
 * Converts a RubricConfig into a Rubric with actual criterion functions.
 *
 * @param rubricConfig - The configuration for the rubric
 * @param expectedAnswer - The expected answer to compare against
 * @returns A rubric that can be used by a verifier
 */
const buildRubricFromConfig = (rubricConfig: RubricConfig, expectedAnswer: string): Rubric => {
  const criteria: Array<{ item: Criterion; weight: number }> = rubricConfig.criteria.map(
    (criterionConfig: RubricCriterionConfig) => {
      const criterionFn: Criterion = buildCriterionFromConfig(criterionConfig, expectedAnswer);
      const criterionWeight = criterionConfig.weight;
      return weight<Criterion>(criterionWeight)(criterionFn);
    }
  );

  const rubricId = rubricConfig.id;
  return {
    id: rubricId,
    criteria,
  };
};

/**
 * Builds a VerifierSet from a VerifierSetConfig.
 * Converts serializable configuration into an executable VerifierSet.
 *
 * Currently only supports output verifiers. State and trajectory verifiers will be skipped.
 *
 * @param config - The verifier set configuration containing all verifier definitions
 * @returns A VerifierSet ready to evaluate agent executions
 *
 * @example
 * ```ts
 * const config: VerifierSetConfig = {
 *   verifiers: [{
 *     verifier: {
 *       id: 'task-completion',
 *       kind: 'output',
 *       answer: 'completed successfully',
 *       rubric: { ... }
 *     },
 *     weight: 1.0
 *   }],
 *   consensus: { n: 1, strategy: 'unanimous' }
 * };
 *
 * const verifierSet = buildVerifierSetFromConfig(config);
 * const result = await verifierSet.run(ctx);
 * ```
 */
export const buildVerifierSetFromConfig = (config: VerifierSetConfig): VerifierSet => {
  const verifiers: WeightedVerifier[] = [];

  for (const weightedConfig of config.verifiers) {
    const verifierConfig = weightedConfig.verifier;
    const verifierWeight = weightedConfig.weight;

    switch (verifierConfig.kind) {
      case 'output':
        const rubric = buildRubricFromConfig(verifierConfig.rubric, verifierConfig.answer);
        const verifier = buildOutputVerifier(verifierConfig.id, [rubric]);
        verifiers.push({ verifier, weight: verifierWeight });
        break;

      case 'state':
        // TODO: Implement state verifiers
        break;
      case 'trajectory':
        // TODO: Implement trajectory verifiers
        break;

      default:
        throw new Error(`Unsupported verifier kind: ${(verifierConfig as { kind: string }).kind}`);
    }
  }

  return createVerifierSet(verifiers, config.consensus);
};
