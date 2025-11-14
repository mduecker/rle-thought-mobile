import type { FileExplorerState } from '../types';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tool } from 'ai';
import mime from 'mime-types';
import { z } from 'zod';
import { safeJoin } from '../index';
import { readBinaryAsDataUrl, readCsv, readExcel, readJpg, readJson, readPdf, readTxt } from './read-file-helpers';

/**
 * Create the read_file tool
 */
export const createReadFileTool = (getState: () => Promise<FileExplorerState>) => {
  return tool({
    description: 'Read a file. If the file is an .xlsx, returns a CSV string.',
    inputSchema: z.object({
      path: z.string().describe('Path to the file to read'),
    }),
    execute: async ({ path: inputPath }) => {
      const state = await getState();
      let filePath: string;

      if (state.sandboxManager) {
        // Download file from Daytona sandbox to temp directory for processing
        const remotePath = path.posix.join(state.directory, inputPath);
        filePath = path.join(state.tempDir!, path.basename(inputPath));
        await state.sandboxManager.downloadFile(remotePath, filePath);
      } else {
        // Using local file system
        filePath = safeJoin(state.directory, inputPath);
      }

      const stats = await fs.stat(filePath);

      if (!stats.isFile()) {
        throw new Error(`Requested path is not a file: ${inputPath}`);
      }

      // mime.lookup returns string | false, but mime-types doesn't have proper types
      // Use type assertion since the library doesn't provide types
      const mimeTypeResult = (mime.lookup as (filePath: string) => string | false)(filePath);
      const mimeType: string = mimeTypeResult !== false ? mimeTypeResult : 'application/octet-stream';

      if (mimeType === 'application/json') {
        return await readJson(filePath);
      }

      if (mimeType === 'text/csv') {
        return await readCsv(filePath);
      }

      if (mimeType === 'application/pdf') {
        return await readPdf(filePath);
      }

      if (
        mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
        mimeType === 'application/vnd.ms-excel'
      ) {
        return await readExcel(filePath);
      }

      if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
        return await readJpg(filePath);
      }

      if (mimeType.startsWith('text/')) {
        return await readTxt(filePath);
      }

      return await readBinaryAsDataUrl(filePath, mimeType);
    },
  });
};
