import type { Criterion } from '@packages/rle/framework/types';
import { randomUUID } from 'node:crypto';
import { openai } from '@ai-sdk/openai';
import { criterion } from '@packages/rle/framework/environment/verifiers/criteria';
import { generateObject } from 'ai';
import { z } from 'zod';

/**
 * Schema for LLM exact-match evaluation response
 */
const exactMatchSchema = z.object({
  match: z.boolean(),
  explanation: z.string(),
});

type ExactMatchResult = z.infer<typeof exactMatchSchema>;

/**
 * Creates a criterion that uses LLM-based exact matching.
 * Uses an LLM to evaluate if the observation matches the expected answer exactly,
 * allowing for minor variations in wording or formatting.
 *
 * @param id - Unique identifier for the criterion
 * @param criterionName - Human-readable name of the criterion
 * @param expectedAnswer - The expected answer to match against
 * @returns A criterion function
 */
export const createExactMatchCriterion = (id: string, criterionName: string, expectedAnswer: string): Criterion =>
  criterion(id, async ({ observation }) => {
    const observationStr = String(observation);
    const model = openai('gpt-5');
    const judgeId = randomUUID();

    const prompt = `You are evaluating whether an agent's observation matches an expected answer.

Expected Answer: ${expectedAnswer}

Agent's Observation: ${observationStr}

Determine if the observation contains or matches the expected answer. Allow for minor variations in wording or formatting, but the core content must match.

Provide a boolean match result and a brief explanation.`;

    try {
      const result = await generateObject({
        model,
        schema: exactMatchSchema,
        system: 'You are a strict evaluator. Determine if the observation matches the expected answer.',
        prompt,
        experimental_telemetry: {
          isEnabled: true,
          functionId: `exact-match-${id}`,
          metadata: {
            judgeId: [judgeId],
            criterionName: [criterionName],
            llm: [model.provider, model.modelId],
          },
        },
      });

      const evaluation = result.object as ExactMatchResult;
      const score = evaluation.match ? 1 : 0;

      return {
        score,
        reasons: [evaluation.explanation],
        evidence: {
          observation,
          expectedAnswer,
          evaluationType: 'exact-match',
          judgeId,
          evaluation,
        },
      };
    } catch (error) {
      // Fallback to simple string matching on error
      const score = observationStr.toLowerCase().includes(expectedAnswer.toLowerCase()) ? 1 : 0;
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      return {
        score,
        reasons: [
          `LLM evaluation failed (${errorMessage}), falling back to string matching. Match: ${score === 1 ? 'Yes' : 'No'}`,
        ],
        evidence: {
          observation,
          expectedAnswer,
          evaluationType: 'exact-match-fallback',
          error: errorMessage,
        },
      };
    }
  });
