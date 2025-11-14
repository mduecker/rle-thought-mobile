import type { ToolVerifiers } from '@packages/rle/framework/types';
import type { EmailToolState } from './types';

/**
 * Pure verifier functions for EmailTool
 *
 * These are PURE functions that only operate on state snapshots.
 * They receive states from AgentResult, not from tool instances.
 *
 * Contract:
 * - Same inputs always produce same outputs
 * - No side effects
 * - No access to external state (filesystem, network, etc.)
 */

export const EmailToolVerifiers: ToolVerifiers<EmailToolState> = {
  checkEmailSentTo: (
    initialState: EmailToolState,
    finalState: EmailToolState,
    params?: Record<string, unknown>
  ): boolean => {
    const toEmail = params?.to_email as string;

    if (!toEmail) {
      throw new Error('Parameter "to_email" is required for checkEmailSentTo verifier');
    }

    // Get emails sent during this episode (not in initial state)
    const newlySentEmails = finalState.sentEmails.slice(initialState.sentEmails.length);

    // Check if any newly sent email has the target recipient
    return newlySentEmails.some(email => email.to_email === toEmail || email.cc_email?.includes(toEmail));
  },

  checkEmailSent: (initialState: EmailToolState, finalState: EmailToolState): boolean => {
    return finalState.sentEmails.length > initialState.sentEmails.length;
  },

  getEmailsSentCount: (initialState: EmailToolState, finalState: EmailToolState): number => {
    return finalState.sentEmails.length - initialState.sentEmails.length;
  },

  checkEmailSentWithSubject: (
    initialState: EmailToolState,
    finalState: EmailToolState,
    params?: Record<string, unknown>
  ): boolean => {
    const subject = params?.subject as string;

    if (!subject) {
      throw new Error('Parameter "subject" is required for checkEmailSentWithSubject verifier');
    }

    const newlySentEmails = finalState.sentEmails.slice(initialState.sentEmails.length);
    const lowerSubject = subject.toLowerCase();

    return newlySentEmails.some(email => email.subject.toLowerCase().includes(lowerSubject));
  },

  checkEmailSentInThread: (
    initialState: EmailToolState,
    finalState: EmailToolState,
    params?: Record<string, unknown>
  ): boolean => {
    const threadId = params?.thread_id as number;

    if (!threadId) {
      throw new Error('Parameter "thread_id" is required for checkEmailSentInThread verifier');
    }

    const newlySentEmails = finalState.sentEmails.slice(initialState.sentEmails.length);

    return newlySentEmails.some(email => email.thread_id === threadId);
  },
};
