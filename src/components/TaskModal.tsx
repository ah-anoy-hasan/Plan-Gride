import { useState, FormEvent } from 'react';
import { motion } from 'motion/react';
import { X, Check, UserPlus } from 'lucide-react';
import { Project, ProjectTask, TaskStatus, TeamMember } from '../types/project';
import {
  addDaysISO,
  diffDays,
  getMemberInitials,
  getPassedInfo,
  getRemainingInfo,
  getTodayISO,
} from '../utils/dateUtils';
import {
  getFallbackColor,
  pickUniqueColor,
  PROJECT_COLOR_PALETTE,
  TASK_COLOR_PALETTE,
} from '../data/seedData';

interface TaskModalProps {
  task: ProjectTask | null;
  existingTasks: ProjectTask[];
  members: TeamMember[];
  projects?: Project[];
  membersByProject?: Record<string, TeamMember[]>;
  tasksByProject?: Record<string, ProjectTask[]>;
  defaultProjectId?: string;
  allowProjectSelect?: boolean;
  currentUid: string;
  onClose: () => void;
  onSave: (
    data: {
      projectId: string;
      title: string;
      color: string;
      assigneeUids: string[];
      assignedDate: string;
      dueDate: string;
      status: TaskStatus;
      progress: number;
      notes?: string;
      completedDate?: string;
    },
    existingId?: string
  ) => Promise<void>;
  onOpenInvite: (projectId?: string) => void;
}

export function TaskModal({
  task,
  existingTasks,
  members,
  projects,
  membersByProject,
  tasksByProject,
  defaultProjectId,
  allowProjectSelect = false,
  currentUid,
  onClose,
  onSave,
  onOpenInvite,
}: TaskModalProps) {
  const todayISO = getTodayISO();
  const initialProjectId =
    task?.projectId || defaultProjectId || projects?.[0]?.id || '';
  const [selectedProjectId, setSelectedProjectId] =
    useState<string>(initialProjectId);

  const activeProjectObj = projects?.find((p) => p.id === selectedProjectId);
  const projectMembers =
    membersByProject && selectedProjectId
      ? membersByProject[selectedProjectId] ?? members
      : members;
  const projectTasks =
    tasksByProject && selectedProjectId
      ? tasksByProject[selectedProjectId] ?? existingTasks
      : existingTasks;

  const defaultColor =
    task?.color ||
    pickUniqueColor(
      projectTasks.map((t) => t.color),
      TASK_COLOR_PALETTE
    );

  const [title, setTitle] = useState(task?.title ?? '');
  const [color, setColor] = useState<string>(defaultColor);
  const [assigneeUids, setAssigneeUids] = useState<string[]>(
    task?.assigneeUids ??
      (projectMembers.length === 1 && projectMembers[0].uid === currentUid
        ? [currentUid]
        : [])
  );
  const [assignedDate, setAssignedDate] = useState(
    task?.assignedDate ?? todayISO
  );
  const [dueDate, setDueDate] = useState(
    task?.dueDate ?? addDaysISO(todayISO, 7)
  );
  const [completedDate, setCompletedDate] = useState(
    task?.completedDate || (task?.status === 'completed' ? task.dueDate : '')
  );
  const [status, setStatus] = useState<TaskStatus>(
    task?.status ?? 'not_started'
  );
  const [notes, setNotes] = useState(task?.notes ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const toggleAssignee = (uid: string) => {
    setAssigneeUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleStatusChange = (nextStatus: TaskStatus) => {
    setStatus(nextStatus);
    if (nextStatus === 'completed') {
      setCompletedDate((prev) => prev || todayISO);
    } else {
      setCompletedDate('');
    }
  };

  const handleCompletedDateChange = (nextDate: string) => {
    setCompletedDate(nextDate);
    setError('');
    if (nextDate) {
      setStatus('completed');
    } else if (status === 'completed') {
      setStatus('in_progress');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Enter a task name.');
      return;
    }
    if (!assignedDate || !dueDate) {
      setError('Select both starting date and deadline.');
      return;
    }
    if (dueDate < assignedDate) {
      setError('Deadline cannot be earlier than the starting date.');
      return;
    }

    const mappedProgress =
      status === 'completed' ? 100 : status === 'in_progress' ? 50 : 0;

    setSaving(true);
    try {
      await onSave(
        {
          projectId: selectedProjectId,
          title: title.trim(),
          color,
          assigneeUids,
          assignedDate,
          dueDate,
          status,
          progress: mappedProgress,
          notes: notes.trim() || undefined,
          completedDate:
            status === 'completed' ? completedDate || todayISO : undefined,
        },
        task?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save task.');
    } finally {
      setSaving(false);
    }
  };

  const isCompleted = status === 'completed';
  const effectiveCompletionDate = isCompleted
    ? completedDate || todayISO
    : '';
  const passedPreview = assignedDate
    ? getPassedInfo(
        assignedDate,
        effectiveCompletionDate || todayISO
      )
    : null;
  const remainingPreview = dueDate
    ? getRemainingInfo(dueDate, todayISO, status)
    : null;
  const previewOverdueDays =
    dueDate && effectiveCompletionDate && effectiveCompletionDate > dueDate
      ? diffDays(dueDate, effectiveCompletionDate)
      : 0;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-modal-title"
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 6 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-lg overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2
            id="task-modal-title"
            className="font-display text-base font-semibold text-slate-900"
          >
            {task ? 'Edit Task' : 'New Task'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-900 rounded transition-colors"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          {(allowProjectSelect || activeProjectObj) && projects && projects.length > 0 && (
            <div>
              <label
                htmlFor="task-project"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Project
              </label>
              {!task && allowProjectSelect ? (
                <div className="flex items-center gap-2">
                  {activeProjectObj && (
                    <span
                      style={{
                        backgroundColor: getFallbackColor(
                          activeProjectObj.color,
                          activeProjectObj.id,
                          PROJECT_COLOR_PALETTE
                        ),
                      }}
                      className="h-3 w-3 shrink-0 rounded-[3px]"
                      aria-hidden="true"
                    />
                  )}
                  <select
                    id="task-project"
                    value={selectedProjectId}
                    onChange={(e) => {
                      const nextProjId = e.target.value;
                      setSelectedProjectId(nextProjId);
                      const nextMembers =
                        membersByProject?.[nextProjId] ?? [];
                      setAssigneeUids(
                        nextMembers.length === 1 &&
                          nextMembers[0].uid === currentUid
                          ? [currentUid]
                          : []
                      );
                      const nextTasks = tasksByProject?.[nextProjId] ?? [];
                      setColor(
                        pickUniqueColor(
                          nextTasks.map((t) => t.color),
                          TASK_COLOR_PALETTE
                        )
                      );
                      setError('');
                    }}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : activeProjectObj ? (
                <div className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800">
                  <span
                    style={{
                      backgroundColor: getFallbackColor(
                        activeProjectObj.color,
                        activeProjectObj.id,
                        PROJECT_COLOR_PALETTE
                      ),
                    }}
                    className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                    aria-hidden="true"
                  />
                  <span>{activeProjectObj.name}</span>
                </div>
              ) : null}
            </div>
          )}

          <div>
            <label
              htmlFor="task-title"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Task Name
            </label>
            <input
              id="task-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setError('');
              }}
              placeholder="Task title"
              autoFocus
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Task Color
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {TASK_COLOR_PALETTE.map((c) => {
                const selected = color.toUpperCase() === c.toUpperCase();
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    style={{ backgroundColor: c }}
                    aria-label={`Select task color ${c}`}
                    className={`flex h-6 w-6 items-center justify-center rounded-md transition-transform hover:scale-110 ${
                      selected ? 'ring-2 ring-slate-900 ring-offset-2' : ''
                    }`}
                  >
                    {selected && <Check className="h-3.5 w-3.5 text-white" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Assigned To
              </label>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenInvite(selectedProjectId);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
              >
                <UserPlus className="h-3 w-3" />
                Invite member
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto rounded-md border border-slate-200 p-2 bg-slate-50/50">
              {projectMembers.map((member) => {
                const selected = assigneeUids.includes(member.uid);
                return (
                  <button
                    key={member.uid}
                    type="button"
                    onClick={() => toggleAssignee(member.uid)}
                    className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors ${
                      selected
                        ? 'border-blue-600 bg-blue-50/70 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        style={{ backgroundColor: member.color }}
                        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                      >
                        {getMemberInitials(member.name)}
                      </span>
                      <span className="truncate font-medium">{member.name}</span>
                    </div>
                    {selected && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-blue-700" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="assigned-date"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Starting Date
              </label>
              <input
                id="assigned-date"
                type="date"
                value={assignedDate}
                onChange={(e) => {
                  setAssignedDate(e.target.value);
                  setError('');
                }}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="due-date"
                className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1.5"
              >
                <span>Deadline</span>
                <span className="font-mono text-[10px] font-normal text-slate-400">
                  till 11:59 PM
                </span>
              </label>
              <input
                id="due-date"
                type="date"
                value={dueDate}
                onChange={(e) => {
                  setDueDate(e.target.value);
                  setError('');
                }}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="completed-date"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Completion Date
              </label>
              <input
                id="completed-date"
                type="date"
                value={completedDate}
                onChange={(e) => handleCompletedDateChange(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {passedPreview && remainingPreview && (
            <div className="flex flex-wrap items-center gap-3 rounded-md bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600 tabular-nums">
              <span>
                Elapsed:{' '}
                <strong className="text-slate-900">{passedPreview.text}</strong>
              </span>
              <span className="text-slate-300" aria-hidden="true">
                |
              </span>
              <span>
                Status:{' '}
                <strong
                  className={
                    isCompleted
                      ? previewOverdueDays > 0
                        ? 'text-red-600'
                        : 'text-emerald-700'
                      : remainingPreview.tone === 'danger'
                      ? 'text-red-600'
                      : 'text-slate-900'
                  }
                >
                  {isCompleted
                    ? previewOverdueDays > 0
                      ? `Completed (+${previewOverdueDays}d overdue)`
                      : 'Completed on time'
                    : remainingPreview.text}
                </strong>
              </span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Status
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { value: 'not_started', label: 'Not Started' },
                  { value: 'in_progress', label: 'Started' },
                  { value: 'completed', label: 'Completed' },
                ] as const
              ).map((option) => {
                const active = status === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => handleStatusChange(option.value)}
                    className={`rounded-md border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? option.value === 'completed'
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : option.value === 'in_progress'
                          ? 'border-blue-700 bg-blue-700 text-white'
                          : 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="task-notes"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Notes
            </label>
            <textarea
              id="task-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
            >
              {saving ? 'Saving...' : task ? 'Save Changes' : 'Create Task'}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
