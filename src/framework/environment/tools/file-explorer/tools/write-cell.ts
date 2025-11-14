import type { FileExplorerState } from '../types';
import path from 'node:path';
import { tool } from 'ai';
import { z } from 'zod';
import { safeJoin } from '../index';
import { loadWorkbook, saveWorkbook, setCellValue } from './xlsx-utils';

/**
 * Create the write_cell tool
 */
export const createWriteCellTool = (getState: () => Promise<FileExplorerState>) => {
  return tool({
    description: 'Write a value to a cell in an XLSX file.',
    inputSchema: z.object({
      path: z.string().describe('Path to XLSX file (e.g., "document.xlsx")'),
      sheetName: z.string().describe('Name of the sheet to write to'),
      cell: z.string().describe('Cell address in A1 notation (e.g., "A1", "B5")'),
      value: z.any().describe('Value to write to the cell'),
    }),
    execute: async ({ path: inputPath, sheetName, cell, value }) => {
      const state = await getState();
      let filePath: string;
      let remotePath: string | undefined;

      if (state.sandboxManager) {
        // Download file from sandbox, modify locally, then upload back
        remotePath = path.posix.join(state.directory, inputPath);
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

      // XLSX cell values can be string, number, boolean, Date, or null/undefined
      type CellValue = string | number | boolean | Date | null | undefined;
      const typedValue: CellValue = value as CellValue;

      setCellValue(worksheet, cell, typedValue);

      // Save the workbook (preserves all sheets)
      await saveWorkbook(workbook, filePath);

      // Upload back to sandbox if using Daytona
      if (state.sandboxManager && remotePath) {
        await state.sandboxManager.uploadFile(filePath, remotePath);
      }

      return {
        success: true,
        sheetName,
        cell,
        value: typedValue,
        message: `Cell ${cell} in sheet "${sheetName}" updated successfully`,
      };
    },
  });
};
