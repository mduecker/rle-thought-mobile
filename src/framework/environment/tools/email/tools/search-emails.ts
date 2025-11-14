import type { Email, EmailToolState } from '../types';
import { tool } from 'ai';
import { z } from 'zod';

/**
 * Email search item with optional metadata
 */
type EmailSearchItem = {
  id: number;
  from_name: string;
  from_email: string;
  subject: string;
  body: string;
  date: string;
  thread_id: number;
  is_starred?: boolean;
  is_important?: boolean;
  label_id: string;
};

/**
 * Create the search_emails tool
 */
export const createSearchEmailsTool = (getState: () => Promise<EmailToolState>) => {
  return tool({
    description: 'Search emails by keyword in subject, body, or sender',
    inputSchema: z.object({
      query: z.string().describe('Search query string'),
      label: z
        .enum(['inbox', 'sent', 'starred', 'important', 'all'])
        .optional()
        .describe('Optional label filter (inbox, sent, starred, important, all)'),
    }),
    execute: async ({ query, label }) => {
      const { emails, sentEmails } = await getState();

      let dataset: EmailSearchItem[] = [];
      if (label === 'sent') {
        dataset = sentEmails.map(s => ({
          id: s.id,
          from_name: s.from_name,
          from_email: s.from_email,
          subject: s.subject,
          body: s.body,
          date: s.date,
          thread_id: s.thread_id,
          label_id: 'sent',
        }));
      } else if (!label || label === 'all') {
        dataset = [
          ...emails.map(e => {
            const emailWithMetadata = e as Email & {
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
              date: e.date,
              thread_id: e.thread_id,
              is_starred: emailWithMetadata.is_starred,
              is_important: emailWithMetadata.is_important,
              label_id: emailWithMetadata.label_id ?? 'inbox',
            };
          }),
          ...sentEmails.map(s => ({
            id: s.id,
            from_name: s.from_name,
            from_email: s.from_email,
            subject: s.subject,
            body: s.body,
            date: s.date,
            thread_id: s.thread_id,
            label_id: 'sent',
            is_starred: false,
            is_important: false,
          })),
        ];
      } else {
        dataset = emails.map(e => {
          const emailWithMetadata = e as Email & {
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
            date: e.date,
            thread_id: e.thread_id,
            is_starred: emailWithMetadata.is_starred,
            is_important: emailWithMetadata.is_important,
            label_id: emailWithMetadata.label_id ?? 'inbox',
          };
        });
        if (label === 'starred') dataset = dataset.filter(e => e.is_starred);
        else if (label === 'important') dataset = dataset.filter(e => e.is_important);
        else dataset = dataset.filter(e => e.label_id === label);
      }

      const q = query.toLowerCase();
      const results: Array<{
        id: number;
        from_name: string;
        from_email: string;
        subject: string;
        date: string;
        matches: string[];
        thread_id: number;
      }> = [];

      for (const email of dataset) {
        const matches: string[] = [];
        const subject = email.subject.toLowerCase();
        if (subject.includes(q)) {
          matches.push(`Subject: ${email.subject}`);
        }
        const bodyLower = email.body.toLowerCase();
        const idx = bodyLower.indexOf(q);
        if (idx !== -1) {
          const start = Math.max(0, idx - 50);
          const end = Math.min(email.body.length, idx + query.length + 50);
          const snippet = email.body.slice(start, end).trim();
          matches.push(`Body: ...${snippet}...`);
        }
        const fromName = email.from_name.toLowerCase();
        const fromEmail = email.from_email.toLowerCase();
        if (fromName.includes(q) || fromEmail.includes(q)) {
          matches.push(`From: ${email.from_name} <${email.from_email}>`);
        }

        if (matches.length > 0) {
          results.push({
            id: email.id,
            from_name: email.from_name,
            from_email: email.from_email,
            subject: email.subject,
            date: email.date,
            matches,
            thread_id: email.thread_id,
          });
        }
      }

      results.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      return results;
    },
  });
};
