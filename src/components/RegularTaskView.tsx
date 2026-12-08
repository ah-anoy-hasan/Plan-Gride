import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckSquare,
  Square,
  Pencil,
  Trash2,
  Plus,
  Clock,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { Project, ProjectTask, TaskStatus, TeamMember } from '../types/project';
import {
  diffDays,
  formatShortDate,
  getPassedInfo,
  getRemainingInfo,
  getTodayISO,
} from '../utils/dateUtils';
import {
  getFallbackColor,
  PROJECT_COLOR_PALETTE,
  TASK_COLOR_PALETTE,
} from '../data/seedData';
import { AssigneeDisplay } from './AssigneeDisplay';

interface RegularTaskViewProps {
  tasks: ProjectTask[];
  members: TeamMember[];
  projectsById?: Record<string, Project>;
  membersByProject?: Record<string, TeamMember[]>;
  showProjectColumn?: boolean;
  onToggleComplete: (task: ProjectTask) => void;
  onQuickStatus: (task: ProjectTask, status: TaskStatus) => void;
  onEditTask: (task: ProjectTask) => void;
  onDeleteTask: (taskId: string) => void;
  onCreateTask: () => void;
  hasFilters: boolean;
  onClearFilters: () => void;
}

const STATUS_OPTIONS: { value: TaskStatus; label: string }[] = [
  { value: 'not_started', label: 'Not Started' },
  { value: 'in_progress', label: 'Started' },
  { value: 'completed', label: 'Completed' },
];

export function RegularTaskView({
  tasks,
  members,
  projectsById,
  membersByProject,
  showProjectColumn = false,
  onToggleComplete,
  onQuickStatus,
  onEditTask,
  onDeleteTask,
  onCreateTask,
  hasFilters,
  onClearFilters,
}: RegularTaskViewProps) {
  const [todayISO, setTodayISO] = useState(getTodayISO);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTodayISO(getTodayISO());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const orderedTasks = useMemo(
    () => [
      ...tasks.filter((t) => t.status !== 'completed'),
      ...tasks.filter((t) => t.status === 'completed'),
    ],
    [tasks]
  );

  if (orderedTasks.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white px-6 py-14 text-center">
        <p className="font-display text-base font-semibold text-slate-900">
          {hasFilters ? 'No matching tasks' : 'No tasks yet'}
        </p>
        <div className="mt-4">
          {hasFilters ? (
            <button
              type="button"
              onClick={onClearFilters}
              className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Reset Filters
            </button>
          ) : (
            <button
              type="button"
              onClick={onCreateTask}
              className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Task
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="w-12 py-3 pl-4 pr-2 font-mono">#</th>
              <th className="min-w-[240px] py-3 px-3">Task</th>
              {showProjectColumn && (
                <th className="min-w-[150px] py-3 px-3 whitespace-nowrap">
                  Project
                </th>
              )}
              <th className="min-w-[190px] py-3 px-3">Assigned To</th>
              <th className="w-36 py-3 px-3 whitespace-nowrap">Dates</th>
              <th className="w-44 py-3 px-3 whitespace-nowrap">Deadline</th>
              <th className="w-60 py-3 px-3 whitespace-nowrap">Status</th>
              <th className="w-20 py-3 pl-2 pr-4 text-right" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {orderedTasks.map((task, idx) => {
              const isCompleted = task.status === 'completed';
              const passed = getPassedInfo(task.assignedDate, todayISO);
              const isFuture = !isCompleted && passed.isFuture;
              const remaining = getRemainingInfo(
                task.dueDate,
                todayISO,
                isCompleted ? 'completed' : task.status
              );
              const overdueRefDate =
                isCompleted && task.completedDate
                  ? task.completedDate
                  : isCompleted
                  ? task.dueDate
                  : todayISO;
              const extraDays =
                !isFuture && overdueRefDate > task.dueDate
                  ? diffDays(task.dueDate, overdueRefDate)
                  : 0;
              const isFinishedOnTime = isCompleted && extraDays === 0;
              const taskColor = getFallbackColor(
                task.color,
                task.id,
                TASK_COLOR_PALETTE
              );

              const barColor = isCompleted
                ? '#16A34A'
                : isFuture
                ? '#94A3B8'
                : taskColor;

              const remainingToneClass = isFuture
                ? 'text-slate-500 font-medium'
                : extraDays > 0
                ? 'text-red-600 font-semibold'
                : isCompleted
                ? 'text-emerald-700 font-semibold'
                : remaining.tone === 'warning'
                ? 'text-amber-700 font-semibold'
                : 'text-slate-700 font-medium';

              const rowProject = projectsById?.[task.projectId];
              const rowProjectColor = rowProject
                ? getFallbackColor(
                    rowProject.color,
                    rowProject.id,
                    PROJECT_COLOR_PALETTE
                  )
                : '#64748B';
              const rowMembers = membersByProject?.[task.projectId] ?? members;

              return (
                <motion.tr
                  key={`${task.projectId}-${task.id}`}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.18,
                    delay: Math.min(idx * 0.02, 0.18),
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  onClick={() => onEditTask(task)}
                  className="group cursor-pointer hover:bg-slate-50/90 transition-colors"
                >
                  <td className="py-3.5 pl-4 pr-2 font-mono text-xs text-slate-400 tabular-nums align-middle">
                    {String(idx + 1).padStart(2, '0')}
                  </td>

                  <td className="py-3.5 px-3 align-middle">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleComplete(task);
                        }}
                        aria-label={
                          isCompleted
                            ? `Reopen ${task.title}`
                            : `Complete ${task.title}`
                        }
                        className="shrink-0 text-slate-400 hover:text-blue-700 transition-colors"
                      >
                        {isCompleted ? (
                          <CheckSquare className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                      </button>
                      <span
                        style={{ backgroundColor: barColor }}
                        className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                        aria-hidden="true"
                      />
                      <span
                        className={`font-medium truncate max-w-md ${
                          isCompleted
                            ? 'line-through text-slate-400'
                            : isFuture
                            ? 'text-slate-500'
                            : 'text-slate-900'
                        }`}
                      >
                        {task.title}
                      </span>
                    </div>
                  </td>

                  {showProjectColumn && (
                    <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                      <div className="inline-flex items-center gap-2 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 max-w-[170px]">
                        <span
                          style={{ backgroundColor: rowProjectColor }}
                          className="h-2 w-2 shrink-0 rounded-[2px]"
                          aria-hidden="true"
                        />
                        <span className="truncate">
                          {rowProject?.name || 'Project'}
                        </span>
                      </div>
                    </td>
                  )}

                  <td className="py-3.5 px-3 align-middle">
                    <AssigneeDisplay
                      members={rowMembers}
                      assigneeUids={task.assigneeUids}
                    />
                  </td>

                  <td
                    className="py-3.5 px-3 font-mono text-xs text-slate-500 whitespace-nowrap tabular-nums align-middle"
                    title={`Starts ${task.assignedDate} · Ends ${task.dueDate} at 11:59 PM`}
                  >
                    <div>
                      {formatShortDate(task.assignedDate)} →{' '}
                      {formatShortDate(task.dueDate)}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      till 11:59 PM
                    </div>
                  </td>

                  <td className="py-3.5 px-3 whitespace-nowrap align-middle">
                    <div
                      className={`inline-flex items-center gap-1.5 text-xs tabular-nums ${remainingToneClass}`}
                    >
                      {extraDays > 0 && (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      )}
                      {extraDays === 0 && !isFuture && !isCompleted && remaining.tone === 'warning' && (
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                      )}
                      {isFinishedOnTime && (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>
                        {isFuture
                          ? passed.text
                          : isCompleted
                          ? extraDays > 0
                            ? `${extraDays} ${extraDays === 1 ? 'day' : 'days'} overdue (done)`
                            : 'Completed'
                          : remaining.text}
                      </span>
                    </div>
                  </td>

                  <td
                    className="py-3.5 px-3 whitespace-nowrap align-middle"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100/80 p-0.5">
                      {STATUS_OPTIONS.map((opt) => {
                        const active = task.status === opt.value;
                        const activeStyle =
                          active && opt.value === 'in_progress'
                            ? { backgroundColor: taskColor }
                            : undefined;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => onQuickStatus(task, opt.value)}
                            style={activeStyle}
                            className={`rounded px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? opt.value === 'completed'
                                  ? 'bg-emerald-600 text-white shadow-xs'
                                  : opt.value === 'in_progress'
                                  ? 'text-white shadow-xs'
                                  : 'bg-slate-800 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </td>

                  <td className="py-3.5 pl-2 pr-4 text-right whitespace-nowrap align-middle">
                    <div className="inline-flex items-center gap-1 opacity-75 lg:opacity-0 lg:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditTask(task);
                        }}
                        title="Edit task"
                        className="p-1.5 rounded text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteTask(task.id);
                        }}
                        title="Delete task"
                        className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
