import type { FileExplorerState } from '../types';
import path from 'node:path';
import { tool } from 'ai';
import { z } from 'zod';
import { safeJoin } from '../index';
import { getRangeValues, loadWorkbook } from './xlsx-utils';

/**
 * Create the read_range tool
 */
export const createReadRangeTool = (getState: () => Promise<FileExplorerState>) => {
  return tool({
    description: 'Read a range of cells from an XLSX file.',
    inputSchema: z.object({
      path: z.string().describe('Path to XLSX file (e.g., "document.xlsx")'),
      sheetName: z.string().describe('Name of the sheet to read from'),
      range: z.string().describe('A1 notation range to read (e.g., "A1:B10")'),
    }),
    execute: async ({ path: inputPath, sheetName, range }) => {
      const state = await getState();
      let filePath: string;

      if (state.sandboxManager) {
        // Download file from sandbox to temp directory
        const remotePath = path.posix.join(state.directory, inputPath);
        filePath = path.join(state.tempDir!, path.basename(inputPath));
        await state.sandboxManager.downloadFile(remotePath, filePath);
      } else {
        // Using local file system
        filePath = safeJoin(state.directory, inputPath);
      }

      const workbook = await loadWorkbook(filePath);

      const worksheet = workbook.Sheets[sheetName];
      if (!worksheet) {
        throw new Error(`Sheet "${sheetName}" not found. Available sheets: ${workbook.SheetNames.join(', ')}`);
      }

      const values = getRangeValues(worksheet, range);

      return {
        sheetName,
        range,
        values,
        rowCount: values.length,
        columnCount: values[0]?.length || 0,
      };
    },
  });
};
