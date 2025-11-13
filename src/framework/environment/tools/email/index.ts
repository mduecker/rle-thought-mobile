import type { StatefulToolFactory } from '@packages/rle/framework/types';
import type { EmailToolOptions, EmailToolState } from './types';
import fs from 'node:fs/promises';
import { objectify } from 'radash';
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

  // State managed via closure
  let state: EmailToolState | null = null;

  const getState = (): EmailToolState => {
    if (!state) {
      throw new Error('Email tool not initialized. Call lifecycle.init() first.');
    }
    return state;
  };

  const setState = (newState: EmailToolState): void => {
    state = newState;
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

        state = {
          emails,
          threads,
          sentEmails: [],
        };
      },
      reset: async () => {
        // No cleanup needed for in-memory state
        state = null;
      },
      getState: () => state as EmailToolState,
    },
  };
};
