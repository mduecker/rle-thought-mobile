import type { Email, EmailToolState } from '../types';
import { tool } from 'ai';
import { z } from 'zod';

/**
 * Email list item with optional metadata
 */
type EmailListItem = {
  id: number;
  from_name: string;
  from_email: string;
  subject: string;
  body: string;
  snippet?: string;
  date: string;
  thread_id: number;
  is_starred?: boolean;
  is_important?: boolean;
  label_id?: string;
};

/**
 * Create the list_emails tool
 */
export const createListEmailsTool = (getState: () => Promise<EmailToolState>) => {
  return tool({
    description: 'List emails from the archive with optional filtering',
    inputSchema: z.object({
      label: z
        .enum(['inbox', 'sent', 'starred', 'important', 'all'])
        .default('inbox')
        .describe('Filter by label (inbox, sent, starred, important, all). Default: inbox'),
      limit: z
        .number()
        .int()
        .positive()
        .max(100)
        .default(50)
        .describe('Maximum number of emails to return. Default: 50'),
      search: z.string().optional().describe('Optional search query to filter by subject/body/sender'),
    }),
    execute: async ({ label = 'inbox', limit = 50, search }) => {
      const { emails, sentEmails } = await getState();

      let raw: EmailListItem[] = [];

      if (label === 'sent') {
        raw = sentEmails.map(s => ({
          id: s.id,
          from_name: s.from_name,
          from_email: s.from_email,
          subject: s.subject,
          body: s.body,
          snippet: s.body.slice(0, 140),
          date: s.date,
          thread_id: s.thread_id,
        }));
      } else if (label === 'all') {
        raw = [
          ...emails.map(e => ({
            id: e.id,
            from_name: e.from_name,
            from_email: e.from_email,
            subject: e.subject,
            body: e.body,
            snippet: undefined,
            date: e.date,
            thread_id: e.thread_id,
          })),
          ...sentEmails.map(s => ({
            id: s.id,
            from_name: s.from_name,
            from_email: s.from_email,
            subject: s.subject,
            body: s.body,
            snippet: s.body.slice(0, 140),
            date: s.date,
            thread_id: s.thread_id,
          })),
        ];
      } else {
        // inbox, starred, important
        // Note: Email type doesn't include snippet, is_starred, is_important, label_id
        // These are handled as optional in EmailListItem
        raw = emails.map(e => {
          const emailWithMetadata = e as Email & {
            snippet?: string;
            is_starred?: boolean;
            is_important?: boolean;
            label_id?: string;
          };
          return {
            id: e.id,
            from_name: e.from_name,
            from_email: e.from_email,
            subject: e.subject,
            body: e.body,
            snippet: emailWithMetadata.snippet,
            date: e.date,
            thread_id: e.thread_id,
            is_starred: emailWithMetadata.is_starred,
            is_important: emailWithMetadata.is_important,
            label_id: emailWithMetadata.label_id,
          };
        });

        if (label === 'starred') raw = raw.filter(e => e.is_starred);
        else if (label === 'important') raw = raw.filter(e => e.is_important);
        else raw = raw.filter(e => e.label_id === label);
      }

      if (search) {
        const searchLower = search.toLowerCase();
        raw = raw.filter(e => {
          return (
            e.subject.toLowerCase().includes(searchLower) ||
            e.body.toLowerCase().includes(searchLower) ||
            e.from_name.toLowerCase().includes(searchLower) ||
            e.from_email.toLowerCase().includes(searchLower)
          );
        });
      }

      raw.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      const limited = raw.slice(0, limit);

      return limited.map(e => ({
        id: e.id,
        from_name: e.from_name,
        from_email: e.from_email,
        subject: e.subject,
        snippet: e.snippet ?? e.body.slice(0, 140),
        date: e.date,
        thread_id: e.thread_id,
      }));
    },
  });
};
