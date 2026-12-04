import {
  Project,
  ProjectTask,
  TaskNotificationEvent,
  TeamMember,
} from '../types/project';
import { diffDays, formatFullDate, getTodayISO } from './dateUtils';

export interface PendingDeadlineAlert {
  alertKey: string;
  eventType: Extract<
    TaskNotificationEvent,
    'one_third' | 'overdue_tomorrow' | 'overdue'
  >;
  emailSubject: string;
  notificationTitle: string;
  notificationMessage: string;
  recipients: TeamMember[];
}

export function getDeadlineAlertForTask(
  task: ProjectTask,
  project: Project,
  members: TeamMember[],
  todayISO: string = getTodayISO()
): PendingDeadlineAlert | null {
  if (task.status === 'completed') return null;
  if (!task.assignedDate || !task.dueDate) return null;

  const totalDays = diffDays(task.assignedDate, task.dueDate);
  const daysPassed = Math.max(0, diffDays(task.assignedDate, todayISO));
  const daysLeft = diffDays(todayISO, task.dueDate);
  const sent = task.alertsSent ?? [];

  // Notify assigned members plus the project owner (deduplicated later in notificationService)
  const assignedMembers = members.filter(
    (m) => task.assigneeUids.includes(m.uid) && Boolean(m.email)
  );
  const ownerMember = members.find(
    (m) => m.uid === project.ownerId && Boolean(m.email)
  );
  const recipients = [
    ...assignedMembers,
    ...(ownerMember ? [ownerMember] : []),
  ];
  if (recipients.length === 0) return null;

  const dueLabel = `${formatFullDate(task.dueDate)}, 11:59 PM`;

  // 1. Overdue (past 11:59 PM of dueDate)
  if (daysLeft < 0) {
    const alertKey = `overdue:${task.dueDate}`;
    if (sent.includes(alertKey)) return null;
    const overdueDays = Math.abs(daysLeft);
    return {
      alertKey,
      eventType: 'overdue',
      emailSubject: `Overdue (${overdueDays}d): "${task.title}" — PlanGrid`,
      notificationTitle: 'Task Overdue',
      notificationMessage: `"${task.title}" in project "${project.name}" is now ${overdueDays} ${
        overdueDays === 1 ? 'day' : 'days'
      } overdue (deadline was ${dueLabel}).`,
      recipients,
    };
  }

  // 2. Due today till 11:59 PM -> will be overdue tomorrow
  if (daysLeft === 0) {
    const alertKey = `tomorrow:${task.dueDate}`;
    if (sent.includes(alertKey)) return null;
    return {
      alertKey,
      eventType: 'overdue_tomorrow',
      emailSubject: `Overdue Tomorrow: "${task.title}" — PlanGrid`,
      notificationTitle: 'Will Be Overdue Tomorrow',
      notificationMessage: `"${task.title}" in project "${project.name}" is due tonight at 11:59 PM (${formatFullDate(
        task.dueDate
      )}) and will be overdue tomorrow.`,
      recipients,
    };
  }

  // 3. 1/3 before the deadline (e.g. 6 total days -> 4 passed, 2 left)
  if (totalDays >= 3 && daysPassed >= 1) {
    const oneThirdLeftThreshold = Math.max(1, Math.round(totalDays / 3));
    if (daysLeft <= oneThirdLeftThreshold) {
      const alertKey = `one_third:${task.dueDate}`;
      if (sent.includes(alertKey)) return null;
      return {
        alertKey,
        eventType: 'one_third',
        emailSubject: `Deadline Reminder (${daysLeft}d left): "${task.title}" — PlanGrid`,
        notificationTitle: 'Deadline Reminder (1/3 Time Left)',
        notificationMessage: `"${task.title}" in project "${project.name}" has ${daysLeft} ${
          daysLeft === 1 ? 'day' : 'days'
        } left (${daysPassed} of ${totalDays} days passed; deadline ${dueLabel}).`,
        recipients,
      };
    }
  }

  return null;
}
