import type { Buffer } from 'node:buffer';
import type { FileExplorerState } from '../types';
import fs from 'node:fs/promises';
import path from 'node:path';
import * as XLSX from '@e965/xlsx';
import { tool } from 'ai';
import Papa from 'papaparse';
import { z } from 'zod';
import { safeJoin } from '../index';

const ensureParentDir = async (filePath: string): Promise<void> => {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
};

/**
 * Create the write_file tool
 */
export const createWriteFileTool = (getState: () => Promise<FileExplorerState>) => {
  return tool({
    description: 'Write a file. If path ends with .xlsx, the content must be CSV text.',
    inputSchema: z.object({
      path: z.string().describe('Target file path (e.g., "new-file.xlsx")'),
      content: z.string().describe('File content. If writing to an .xlsx file, provide CSV text for the spreadsheet.'),
    }),
    execute: async ({ path: inputPath, content }) => {
      const state = await getState();
      let absolutePath: string;
      let workingPath: string;

      if (state.sandboxManager) {
        // Process file locally, then upload to sandbox
        workingPath = path.join(state.tempDir!, path.basename(inputPath));
        absolutePath = path.posix.join(state.directory, inputPath);
      } else {
        // Using local file system
        absolutePath = safeJoin(state.directory, inputPath);
        workingPath = absolutePath;
      }

      const ext = path.extname(workingPath).toLowerCase();

      await ensureParentDir(workingPath);

      if (ext === '.xlsx') {
        // Parse CSV string
        const { data, errors } = Papa.parse<string[]>(content, {
          skipEmptyLines: true,
        });

        if (errors.length > 0) {
          return {
            success: false,
            error: `Failed to parse CSV content: ${errors.map(e => e.message).join('; ')}`,
          };
        }

        let workbook: XLSX.WorkBook;

        try {
          // Try to read existing xlsx file
          if (state.sandboxManager) {
            // Download from sandbox first
            await state.sandboxManager.downloadFile(absolutePath, workingPath);
          }
          const fileBuffer = await fs.readFile(workingPath);
          workbook = XLSX.read(fileBuffer, { type: 'buffer' });
        } catch {
          // File does not exist or can't be read, create a new workbook
          workbook = XLSX.utils.book_new();
        }

        // Get first sheet name if any
        const sheetNames = workbook.SheetNames;
        const parsedData: string[][] = Array.isArray(data) ? (data as string[][]) : [];

        // If no sheets or file was new, add a sheet. Else replace the content in first sheet.
        if (sheetNames.length === 0) {
          // Create a "Default" sheet
          const worksheet = XLSX.utils.aoa_to_sheet(parsedData);
          XLSX.utils.book_append_sheet(workbook, worksheet, 'Default');
        } else {
          // Replace the first sheet's content
          const firstSheetName = sheetNames[0]!;
          workbook.Sheets[firstSheetName] = XLSX.utils.aoa_to_sheet(parsedData);
        }

        // Write workbook back to file
        const wbBuffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
        await fs.writeFile(workingPath, wbBuffer);

        // Upload to sandbox if using Daytona
        if (state.sandboxManager) {
          await state.sandboxManager.uploadFile(workingPath, absolutePath);
        }

        return {
          success: true,
          written_path: inputPath,
          message: 'Wrote CSV content to XLSX first sheet.',
        };
      }

      // Default: write text content
      await fs.writeFile(workingPath, content, 'utf8');

      // Upload to sandbox if using Daytona
      if (state.sandboxManager) {
        await state.sandboxManager.uploadFile(workingPath, absolutePath);
      }

      return {
        success: true,
        written_path: inputPath,
      };
    },
  });
};
