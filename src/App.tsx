import { Share2, Menu, Plus, Search, X, LayoutList, GanttChart } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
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
  fetchProjectTasksAndMembers,
  mapSnapshotMember,
  mapSnapshotTask,
  quickUpdateTaskStatus,
  releaseTaskAlert,
  removeProjectMember,
  toggleTaskCompleteInProject,
  updateDisplayNameAcrossProjects,
  updateProjectDetails,
  updateTaskInProject,
  upsertUserProfile,
} from './services/firestoreService';
import { getFallbackColor, PROJECT_COLOR_PALETTE } from './data/seedData';
import { AuthView } from './components/AuthView';
import { Sidebar } from './components/Sidebar';
import { RegularTaskView } from './components/RegularTaskView';
import { GanttChartView } from './components/GanttChartView';
import { TaskModal } from './components/TaskModal';
import { ProjectModal } from './components/ProjectModal';
import { InviteModal } from './components/InviteModal';
import { ProfileModal } from './components/ProfileModal';
import {
  notifyTaskAssignees,
  sendTaskNotificationEmail,
} from './services/notificationService';
import { getDeadlineAlertForTask } from './utils/taskAlertUtils';
import { getTodayISO } from './utils/dateUtils';

type SortOption = 'deadline_asc' | 'assigned_asc' | 'title_asc';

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
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [tasks, setTasks] = useState<ProjectTask[]>([]);

  const [viewMode, setViewMode] = useState<ViewMode>('gantt');
  const [searchQuery, setSearchQuery] = useState('');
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

  const [inviteModalOpen, setInviteModalOpen] = useState(false);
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
    const { displayName, email } = await upsertUserProfile(user, preferredName);
    const profile: UserProfile = { uid: user.uid, email, displayName };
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
        setMembers([]);
        setTasks([]);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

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

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? null,
    [projects, activeProjectId]
  );

  // Real-time Members & Tasks for Active Project
  useEffect(() => {
    if (!userProfile || !activeProject) {
      setMembers([]);
      setTasks([]);
      return;
    }

    const membersPath = `projects/${activeProject.id}/members`;
    const tasksPath = `projects/${activeProject.id}/tasks`;

    const unsubMembers = onSnapshot(
      collection(db, membersPath),
      (snap) => {
        setMembers(
          snap.docs.map((d) =>
            mapSnapshotMember(d.data() as Record<string, unknown>)
          )
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, membersPath)
    );

    const unsubTasks = onSnapshot(
      collection(db, tasksPath),
      (snap) => {
        setTasks(
          snap.docs.map((d) =>
            mapSnapshotTask(
              d.id,
              d.data() as Record<string, unknown>,
              activeProject.id
            )
          )
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, tasksPath)
    );

    return () => {
      unsubMembers();
      unsubTasks();
    };
  }, [userProfile?.uid, activeProject?.id]);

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
    if (!userProfile || !activeProject || members.length === 0) return;
    void evaluateProjectAlerts(
      activeProject,
      tasks,
      members,
      userProfile.uid,
      userProfile.displayName
    );
  }, [userProfile?.uid, activeProject?.id, tasks, members, todayTick]);

  useEffect(() => {
    if (!userProfile || projects.length === 0) return;
    let cancelled = false;

    const checkOtherProjects = async () => {
      for (const project of projects) {
        if (cancelled) return;
        if (project.id === activeProject?.id) continue;
        try {
          const { tasks: pTasks, members: pMembers } =
            await fetchProjectTasksAndMembers(project.id);
          if (cancelled) return;
          await evaluateProjectAlerts(
            project,
            pTasks,
            pMembers,
            userProfile.uid,
            userProfile.displayName
          );
        } catch {
          // Ignore background fetch errors if a project is deleted mid-flight
        }
      }
    };

    void checkOtherProjects();
    return () => {
      cancelled = true;
    };
  }, [userProfile?.uid, projects, todayTick]);

  const sendCompletionNotification = (params: {
    projectName: string;
    taskTitle: string;
    assignedDate: string;
    dueDate: string;
    completedDate: string;
    completedByName: string;
    assigneeUids: string[];
  }) => {
    const assignedRecipients = members.filter(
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
        members.length + 1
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

    const list = tasks.filter((task) => {
      if (q) {
        const matchesTitle = task.title.toLowerCase().includes(q);
        const matchesNotes = task.notes?.toLowerCase().includes(q);
        const matchesAssignee = task.assigneeUids.some((uid) =>
          members
            .find((m) => m.uid === uid)
            ?.name.toLowerCase()
            .includes(q)
        );
        if (!matchesTitle && !matchesNotes && !matchesAssignee) return false;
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
  }, [tasks, members, searchQuery, assigneeFilter, statusFilter, sortBy]);

  const completedCount = useMemo(
    () => tasks.filter((t) => t.status === 'completed').length,
    [tasks]
  );

  const hasFilters =
    searchQuery.trim() !== '' ||
    assigneeFilter !== 'all' ||
    statusFilter !== 'all';

  const clearFilters = () => {
    setSearchQuery('');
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

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-screen overflow-hidden bg-slate-50 text-slate-900">
      <Sidebar
        projects={projects}
        activeProject={activeProject}
        members={members}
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
        onOpenInvite={() => setInviteModalOpen(true)}
        onRemoveMember={async (memberUid) => {
          if (!activeProject) return;
          await removeProjectMember(
            activeProject.id,
            memberUid,
            members.length - 1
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
                Projects
              </span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              {activeProject && (
                <span
                  style={{ backgroundColor: activeProjectColor }}
                  className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                  aria-hidden="true"
                />
              )}
              <span className="truncate font-display font-semibold text-slate-900">
                {activeProject ? activeProject.name : 'Workspace'}
              </span>
            </nav>
          </div>

          {activeProject && (
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setInviteModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Share Link</span>
              </button>

              <button
                type="button"
                onClick={() => setTaskModalState({ open: true, task: null })}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                New Task
              </button>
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

          {!activeProject ? (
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
          ) : (
            <>
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      style={{ backgroundColor: activeProjectColor }}
                      className="h-3.5 w-3.5 shrink-0 rounded-[4px]"
                      aria-hidden="true"
                    />
                    <h1 className="font-display text-xl font-bold tracking-tight text-slate-900">
                      {activeProject.name}
                    </h1>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'} ·{' '}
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
                        placeholder="Search tasks..."
                        className="h-8 w-full rounded-md border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                      />
                    </div>

                    <select
                      aria-label="Filter by assignee"
                      value={assigneeFilter}
                      onChange={(e) => setAssigneeFilter(e.target.value)}
                      className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                    >
                      <option value="all">All Assignees</option>
                      {members.map((m) => (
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
                  key={`${activeProject.id}-${viewMode}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                >
                  {viewMode === 'regular' ? (
                    <RegularTaskView
                      tasks={filteredTasks}
                      members={members}
                      onToggleComplete={async (task) => {
                        const becomingCompleted = task.status !== 'completed';
                        await toggleTaskCompleteInProject(
                          activeProject.id,
                          task,
                          userProfile.uid
                        );
                        if (becomingCompleted) {
                          sendCompletionNotification({
                            projectName: activeProject.name,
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
                        const becomingCompleted =
                          task.status !== 'completed' &&
                          nextStatus === 'completed';
                        await quickUpdateTaskStatus(
                          activeProject.id,
                          task.id,
                          userProfile.uid,
                          nextStatus
                        );
                        if (becomingCompleted) {
                          sendCompletionNotification({
                            projectName: activeProject.name,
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
                      onDeleteTask={(taskId) =>
                        deleteTaskInProject(activeProject.id, taskId)
                      }
                      onCreateTask={() =>
                        setTaskModalState({ open: true, task: null })
                      }
                      hasFilters={hasFilters}
                      onClearFilters={clearFilters}
                    />
                  ) : (
                    <GanttChartView
                      tasks={filteredTasks}
                      members={members}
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
        {taskModalState.open && activeProject && (
          <TaskModal
            key={taskModalState.task?.id ?? 'new-task'}
            task={taskModalState.task}
            existingTasks={tasks}
            members={members}
            currentUid={userProfile.uid}
            onClose={() => setTaskModalState({ open: false, task: null })}
            onOpenInvite={() => setInviteModalOpen(true)}
            onSave={async (data, existingId) => {
              const previousTask = existingId
                ? tasks.find((t) => t.id === existingId)
                : undefined;
              const previousAssignees = previousTask?.assigneeUids ?? [];
              const newlyAssignedUids = data.assigneeUids.filter(
                (uid) => !previousAssignees.includes(uid)
              );
              const notifyRecipients = members.filter(
                (m) => newlyAssignedUids.includes(m.uid) && Boolean(m.email)
              );
              const becomingCompleted =
                previousTask?.status !== 'completed' &&
                data.status === 'completed';

              if (existingId) {
                await updateTaskInProject(
                  activeProject.id,
                  existingId,
                  userProfile.uid,
                  data
                );
                showToast('Task updated');
              } else {
                await createTaskInProject(
                  activeProject.id,
                  userProfile.uid,
                  data,
                  tasks.map((t) => t.color)
                );
                showToast('Task created');
              }

              if (becomingCompleted) {
                sendCompletionNotification({
                  projectName: activeProject.name,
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
                  projectName: activeProject.name,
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
            onClose={() =>
              setProjectModalState({ open: false, project: null })
            }
            onSave={async (data, existingId) => {
              if (existingId) {
                await updateProjectDetails(existingId, data);
                showToast('Project updated');
              } else {
                const newId = await createProjectWithOwner(
                  userProfile,
                  data,
                  projects.map((p) => p.color)
                );
                setActiveProjectId(newId);
                showToast('Project created');
              }
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {inviteModalOpen && activeProject && (
          <InviteModal
            key={activeProject.id}
            project={activeProject}
            currentUser={{
              uid: userProfile.uid,
              displayName: userProfile.displayName,
            }}
            onClose={() => setInviteModalOpen(false)}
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
