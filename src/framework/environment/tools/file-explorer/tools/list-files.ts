import type { FileExplorerState } from '../types';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tool } from 'ai';
import { z } from 'zod';
import { safeJoin } from '../index';

/**
 * File tree node structure
 */
type FileTreeNode = {
  type: 'file' | 'directory';
  name: string;
  path: string;
  size?: number;
  children?: FileTreeNode[];
};

/**
 * Tree structure returned by buildTree
 */
type FileTree = {
  children: FileTreeNode[];
};

/**
 * Create the list_files tool
 */
export const createListFilesTool = (getState: () => Promise<FileExplorerState>) => {
  return tool({
    description: 'List all files and directories in the specified path. Returns a tree structure.',
    inputSchema: z.object({
      path: z.string().optional().describe('Path to list (defaults to root)'),
    }),
    execute: async ({ path: inputPath = '.' }) => {
      const state = await getState();

      if (state.sandboxManager) {
        // Using Daytona sandbox - list files remotely
        const remotePath = path.posix.join(state.directory, inputPath === '.' ? '' : inputPath);

        const buildTree = async (remoteDir: string, relativePath: string = ''): Promise<FileTree> => {
          const entries = await state.sandboxManager!.listFiles(remoteDir);
          const children: FileTreeNode[] = [];

          for (const entry of entries) {
            const entryRemotePath = path.posix.join(remoteDir, entry.name);
            const relPath = relativePath ? `${relativePath}/${entry.name}` : entry.name;

            if (entry.type === 'directory') {
              const subtree = await buildTree(entryRemotePath, relPath);
              children.push({
                type: 'directory',
                name: entry.name,
                path: relPath,
                children: subtree.children,
              });
            } else {
              children.push({
                type: 'file',
                name: entry.name,
                path: relPath,
                size: 0, // Size not available from listFiles
              });
            }
          }

          return { children };
        };

        const tree = await buildTree(remotePath, inputPath === '.' ? '' : inputPath);
        return {
          path: inputPath,
          ...tree,
        };
      } else {
        // Using local file system
        const targetPath = safeJoin(state.directory, inputPath);

        const buildTree = async (dirPath: string, relativePath: string = ''): Promise<FileTree> => {
          const entries = await fs.readdir(dirPath, { withFileTypes: true });
          const children: FileTreeNode[] = [];

          for (const entry of entries) {
            const fullPath = path.join(dirPath, entry.name);
            const relPath = relativePath ? `${relativePath}/${entry.name}` : entry.name;

            if (entry.isDirectory()) {
              const subtree = await buildTree(fullPath, relPath);
              children.push({
                type: 'directory',
                name: entry.name,
                path: relPath,
                children: subtree.children,
              });
            } else if (entry.isFile()) {
              const stats = await fs.stat(fullPath);
              children.push({
                type: 'file',
                name: entry.name,
                path: relPath,
                size: stats.size,
              });
            }
          }

          return { children };
        };

        const tree = await buildTree(targetPath, inputPath === '.' ? '' : inputPath);
        return {
          path: inputPath,
          ...tree,
        };
      }
    },
  });
};
