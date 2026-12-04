import { auth } from '../firebase';
import { TeamMember } from '../types/project';
import { formatFullDate } from '../utils/dateUtils';

export interface NotifyResult {
  sent: boolean;
  configured: boolean;
  sentCount: number;
  error?: string;
}

function cleanEnvValue(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/^['"]+|['"]+$/g, '').trim();
}

function getEmailJsConfig() {
  const serviceId = cleanEnvValue(import.meta.env.VITE_EMAILJS_SERVICE_ID);
  const templateId = cleanEnvValue(import.meta.env.VITE_EMAILJS_TEMPLATE_ID);
  const publicKey = cleanEnvValue(import.meta.env.VITE_EMAILJS_PUBLIC_KEY);

  if (serviceId && templateId && publicKey) {
    return { serviceId, templateId, publicKey };
  }
  return null;
}

function getNotificationApiUrl(): string {
  const configuredBase = import.meta.env.VITE_NOTIFICATION_API_URL as
    | string
    | undefined;
  if (configuredBase && configuredBase.trim()) {
    return `${configuredBase.trim().replace(/\/$/, '')}/api/notify-assignment`;
  }
  return '/api/notify-assignment';
}

async function sendViaEmailJs(
  config: { serviceId: string; templateId: string; publicKey: string },
  params: {
    projectName: string;
    taskTitle: string;
    assignedDate: string;
    dueDate: string;
    assignedByName: string;
    workspaceUrl: string;
    recipients: TeamMember[];
  }
): Promise<NotifyResult> {
  const startLabel = params.assignedDate
    ? `${formatFullDate(params.assignedDate)} (${params.assignedDate})`
    : 'Not set';
  const dueLabel = params.dueDate
    ? `${formatFullDate(params.dueDate)} (${params.dueDate})`
    : 'Not set';

  let sentCount = 0;
  let lastError = '';

  for (const recipient of params.recipients) {
    if (!recipient.email) continue;
    try {
      const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_id: config.serviceId,
          template_id: config.templateId,
          user_id: config.publicKey,
          template_params: {
            to_email: recipient.email,
            to_name: recipient.name || 'Team Member',
            task_name: params.taskTitle,
            project_name: params.projectName,
            starting_date: startLabel,
            deadline: dueLabel,
            assigned_by: params.assignedByName,
            app_url: params.workspaceUrl,
          },
        }),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        lastError = text || `EmailJS request failed (${res.status}).`;
      } else {
        sentCount += 1;
      }
    } catch (err) {
      lastError =
        err instanceof Error ? err.message : 'Could not reach EmailJS.';
    }
  }

  return {
    sent: sentCount > 0,
    configured: true,
    sentCount,
    ...(sentCount === 0 && lastError ? { error: lastError } : {}),
  };
}

export async function notifyTaskAssignees(params: {
  projectName: string;
  taskTitle: string;
  assignedDate: string;
  dueDate: string;
  assignedByName: string;
  recipients: TeamMember[];
}): Promise<NotifyResult> {
  if (params.recipients.length === 0 || !auth.currentUser) {
    return { sent: false, configured: true, sentCount: 0 };
  }

  const workspaceUrl = window.location.origin + window.location.pathname;
  const emailJsConfig = getEmailJsConfig();
  if (emailJsConfig) {
    return sendViaEmailJs(emailJsConfig, { ...params, workspaceUrl });
  }

  try {
    const idToken = await auth.currentUser.getIdToken();
    const res = await fetch(getNotificationApiUrl(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        projectName: params.projectName,
        taskTitle: params.taskTitle,
        assignedDate: params.assignedDate,
        dueDate: params.dueDate,
        assignedByName: params.assignedByName,
        workspaceUrl,
        recipients: params.recipients.map((m) => ({
          name: m.name,
          email: m.email,
        })),
      }),
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        sent: false,
        configured: false,
        sentCount: 0,
        error:
          'Add EmailJS secrets in GitHub Actions to send automatic emails from GitHub Pages.',
      };
    }

    const data = (await res.json()) as Partial<NotifyResult>;
    return {
      sent: Boolean(data.sent),
      configured: Boolean(data.configured),
      sentCount: Number(data.sentCount ?? 0),
      error: data.error,
    };
  } catch (err) {
    return {
      sent: false,
      configured: false,
      sentCount: 0,
      error:
        err instanceof Error ? err.message : 'Could not send email notification.',
    };
  }
}
