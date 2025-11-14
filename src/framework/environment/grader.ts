import type {
  Grader,
  GraderConfig,
  GraderCtx,
  ToolVerifiers,
  VerifierResult,
  WeightedVerifierConfig,
} from '@packages/rle/framework/types';

import { weightedAverage } from '@packages/rle/framework/environment/utils/verifier-utils';
import { runVerifierWithConsensus } from './verifiers/consensus';
import { buildOutputVerifier } from './verifiers/output-verifiers';

import { buildStateVerifier } from './verifiers/state-verifiers';
/**
 * Aggregates criterion results from multiple consensus runs using the specified strategy.
 * For output verifiers: groups OutputCriterionResult[] by criterion ID
 * For state verifiers: groups StateCheckCriterionResult[] by criterion ID
 */

export const createRubricGrader = (config: GraderConfig, toolVerifiers: Record<string, ToolVerifiers>): Grader => {
  return {
    run: async (ctx: GraderCtx) => {
      const results: (VerifierResult & { weight: number })[] = [];

      await Promise.all(
        config.verifiers.map(async (weightedConfig: WeightedVerifierConfig) => {
          const verifierConfig = weightedConfig.verifier;
          const verifierWeight = weightedConfig.weight;

          const verifierResult: VerifierResult = await (async () => {
            switch (verifierConfig.kind) {
              case 'output': {
                const verifier = buildOutputVerifier(verifierConfig);

                // Check if consensus is enabled
                if (config.consensus) {
                  return await runVerifierWithConsensus(verifier, ctx, config.consensus.n, config.consensus.strategy);
                } else {
                  return await verifier(ctx);
                }
              }

              case 'state': {
                const stateVerifier = buildStateVerifier(verifierConfig, toolVerifiers);

                // Check if consensus is enabled
                if (config.consensus) {
                  return await runVerifierWithConsensus(
                    stateVerifier,
                    ctx,
                    config.consensus.n,
                    config.consensus.strategy
                  );
                } else {
                  return await stateVerifier(ctx);
                }
              }

              case 'trajectory':
                // TODO: Implement trajectory verifiers
                throw new Error('Trajectory verifiers not yet implemented');

              default:
                throw new Error(`Unsupported verifier kind: ${(verifierConfig as { kind: string }).kind}`);
            }
          })();

          results.push({ ...verifierResult, weight: verifierWeight });
        })
      );
      const score = weightedAverage(
        results.map(({ weight, score }) => {
          return { item: score, weight };
        })
      );
      // console.log('score is ', score);

      return {
        score,
        verifierResults: results,
      };
    },
  };
};

export const validateDatasetVerifiers = (graderConfig: GraderConfig, toolVerifiers: Record<string, ToolVerifiers>) => {
  const verifiers = graderConfig.verifiers;
  for (const verifier of verifiers) {
    if (verifier.verifier.kind === 'state') {
      const verifierCriterions = verifier.verifier.rubric.criteria;
      for (const criterion of verifierCriterions) {
        const toolname = criterion.toolName;
        const functionName = criterion.verifierFunctionName;
        if (!toolname || !functionName) {
          throw new Error('Tool name or function name is missing');
        }
        if (!toolVerifiers[toolname]) {
          throw new Error(`Tool "${toolname}" not found in tool verifiers.`);
        }
        if (!toolVerifiers[toolname]?.[functionName]) {
          throw new Error(`Verifier function "${functionName}" not found in tool "${toolname}".`);
        }
      }
    }
  }
};
