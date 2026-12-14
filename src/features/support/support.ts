export const SUPPORT_BUCKET = 'support-attachments';
export const SUPPORT_IMAGE_LIMIT = 2 * 1024 * 1024;
export const SUPPORT_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

export const SUPPORT_KINDS = {
  feedback: 'Feedback',
  help: 'Help request',
  report: 'Problem report',
} as const;

export const SUPPORT_STATUSES = {
  new: 'New',
  in_review: 'In review',
  resolved: 'Resolved',
} as const;

export const AUDIT_ACTIVITY_LABELS = {
  support_resolved: 'Resolved and moved to recycle bin',
  support_deleted: 'Moved to recycle bin',
  support_restored: 'Restored to inbox',
  support_in_review: 'Marked in review',
  support_reopened: 'Marked new',
  support_purged: 'Permanently deleted',
  test_account_created: 'Test account created',
  test_account_deleted: 'Test account deleted',
} as const;

export type SupportKind = keyof typeof SUPPORT_KINDS;
export type SupportStatus = keyof typeof SUPPORT_STATUSES;

export type SupportSubmission = {
  id: string;
  kind: SupportKind;
  status: SupportStatus;
  name: string;
  email: string | null;
  rating: number | null;
  message: string;
  expected: string | null;
  steps: string | null;
  app_version: string | null;
  browser: string | null;
  attachment_path: string | null;
  created_at: string;
  trashed_at: string | null;
  purge_started_at: string | null;
};
