import type { StatefulToolFactory } from '@packages/rle/framework/types';
import type { ToolSet } from 'ai';
import type { FileExplorerOptions, FileExplorerState } from './types';
import fsPromises from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { logger } from '@packages/telemetry';
import { createFilterSheetTool } from './tools/filter-sheet';
import { createListFilesTool } from './tools/list-files';
import { createListSheetsTool } from './tools/list-sheets';
import { createReadFileTool } from './tools/read-file';
import { createReadRangeTool } from './tools/read-range';
import { createWriteCellTool } from './tools/write-cell';
import { createWriteFileTool } from './tools/write-file';

/**
 * Recursively copy directory contents
 */
const copyDirectoryContents = async (sourceDir: string, targetDir: string): Promise<void> => {
  const entries = await fsPromises.readdir(sourceDir, { withFileTypes: true });
  await Promise.all(
    entries.map(async entry => {
      const src = path.join(sourceDir, entry.name);
      const dest = path.join(targetDir, entry.name);
      if (entry.isDirectory()) {
        await fsPromises.mkdir(dest, { recursive: true });
        await copyDirectoryContents(src, dest);
      } else if (entry.isSymbolicLink()) {
        const link = await fsPromises.readlink(src);
        await fsPromises.symlink(link, dest);
      } else if (entry.isFile()) {
        await fsPromises.mkdir(path.dirname(dest), { recursive: true });
        await fsPromises.copyFile(src, dest);
      }
    })
  );
};

/**
 * Normalize a path by removing leading slashes and backslashes
 */
const normalizePath = (inputPath: string): string => {
  if (!inputPath || typeof inputPath !== 'string') {
    return '.';
  }
  // Remove leading slashes and normalize separators
  return inputPath.replace(/\\/g, '/').replace(/^\/+/, '') || '.';
};

/**
 * Safely join a base directory with a relative path.
 * Prevents path traversal attacks by validating the result stays within base.
 * For sandbox paths (starting with 'workspace/'), uses POSIX join instead of local resolve.
 */
export const safeJoin = (base: string, relativePath: string): string => {
  const normalized = normalizePath(relativePath);

  if (!normalized || normalized === '') {
    throw new Error('A valid relative path is required');
  }

  // For sandbox remote paths, use POSIX join
  if (base.startsWith('workspace/') || base.startsWith('/workspace/')) {
    const targetPath = path.posix.join(base, normalized);
    const relative = path.posix.relative(base, targetPath);

    if (relative.startsWith('..') || path.posix.isAbsolute(relative)) {
      throw new Error(`Path escapes base directory: ${relativePath}`);
    }

    return targetPath;
  }

  // For local paths, use standard resolution
  const baseResolved = path.resolve(base);
  const targetPath = path.resolve(baseResolved, normalized);
  const relative = path.relative(baseResolved, targetPath);

  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Path escapes base directory: ${relativePath}`);
  }

  return targetPath;
};

/**
 * Create a file explorer tool with lifecycle management
 *
 * This tool provides file system operations (read, write, list) and XLSX operations
 * with temp directory isolation per episode or Daytona sandbox isolation.
 */
export const createFileExplorerTool = (options: FileExplorerOptions): StatefulToolFactory<FileExplorerState> => {
  const { directory, readOnly = false, episodeId, sandboxManager } = options;

  // State managed via closure
  let state: FileExplorerState | null = null;

  const getState = (): FileExplorerState => {
    if (!state) {
      throw new Error('File explorer tool not initialized. Call lifecycle.init() first.');
    }
    return state;
  };

  // Create all tool instances with access to state
  const listFiles = createListFilesTool(getState);
  const readFile = createReadFileTool(getState);
  const writeFile = createWriteFileTool(getState);
  const listSheets = createListSheetsTool(getState);
  const readRange = createReadRangeTool(getState);
  const filterSheet = createFilterSheetTool(getState);
  const writeCell = createWriteCellTool(getState);

  // Collect tools based on readOnly setting
  const tools: ToolSet = readOnly
    ? ({
        list_files: listFiles,
        read_file: readFile,
        list_sheets: listSheets,
        read_range: readRange,
        filter_sheet: filterSheet,
      } as ToolSet)
    : {
        list_files: listFiles,
        read_file: readFile,
        write_file: writeFile,
        list_sheets: listSheets,
        read_range: readRange,
        filter_sheet: filterSheet,
        write_cell: writeCell,
      };

  return {
    tools,
    lifecycle: {
      init: async () => {
        if (sandboxManager) {
          // Using Daytona sandbox - directory is already a remote path
          // Create temp directory for complex file processing
          const tempDir = await fsPromises.mkdtemp(path.join(os.tmpdir(), `rl-file-processing-${episodeId}-`));

          state = {
            directory,
            folder: episodeId,
            sandboxManager,
            tempDir,
          };

          logger.info(`[FileExplorer] Initialized with Daytona sandbox: ${sandboxManager.sandboxId}`);
        } else {
          // Using local file system - copy files to temp directory
          const sourceDir = path.resolve(directory);
          const tempBase = await fsPromises.mkdtemp(path.join(os.tmpdir(), `rl-data-room-${episodeId}-`));
          await copyDirectoryContents(sourceDir, tempBase);
          const folder = tempBase.split('/').pop()!;

          state = {
            directory: tempBase,
            folder,
          };

          logger.info(`[FileExplorer] Initialized with local temp directory: ${tempBase}`);
        }
      },
      reset: async () => {
        if (state) {
          try {
            // Clean up temp directory (either local or processing temp)
            if (state.tempDir) {
              await fsPromises.rm(state.tempDir, { recursive: true, force: true });
              logger.info('[FileExplorer] Cleaned up temp processing directory');
            } else if (!state.sandboxManager) {
              // Only clean up directory if not using sandbox (local mode)
              await fsPromises.rm(state.directory, { recursive: true, force: true });
              logger.info('[FileExplorer] Cleaned up local temp directory');
            }
          } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.warn('[FileExplorer] Failed to clean up temp directory:', { error: errorMessage });
          }
          state = null;
        }
      },
      export: async (outputDir: string) => {
        if (!state) return [];

        const artifacts: Array<{ filename: string; absolutePath: string }> = [];
        const outputDataroomDir = path.join(outputDir, 'dataroom');
        await fsPromises.mkdir(outputDataroomDir, { recursive: true });

        if (state.sandboxManager) {
          // Download all files from sandbox to output directory
          await state.sandboxManager.downloadDirectory(state.directory, outputDataroomDir);

          // Build artifacts list
          const buildArtifactsList = async (localDir: string, basePath: string) => {
            const entries = await fsPromises.readdir(localDir, { withFileTypes: true });
            for (const entry of entries) {
              const localPath = path.join(localDir, entry.name);
              const relativePath = path.join(basePath, entry.name);
              if (entry.isDirectory()) {
                await buildArtifactsList(localPath, relativePath);
              } else if (entry.isFile()) {
                artifacts.push({
                  filename: relativePath,
                  absolutePath: localPath,
                });
              }
            }
          };

          await buildArtifactsList(outputDataroomDir, '');
        } else {
          // Copy all files from local temp directory to output directory
          const copyRecursive = async (src: string, dest: string) => {
            const entries = await fsPromises.readdir(src, { withFileTypes: true });
            for (const entry of entries) {
              const srcPath = path.join(src, entry.name);
              const destPath = path.join(dest, entry.name);
              if (entry.isDirectory()) {
                await fsPromises.mkdir(destPath, { recursive: true });
                await copyRecursive(srcPath, destPath);
              } else if (entry.isFile()) {
                await fsPromises.copyFile(srcPath, destPath);
                artifacts.push({
                  filename: path.relative(state!.directory, srcPath),
                  absolutePath: destPath,
                });
              }
            }
          };

          await copyRecursive(state.directory, outputDataroomDir);
        }

        return artifacts;
      },
      getState: () => state as FileExplorerState,
    },
  };
};
