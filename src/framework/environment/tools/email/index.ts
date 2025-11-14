import type { StatefulToolFactory } from '@packages/rle/framework/types';
import type { EmailStateManager } from './state';
import type { EmailToolOptions, EmailToolState } from './types';
import fs from 'node:fs/promises';
import { objectify } from 'radash';
import { createLocalEmailState } from './state';
import { createGetEmailTool } from './tools/get-email';
import { createGetThreadTool } from './tools/get-thread';
import { createListEmailsTool } from './tools/list-emails';
import { createSearchEmailsTool } from './tools/search-emails';
import { createSendEmailTool } from './tools/send-email';

/**
 * Email archive data structure
 */
type EmailArchiveData = {
  emails: Array<{
    id: number;
    thread_id: number;
    from_name: string;
    from_email: string;
    to_email: string;
    cc_email?: string;
    subject: string;
    body: string;
    date: string;
  }>;
  threads: Array<{
    id: number;
    subject: string;
    participants: string[];
  }>;
};

/**
 * Create an email tool with lifecycle management
 *
 * This tool provides email operations (send, search, list, get) with
 * in-memory state management per episode.
 */
export const createEmailTool = (options: EmailToolOptions): StatefulToolFactory<EmailToolState> => {
  const { emailArchivePath, userEmail, userName, sandboxManager } = options;

  // State managed via IEmailState instance
  let stateManager: EmailStateManager | null = null;

  const getState = (): Promise<EmailToolState> => {
    if (!stateManager) {
      throw new Error('Email tool not initialized. Call lifecycle.init() first.');
    }
    return stateManager.getState();
  };

  const setState = (newState: EmailToolState): void => {
    if (!stateManager) {
      throw new Error('Email tool not initialized. Call lifecycle.init() first.');
    }
    stateManager.setState(newState);
  };

  // Create all tool instances with access to state
  const sendEmail = createSendEmailTool(getState, setState, { userEmail, userName });
  const getEmail = createGetEmailTool(getState);
  const getThread = createGetThreadTool(getState);
  const listEmails = createListEmailsTool(getState);
  const searchEmails = createSearchEmailsTool(getState);

  return {
    tools: {
      send_email: sendEmail,
      get_email: getEmail,
      get_thread: getThread,
      list_emails: listEmails,
      search_emails: searchEmails,
    },
    lifecycle: {
      init: async () => {
        let data: string;

        if (sandboxManager) {
          // Load emails.json from Daytona sandbox
          const buffer = await sandboxManager.readFile(emailArchivePath);
          data = buffer.toString('utf-8');
        } else {
          // Load from local file system
          data = await fs.readFile(emailArchivePath, 'utf-8');
        }

        const archiveData = JSON.parse(data) as EmailArchiveData;

        const emails = archiveData.emails || [];
        const threads = objectify(archiveData.threads || [], x => x.id);

        stateManager = createLocalEmailState({
          emails,
          threads,
          sentEmails: [],
        });
      },
      reset: async () => {
        if (stateManager) {
          await stateManager.cleanup();
          stateManager = null;
        }
      },
      export: async (outputDir: string) => {
        return stateManager?.export?.(outputDir) ?? [];
      },
      getState: async () => await stateManager!.getState(),
    },
  };
};
