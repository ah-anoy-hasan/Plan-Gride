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
import { ProjectTask, TeamMember } from '../types/project';
import {
  diffDays,
  formatShortDate,
  getPassedInfo,
  getRemainingInfo,
  getTodayISO,
} from '../utils/dateUtils';
import { getFallbackColor, TASK_COLOR_PALETTE } from '../data/seedData';
import { AssigneeDisplay } from './AssigneeDisplay';

interface RegularTaskViewProps {
  tasks: ProjectTask[];
  members: TeamMember[];
  onToggleComplete: (task: ProjectTask) => void;
  onQuickProgress: (task: ProjectTask, progress: number) => void;
  onEditTask: (task: ProjectTask) => void;
  onDeleteTask: (taskId: string) => void;
  onCreateTask: () => void;
  hasFilters: boolean;
  onClearFilters: () => void;
}

const PROGRESS_STEPS = [0, 25, 50, 75, 100];

export function RegularTaskView({
  tasks,
  members,
  onToggleComplete,
  onQuickProgress,
  onEditTask,
  onDeleteTask,
  onCreateTask,
  hasFilters,
  onClearFilters,
}: RegularTaskViewProps) {
  const todayISO = getTodayISO();

  if (tasks.length === 0) {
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
              <th className="min-w-[260px] py-3 px-3">Task</th>
              <th className="min-w-[200px] py-3 px-3">Assigned To</th>
              <th className="w-36 py-3 px-3 whitespace-nowrap">Dates</th>
              <th className="w-40 py-3 px-3 whitespace-nowrap">Deadline</th>
              <th className="w-44 py-3 px-3 whitespace-nowrap">Progress</th>
              <th className="w-20 py-3 pl-2 pr-4 text-right" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {tasks.map((task, idx) => {
              const isCompleted =
                task.status === 'completed' || task.progress >= 100;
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

              const statusLabel = isFinishedOnTime
                ? 'Done'
                : isCompleted
                ? `Done (+${extraDays}d)`
                : isFuture
                ? 'Upcoming'
                : task.status === 'in_progress'
                ? 'Active'
                : 'Planned';

              // Completed tasks turn green (even when overdue, the bar till deadline is green + red extra segment);
              // incomplete tasks keep their own task color (with grey for future tasks) and red extra time if overdue.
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

              const effectiveProgress = isCompleted ? 100 : task.progress;
              const stepOptions = PROGRESS_STEPS.includes(effectiveProgress)
                ? PROGRESS_STEPS
                : [...PROGRESS_STEPS, effectiveProgress].sort((a, b) => a - b);

              return (
                <motion.tr
                  key={task.id}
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

                  <td className="py-3.5 px-3 align-middle">
                    <AssigneeDisplay
                      members={members}
                      assigneeUids={task.assigneeUids}
                    />
                  </td>

                  <td className="py-3.5 px-3 font-mono text-xs text-slate-500 whitespace-nowrap tabular-nums align-middle">
                    {formatShortDate(task.assignedDate)} →{' '}
                    {formatShortDate(task.dueDate)}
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
                    <div className="flex flex-col gap-1.5 w-36">
                      <div className="flex items-center justify-between text-xs">
                        <span
                          className={
                            isFuture
                              ? 'text-slate-500'
                              : isCompleted
                              ? 'text-emerald-700 font-medium'
                              : 'text-slate-600'
                          }
                        >
                          {statusLabel}
                        </span>
                        <select
                          aria-label={`Progress for ${task.title}`}
                          value={effectiveProgress}
                          onChange={(e) =>
                            onQuickProgress(task, Number(e.target.value))
                          }
                          className="font-mono text-xs tabular-nums text-slate-700 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 hover:border-slate-300 focus:border-blue-600 focus:outline-none cursor-pointer"
                        >
                          {stepOptions.map((val) => (
                            <option key={val} value={val}>
                              {val}%
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
                        <div
                          style={{
                            width:
                              extraDays > 0 && effectiveProgress > 0
                                ? `${Math.max(effectiveProgress - 18, 12)}%`
                                : `${isFuture ? Math.max(effectiveProgress, 8) : effectiveProgress}%`,
                            backgroundColor: barColor,
                          }}
                          className="h-full transition-[width,background-color] duration-300 ease-out"
                        />
                        {extraDays > 0 && (
                          <div
                            style={{ width: '18%' }}
                            className="h-full bg-red-600 transition-[width] duration-300 ease-out"
                          />
                        )}
                      </div>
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
