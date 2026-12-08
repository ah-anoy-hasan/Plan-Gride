import { Share2, Menu, Plus, Search, X, LayoutList, GanttChart, Layers, SlidersHorizontal } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  Project,
  ProjectInvite,
  ProjectMode,
  ProjectTask,
  TeamMember,
  UserProfile,
  ViewMode,
} from './types/project';
import {
  acceptProjectInvite,
  claimTaskAlert,
  createProjectWithOwner,
  createStarterProjectIfEmpty,
  createTaskInProject,
  deleteProjectById,
  deleteTaskInProject,
  fetchProjectInvite,
  mapSnapshotMember,
  mapSnapshotTask,
  quickUpdateTaskStatus,
  releaseTaskAlert,
  removeProjectMember,
  toggleTaskCompleteInProject,
  updateDisplayNameAcrossProjects,
  updateProjectDetails,
  updateTaskInProject,
  updateUserCommonSpaceProjects,
  upsertUserProfile,
} from './services/firestoreService';
import { getFallbackColor, PROJECT_COLOR_PALETTE } from './data/seedData';
import { AuthView } from './components/AuthView';
import { Sidebar } from './components/Sidebar';
import { RegularTaskView } from './components/RegularTaskView';
import { GanttChartView } from './components/GanttChartView';
import { TaskModal } from './components/TaskModal';
import { ProjectModal } from './components/ProjectModal';
import { CommonSpaceModal, CommonSpaceProjectPicker } from './components/CommonSpaceModal';
import { InviteModal } from './components/InviteModal';
import { ProfileModal } from './components/ProfileModal';
import {
  notifyTaskAssignees,
  sendTaskNotificationEmail,
} from './services/notificationService';
import { getDeadlineAlertForTask } from './utils/taskAlertUtils';
import { getTodayISO } from './utils/dateUtils';

type SortOption = 'deadline_asc' | 'assigned_asc' | 'title_asc';

const ALL_PROJECTS_ID = '__all__';

function readInviteParamsFromUrl(): { inviteId: string | null; projectName: string | null } {
  const params = new URLSearchParams(window.location.search);
  return {
    inviteId: params.get('invite'),
    projectName: params.get('project'),
  };
}

function clearInviteParamsFromUrl() {
  const url = new URL(window.location.href);
  url.searchParams.delete('invite');
  url.searchParams.delete('project');
  window.history.replaceState({}, '', url.toString());
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  const [inviteParams, setInviteParams] = useState(readInviteParamsFromUrl);
  const [pendingInvite, setPendingInvite] = useState<ProjectInvite | null>(null);
  const [joinName, setJoinName] = useState('');
  const [joiningInvite, setJoiningInvite] = useState(false);
  const [inviteError, setInviteError] = useState('');

  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [membersByProject, setMembersByProject] = useState<
    Record<string, TeamMember[]>
  >({});
  const [tasksByProject, setTasksByProject] = useState<
    Record<string, ProjectTask[]>
  >({});

  const [viewMode, setViewMode] = useState<ViewMode>('gantt');
  const [searchQuery, setSearchQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('deadline_asc');

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [taskModalState, setTaskModalState] = useState<{
    open: boolean;
    task: ProjectTask | null;
  }>({ open: false, task: null });

  const [projectModalState, setProjectModalState] = useState<{
    open: boolean;
    project: Project | null;
  }>({ open: false, project: null });

  const [inviteModalProjectId, setInviteModalProjectId] = useState<
    string | null
  >(null);
  const [commonSpaceModalOpen, setCommonSpaceModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [todayTick, setTodayTick] = useState(getTodayISO);
  const inFlightAlertsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const id = window.setInterval(() => {
      const next = getTodayISO();
      setTodayTick((prev) => (prev === next ? prev : next));
    }, 5 * 60_000);
    return () => window.clearInterval(id);
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  const hydrateVerifiedUser = async (user: User, preferredName?: string) => {
    const { displayName, email, commonSpaceProjectIds } =
      await upsertUserProfile(user, preferredName);
    const profile: UserProfile = {
      uid: user.uid,
      email,
      displayName,
      commonSpaceProjectIds,
    };
    setUserProfile(profile);
    setJoinName(displayName);

    if (inviteParams.inviteId) {
      const inv = await fetchProjectInvite(inviteParams.inviteId);
      if (inv && inv.status === 'active') {
        setPendingInvite(inv);
        return;
      } else {
        setInviteError('This invite link is invalid or has been reset.');
        clearInviteParamsFromUrl();
        setInviteParams({ inviteId: null, projectName: null });
      }
    }

    const seededId = await createStarterProjectIfEmpty(profile);
    if (seededId) {
      setActiveProjectId(seededId);
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user && user.emailVerified) {
        await hydrateVerifiedUser(user);
      } else {
        setUserProfile(null);
        setProjects([]);
        setActiveProjectId('');
        setMembersByProject({});
        setTasksByProject({});
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Sync user profile preferences (displayName, commonSpaceProjectIds) in real time
  useEffect(() => {
    if (!userProfile?.uid) return;
    const userPath = `users/${userProfile.uid}`;
    const unsub = onSnapshot(
      doc(db, 'users', userProfile.uid),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Record<string, unknown>;
        const nextIds = Array.isArray(data.commonSpaceProjectIds)
          ? data.commonSpaceProjectIds.map(String)
          : [];
        const nextName =
          typeof data.displayName === 'string' && data.displayName
            ? data.displayName
            : undefined;
        setUserProfile((prev) =>
          prev
            ? {
                ...prev,
                ...(nextName ? { displayName: nextName } : {}),
                commonSpaceProjectIds: nextIds,
              }
            : prev
        );
      },
      (error) => handleFirestoreError(error, OperationType.GET, userPath)
    );
    return () => unsub();
  }, [userProfile?.uid]);

  // Real-time Projects subscription
  useEffect(() => {
    if (!userProfile) return;
    const path = 'projects';
    const q = query(
      collection(db, path),
      where('memberUids', 'array-contains', userProfile.uid)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: Project[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name || ''),
            description: data.description ? String(data.description) : undefined,
            mode: data.mode === 'solo' ? 'solo' : 'group',
            color: data.color ? String(data.color) : undefined,
            ownerId: String(data.ownerId || ''),
            memberUids: Array.isArray(data.memberUids)
              ? data.memberUids.map(String)
              : [],
            inviteLinkId: data.inviteLinkId
              ? String(data.inviteLinkId)
              : undefined,
          };
        });
        setProjects(list);
        setActiveProjectId((prev) => {
          if (prev === ALL_PROJECTS_ID && list.length > 0) {
            return ALL_PROJECTS_ID;
          }
          if (prev && list.some((p) => p.id === prev)) return prev;
          return list[0]?.id ?? '';
        });
      },
      (error) => handleFirestoreError(error, OperationType.LIST, path)
    );

    return () => unsub();
  }, [userProfile?.uid]);

  // If user is already a member of the pendingInvite's project, jump straight in!
  useEffect(() => {
    if (!pendingInvite || !userProfile) return;
    const alreadyMember = projects.some(
      (p) =>
        p.id === pendingInvite.projectId &&
        p.memberUids.includes(userProfile.uid)
    );
    if (alreadyMember) {
      setActiveProjectId(pendingInvite.projectId);
      setPendingInvite(null);
      clearInviteParamsFromUrl();
      setInviteParams({ inviteId: null, projectName: null });
      showToast(`Opened "${pendingInvite.projectName}"`);
    }
  }, [pendingInvite, projects, userProfile?.uid]);

  const isAllProjects = activeProjectId === ALL_PROJECTS_ID && projects.length > 0;

  const commonSpaceProjectIds = useMemo(() => {
    const validIds = new Set(projects.map((p) => p.id));
    return (userProfile?.commonSpaceProjectIds ?? []).filter((id) =>
      validIds.has(id)
    );
  }, [userProfile?.commonSpaceProjectIds, projects]);

  const commonSpaceProjects = useMemo(
    () => projects.filter((p) => commonSpaceProjectIds.includes(p.id)),
    [projects, commonSpaceProjectIds]
  );

  const activeProject = useMemo(
    () =>
      isAllProjects
        ? null
        : projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? null,
    [projects, activeProjectId, isAllProjects]
  );

  const projectsById = useMemo(() => {
    const map: Record<string, Project> = {};
    for (const p of projects) {
      map[p.id] = p;
    }
    return map;
  }, [projects]);

  const activeMembers = useMemo(
    () => (activeProject ? membersByProject[activeProject.id] ?? [] : []),
    [activeProject, membersByProject]
  );

  const filterMembers = useMemo(() => {
    if (!isAllProjects) return activeMembers;
    const byUid = new Map<string, TeamMember>();
    for (const p of commonSpaceProjects) {
      for (const m of membersByProject[p.id] ?? []) {
        if (!byUid.has(m.uid)) {
          byUid.set(m.uid, m);
        }
      }
    }
    return Array.from(byUid.values());
  }, [isAllProjects, activeMembers, commonSpaceProjects, membersByProject]);

  const displayedTasks = useMemo(() => {
    if (isAllProjects) {
      return commonSpaceProjects.flatMap((p) => tasksByProject[p.id] ?? []);
    }
    return activeProject ? tasksByProject[activeProject.id] ?? [] : [];
  }, [isAllProjects, commonSpaceProjects, tasksByProject, activeProject]);

  const projectIdsKey = useMemo(
    () =>
      projects
        .map((p) => p.id)
        .sort()
        .join(','),
    [projects]
  );

  // Real-time Members & Tasks across all user projects
  useEffect(() => {
    if (!userProfile || !projectIdsKey) {
      setMembersByProject({});
      setTasksByProject({});
      return;
    }

    const ids = projectIdsKey.split(',').filter(Boolean);
    const idSet = new Set(ids);

    setMembersByProject((prev) => {
      const next: Record<string, TeamMember[]> = {};
      for (const id of ids) {
        if (prev[id]) next[id] = prev[id];
      }
      return next;
    });
    setTasksByProject((prev) => {
      const next: Record<string, ProjectTask[]> = {};
      for (const id of ids) {
        if (prev[id]) next[id] = prev[id];
      }
      return next;
    });

    const unsubs: (() => void)[] = [];

    for (const projectId of ids) {
      if (!idSet.has(projectId)) continue;
      const membersPath = `projects/${projectId}/members`;
      const tasksPath = `projects/${projectId}/tasks`;

      unsubs.push(
        onSnapshot(
          collection(db, membersPath),
          (snap) => {
            setMembersByProject((prev) => ({
              ...prev,
              [projectId]: snap.docs.map((d) =>
                mapSnapshotMember(d.data() as Record<string, unknown>)
              ),
            }));
          },
          (error) => handleFirestoreError(error, OperationType.LIST, membersPath)
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, tasksPath),
          (snap) => {
            setTasksByProject((prev) => ({
              ...prev,
              [projectId]: snap.docs.map((d) =>
                mapSnapshotTask(
                  d.id,
                  d.data() as Record<string, unknown>,
                  projectId
                )
              ),
            }));
          },
          (error) => handleFirestoreError(error, OperationType.LIST, tasksPath)
        )
      );
    }

    return () => {
      for (const unsub of unsubs) {
        unsub();
      }
    };
  }, [userProfile?.uid, projectIdsKey]);

  // Automated deadline alerts: 1/3 left, overdue tomorrow (due tonight 11:59 PM), and overdue
  const evaluateProjectAlerts = async (
    project: Project,
    projectTasks: ProjectTask[],
    projectMembers: TeamMember[],
    uid: string,
    actorName: string
  ) => {
    for (const task of projectTasks) {
      const pending = getDeadlineAlertForTask(
        task,
        project,
        projectMembers,
        todayTick
      );
      if (!pending) continue;

      const lockKey = `${project.id}:${task.id}:${pending.alertKey}`;
      if (inFlightAlertsRef.current.has(lockKey)) continue;
      inFlightAlertsRef.current.add(lockKey);

      try {
        const claimed = await claimTaskAlert(
          project.id,
          task.id,
          uid,
          pending.alertKey
        );
        if (!claimed) continue;

        const result = await sendTaskNotificationEmail({
          eventType: pending.eventType,
          projectName: project.name,
          taskTitle: task.title,
          assignedDate: task.assignedDate,
          dueDate: task.dueDate,
          assignedByName: actorName,
          emailSubject: pending.emailSubject,
          notificationTitle: pending.notificationTitle,
          notificationMessage: pending.notificationMessage,
          recipients: pending.recipients,
        });

        if (result.sent && result.sentCount > 0) {
          showToast(
            `Sent "${pending.notificationTitle}" email for "${task.title}"`
          );
        } else {
          await releaseTaskAlert(project.id, task.id, uid, pending.alertKey);
          inFlightAlertsRef.current.delete(lockKey);
        }
      } catch {
        inFlightAlertsRef.current.delete(lockKey);
      }
    }
  };

  useEffect(() => {
    if (!userProfile || projects.length === 0) return;
    for (const project of projects) {
      const projectTasks = tasksByProject[project.id];
      const projectMembers = membersByProject[project.id];
      if (!projectTasks || !projectMembers || projectMembers.length === 0) {
        continue;
      }
      void evaluateProjectAlerts(
        project,
        projectTasks,
        projectMembers,
        userProfile.uid,
        userProfile.displayName
      );
    }
  }, [userProfile?.uid, projects, tasksByProject, membersByProject, todayTick]);

  const sendCompletionNotification = (params: {
    projectId: string;
    projectName: string;
    taskTitle: string;
    assignedDate: string;
    dueDate: string;
    completedDate: string;
    completedByName: string;
    assigneeUids: string[];
  }) => {
    const projectMembers = membersByProject[params.projectId] ?? [];
    const assignedRecipients = projectMembers.filter(
      (m) => params.assigneeUids.includes(m.uid) && Boolean(m.email)
    );
    if (assignedRecipients.length === 0) return;

    void sendTaskNotificationEmail({
      eventType: 'completed',
      projectName: params.projectName,
      taskTitle: params.taskTitle,
      assignedDate: params.assignedDate,
      dueDate: params.dueDate,
      completedDate: params.completedDate,
      assignedByName: params.completedByName,
      emailSubject: `Completed: "${params.taskTitle}" — PlanGrid`,
      notificationTitle: 'Task Completed',
      notificationMessage: `"${params.taskTitle}" in project "${params.projectName}" was marked as completed by ${params.completedByName}.`,
      recipients: assignedRecipients,
    }).then((result) => {
      if (result.sent && result.sentCount > 0) {
        showToast(
          `Completion email sent to ${result.sentCount} ${
            result.sentCount === 1 ? 'assignee' : 'assignees'
          }`
        );
      } else if (result.error) {
        showToast(result.error);
      }
    });
  };

  const handleAcceptPendingInvite = async () => {
    if (!pendingInvite || !userProfile) return;
    const cleanName = joinName.trim() || userProfile.displayName;
    setJoiningInvite(true);
    setInviteError('');

    try {
      if (cleanName !== userProfile.displayName) {
        await updateDisplayNameAcrossProjects(
          userProfile.uid,
          cleanName,
          projects.map((p) => p.id)
        );
        setUserProfile((prev) =>
          prev ? { ...prev, displayName: cleanName } : prev
        );
      }

      const joinedProjectId = await acceptProjectInvite(
        pendingInvite,
        {
          uid: userProfile.uid,
          email: userProfile.email,
          displayName: cleanName,
        },
        activeMembers.length + 1
      );

      const joinedName = pendingInvite.projectName;
      setPendingInvite(null);
      clearInviteParamsFromUrl();
      setInviteParams({ inviteId: null, projectName: null });
      setActiveProjectId(joinedProjectId);
      showToast(`Joined "${joinedName}"`);
    } catch (err) {
      setInviteError(
        err instanceof Error ? err.message : 'Could not join project.'
      );
    } finally {
      setJoiningInvite(false);
    }
  };

  const handleDismissInvite = () => {
    setPendingInvite(null);
    setInviteError('');
    clearInviteParamsFromUrl();
    setInviteParams({ inviteId: null, projectName: null });
  };

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = displayedTasks.filter((task) => {
      if (isAllProjects && projectFilter !== 'all') {
        if (task.projectId !== projectFilter) return false;
      }

      if (q) {
        const taskMembers =
          membersByProject[task.projectId] ?? filterMembers;
        const taskProjectName =
          projectsById[task.projectId]?.name.toLowerCase() ?? '';
        const matchesTitle = task.title.toLowerCase().includes(q);
        const matchesNotes = task.notes?.toLowerCase().includes(q);
        const matchesProject = isAllProjects && taskProjectName.includes(q);
        const matchesAssignee = task.assigneeUids.some((uid) =>
          taskMembers
            .find((m) => m.uid === uid)
            ?.name.toLowerCase()
            .includes(q)
        );
        if (
          !matchesTitle &&
          !matchesNotes &&
          !matchesProject &&
          !matchesAssignee
        ) {
          return false;
        }
      }

      if (assigneeFilter !== 'all') {
        if (!task.assigneeUids.includes(assigneeFilter)) return false;
      }

      if (statusFilter !== 'all') {
        if (task.status !== statusFilter) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'deadline_asc') return a.dueDate.localeCompare(b.dueDate);
      if (sortBy === 'assigned_asc') {
        return a.assignedDate.localeCompare(b.assignedDate);
      }
      return a.title.localeCompare(b.title);
    });
  }, [
    displayedTasks,
    isAllProjects,
    projectFilter,
    membersByProject,
    filterMembers,
    projectsById,
    searchQuery,
    assigneeFilter,
    statusFilter,
    sortBy,
  ]);

  const completedCount = useMemo(
    () => displayedTasks.filter((t) => t.status === 'completed').length,
    [displayedTasks]
  );

  const hasFilters =
    searchQuery.trim() !== '' ||
    (isAllProjects && projectFilter !== 'all') ||
    assigneeFilter !== 'all' ||
    statusFilter !== 'all';

  const handleSaveCommonSpaceProjects = async (nextIds: string[]) => {
    if (!userProfile) return;
    const saved = await updateUserCommonSpaceProjects(userProfile.uid, nextIds);
    setUserProfile((prev) =>
      prev ? { ...prev, commonSpaceProjectIds: saved } : prev
    );
    if (projectFilter !== 'all' && !saved.includes(projectFilter)) {
      setProjectFilter('all');
    }
    showToast(
      saved.length === 0
        ? 'Common Space cleared'
        : `Common Space updated (${saved.length} ${
            saved.length === 1 ? 'project' : 'projects'
          })`
    );
  };

  const clearFilters = () => {
    setSearchQuery('');
    setProjectFilter('all');
    setAssigneeFilter('all');
    setStatusFilter('all');
  };

  if (!authReady) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
          Loading workspace...
        </div>
      </MotionConfig>
    );
  }

  if (!firebaseUser || !firebaseUser.emailVerified || !userProfile) {
    return (
      <MotionConfig reducedMotion="user">
        <AuthView
          unverifiedUser={
            firebaseUser && !firebaseUser.emailVerified ? firebaseUser : null
          }
          inviteProjectName={inviteParams.projectName}
          onAuthComplete={hydrateVerifiedUser}
        />
      </MotionConfig>
    );
  }

  const activeProjectColor = activeProject
    ? getFallbackColor(
        activeProject.color,
        activeProject.id,
        PROJECT_COLOR_PALETTE
      )
    : '#1D4ED8';

  const inviteProject = inviteModalProjectId
    ? projectsById[inviteModalProjectId] ?? null
    : null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-screen overflow-hidden bg-slate-50 text-slate-900">
      <Sidebar
        projects={projects}
        activeProject={activeProject}
        isAllProjects={isAllProjects}
        commonSpaceProjectIds={commonSpaceProjectIds}
        onSelectAllProjects={() => {
          setActiveProjectId(ALL_PROJECTS_ID);
          clearFilters();
        }}
        onManageCommonSpace={() => setCommonSpaceModalOpen(true)}
        members={activeMembers}
        userProfile={userProfile}
        onSelectProject={(id) => {
          setActiveProjectId(id);
          clearFilters();
        }}
        onOpenNewProject={() =>
          setProjectModalState({ open: true, project: null })
        }
        onEditProject={(proj) =>
          setProjectModalState({ open: true, project: proj })
        }
        onDeleteProject={async (projId) => {
          await deleteProjectById(projId);
          if (commonSpaceProjectIds.includes(projId)) {
            const nextIds = commonSpaceProjectIds.filter((id) => id !== projId);
            await updateUserCommonSpaceProjects(userProfile.uid, nextIds);
            setUserProfile((prev) =>
              prev ? { ...prev, commonSpaceProjectIds: nextIds } : prev
            );
          }
          showToast('Project deleted');
        }}
        onChangeMode={async (projId, mode: ProjectMode) => {
          const target = projects.find((p) => p.id === projId);
          if (!target) return;
          await updateProjectDetails(projId, {
            name: target.name,
            description: target.description,
            mode,
          });
        }}
        onOpenInvite={() => {
          if (activeProject) {
            setInviteModalProjectId(activeProject.id);
          }
        }}
        onRemoveMember={async (memberUid) => {
          if (!activeProject) return;
          await removeProjectMember(
            activeProject.id,
            memberUid,
            activeMembers.length - 1
          );
          showToast('Member removed');
        }}
        onOpenProfile={() => setProfileModalOpen(true)}
        onSignOut={() => {
          setActiveProjectId('');
          return signOut(auth);
        }}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Clean 3-Zone Top Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 text-slate-600 hover:text-slate-900 rounded-md"
              aria-label="Open projects sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-sm min-w-0"
            >
              <span className="text-slate-400 whitespace-nowrap shrink-0">
                {isAllProjects ? 'Workspace' : 'Projects'}
              </span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              {isAllProjects ? (
                <Layers
                  className="h-3.5 w-3.5 shrink-0 text-blue-700"
                  aria-hidden="true"
                />
              ) : (
                activeProject && (
                  <span
                    style={{ backgroundColor: activeProjectColor }}
                    className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                    aria-hidden="true"
                  />
                )
              )}
              <span className="truncate font-display font-semibold text-slate-900">
                {isAllProjects
                  ? 'Common Space'
                  : activeProject
                  ? activeProject.name
                  : 'Workspace'}
              </span>
            </nav>
          </div>

          {(isAllProjects || activeProject) && (
            <div className="flex items-center gap-2.5 shrink-0">
              {isAllProjects ? (
                <button
                  type="button"
                  onClick={() => setCommonSpaceModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Select Projects</span>
                </button>
              ) : (
                activeProject && (
                  <button
                    type="button"
                    onClick={() => setInviteModalProjectId(activeProject.id)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Share Link</span>
                  </button>
                )
              )}

              {(!isAllProjects || commonSpaceProjects.length > 0) && (
                <button
                  type="button"
                  onClick={() => setTaskModalState({ open: true, task: null })}
                  className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Task
                </button>
              )}
            </div>
          )}
        </header>

        {/* Main Workspace */}
        <main className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
          {inviteError && !pendingInvite && (
            <div className="rounded-lg border border-red-200 bg-white px-4 py-3 flex items-center justify-between gap-3 text-xs text-red-700">
              <span>{inviteError}</span>
              <button
                type="button"
                onClick={() => setInviteError('')}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <AnimatePresence>
            {pendingInvite && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
                className="rounded-lg border border-blue-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="font-display text-sm font-semibold text-slate-900">
                    Join &ldquo;{pendingInvite.projectName}&rdquo;
                  </div>
                  <div className="text-xs text-slate-600">
                    Shared by {pendingInvite.invitedByName} · Joining as{' '}
                    {userProfile.email}
                  </div>
                  {inviteError && (
                    <div className="text-xs text-red-600">{inviteError}</div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={joinName}
                    onChange={(e) => setJoinName(e.target.value)}
                    placeholder="Your display name"
                    className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={joiningInvite}
                    onClick={handleAcceptPendingInvite}
                    className="rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap transition-colors"
                  >
                    {joiningInvite ? 'Joining...' : 'Join Project'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDismissInvite}
                    className="p-1.5 text-slate-400 hover:text-slate-700 transition-colors"
                    aria-label="Dismiss invitation"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {!isAllProjects && !activeProject ? (
            <div className="rounded-lg border border-slate-200 bg-white px-6 py-16 text-center">
              <h1 className="font-display text-lg font-semibold text-slate-900">
                Create your first project
              </h1>
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() =>
                    setProjectModalState({ open: true, project: null })
                  }
                  className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 transition-colors"
                >
                  <Plus className="h-4 w-4" />
                  New Project
                </button>
              </div>
            </div>
          ) : isAllProjects && commonSpaceProjects.length === 0 ? (
            <div className="mx-auto max-w-lg rounded-lg border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-blue-50 text-blue-700">
                  <Layers className="h-4 w-4" />
                </div>
                <div>
                  <h1 className="font-display text-lg font-bold text-slate-900">
                    Choose Projects for Common Space
                  </h1>
                  <p className="mt-1 text-xs text-slate-600">
                    Only the projects you select below will appear in Common
                    Space. Any project you leave unselected stays separated.
                  </p>
                </div>
              </div>

              <CommonSpaceProjectPicker
                projects={projects}
                selectedIds={commonSpaceProjectIds}
                tasksByProject={tasksByProject}
                submitLabel="Open Common Space"
                onSave={handleSaveCommonSpaceProjects}
              />
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    {isAllProjects ? (
                      <Layers
                        className="h-4 w-4 shrink-0 text-blue-700"
                        aria-hidden="true"
                      />
                    ) : (
                      <span
                        style={{ backgroundColor: activeProjectColor }}
                        className="h-3.5 w-3.5 shrink-0 rounded-[4px]"
                        aria-hidden="true"
                      />
                    )}
                    <h1 className="font-display text-xl font-bold tracking-tight text-slate-900">
                      {isAllProjects ? 'Common Space' : activeProject?.name}
                    </h1>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {isAllProjects
                        ? `${commonSpaceProjects.length} of ${projects.length} ${
                            projects.length === 1 ? 'project' : 'projects'
                          } · `
                        : ''}
                      {displayedTasks.length}{' '}
                      {displayedTasks.length === 1 ? 'task' : 'tasks'} ·{' '}
                      {completedCount} completed
                    </span>
                  </div>
                </div>

                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                  <div
                    role="tablist"
                    aria-label="Project view mode"
                    className="inline-flex items-center rounded-lg bg-slate-200/70 p-1 self-start relative"
                  >
                    {(
                      [
                        {
                          id: 'gantt',
                          label: 'Gantt Chart View',
                          Icon: GanttChart,
                        },
                        {
                          id: 'regular',
                          label: 'Regular View',
                          Icon: LayoutList,
                        },
                      ] as const
                    ).map(({ id, label, Icon }) => {
                      const active = viewMode === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setViewMode(id)}
                          className={`relative z-10 inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'text-slate-900'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="view-mode-indicator"
                              transition={{
                                type: 'spring',
                                stiffness: 460,
                                damping: 36,
                              }}
                              className="absolute inset-0 -z-10 rounded-md bg-white shadow-xs"
                            />
                          )}
                          <Icon className="h-3.5 w-3.5" />
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 sm:flex-initial min-w-[190px]">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={
                          isAllProjects
                            ? 'Search tasks or projects...'
                            : 'Search tasks...'
                        }
                        className="h-8 w-full rounded-md border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                      />
                    </div>

                    {isAllProjects && commonSpaceProjects.length > 1 && (
                      <select
                        aria-label="Filter by project"
                        value={projectFilter}
                        onChange={(e) => setProjectFilter(e.target.value)}
                        className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                      >
                        <option value="all">Selected Projects</option>
                        {commonSpaceProjects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    )}

                    <select
                      aria-label="Filter by assignee"
                      value={assigneeFilter}
                      onChange={(e) => setAssigneeFilter(e.target.value)}
                      className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                    >
                      <option value="all">All Assignees</option>
                      {filterMembers.map((m) => (
                        <option key={m.uid} value={m.uid}>
                          {m.name}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Filter by status"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                    >
                      <option value="all">All Statuses</option>
                      <option value="not_started">Not Started</option>
                      <option value="in_progress">Started</option>
                      <option value="completed">Completed</option>
                    </select>

                    <select
                      aria-label="Sort tasks"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as SortOption)}
                      className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                    >
                      <option value="deadline_asc">Deadline</option>
                      <option value="assigned_asc">Starting Date</option>
                      <option value="title_asc">Name</option>
                    </select>
                  </div>
                </div>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={`${isAllProjects ? ALL_PROJECTS_ID : activeProject?.id ?? 'none'}-${viewMode}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                >
                  {viewMode === 'regular' ? (
                    <RegularTaskView
                      tasks={filteredTasks}
                      members={filterMembers}
                      projectsById={projectsById}
                      membersByProject={membersByProject}
                      showProjectColumn={isAllProjects}
                      onToggleComplete={async (task) => {
                        const targetProject = projectsById[task.projectId];
                        if (!targetProject) return;
                        const becomingCompleted = task.status !== 'completed';
                        await toggleTaskCompleteInProject(
                          targetProject.id,
                          task,
                          userProfile.uid
                        );
                        if (becomingCompleted) {
                          sendCompletionNotification({
                            projectId: targetProject.id,
                            projectName: targetProject.name,
                            taskTitle: task.title,
                            assignedDate: task.assignedDate,
                            dueDate: task.dueDate,
                            completedDate: getTodayISO(),
                            completedByName: userProfile.displayName,
                            assigneeUids: task.assigneeUids,
                          });
                        }
                      }}
                      onQuickStatus={async (task, nextStatus) => {
                        const targetProject = projectsById[task.projectId];
                        if (!targetProject) return;
                        const becomingCompleted =
                          task.status !== 'completed' &&
                          nextStatus === 'completed';
                        await quickUpdateTaskStatus(
                          targetProject.id,
                          task.id,
                          userProfile.uid,
                          nextStatus
                        );
                        if (becomingCompleted) {
                          sendCompletionNotification({
                            projectId: targetProject.id,
                            projectName: targetProject.name,
                            taskTitle: task.title,
                            assignedDate: task.assignedDate,
                            dueDate: task.dueDate,
                            completedDate: getTodayISO(),
                            completedByName: userProfile.displayName,
                            assigneeUids: task.assigneeUids,
                          });
                        }
                      }}
                      onEditTask={(task) =>
                        setTaskModalState({ open: true, task })
                      }
                      onDeleteTask={(taskId) => {
                        const targetTask = displayedTasks.find(
                          (t) => t.id === taskId
                        );
                        const targetProjectId =
                          targetTask?.projectId ?? activeProject?.id;
                        if (!targetProjectId) return;
                        void deleteTaskInProject(targetProjectId, taskId);
                      }}
                      onCreateTask={() =>
                        setTaskModalState({ open: true, task: null })
                      }
                      hasFilters={hasFilters}
                      onClearFilters={clearFilters}
                    />
                  ) : (
                    <GanttChartView
                      tasks={filteredTasks}
                      members={filterMembers}
                      projectsById={projectsById}
                      membersByProject={membersByProject}
                      showProjectLabel={isAllProjects}
                      onEditTask={(task) =>
                        setTaskModalState({ open: true, task })
                      }
                      onCreateTask={() =>
                        setTaskModalState({ open: true, task: null })
                      }
                      hasFilters={hasFilters}
                      onClearFilters={clearFilters}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </>
          )}
        </main>
      </div>

      <AnimatePresence>
        {taskModalState.open &&
          ((isAllProjects && commonSpaceProjects.length > 0) ||
            activeProject) && (
          <TaskModal
            key={taskModalState.task?.id ?? 'new-task'}
            task={taskModalState.task}
            existingTasks={displayedTasks}
            members={activeMembers}
            projects={isAllProjects ? commonSpaceProjects : projects}
            membersByProject={membersByProject}
            tasksByProject={tasksByProject}
            defaultProjectId={
              taskModalState.task?.projectId ??
              (isAllProjects
                ? projectFilter !== 'all'
                  ? projectFilter
                  : commonSpaceProjects[0]?.id ?? ''
                : activeProject?.id ?? projects[0]?.id ?? '')
            }
            allowProjectSelect={isAllProjects}
            currentUid={userProfile.uid}
            onClose={() => setTaskModalState({ open: false, task: null })}
            onOpenInvite={(projId) =>
              setInviteModalProjectId(
                projId ||
                  activeProject?.id ||
                  commonSpaceProjects[0]?.id ||
                  projects[0]?.id ||
                  null
              )
            }
            onSave={async (data, existingId) => {
              const targetProject = projectsById[data.projectId] ?? activeProject;
              if (!targetProject) return;
              const targetTasks = tasksByProject[targetProject.id] ?? [];
              const targetMembers = membersByProject[targetProject.id] ?? [];
              const previousTask = existingId
                ? targetTasks.find((t) => t.id === existingId)
                : undefined;
              const previousAssignees = previousTask?.assigneeUids ?? [];
              const newlyAssignedUids = data.assigneeUids.filter(
                (uid) => !previousAssignees.includes(uid)
              );
              const notifyRecipients = targetMembers.filter(
                (m) => newlyAssignedUids.includes(m.uid) && Boolean(m.email)
              );
              const becomingCompleted =
                previousTask?.status !== 'completed' &&
                data.status === 'completed';

              if (existingId) {
                await updateTaskInProject(
                  targetProject.id,
                  existingId,
                  userProfile.uid,
                  data
                );
                showToast('Task updated');
              } else {
                await createTaskInProject(
                  targetProject.id,
                  userProfile.uid,
                  data,
                  targetTasks.map((t) => t.color)
                );
                showToast('Task created');
              }

              if (becomingCompleted) {
                sendCompletionNotification({
                  projectId: targetProject.id,
                  projectName: targetProject.name,
                  taskTitle: data.title,
                  assignedDate: data.assignedDate,
                  dueDate: data.dueDate,
                  completedDate: data.completedDate || getTodayISO(),
                  completedByName: userProfile.displayName,
                  assigneeUids: data.assigneeUids,
                });
              }

              if (!becomingCompleted && notifyRecipients.length > 0) {
                void notifyTaskAssignees({
                  eventType: 'assigned',
                  projectName: targetProject.name,
                  taskTitle: data.title,
                  assignedDate: data.assignedDate,
                  dueDate: data.dueDate,
                  assignedByName: userProfile.displayName,
                  recipients: notifyRecipients,
                }).then((result) => {
                  if (result.sent && result.sentCount > 0) {
                    showToast(
                      `Email notification sent to ${result.sentCount} ${result.sentCount === 1 ? 'assignee' : 'assignees'}`
                    );
                  } else if (result.error) {
                    showToast(result.error);
                  } else if (!result.configured) {
                    showToast(
                      'Task saved · Add SMTP/Resend secrets to send auto-emails'
                    );
                  }
                });
              }
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {projectModalState.open && (
          <ProjectModal
            key={projectModalState.project?.id ?? 'new-project'}
            project={projectModalState.project}
            existingProjects={projects}
            inCommonSpace={
              projectModalState.project
                ? commonSpaceProjectIds.includes(projectModalState.project.id)
                : false
            }
            onClose={() =>
              setProjectModalState({ open: false, project: null })
            }
            onSave={async (data, existingId) => {
              if (existingId) {
                await updateProjectDetails(existingId, data);
                const currentlyIn = commonSpaceProjectIds.includes(existingId);
                if (data.inCommonSpace !== currentlyIn) {
                  const nextIds = data.inCommonSpace
                    ? [...commonSpaceProjectIds, existingId]
                    : commonSpaceProjectIds.filter((id) => id !== existingId);
                  await handleSaveCommonSpaceProjects(nextIds);
                }
                showToast('Project updated');
              } else {
                const newId = await createProjectWithOwner(
                  userProfile,
                  data,
                  projects.map((p) => p.color)
                );
                if (data.inCommonSpace) {
                  const nextIds = [...commonSpaceProjectIds, newId];
                  await updateUserCommonSpaceProjects(userProfile.uid, nextIds);
                  setUserProfile((prev) =>
                    prev ? { ...prev, commonSpaceProjectIds: nextIds } : prev
                  );
                }
                setActiveProjectId(newId);
                showToast('Project created');
              }
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {commonSpaceModalOpen && (
          <CommonSpaceModal
            key={`common-space-${commonSpaceProjectIds.join(',')}`}
            projects={projects}
            selectedIds={commonSpaceProjectIds}
            tasksByProject={tasksByProject}
            onClose={() => setCommonSpaceModalOpen(false)}
            onSave={handleSaveCommonSpaceProjects}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {inviteProject && (
          <InviteModal
            key={inviteProject.id}
            project={inviteProject}
            currentUser={{
              uid: userProfile.uid,
              displayName: userProfile.displayName,
            }}
            onClose={() => setInviteModalProjectId(null)}
            onCopied={() => showToast('Invite link copied')}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {profileModalOpen && (
          <ProfileModal
            key={userProfile.uid}
            profile={userProfile}
            onClose={() => setProfileModalOpen(false)}
            onSaveName={async (newName) => {
              await updateDisplayNameAcrossProjects(
                userProfile.uid,
                newName,
                projects.map((p) => p.id)
              );
              setUserProfile((prev) =>
                prev ? { ...prev, displayName: newName } : prev
              );
              showToast('Profile name updated');
            }}
          />
        )}
      </AnimatePresence>

      {/* Subtle Toast Confirmation */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            key={toastMessage}
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-4 right-4 z-50 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white shadow-md"
          >
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
