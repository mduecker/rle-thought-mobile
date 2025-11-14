import type { EmailToolState } from '../types';
import { tool } from 'ai';
import { z } from 'zod';

/**
 * Create the get_email tool
 */
export const createGetEmailTool = (getState: () => Promise<EmailToolState>) => {
  return tool({
    description: 'Get full email by ID',
    inputSchema: z.object({
      email_id: z.number().int().positive().describe('The email ID to retrieve'),
    }),
    execute: async ({ email_id }) => {
      const { emails } = await getState();
      const email = emails.find(e => e.id === email_id);

      if (!email) {
        return {
          error: `Email with ID ${email_id} not found`,
        };
      }

      return {
        id: email.id,
        from_name: email.from_name,
        from_email: email.from_email,
        to_email: email.to_email,
        subject: email.subject,
        body: email.body,
        date: email.date,
        thread_id: email.thread_id,
      };
    },
  });
};
