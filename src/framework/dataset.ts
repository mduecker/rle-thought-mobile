import type { DataPoint } from '@packages/rle/framework/types';
import fs from 'node:fs';
import path from 'node:path';
import { dataPointSchema } from '@packages/rle/framework/types';

export const DatasetLoader = {
  /**
   * Load a JSONL file where each line is a DataPoint object
   */
  fromJSONLFile: (filePath: string): DataPoint[] => {
    const fileContent = fs.readFileSync(filePath, 'utf-8');
    const lines = fileContent
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0);

    const datapoints: DataPoint[] = [];
    const errors: Array<{ line: number; error: string }> = [];

    const results = lines.map((line, index) => {
      try {
        const jsonData = dataPointSchema.parse(JSON.parse(line));

        // Basic validation
        if (!jsonData.taskId || !jsonData.prompt || !jsonData.verifiers) {
          throw new Error('Missing required fields: taskId, prompt, or verifiers');
        }

        return { success: true as const, data: jsonData };
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        return { success: false as const, line: index + 1, error: errorMessage };
      }
    });

    results.forEach(result => {
      if (result.success) {
        datapoints.push(result.data);
      } else {
        errors.push({ line: result.line, error: result.error });
      }
    });

    if (errors.length > 0) {
      const errorDetails = errors.map(({ line, error }) => `Line ${line}: ${error}`).join('\n');
      throw new Error(`Failed to parse JSONL file:\n${errorDetails}`);
    }

    return datapoints;
  },

  /**
   * Load all JSON files from a folder, each containing a DataPoint object
   */
  fromJSONFolder: (folderPath: string): DataPoint[] => {
    if (!fs.existsSync(folderPath)) {
      throw new Error(`Folder not found: ${folderPath}`);
    }

    const stats = fs.statSync(folderPath);
    if (!stats.isDirectory()) {
      throw new Error(`Path is not a directory: ${folderPath}`);
    }

    const files = fs.readdirSync(folderPath).filter(file => file.endsWith('.json'));

    if (files.length === 0) {
      throw new Error(`No JSON files found in folder: ${folderPath}`);
    }

    const datapoints: DataPoint[] = [];
    const errors: Array<{ file: string; error: string }> = [];

    const results = files.map(file => {
      try {
        const filePath = path.join(folderPath, file);
        const fileContent = fs.readFileSync(filePath, 'utf-8');
        const jsonData = JSON.parse(fileContent) as DataPoint;

        // Basic validation
        if (!jsonData.taskId || !jsonData.prompt || !jsonData.verifiers) {
          throw new Error('Missing required fields: taskId, prompt, or verifiers');
        }

        return { success: true as const, data: jsonData };
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        return { success: false as const, file, error: errorMessage };
      }
    });

    results.forEach(result => {
      if (result.success) {
        datapoints.push(result.data);
      } else {
        errors.push({ file: result.file, error: result.error });
      }
    });

    if (errors.length > 0) {
      const errorDetails = errors.map(({ file, error }) => `${file}: ${error}`).join('\n');
      throw new Error(`Failed to parse JSON files:\n${errorDetails}`);
    }

    return datapoints;
  },
};
