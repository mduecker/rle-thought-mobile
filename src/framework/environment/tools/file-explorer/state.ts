import type { ToolStateManager } from '@packages/rle/framework/types';
import type { Buffer } from 'node:buffer';
import type { SandboxManager } from '../daytona/types';
import type { FileExplorerState } from './types';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import { logger } from '@packages/telemetry';
import { safeJoin } from './index';

/**
 * File metadata structure
 */
export type FileMetadata = {
  name: string;
  path: string;
  size: number;
  isDirectory: boolean;
  modified?: Date;
};

/**
 * File explorer-specific state interface with domain methods
 */
export type FileExplorerStateManager = {
  /**
   * List files in a directory
   */
  listFiles: (dirPath?: string) => Promise<FileMetadata[]>;

  /**
   * Check if a file exists
   */
  fileExists: (filePath: string) => Promise<boolean>;

  /**
   * Read file contents (returns buffer)
   */
  readFile: (filePath: string) => Promise<Buffer>;

  /**
   * Get file metadata
   */
  getFileMetadata: (filePath: string) => Promise<FileMetadata>;
} & ToolStateManager<FileExplorerState>;

/**
 * Create a local file system-based file explorer state implementation
 */
export const createLocalFileExplorerState = (initialState: FileExplorerState): FileExplorerStateManager => {
  let state = initialState;

  return {
    getState: () => Promise.resolve(state),

    setState: newState => {
      if (typeof newState === 'function') {
        state = newState(state);
      } else {
        state = newState;
      }
    },

    cleanup: async () => {
      try {
        // Clean up local temp directory
        await fsPromises.rm(state.directory, { recursive: true, force: true });
      } catch {
        // Log warning but don't throw - cleanup is best effort
        logger.warn('[FileExplorer] Failed to clean up temp directory:', undefined);
      }
    },

    // Domain-specific methods
    listFiles: async (dirPath = '.') => {
      const targetDir = safeJoin(state.directory, dirPath);
      const entries = await fsPromises.readdir(targetDir, { withFileTypes: true });
      const metadata = await Promise.all(
        entries.map(async entry => {
          const fullPath = path.join(targetDir, entry.name);
          const stats = await fsPromises.stat(fullPath);
          return {
            name: entry.name,
            path: path.join(dirPath, entry.name),
            size: stats.size,
            isDirectory: entry.isDirectory(),
            modified: stats.mtime,
          };
        })
      );
      return metadata;
    },

    fileExists: async filePath => {
      try {
        const localPath = safeJoin(state.directory, filePath);
        await fsPromises.access(localPath);
        return true;
      } catch {
        return false;
      }
    },

    readFile: async filePath => {
      const localPath = safeJoin(state.directory, filePath);
      return await fsPromises.readFile(localPath);
    },

    getFileMetadata: async filePath => {
      const localPath = safeJoin(state.directory, filePath);
      const stats = await fsPromises.stat(localPath);
      return {
        name: path.basename(filePath),
        path: filePath,
        size: stats.size,
        isDirectory: stats.isDirectory(),
        modified: stats.mtime,
      };
    },
  };
};

/**
 * Create a Daytona sandbox-based file explorer state implementation
 */
export const createDaytonaFileExplorerState = (
  initialState: FileExplorerState,
  sandboxManager: SandboxManager
): FileExplorerStateManager => {
  let state = initialState;

  return {
    getState: () => Promise.resolve(state),

    setState: (newState: FileExplorerState | ((prev: FileExplorerState) => FileExplorerState)) => {
      if (typeof newState === 'function') {
        state = newState(state);
      } else {
        state = newState;
      }
    },

    cleanup: async () => {
      try {
        // Clean up temp processing directory if it exists
        if (state.tempDir) {
          await fsPromises.rm(state.tempDir, { recursive: true, force: true });
        }
        // Note: We don't clean up the sandbox directory itself
        // as that's managed by the sandbox lifecycle
      } catch {
        // Log warning but don't throw - cleanup is best effort
        logger.warn('[FileExplorer] Failed to clean up temp directory:', undefined);
      }
    },

    // Domain-specific methods
    listFiles: async (dirPath = '.') => {
      const remotePath = path.posix.join(state.directory, dirPath === '.' ? '' : dirPath);
      const entries = await sandboxManager.listFiles(remotePath);
      return entries.map(entry => ({
        name: entry.name,
        path: path.posix.join(dirPath, entry.name),
        size: 0, // Size not available from listFiles API
        isDirectory: entry.type === 'directory',
        modified: undefined, // Not available from listFiles API
      }));
    },

    fileExists: async (filePath: string) => {
      try {
        // For sandbox, try to read the file to check existence
        const remotePath = path.posix.join(state.directory, filePath);
        await sandboxManager.readFile(remotePath);
        return true;
      } catch {
        return false;
      }
    },

    readFile: async (filePath: string) => {
      const remotePath = path.posix.join(state.directory, filePath);
      return await sandboxManager.readFile(remotePath);
    },

    getFileMetadata: async (filePath: string) => {
      // For sandbox, we can only get basic info from listFiles
      const remotePath = path.posix.join(state.directory, filePath);
      const parentDir = path.posix.dirname(remotePath);
      const fileName = path.posix.basename(remotePath);
      const entries = await sandboxManager.listFiles(parentDir);
      const entry = entries.find(e => e.name === fileName);

      if (!entry) {
        throw new Error(`File not found: ${filePath}`);
      }

      return {
        name: entry.name,
        path: filePath,
        size: 0, // Not available from listFiles API
        isDirectory: entry.type === 'directory',
        modified: undefined, // Not available from listFiles API
      };
    },
  };
};
