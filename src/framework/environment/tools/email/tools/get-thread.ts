import type { EmailToolState } from '../types';
import { tool } from 'ai';
import { z } from 'zod';

/**
 * Create the get_thread tool
 */
export const createGetThreadTool = (getState: () => Promise<EmailToolState>) => {
  return tool({
    description: 'Get email thread with all messages',
    inputSchema: z.object({
      thread_id: z.number().int().positive().describe('The thread ID to retrieve'),
    }),
    execute: async ({ thread_id }) => {
      const { threads, emails } = await getState();
      const thread = threads[thread_id];

      if (!thread) {
        return { error: `Thread with ID ${thread_id} not found` };
      }

      const threadEmails = emails
        .filter(e => e.thread_id === thread_id)
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

      return {
        id: thread.id,
        subject: thread.subject,
        participants: thread.participants.map(participant => {
          // Parse participant string (format: "Name <email>" or just "email")
          const match = participant.match(/^([^<]+)<([^>]+)>$/);
          if (match) {
            return {
              name: match[1]?.trim() || '',
              email: match[2]?.trim() || participant,
            };
          }
          return {
            name: '',
            email: participant,
          };
        }),
        messages: threadEmails.map(e => ({
          id: e.id,
          from_name: e.from_name,
          from_email: e.from_email,
          subject: e.subject,
          body: e.body,
          date: e.date,
        })),
      };
    },
  });
};
