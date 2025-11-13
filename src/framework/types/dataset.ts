import { z } from 'zod';
import { verifierSetConfigSchema } from './verifier';

/**
 * Task to be executed by the agent
 */
export type Task = {
  prompt: string;
};

/**
 * A single data point in the dataset
 */
export const dataPointSchema = z.object({
  taskId: z.string(),
  prompt: z.string(),
  answer: z.string().optional(),
  verifiers: verifierSetConfigSchema,
});
export type DataPoint = z.infer<typeof dataPointSchema>;

/**
 * Dataset is an array of DataPoints
 */
export type Dataset = DataPoint[];
