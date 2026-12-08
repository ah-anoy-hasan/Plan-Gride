export type ProjectMode = 'solo' | 'group';

export type TaskStatus = 'not_started' | 'in_progress' | 'completed';

export type TaskNotificationEvent =
  | 'assigned'
  | 'completed'
  | 'one_third'
  | 'overdue_tomorrow'
  | 'overdue';

export type ViewMode = 'gantt' | 'regular';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  commonSpaceProjectIds?: string[];
}

export interface TeamMember {
  uid: string;
  projectId: string;
  name: string;
  email: string;
  role: string;
  color: string;
}

export interface ProjectTask {
  id: string;
  projectId: string;
  title: string;
  color?: string;
  assigneeUids: string[];
  assignedDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  completedDate?: string; // YYYY-MM-DD
  status: TaskStatus;
  progress: number; // 0 - 100
  notes?: string;
  alertsSent?: string[];
  createdByUid: string;
  updatedByUid: string;
}

export interface Project {
  id: string;
  name: string;
  description?: string;
  mode: ProjectMode;
  color?: string;
  ownerId: string;
  memberUids: string[];
  inviteLinkId?: string;
}

export interface ProjectInvite {
  id: string;
  projectId: string;
  projectName: string;
  invitedByUid: string;
  invitedByName: string;
  role: string;
  status: 'active' | 'revoked';
}
