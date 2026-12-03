import {
  GoogleAuthProvider,
  linkWithPopup,
  reauthenticateWithPopup,
  signInWithPopup,
} from 'firebase/auth';
import { auth } from '../firebase';
import { formatFullDate } from '../utils/dateUtils';

export const GMAIL_SCOPES = ['https://www.googleapis.com/auth/gmail.send'] as const;

// In-memory cache only (never persisted to localStorage or sessionStorage)
let cachedGmailAccessToken: string | null = null;

export function setGmailAccessToken(token: string | null): void {
  cachedGmailAccessToken = token || null;
}

export function getGmailAccessToken(): string | null {
  return cachedGmailAccessToken;
}

export function clearGmailAccessToken(): void {
  cachedGmailAccessToken = null;
}

function createGmailProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of GMAIL_SCOPES) {
    provider.addScope(scope);
  }
  return provider;
}

export async function authorizeGmailSend(): Promise<string> {
  const provider = createGmailProvider();
  provider.setCustomParameters({ prompt: 'consent' });

  const currentUser = auth.currentUser;
  if (currentUser) {
    const hasGoogleProvider = currentUser.providerData.some(
      (p) => p.providerId === 'google.com'
    );

    if (hasGoogleProvider) {
      const result = await reauthenticateWithPopup(currentUser, provider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      if (!cred?.accessToken) {
        throw new Error('Could not obtain Gmail send permission from Google.');
      }
      cachedGmailAccessToken = cred.accessToken;
      return cred.accessToken;
    }

    try {
      const result = await linkWithPopup(currentUser, provider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      if (!cred?.accessToken) {
        throw new Error('Could not obtain Gmail send permission from Google.');
      }
      cachedGmailAccessToken = cred.accessToken;
      return cred.accessToken;
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: string }).code)
          : '';
      if (code === 'auth/provider-already-linked') {
        const result = await reauthenticateWithPopup(currentUser, provider);
        const cred = GoogleAuthProvider.credentialFromResult(result);
        if (!cred?.accessToken) {
          throw new Error('Could not obtain Gmail send permission from Google.');
        }
        cachedGmailAccessToken = cred.accessToken;
        return cred.accessToken;
      }
      if (code === 'auth/credential-already-in-use') {
        throw new Error(
          'That Google account is already linked to another PlanGrid user. Sign in with Google to send Gmail notifications from it.'
        );
      }
      throw err;
    }
  }

  const result = await signInWithPopup(auth, provider);
  const cred = GoogleAuthProvider.credentialFromResult(result);
  if (!cred?.accessToken) {
    throw new Error('Could not obtain Gmail send permission from Google.');
  }
  cachedGmailAccessToken = cred.accessToken;
  return cred.accessToken;
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function encodeBase64UrlUtf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function encodeRfc2047Subject(subject: string): string {
  const clean = sanitizeHeaderValue(subject);
  const bytes = new TextEncoder().encode(clean);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

export interface AssignmentNotificationInput {
  toEmail: string;
  toName: string;
  taskTitle: string;
  projectName: string;
  assignedDate: string;
  dueDate: string;
  assignedByName: string;
}

export function buildAssignmentEmailText(input: AssignmentNotificationInput): {
  subject: string;
  body: string;
} {
  const startLabel = input.assignedDate
    ? `${formatFullDate(input.assignedDate)} (${input.assignedDate})`
    : 'Not set';
  const dueLabel = input.dueDate
    ? `${formatFullDate(input.dueDate)} (${input.dueDate})`
    : 'Not set';
  const workspaceUrl = window.location.origin + window.location.pathname;

  const subject = `Assigned to task "${input.taskTitle}" — ${input.projectName}`;
  const body = [
    `Hi ${input.toName || 'there'},`,
    '',
    `You have been assigned to the task "${input.taskTitle}" in project "${input.projectName}" by ${input.assignedByName}.`,
    '',
    `Starting Date: ${startLabel}`,
    `Deadline: ${dueLabel}`,
    '',
    'Open PlanGrid to view details and update progress:',
    workspaceUrl,
  ].join('\n');

  return { subject, body };
}

export async function sendTaskAssignmentEmail(
  accessToken: string,
  input: AssignmentNotificationInput
): Promise<void> {
  const cleanEmail = sanitizeHeaderValue(input.toEmail);
  const cleanName = sanitizeHeaderValue(input.toName).replace(/["<>]/g, '');
  const { subject, body } = buildAssignmentEmailText(input);

  const rawMime = [
    `To: ${cleanName ? `"${cleanName}" <${cleanEmail}>` : cleanEmail}`,
    `Subject: ${encodeRfc2047Subject(subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    body,
  ].join('\r\n');

  const res = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        raw: encodeBase64UrlUtf8(rawMime),
      }),
    }
  );

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      cachedGmailAccessToken = null;
      throw new Error(
        'Gmail permission expired or was not granted. Please authorize Gmail and try again.'
      );
    }
    const errText = await res.text().catch(() => '');
    throw new Error(
      errText || `Failed to send email to ${cleanEmail} (${res.status}).`
    );
  }
}
