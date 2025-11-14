import type { FileExplorerState } from '../types';
import path from 'node:path';
import { tool } from 'ai';
import { z } from 'zod';
import { safeJoin } from '../index';
import { loadWorkbook } from './xlsx-utils';

/**
 * Create the list_sheets tool
 */
export const createListSheetsTool = (getState: () => Promise<FileExplorerState>) => {
  return tool({
    description: 'List all sheet names in an XLSX file.',
    inputSchema: z.object({
      path: z.string().describe('Path to XLSX file (e.g., "document.xlsx")'),
    }),
    execute: async ({ path: inputPath }) => {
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

      return {
        sheets: workbook.SheetNames.map((name, index) => ({
          name,
          index,
        })),
        totalSheets: workbook.SheetNames.length,
      };
    },
  });
};
