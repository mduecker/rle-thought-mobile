import type {
  ConsensusStrategy,
  RubricResult,
  Verifier,
  VerifierCtx,
  VerifierResult,
} from '@packages/rle/framework/types';

/**
 * Merges rubric results from multiple consensus runs into a single rubric array.
 * Each criterion is labeled with its run number (e.g., criterion-id:1, criterion-id:2).
 *
 * @param allRuns - Array of verifier results from all consensus runs
 * @returns Merged rubric results with labeled criteria from all runs
 */
const mergeRubricsFromRuns = (allRuns: VerifierResult[]): RubricResult[] => {
  // Group rubrics by rubricId across all runs
  const rubricMap = new Map<string, RubricResult>();

  allRuns.forEach((run, runIndex) => {
    const runNumber = runIndex + 1;

    run.rubrics.forEach((rubric: RubricResult) => {
      const existing = rubricMap.get(rubric.rubricId);

      if (existing) {
        // Add this run's criteria to the existing rubric
        const labeledCriteria = rubric.criteria.map(criterion => ({
          ...criterion,
          id: `${criterion.id}:${runNumber}`,
        }));
        existing.criteria.push(...labeledCriteria);
      } else {
        // Create new rubric entry with labeled criteria
        rubricMap.set(rubric.rubricId, {
          rubricId: rubric.rubricId,
          score: rubric.score, // Will be recalculated later
          criteria: rubric.criteria.map(criterion => ({
            ...criterion,
            id: `${criterion.id}:${runNumber}`,
          })),
        });
      }
    });
  });

  return Array.from(rubricMap.values());
};

/**
 * Creates a verifier with consensus strategy.
 * Runs the verifier N times and merges all results, labeling each criterion with its run number.
 *
 * @param verifierFn - The verifier to run
 * @param opts - Consensus configuration
 * @param opts.n - The number of times to run the verifier
 * @param opts.strategy - The consensus strategy to use ('majority' uses average, 'unanimous' uses minimum)
 * @returns The verifier with consensus strategy
 */
export const withConsensus = (
  verifierFn: (ctx: VerifierCtx) => Promise<VerifierResult>,
  opts: { n: number; strategy: ConsensusStrategy }
): Verifier => {
  const { n, strategy } = opts;

  return async (ctx: VerifierCtx): Promise<VerifierResult> => {
    // Run the verifier n times
    const runs: VerifierResult[] = await Promise.all(Array.from({ length: Math.max(1, n | 0) }, () => verifierFn(ctx)));

    const firstRun = runs[0];
    if (!firstRun) {
      throw new Error('No runs found');
    }

    // Merge all rubrics from all runs, labeling criteria with run numbers
    const mergedRubrics = mergeRubricsFromRuns(runs);

    // Calculate aggregated score based on strategy
    const aggregatedScore = (() => {
      switch (strategy) {
        case 'unanimous':
          // Unanimous: use minimum score across all runs
          return Math.min(...runs.map(r => r.score));

        case 'majority':
          // Majority: use average score across all runs
          return runs.reduce((sum, r) => sum + r.score, 0) / runs.length;

        default:
          throw new Error(`Unsupported consensus strategy: ${strategy}`);
      }
    })();

    // All runs execute the same verifier, so they share the same id
    return {
      id: firstRun.id,
      score: aggregatedScore,
      rubrics: mergedRubrics,
    };
  };
};
