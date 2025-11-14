import type { Criterion } from '@packages/rle/framework/types';
import { randomUUID } from 'node:crypto';
import { openai } from '@ai-sdk/openai';
import { criterion } from '@packages/rle/framework/environment/verifiers/criteria';
import { generateObject } from 'ai';
import { z } from 'zod';

/**
 * Schema for LLM judge evaluation response
 */
const evaluationSchema = z.object({
  score: z.number().min(0).max(1).describe('Score from 0 to 1 indicating how well the observation meets the criterion'),
  reasoning: z.string().describe('Brief explanation of the evaluation'),
});

/**
 * Creates a criterion that uses LLM-based evaluation.
 * The LLM evaluates the observation against the criterion description and expected answer.
 *
 * @param id - Unique identifier for the criterion
 * @param criterionName - Human-readable name of the criterion
 * @param criterionDescription - Description of what this criterion evaluates
 * @param expectedAnswer - The expected answer to compare against
 * @returns A criterion function
 */
export const createLLMJudgeCriterion = (
  id: string,
  criterionName: string,
  criterionDescription: string,
  expectedAnswer: string
): Criterion =>
  criterion(id, async ({ observation }) => {
    const observationStr = String(observation);
    const model = openai('gpt-5');
    const judgeId = randomUUID();

    const prompt = `You are evaluating an agent's performance on a specific criterion.

Criterion: ${criterionName}
Description: ${criterionDescription}

Expected Answer: ${expectedAnswer}

Agent's Observation: ${observationStr}

Evaluate how well the agent's observation meets the criterion and matches the expected answer.
Provide a score between 0 and 1 (where 1 is perfect match) and a brief explanation.`;

    try {
      const { object: evaluation } = await generateObject({
        model,
        schema: evaluationSchema,
        system: 'You are a strict evaluator. Evaluate the observation against the criterion and expected answer.',
        prompt,
        experimental_telemetry: {
          isEnabled: true,
          functionId: `llm-judge-${id}`,
          metadata: {
            judgeId: [judgeId],
            criterionName: [criterionName],
            llm: [model.provider, model.modelId],
          },
        },
      });

      // Clamp score to [0, 1] as additional safety
      const score = Math.max(0, Math.min(1, evaluation.score));

      return {
        score,
        reasons: [evaluation.reasoning],
        evidence: {
          observation,
          expectedAnswer,
          evaluationType: 'llm-judge',
          judgeId,
          evaluation,
        },
      };
    } catch (error) {
      // Fallback to exact match on error
      const score = observationStr.toLowerCase().includes(expectedAnswer.toLowerCase()) ? 1 : 0;
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      return {
        score,
        reasons: [`LLM evaluation failed (${errorMessage}), falling back to exact match. Score: ${score}`],
        evidence: {
          observation,
          expectedAnswer,
          evaluationType: 'llm-judge-fallback',
          error: errorMessage,
        },
      };
    }
  });
