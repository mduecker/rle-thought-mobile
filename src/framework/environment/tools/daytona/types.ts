import type { Buffer } from 'node:buffer';

/**
 * Configuration for creating a Daytona sandbox
 */
export type SandboxConfig = {
  /** Unique identifier for this episode */
  episodeId: string;
  /** Auto-stop interval in minutes (default: 60) */
  autoStopInterval?: number;
  /** Auto-archive interval in minutes (default: 1440) */
  autoArchiveInterval?: number;
};

/**
 * File/directory metadata
 */
export type FileInfo = {
  name: string;
  type: 'file' | 'directory';
  path?: string;
};

/**
 * Sandbox manager interface for managing Daytona sandbox lifecycle
 */
export type SandboxManager = {
  /** The Daytona sandbox ID */
  sandboxId: string;
  /** Upload a single file to the sandbox */
  uploadFile: (localPath: string, remotePath: string) => Promise<void>;
  /** Download a single file from the sandbox */
  downloadFile: (remotePath: string, localPath: string) => Promise<void>;
  /** Upload an entire directory recursively */
  uploadDirectory: (localDir: string, remoteDir: string) => Promise<void>;
  /** Download an entire directory recursively */
  downloadDirectory: (remoteDir: string, localDir: string) => Promise<void>;
  /** List files in a directory */
  listFiles: (remotePath: string) => Promise<FileInfo[]>;
  /** Read a file's contents as a Buffer */
  readFile: (remotePath: string) => Promise<Buffer>;
  /** Write content to a file */
  writeFile: (remotePath: string, content: Buffer | string) => Promise<void>;
  /** Rename or move a file (atomic operation) */
  renameFile: (oldRemotePath: string, newRemotePath: string) => Promise<void>;
  /** Delete a file from the sandbox */
  deleteFile: (remotePath: string) => Promise<void>;
  /** Stop and archive the sandbox */
  cleanup: () => Promise<void>;
};
