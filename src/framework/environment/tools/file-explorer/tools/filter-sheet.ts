import type { FileExplorerState } from '../types';
import path from 'node:path';
import * as XLSX from '@e965/xlsx';
import { tool } from 'ai';
import { z } from 'zod';
import { safeJoin } from '../index';
import { loadWorkbook } from './xlsx-utils';

/**
 * Create the filter_sheet tool
 */
export const createFilterSheetTool = (getState: () => Promise<FileExplorerState>) => {
  return tool({
    description: 'Filter and search rows in an XLSX file by column values.',
    inputSchema: z.object({
      path: z.string().describe('Path to XLSX file (e.g., "document.xlsx")'),
      sheetName: z.string().describe('Name of the sheet to filter'),
      column: z.string().describe('Column name to filter by (from header row)'),
      searchTerms: z.array(z.string()).describe('Search terms to match (case-insensitive partial match)'),
      headerRow: z.number().default(1).describe('Row number containing headers (default: 1)'),
    }),
    execute: async ({ path: inputPath, sheetName, column, searchTerms, headerRow = 1 }) => {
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

      // Convert worksheet to JSON array
      // XLSX cell values can be string, number, boolean, Date, or null/undefined
      type CellValue = string | number | boolean | Date | null | undefined;
      const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as CellValue[][];

      if (data.length < headerRow) {
        throw new Error(`Header row ${headerRow} not found in sheet`);
      }

      const headers = data[headerRow - 1] || [];
      const columnIndex = headers.findIndex((h: CellValue) => String(h ?? '').toLowerCase() === column.toLowerCase());

      if (columnIndex === -1) {
        throw new Error(`Column "${column}" not found in header row. Available columns: ${headers.join(', ')}`);
      }

      // Filter rows
      const matches: Array<{ rowIndex: number; values: CellValue[] }> = [];

      data.slice(headerRow).forEach((row, index) => {
        const cellValue = String(row[columnIndex] || '').toLowerCase();
        const matchesAnyTerm = searchTerms.some(term => cellValue.includes(term.toLowerCase()));

        if (matchesAnyTerm) {
          matches.push({
            rowIndex: headerRow + index + 1, // 1-based row number
            values: row,
          });
        }
      });

      return {
        sheetName,
        column,
        columnIndex,
        searchTerms,
        matches,
        totalMatches: matches.length,
      };
    },
  });
};
