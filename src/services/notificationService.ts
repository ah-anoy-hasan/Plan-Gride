import { auth } from '../firebase';
import { TaskNotificationEvent, TeamMember } from '../types/project';
import { formatFullDate } from '../utils/dateUtils';

export interface NotifyResult {
  sent: boolean;
  configured: boolean;
  sentCount: number;
  error?: string;
}

export interface TaskNotificationPayload {
  eventType?: TaskNotificationEvent;
  projectName: string;
  taskTitle: string;
  assignedDate: string;
  dueDate: string;
  completedDate?: string;
  assignedByName: string;
  emailSubject?: string;
  notificationTitle?: string;
  notificationMessage?: string;
  recipients: TeamMember[];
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

function buildDefaultCopy(params: TaskNotificationPayload) {
  const eventType = params.eventType || 'assigned';
  const dueLabel = params.dueDate
    ? `${formatFullDate(params.dueDate)}, 11:59 PM`
    : 'Not set';

  if (eventType === 'completed') {
    return {
      emailSubject:
        params.emailSubject || `Completed: "${params.taskTitle}" — PlanGrid`,
      notificationTitle: params.notificationTitle || 'Task Completed',
      notificationMessage:
        params.notificationMessage ||
        `The task "${params.taskTitle}" in project "${params.projectName}" was marked as completed by ${params.assignedByName}.`,
    };
  }

  if (eventType === 'one_third') {
    return {
      emailSubject:
        params.emailSubject ||
        `Deadline Reminder: "${params.taskTitle}" — PlanGrid`,
      notificationTitle:
        params.notificationTitle || 'Deadline Reminder (1/3 Time Left)',
      notificationMessage:
        params.notificationMessage ||
        `The task "${params.taskTitle}" in project "${params.projectName}" has 1/3 of its timeline remaining before the deadline (${dueLabel}).`,
    };
  }

  if (eventType === 'overdue_tomorrow') {
    return {
      emailSubject:
        params.emailSubject ||
        `Overdue Tomorrow: "${params.taskTitle}" — PlanGrid`,
      notificationTitle:
        params.notificationTitle || 'Will Be Overdue Tomorrow',
      notificationMessage:
        params.notificationMessage ||
        `The task "${params.taskTitle}" in project "${params.projectName}" is due tonight at 11:59 PM (${dueLabel}) and will be overdue tomorrow.`,
    };
  }

  if (eventType === 'overdue') {
    return {
      emailSubject:
        params.emailSubject || `Overdue: "${params.taskTitle}" — PlanGrid`,
      notificationTitle: params.notificationTitle || 'Task Overdue',
      notificationMessage:
        params.notificationMessage ||
        `The task "${params.taskTitle}" in project "${params.projectName}" is now past its deadline (${dueLabel}).`,
    };
  }

  return {
    emailSubject:
      params.emailSubject || `Assigned to "${params.taskTitle}" — PlanGrid`,
    notificationTitle: params.notificationTitle || 'New Task Assignment',
    notificationMessage:
      params.notificationMessage ||
      `You have been assigned to "${params.taskTitle}" in project "${params.projectName}" by ${params.assignedByName}.`,
  };
}

function deduplicateRecipients(recipients: TeamMember[]): TeamMember[] {
  const seen = new Set<string>();
  const unique: TeamMember[] = [];
  for (const r of recipients) {
    const emailKey = (r.email || '').trim().toLowerCase();
    if (!emailKey || seen.has(emailKey)) continue;
    seen.add(emailKey);
    unique.push(r);
  }
  return unique;
}

async function sendViaEmailJs(
  config: { serviceId: string; templateId: string; publicKey: string },
  params: TaskNotificationPayload & {
    workspaceUrl: string;
    emailSubject: string;
    notificationTitle: string;
    notificationMessage: string;
  }
): Promise<NotifyResult> {
  const startLabel = params.assignedDate
    ? `${formatFullDate(params.assignedDate)} (${params.assignedDate})`
    : 'Not set';
  const dueLabel = params.dueDate
    ? `${formatFullDate(params.dueDate)}, 11:59 PM (${params.dueDate})`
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
            event_type: params.eventType || 'assigned',
            email_subject: params.emailSubject,
            notification_title: params.notificationTitle,
            notification_message: params.notificationMessage,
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

export async function sendTaskNotificationEmail(
  params: TaskNotificationPayload
): Promise<NotifyResult> {
  const recipients = deduplicateRecipients(params.recipients);
  if (recipients.length === 0 || !auth.currentUser) {
    return { sent: false, configured: true, sentCount: 0 };
  }

  const workspaceUrl = window.location.origin + window.location.pathname;
  const copy = buildDefaultCopy(params);
  const emailJsConfig = getEmailJsConfig();

  if (emailJsConfig) {
    return sendViaEmailJs(emailJsConfig, {
      ...params,
      recipients,
      workspaceUrl,
      ...copy,
    });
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
        eventType: params.eventType || 'assigned',
        projectName: params.projectName,
        taskTitle: params.taskTitle,
        assignedDate: params.assignedDate,
        dueDate: params.dueDate,
        completedDate: params.completedDate,
        assignedByName: params.assignedByName,
        workspaceUrl,
        emailSubject: copy.emailSubject,
        notificationTitle: copy.notificationTitle,
        notificationMessage: copy.notificationMessage,
        recipients: recipients.map((m) => ({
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
        err instanceof Error
          ? err.message
          : 'Could not send email notification.',
    };
  }
}

export const notifyTaskAssignees = sendTaskNotificationEmail;
