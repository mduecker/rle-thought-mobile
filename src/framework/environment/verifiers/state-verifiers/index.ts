import type {
  GraderCtx,
  StateCheckCriterion,
  StateCheckCriterionConfig,
  StateCheckVerifierConfig,
  StateRubric,
  StateRubricConfig,
  ToolVerifiers,
  Verifier,
  Weighted,
} from '@packages/rle/framework/types';
import { weightedAverage } from '@packages/rle/framework/environment/utils/verifier-utils';

/**
 * Compare actual result with expected result using the specified comparison strategy
 *
 * @param expected - The expected result
 * @param actual - The actual result from the verifier function
 * @param comparison - The comparison strategy ('strict' for === comparison)
 * @returns true if the results match according to the comparison strategy
 */
export const compareResults = (expected: unknown, actual: unknown, comparison: 'strict'): boolean => {
  if (comparison === 'strict') {
    return expected === actual;
  }

  // This should never happen given the type, but included for completeness
  throw new Error(`Unsupported comparison strategy: ${comparison}`);
};

/**
 * Wraps an item with a weight for use in weighted calculations.
 */
export const weight =
  <T>(w: number) =>
  (item: T): Weighted<T> => ({ item, weight: w });

/**
 * Build a single state check criterion from configuration
 *
 * @param criterionConfig - The state check criterion configuration
 * @param toolVerifiers - Registry of tool verifiers
 * @returns A state check criterion function
 */
const buildStateCriterionFromConfig = (
  criterionConfig: StateCheckCriterionConfig,
  toolVerifiers: Record<string, ToolVerifiers>
): StateCheckCriterion => {
  return async (ctx: GraderCtx) => {
    const { id, toolName, verifierFunctionName, parameters, expectedResult, comparison = 'strict' } = criterionConfig;

    // Get initial and final states for the specified tool
    const initialState = ctx.initialStates[toolName];
    const finalState = ctx.finalStates[toolName];

    if (!initialState || !finalState) {
      throw new Error(`Initial or final state not found for tool: ${toolName}`);
    }

    const toolVerifierFunctions = toolVerifiers[toolName];
    if (!toolVerifierFunctions) {
      throw new Error(`No verifiers registered for tool: ${toolName}`);
    }

    const verifierFunction = toolVerifierFunctions[verifierFunctionName];
    if (!verifierFunction) {
      throw new Error(
        `Verifier function "${verifierFunctionName}" not found in tool "${toolName}". ` +
          `Available verifiers: ${Object.keys(toolVerifierFunctions).join(', ')}`
      );
    }

    // Call the verifier function
    const actualResult = await verifierFunction(initialState, finalState, parameters);

    // Compare results
    const passed = compareResults(expectedResult, actualResult, comparison);

    // Return criterion result
    return {
      id,
      score: passed ? 1 : 0,
      actualResult,
      expectedResult,
    };
  };
};

/**
 * Build a state rubric from configuration
 *
 * @param rubricConfig - The state rubric configuration
 * @param toolVerifiers - Registry of tool verifiers
 * @returns A state rubric with weighted criteria
 */
const buildStateRubricFromConfig = (
  rubricConfig: StateRubricConfig,
  toolVerifiers: Record<string, ToolVerifiers>
): StateRubric => {
  const criteria = rubricConfig.criteria.map((c: StateCheckCriterionConfig) => {
    const criterion = buildStateCriterionFromConfig(c, toolVerifiers);
    return weight<StateCheckCriterion>(c.weight)(criterion);
  });

  return {
    id: rubricConfig.id,
    criteria,
  };
};

/**
 * Run a state rubric and calculate the weighted score
 *
 * @param rubric - The state rubric to evaluate
 * @param ctx - The grader context
 * @returns The aggregated score and individual criterion results
 */
const runStateRubric = async (
  rubric: StateRubric,
  ctx: GraderCtx
): Promise<{ score: number; criteriaResults: Awaited<ReturnType<StateCheckCriterion>>[] }> => {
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

  return { score, criteriaResults: results };
};

/**
 * Build a state verifier from configuration
 *
 * @param config - The state verifier configuration
 * @param toolVerifiers - Registry of tool verifiers mapping tool names to their verifier functions
 * @returns A verifier function that can be called with GraderCtx
 */
export const buildStateVerifier = (
  config: StateCheckVerifierConfig,
  toolVerifiers: Record<string, ToolVerifiers>
): Verifier => {
  return async (ctx: GraderCtx) => {
    const rubric = buildStateRubricFromConfig(config.rubric, toolVerifiers);
    const { score, criteriaResults } = await runStateRubric(rubric, ctx);

    return {
      score,
      verifierConfig: config,
      criteriaResults,
    };
  };
};
