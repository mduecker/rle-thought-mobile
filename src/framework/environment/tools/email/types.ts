import type { SandboxManager } from '../daytona/types';

/**
 * Email object structure
 */
export type Email = {
  id: number;
  thread_id: number;
  from_name: string;
  from_email: string;
  to_email: string;
  cc_email?: string;
  subject: string;
  body: string;
  date: string;
};

/**
 * Email thread structure
 */
export type EmailThread = {
  id: number;
  subject: string;
  participants: string[];
};

/**
 * Options for creating an email tool
 */
export type EmailToolOptions = {
  /** Path to the email archive JSON file (local or remote path if using sandbox) */
  emailArchivePath: string;

  /** Email address of the agent/user */
  userEmail: string;

  /** Name of the agent/user */
  userName: string;

  /** Episode context for isolation */
  episodeId: string;

  /** Optional: Daytona sandbox manager for loading emails from sandbox */
  sandboxManager?: SandboxManager;
};

/**
 * State maintained by email tool
 */
export type EmailToolState = {
  /** All emails in the archive */
  emails: Email[];

  /** Threads indexed by ID */
  threads: Record<number, EmailThread>;

  /** Emails sent during this episode */
  sentEmails: Email[];
};
