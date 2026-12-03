import { User } from 'firebase/auth';
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  Project,
  ProjectInvite,
  ProjectMode,
  ProjectTask,
  TaskStatus,
  TeamMember,
} from '../types/project';
import { addDaysISO, getTodayISO } from '../utils/dateUtils';
import {
  MEMBER_COLOR_PALETTE,
  PROJECT_COLOR_PALETTE,
  TASK_COLOR_PALETTE,
  pickUniqueColor,
} from '../data/seedData';

function generateSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 14) + Date.now().toString(36);
  return `${prefix}-${rand}`.slice(0, 64);
}

function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export async function upsertUserProfile(
  user: User,
  preferredName?: string
): Promise<{ displayName: string; email: string }> {
  const userRef = doc(db, 'users', user.uid);
  const path = `users/${user.uid}`;
  const email = clampString(user.email || '', 254);
  const fallbackName = email ? email.split('@')[0] : 'Team Member';
  const cleanName = clampString(
    preferredName || user.displayName || fallbackName,
    80
  );

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        email,
        displayName: cleanName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { displayName: cleanName, email };
    } else {
      const existingData = snap.data();
      const nextName = preferredName
        ? cleanName
        : clampString(existingData.displayName || cleanName, 80);
      if (
        (preferredName && nextName !== existingData.displayName) ||
        email !== existingData.email
      ) {
        await updateDoc(userRef, {
          displayName: nextName,
          email,
          updatedAt: serverTimestamp(),
        });
      }
      return { displayName: nextName, email };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateDisplayNameAcrossProjects(
  uid: string,
  newName: string,
  projectIds: string[]
): Promise<void> {
  const cleanName = clampString(newName, 80);
  if (!cleanName) return;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      displayName: cleanName,
      updatedAt: serverTimestamp(),
    });
    for (const projectId of projectIds) {
      batch.update(doc(db, 'projects', projectId, 'members', uid), {
        name: cleanName,
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function createProjectWithOwner(
  user: { uid: string; email: string; displayName: string },
  input: {
    name: string;
    description?: string;
    mode: ProjectMode;
    color?: string;
  },
  existingColors: (string | undefined)[] = []
): Promise<string> {
  const projectId = generateSafeId('proj');
  const inviteId = generateSafeId('inv');
  const projectPath = `projects/${projectId}`;
  const cleanName = clampString(input.name, 120);
  const cleanDesc = clampString(input.description || '', 400);
  const projectColor =
    input.color ||
    pickUniqueColor(existingColors, PROJECT_COLOR_PALETTE, projectId);

  try {
    const batch = writeBatch(db);
    const projectRef = doc(db, 'projects', projectId);
    const memberRef = doc(db, 'projects', projectId, 'members', user.uid);
    const inviteRef = doc(db, 'invites', inviteId);

    batch.set(projectRef, {
      id: projectId,
      name: cleanName,
      ...(cleanDesc ? { description: cleanDesc } : {}),
      mode: input.mode,
      color: projectColor,
      ownerId: user.uid,
      memberUids: [user.uid],
      inviteLinkId: inviteId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(memberRef, {
      uid: user.uid,
      projectId,
      name: clampString(user.displayName, 80),
      email: clampString(user.email, 254),
      role: 'Creator',
      color: MEMBER_COLOR_PALETTE[0],
      joinedAt: serverTimestamp(),
    });

    batch.set(inviteRef, {
      id: inviteId,
      projectId,
      projectName: cleanName,
      invitedByUid: user.uid,
      invitedByName: clampString(user.displayName, 80),
      role: 'Contributor',
      status: 'active',
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return projectId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, projectPath);
  }
}

export async function createStarterProjectIfEmpty(user: {
  uid: string;
  email: string;
  displayName: string;
}): Promise<string | null> {
  try {
    const existingQ = query(
      collection(db, 'projects'),
      where('memberUids', 'array-contains', user.uid)
    );
    const snap = await getDocs(existingQ);
    if (!snap.empty) return null;

    const projectId = generateSafeId('proj');
    const inviteId = generateSafeId('inv');
    const today = getTodayISO();
    const batch = writeBatch(db);

    batch.set(doc(db, 'projects', projectId), {
      id: projectId,
      name: 'Launch Plan',
      mode: 'solo',
      color: PROJECT_COLOR_PALETTE[0],
      ownerId: user.uid,
      memberUids: [user.uid],
      inviteLinkId: inviteId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'projects', projectId, 'members', user.uid), {
      uid: user.uid,
      projectId,
      name: clampString(user.displayName, 80),
      email: clampString(user.email, 254),
      role: 'Creator',
      color: MEMBER_COLOR_PALETTE[0],
      joinedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'invites', inviteId), {
      id: inviteId,
      projectId,
      projectName: 'Launch Plan',
      invitedByUid: user.uid,
      invitedByName: clampString(user.displayName, 80),
      role: 'Contributor',
      status: 'active',
      createdAt: serverTimestamp(),
    });

    const starterTasks = [
      {
        title: 'Project brief & scope sign-off',
        assignedDate: addDaysISO(today, -6),
        dueDate: addDaysISO(today, 1),
        completedDate: today,
        status: 'completed' as TaskStatus,
        progress: 100,
        color: TASK_COLOR_PALETTE[0],
      },
      {
        title: 'Core milestones & deliverables',
        assignedDate: addDaysISO(today, -3),
        dueDate: addDaysISO(today, 4),
        status: 'in_progress' as TaskStatus,
        progress: 55,
        color: TASK_COLOR_PALETTE[1],
      },
      {
        title: 'Upcoming rollout checklist',
        assignedDate: addDaysISO(today, 3),
        dueDate: addDaysISO(today, 8),
        status: 'not_started' as TaskStatus,
        progress: 0,
        color: TASK_COLOR_PALETTE[2],
      },
    ];

    for (const item of starterTasks) {
      const taskId = generateSafeId('task');
      batch.set(doc(db, 'projects', projectId, 'tasks', taskId), {
        id: taskId,
        projectId,
        title: item.title,
        color: item.color,
        assigneeUids: [user.uid],
        assignedDate: item.assignedDate,
        dueDate: item.dueDate,
        ...(item.completedDate ? { completedDate: item.completedDate } : {}),
        status: item.status,
        progress: item.progress,
        createdByUid: user.uid,
        updatedByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return projectId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'projects');
  }
}

export async function updateProjectDetails(
  projectId: string,
  input: { name: string; description?: string; mode: ProjectMode; color?: string }
): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      name: clampString(input.name, 120),
      description: clampString(input.description || '', 400),
      mode: input.mode,
      ...(input.color ? { color: input.color } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProjectById(projectId: string): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function removeProjectMember(
  projectId: string,
  memberUid: string,
  remainingCountAfter: number
): Promise<void> {
  const path = `projects/${projectId}/members/${memberUid}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'projects', projectId, 'members', memberUid));
    batch.update(doc(db, 'projects', projectId), {
      memberUids: arrayRemove(memberUid),
      mode: remainingCountAfter <= 1 ? 'solo' : 'group',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createTaskInProject(
  projectId: string,
  uid: string,
  data: {
    title: string;
    color?: string;
    assigneeUids: string[];
    assignedDate: string;
    dueDate: string;
    status: TaskStatus;
    progress: number;
    notes?: string;
    completedDate?: string;
  },
  existingTaskColors: (string | undefined)[] = []
): Promise<string> {
  const taskId = generateSafeId('task');
  const path = `projects/${projectId}/tasks/${taskId}`;
  const cleanNotes = clampString(data.notes || '', 1000);
  const taskColor =
    data.color ||
    pickUniqueColor(existingTaskColors, TASK_COLOR_PALETTE, taskId);
  const normalizedStatus: TaskStatus =
    data.status === 'completed' || data.progress >= 100 || Boolean(data.completedDate)
      ? 'completed'
      : data.progress <= 0 && data.status === 'not_started'
      ? 'not_started'
      : data.status;
  const normalizedProgress =
    normalizedStatus === 'completed'
      ? 100
      : Math.max(0, Math.min(100, Math.round(data.progress)));
  const completedDate =
    normalizedStatus === 'completed'
      ? data.completedDate || getTodayISO()
      : '';

  try {
    await setDoc(doc(db, 'projects', projectId, 'tasks', taskId), {
      id: taskId,
      projectId,
      title: clampString(data.title, 180),
      color: taskColor,
      assigneeUids: data.assigneeUids.slice(0, 50),
      assignedDate: data.assignedDate,
      dueDate: data.dueDate,
      ...(completedDate ? { completedDate } : {}),
      status: normalizedStatus,
      progress: normalizedProgress,
      ...(cleanNotes ? { notes: cleanNotes } : {}),
      createdByUid: uid,
      updatedByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return taskId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTaskInProject(
  projectId: string,
  taskId: string,
  uid: string,
  data: {
    title: string;
    color?: string;
    assigneeUids: string[];
    assignedDate: string;
    dueDate: string;
    status: TaskStatus;
    progress: number;
    notes?: string;
    completedDate?: string;
  }
): Promise<void> {
  const path = `projects/${projectId}/tasks/${taskId}`;
  const cleanNotes = clampString(data.notes || '', 1000);
  const normalizedStatus: TaskStatus =
    data.status === 'completed' || data.progress >= 100
      ? 'completed'
      : data.status;
  const normalizedProgress =
    normalizedStatus === 'completed'
      ? 100
      : Math.max(0, Math.min(100, Math.round(data.progress)));
  const completedDate =
    normalizedStatus === 'completed'
      ? data.completedDate || getTodayISO()
      : '';

  try {
    await updateDoc(doc(db, 'projects', projectId, 'tasks', taskId), {
      title: clampString(data.title, 180),
      ...(data.color ? { color: data.color } : {}),
      assigneeUids: data.assigneeUids.slice(0, 50),
      assignedDate: data.assignedDate,
      dueDate: data.dueDate,
      completedDate,
      status: normalizedStatus,
      progress: normalizedProgress,
      notes: cleanNotes,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function quickUpdateTaskProgress(
  projectId: string,
  taskId: string,
  uid: string,
  progress: number
): Promise<void> {
  const path = `projects/${projectId}/tasks/${taskId}`;
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  const status: TaskStatus =
    clamped === 100 ? 'completed' : clamped === 0 ? 'not_started' : 'in_progress';
  const completedDate = status === 'completed' ? getTodayISO() : '';
  try {
    await updateDoc(doc(db, 'projects', projectId, 'tasks', taskId), {
      progress: clamped,
      status,
      completedDate,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleTaskCompleteInProject(
  projectId: string,
  task: ProjectTask,
  uid: string
): Promise<void> {
  const path = `projects/${projectId}/tasks/${task.id}`;
  const nextDone = task.status !== 'completed';
  try {
    await updateDoc(doc(db, 'projects', projectId, 'tasks', task.id), {
      status: nextDone ? 'completed' : 'in_progress',
      progress: nextDone ? 100 : task.progress === 100 ? 50 : task.progress,
      completedDate: nextDone ? getTodayISO() : '',
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTaskInProject(
  projectId: string,
  taskId: string
): Promise<void> {
  const path = `projects/${projectId}/tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function ensureProjectInviteLink(
  project: Project,
  user: { uid: string; displayName: string }
): Promise<string> {
  if (project.inviteLinkId) {
    return project.inviteLinkId;
  }

  const inviteId = generateSafeId('inv');
  const path = `invites/${inviteId}`;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'invites', inviteId), {
      id: inviteId,
      projectId: project.id,
      projectName: clampString(project.name, 120),
      invitedByUid: user.uid,
      invitedByName: clampString(user.displayName, 80),
      role: 'Contributor',
      status: 'active',
      createdAt: serverTimestamp(),
    });

    if (project.ownerId === user.uid) {
      batch.update(doc(db, 'projects', project.id), {
        inviteLinkId: inviteId,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return inviteId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function resetProjectInviteLink(
  project: Project,
  owner: { uid: string; displayName: string }
): Promise<string> {
  const newInviteId = generateSafeId('inv');
  const path = `projects/${project.id}`;

  try {
    const batch = writeBatch(db);

    if (project.inviteLinkId) {
      batch.update(doc(db, 'invites', project.inviteLinkId), {
        status: 'revoked',
      });
    }

    batch.set(doc(db, 'invites', newInviteId), {
      id: newInviteId,
      projectId: project.id,
      projectName: clampString(project.name, 120),
      invitedByUid: owner.uid,
      invitedByName: clampString(owner.displayName, 80),
      role: 'Contributor',
      status: 'active',
      createdAt: serverTimestamp(),
    });

    batch.update(doc(db, 'projects', project.id), {
      inviteLinkId: newInviteId,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return newInviteId;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchProjectInvite(
  inviteId: string
): Promise<ProjectInvite | null> {
  const path = `invites/${inviteId}`;
  try {
    const snap = await getDoc(doc(db, 'invites', inviteId));
    if (!snap.exists()) return null;
    return snap.data() as ProjectInvite;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function acceptProjectInvite(
  invite: ProjectInvite,
  user: { uid: string; email: string; displayName: string },
  existingMemberCount: number = 1
): Promise<string> {
  const path = `projects/${invite.projectId}`;
  const color =
    MEMBER_COLOR_PALETTE[
      Math.max(1, existingMemberCount) % MEMBER_COLOR_PALETTE.length
    ];

  try {
    const batch = writeBatch(db);

    batch.set(doc(db, 'projects', invite.projectId, 'members', user.uid), {
      uid: user.uid,
      projectId: invite.projectId,
      name: clampString(user.displayName, 80),
      email: clampString(user.email, 254),
      role: clampString(invite.role || 'Contributor', 60),
      color,
      joinedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'projects', invite.projectId), {
      memberUids: arrayUnion(user.uid),
      mode: 'group',
      lastInviteId: invite.id,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return invite.projectId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function buildInviteUrl(inviteId: string, projectName: string): string {
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set('invite', inviteId);
  url.searchParams.set('project', projectName);
  return url.toString();
}

export function mapSnapshotMember(data: Record<string, unknown>): TeamMember {
  return {
    uid: String(data.uid || ''),
    projectId: String(data.projectId || ''),
    name: String(data.name || ''),
    email: String(data.email || ''),
    role: String(data.role || 'Contributor'),
    color: String(data.color || MEMBER_COLOR_PALETTE[0]),
  };
}
