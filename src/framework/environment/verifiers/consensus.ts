import type {
  ConsensusStrategy,
  CriterionResult,
  GraderCtx,
  OutputCriterionResult,
  OutputVerifierResult,
  StateCheckCriterionResult,
  StateVerifierResult,
  Verifier,
  VerifierResult,
} from '@packages/rle/framework/types';
import { mean, minimum, weightedAverage } from '@packages/rle/framework/environment/utils/verifier-utils';

const aggregateConsensusCriteriaResults = (
  allRunsCriteria: CriterionResult[][],
  strategy: ConsensusStrategy
): CriterionResult[] => {
  if (allRunsCriteria.length === 0) return [];

  // Get all unique criterion IDs from the first run
  const firstRun = allRunsCriteria[0];
  if (!firstRun) return [];

  // For each criterion, aggregate scores across all runs
  return firstRun.map((criterion, idx) => {
    // Collect scores for this criterion across all runs
    const scoresForCriterion = allRunsCriteria.map(run => run[idx]?.score ?? 0);

    // Apply consensus strategy
    const aggregatedScore = strategy === 'unanimous' ? minimum(scoresForCriterion) : mean(scoresForCriterion);

    // Return the criterion with the aggregated score
    return {
      ...criterion,
      score: aggregatedScore,
    };
  });
};

/**
 * Runs a verifier with consensus: executes it n times and aggregates results at the criterion level.
 */
export const runVerifierWithConsensus = async (
  verifier: Verifier,
  ctx: GraderCtx,
  n: number,
  strategy: ConsensusStrategy
): Promise<VerifierResult> => {
  // Run the verifier n times in parallel
  const runs = await Promise.all(Array.from({ length: n }, () => verifier(ctx)));

  // Check if this is an output or state verifier by checking the first run
  const firstRun = runs[0];
  if (!firstRun) {
    throw new Error('Consensus run produced no results');
  }

  // Extract all criterion results from all runs
  const allCriteriaResults = runs.map(run => {
    if ('criteriaResults' in run) {
      return run.criteriaResults ?? [];
    }
    return [];
  });

  // Determine verifier type and aggregate accordingly
  if (firstRun.verifierConfig.kind === 'output') {
    const aggregatedCriteria = aggregateConsensusCriteriaResults(
      allCriteriaResults as OutputCriterionResult[][],
      strategy
    );

    // Recalculate the overall verifier score from aggregated criteria using original weights from config
    const criteriaWeights = firstRun.verifierConfig.rubric.criteria.map(c => c.weight);
    const verifierScore = weightedAverage(
      aggregatedCriteria.map((c, idx) => ({ item: c.score, weight: criteriaWeights[idx] ?? 1 }))
    );

    return {
      score: verifierScore,
      verifierConfig: firstRun.verifierConfig,
      criteriaResults: aggregatedCriteria,
      consensusRunsCriteria: allCriteriaResults as OutputCriterionResult[][],
    } as OutputVerifierResult;
  } else if (firstRun.verifierConfig.kind === 'state') {
    const aggregatedCriteria = aggregateConsensusCriteriaResults(
      allCriteriaResults as StateCheckCriterionResult[][],
      strategy
    );

    // Recalculate the overall verifier score from aggregated criteria using original weights from config
    const criteriaWeights = firstRun.verifierConfig.rubric.criteria.map(c => c.weight);
    const verifierScore = weightedAverage(
      aggregatedCriteria.map((c, idx) => ({ item: c.score, weight: criteriaWeights[idx] ?? 1 }))
    );

    return {
      score: verifierScore,
      verifierConfig: firstRun.verifierConfig,
      criteriaResults: aggregatedCriteria,
      consensusRunsCriteria: allCriteriaResults as StateCheckCriterionResult[][],
    } as StateVerifierResult;
  }

  // For trajectory or other verifier types, just return the first run for now
  return firstRun;
};
