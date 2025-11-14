import type { ToolStateManager } from '@packages/rle/framework/types';
import type { Email, EmailToolState } from './types';

/**
 * Email-specific state interface with domain methods
 */
export type EmailStateManager = {
  /**
   * Get all emails (archive + sent)
   */
  getAllEmails: () => Email[];

  /**
   * Get only sent emails
   */
  getSentEmails: () => Email[];

  /**
   * Get emails by thread ID
   */
  getEmailsByThread: (threadId: number) => Email[];

  /**
   * Search emails by query
   */
  searchEmails: (query: string) => Email[];
} & ToolStateManager<EmailToolState>;

/**
 * Create a local in-memory email state implementation
 */
export const createLocalEmailState = (initialState: EmailToolState): EmailStateManager => {
  let state = initialState;

  return {
    getState: () => Promise.resolve(state),

    setState: (newState: EmailToolState | ((prev: EmailToolState) => EmailToolState)) => {
      if (typeof newState === 'function') {
        state = newState(state);
      } else {
        state = newState;
      }
    },

    export: async () => {
      // Email tool doesn't export artifacts
      return [];
    },

    cleanup: async () => {
      // No cleanup needed for in-memory state
    },

    // Domain-specific methods
    getAllEmails: () => [...state.emails, ...state.sentEmails],

    getSentEmails: () => state.sentEmails,

    getEmailsByThread: threadId => [...state.emails, ...state.sentEmails].filter(email => email.thread_id === threadId),

    searchEmails: (query: string) => {
      const lowerQuery = query.toLowerCase();
      return [...state.emails, ...state.sentEmails].filter(
        email =>
          email.subject.toLowerCase().includes(lowerQuery) ||
          email.body.toLowerCase().includes(lowerQuery) ||
          email.from_email.toLowerCase().includes(lowerQuery) ||
          email.to_email.toLowerCase().includes(lowerQuery)
      );
    },
  };
};
