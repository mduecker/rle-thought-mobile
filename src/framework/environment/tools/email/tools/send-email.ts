import type { EmailToolState } from '../types';
import { tool } from 'ai';
import { max } from 'radash';
import { z } from 'zod';

/**
 * Create the send_email tool
 */
export const createSendEmailTool = (
  getState: () => Promise<EmailToolState>,
  setState: (state: EmailToolState) => void,
  options: { userEmail: string; userName: string }
) => {
  return tool({
    description: 'Send an email to a recipient. Can be a new email or a reply to an existing thread.',
    inputSchema: z.object({
      to: z.string().email().describe('Recipient email address'),
      subject: z.string().describe('Subject line of the email'),
      body: z.string().describe('Body content of the email'),
      thread_id: z
        .number()
        .int()
        .positive()
        .optional()
        .describe('Optional: thread ID to reply to (adds email to existing thread)'),
      cc: z.string().email().optional().describe('Optional: CC recipient email address'),
    }),
    execute: async ({ to, subject, body, thread_id, cc }) => {
      const current = await getState();

      if (thread_id && !current.threads[thread_id]) {
        return {
          success: false,
          error: `Thread ${thread_id} not found`,
        };
      }

      // Generate email ID
      const emailId = max(current.emails.map(x => x.id))! + 1;
      const threadId = thread_id ?? max(Object.keys(current.threads).map(Number))! + 1;

      // Create sent email object
      const sentEmail = {
        id: emailId,
        thread_id: threadId,
        from_name: options.userName,
        from_email: options.userEmail,
        to_email: to,
        cc_email: cc,
        subject,
        body,
        date: new Date().toISOString(),
      };

      // Store in state
      setState({
        ...current,
        sentEmails: [...current.sentEmails, sentEmail],
      });

      // Return success response
      return {
        success: true,
        email: sentEmail,
      };
    },
  });
};
