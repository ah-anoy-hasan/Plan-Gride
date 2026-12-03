import { auth } from '../firebase';
import { TeamMember } from '../types/project';

export interface NotifyResult {
  sent: boolean;
  configured: boolean;
  sentCount: number;
  error?: string;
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

  try {
    const idToken = await auth.currentUser.getIdToken();
    const workspaceUrl = window.location.origin + window.location.pathname;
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
        error: 'Notification server is not reachable from this static host.',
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
