import type { SandboxManager } from '../daytona/types';

/**
 * Options for creating a file explorer tool
 */
export type FileExplorerOptions = {
  /** Source directory to copy and explore (or remote path if using sandbox) */
  directory: string;

  /** Whether to enable write operations */
  readOnly?: boolean;

  /** Episode context for isolation */
  episodeId: string;

  /** Optional: Daytona sandbox manager for remote file operations */
  sandboxManager?: SandboxManager;
};

/**
 * State maintained by file explorer tool
 */
export type FileExplorerState = {
  /** Directory where files are located (temp dir or remote path in sandbox) */
  directory: string;

  /** Name of the folder */
  folder: string;

  /** Optional: Daytona sandbox manager for remote operations */
  sandboxManager?: SandboxManager;

  /** Optional: Local temp directory for complex file processing */
  tempDir?: string;
};
