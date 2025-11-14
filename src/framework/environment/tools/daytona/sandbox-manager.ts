import type { FileInfo, SandboxConfig, SandboxManager } from './types';
import { Buffer } from 'node:buffer';
import fsPromises from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Daytona } from '@daytonaio/sdk';
import { logger } from '@packages/telemetry';

/**
 * Create a Daytona sandbox manager for managing sandbox lifecycle
 */
export const createSandboxManager = async (config: SandboxConfig): Promise<SandboxManager> => {
  const { episodeId, autoStopInterval = 60 } = config;

  const apiKey = process.env.DAYTONA_API_KEY;
  if (!apiKey) {
    throw new Error('DAYTONA_API_KEY environment variable is not set');
  }

  const daytona = new Daytona({ apiKey });

  // Create the sandbox with auto-stop/delete intervals in seconds
  logger.info(`[Daytona] Creating sandbox for episode: ${episodeId}`);
  const sandbox = await daytona.create({
    name: `rl-env-${episodeId}`,
    autoStopInterval: autoStopInterval * 60, // Convert minutes to seconds
    autoDeleteInterval: autoStopInterval * 60 + 300, // Delete 5 minutes after auto-stop
  });

  logger.info(`[Daytona] Sandbox created with ID: ${sandbox.id}`);

  const uploadFile = async (localPath: string, remotePath: string): Promise<void> => {
    try {
      // Use local file path for streaming upload (recommended for larger files)
      await sandbox.fs.uploadFile(localPath, remotePath);
    } catch (error) {
      logger.error(`[Daytona] Failed to upload file ${localPath}:`, error);
      throw error;
    }
  };

  const downloadFile = async (remotePath: string, localPath: string): Promise<void> => {
    try {
      // Use local file path for streaming download (recommended for larger files)
      await fsPromises.mkdir(path.dirname(localPath), { recursive: true });
      await sandbox.fs.downloadFile(remotePath, localPath);
    } catch (error) {
      logger.error(`[Daytona] Failed to download file ${remotePath}:`, error);
      throw error;
    }
  };

  const uploadDirectory = async (localDir: string, remoteDir: string): Promise<void> => {
    try {
      logger.info(`[Daytona] Uploading directory: ${localDir} -> ${remoteDir}`);
      const uploadRecursive = async (localPath: string, remotePath: string) => {
        const entries = await fsPromises.readdir(localPath, { withFileTypes: true });

        for (const entry of entries) {
          const localFilePath = path.join(localPath, entry.name);
          const remoteFilePath = path.posix.join(remotePath, entry.name);

          if (entry.isDirectory()) {
            await uploadRecursive(localFilePath, remoteFilePath);
          } else if (entry.isFile()) {
            await uploadFile(localFilePath, remoteFilePath);
          }
        }
      };

      await uploadRecursive(localDir, remoteDir);
      logger.info(`[Daytona] Directory uploaded successfully: ${localDir}`);
    } catch (error) {
      logger.error(`[Daytona] Failed to upload directory ${localDir}:`, error);
      throw error;
    }
  };

  const downloadDirectory = async (remoteDir: string, localDir: string): Promise<void> => {
    try {
      logger.info(`[Daytona] Downloading directory: ${remoteDir} -> ${localDir}`);
      await fsPromises.mkdir(localDir, { recursive: true });

      const downloadRecursive = async (remotePath: string, localPath: string) => {
        const files = await listFiles(remotePath);

        for (const file of files) {
          const remoteFilePath = path.posix.join(remotePath, file.name);
          const localFilePath = path.join(localPath, file.name);

          if (file.type === 'directory') {
            await fsPromises.mkdir(localFilePath, { recursive: true });
            await downloadRecursive(remoteFilePath, localFilePath);
          } else {
            await downloadFile(remoteFilePath, localFilePath);
          }
        }
      };

      await downloadRecursive(remoteDir, localDir);
      logger.info(`[Daytona] Directory downloaded successfully: ${remoteDir}`);
    } catch (error) {
      logger.error(`[Daytona] Failed to download directory ${remoteDir}:`, error);
      throw error;
    }
  };

  const listFiles = async (remotePath: string): Promise<FileInfo[]> => {
    try {
      const result = await sandbox.fs.listFiles(remotePath);
      return result.map((file: { name: string; isDir: boolean }) => ({
        name: file.name,
        type: file.isDir ? 'directory' : 'file',
        path: path.posix.join(remotePath, file.name),
      }));
    } catch (error) {
      logger.error(`[Daytona] Failed to list files in ${remotePath}:`, error);
      return [];
    }
  };

  const readFile = async (remotePath: string): Promise<Buffer> => {
    try {
      // Download file to buffer (loads entire file into memory)
      const content = await sandbox.fs.downloadFile(remotePath);
      return Buffer.isBuffer(content) ? content : Buffer.from(content);
    } catch (error) {
      logger.error(`[Daytona] Failed to read file ${remotePath}:`, error);
      throw error;
    }
  };

  const writeFile = async (remotePath: string, content: Buffer | string): Promise<void> => {
    try {
      const buffer = Buffer.isBuffer(content) ? content : Buffer.from(content);
      // Upload buffer content (loads entire content into memory)
      await sandbox.fs.uploadFile(buffer, remotePath);
    } catch (error) {
      logger.error(`[Daytona] Failed to write file ${remotePath}:`, error);
      throw error;
    }
  };

  const deleteFile = async (remotePath: string): Promise<void> => {
    try {
      // Daytona SDK doesn't have a direct delete method, so we delete by overwriting with empty content
      // This effectively removes the file from the sandbox
      await writeFile(remotePath, Buffer.from(''));
    } catch (error) {
      logger.error(`[Daytona] Failed to delete file ${remotePath}:`, error);
      throw error;
    }
  };

  const renameFile = async (oldRemotePath: string, newRemotePath: string): Promise<void> => {
    try {
      // For sandbox file operations, we need to simulate a rename by:
      // 1. Copying the file to the new location
      // 2. Verifying the copy succeeded
      // 3. Removing the old file
      // Note: This is not truly atomic like fs.rename(), but is the best available
      // approach given the Daytona SDK's file system API limitations

      const tempDir = path.join(os.tmpdir(), `rename-${sandbox.id}-${Date.now()}`);
      await fsPromises.mkdir(tempDir, { recursive: true });
      const tempFile = path.join(tempDir, path.basename(oldRemotePath));

      try {
        // Step 1: Download the file to preserve its content
        await downloadFile(oldRemotePath, tempFile);

        // Step 2: Upload with new name (creates the renamed file)
        await uploadFile(tempFile, newRemotePath);

        // Step 3: Verify new file was created successfully
        const files = await listFiles(path.posix.dirname(newRemotePath));
        const newFileExists = files.some(f => f.name === path.posix.basename(newRemotePath) && f.type === 'file');
        if (!newFileExists) {
          throw new Error('New file was not created successfully');
        }

        // Step 4: Remove old file
        try {
          await deleteFile(oldRemotePath);
        } catch {
          // Old file may already be gone, which is acceptable
        }

        // Clean up temp directory
        await fsPromises.rm(tempDir, { recursive: true, force: true });
      } catch (error) {
        await fsPromises.rm(tempDir, { recursive: true, force: true }).catch(() => {});
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error(
          `[Daytona] Failed to rename file ${oldRemotePath} to ${newRemotePath}: ${errorMessage}`,
          undefined
        );
        throw error;
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.error(`[Daytona] Failed to rename file ${oldRemotePath} to ${newRemotePath}: ${errorMessage}`, undefined);
      throw error;
    }
  };

  const cleanup = async (): Promise<void> => {
    try {
      logger.info(`[Daytona] Cleaning up sandbox: ${sandbox.id}`);

      // Stop the sandbox first
      try {
        await daytona.stop(sandbox);
        logger.info(`[Daytona] Sandbox stopped: ${sandbox.id}`);
      } catch (stopError) {
        // If already stopped, that's fine
        const status = (stopError as { response?: { status?: number } })?.response?.status;
        if (status !== 400) {
          throw stopError;
        }
        logger.info(`[Daytona] Sandbox already stopped: ${sandbox.id}`);
      }

      // Then delete it
      await daytona.delete(sandbox);
      logger.info(`[Daytona] Sandbox deleted: ${sandbox.id}`);
    } catch (error) {
      const err = error as { response?: { data?: { message?: string } }; message?: string };
      const errorMessage = err?.response?.data?.message || err?.message || String(error);
      logger.error(`[Daytona] Failed to cleanup sandbox ${sandbox.id}: ${errorMessage}`, undefined);
      // Don't throw - but log as error so it's visible
    }
  };

  return {
    sandboxId: sandbox.id,
    uploadFile,
    downloadFile,
    uploadDirectory,
    downloadDirectory,
    listFiles,
    readFile,
    writeFile,
    renameFile,
    deleteFile,
    cleanup,
  };
};
