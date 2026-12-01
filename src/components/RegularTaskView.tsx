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
  formatShortDate,
  getRemainingInfo,
  getTodayISO,
} from '../utils/dateUtils';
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
              <th className="w-40 py-3 px-3 whitespace-nowrap">Progress</th>
              <th className="w-20 py-3 pl-2 pr-4 text-right" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {tasks.map((task, idx) => {
              const remaining = getRemainingInfo(
                task.dueDate,
                todayISO,
                task.status
              );
              const isCompleted = task.status === 'completed';

              const statusLabel =
                task.status === 'completed'
                  ? 'Done'
                  : task.status === 'in_progress'
                  ? 'Active'
                  : 'Planned';

              const remainingToneClass =
                remaining.tone === 'danger'
                  ? 'text-red-700 font-semibold'
                  : remaining.tone === 'warning'
                  ? 'text-amber-700 font-semibold'
                  : remaining.tone === 'success'
                  ? 'text-emerald-700 font-medium'
                  : 'text-slate-700 font-medium';

              const stepOptions = PROGRESS_STEPS.includes(task.progress)
                ? PROGRESS_STEPS
                : [...PROGRESS_STEPS, task.progress].sort((a, b) => a - b);

              return (
                <tr
                  key={task.id}
                  onClick={() => onEditTask(task)}
                  className="group cursor-pointer hover:bg-slate-50/90 transition-colors"
                >
                  <td className="py-3.5 pl-4 pr-2 font-mono text-xs text-slate-400 tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </td>

                  <td className="py-3.5 px-3">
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
                          <CheckSquare className="h-4 w-4 text-emerald-700" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                      </button>
                      <span
                        className={`font-medium truncate max-w-md ${
                          isCompleted
                            ? 'line-through text-slate-400'
                            : 'text-slate-900'
                        }`}
                      >
                        {task.title}
                      </span>
                    </div>
                  </td>

                  <td className="py-3.5 px-3">
                    <AssigneeDisplay
                      members={members}
                      assigneeUids={task.assigneeUids}
                    />
                  </td>

                  <td className="py-3.5 px-3 font-mono text-xs text-slate-500 whitespace-nowrap tabular-nums">
                    {formatShortDate(task.assignedDate)} →{' '}
                    {formatShortDate(task.dueDate)}
                  </td>

                  <td className="py-3.5 px-3 whitespace-nowrap">
                    <div
                      className={`inline-flex items-center gap-1.5 text-xs tabular-nums ${remainingToneClass}`}
                    >
                      {remaining.tone === 'danger' && (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      )}
                      {remaining.tone === 'warning' && (
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                      )}
                      {remaining.tone === 'success' && (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{remaining.text}</span>
                    </div>
                  </td>

                  <td
                    className="py-3.5 px-3 whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex flex-col gap-1 w-32">
                      <div className="flex items-center justify-between text-xs text-slate-600">
                        <span>{statusLabel}</span>
                        <select
                          aria-label={`Progress for ${task.title}`}
                          value={task.progress}
                          onChange={(e) =>
                            onQuickProgress(task, Number(e.target.value))
                          }
                          className="font-mono text-xs tabular-nums text-slate-700 bg-transparent hover:text-blue-700 focus:outline-none cursor-pointer"
                        >
                          {stepOptions.map((val) => (
                            <option key={val} value={val}>
                              {val}%
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          style={{ width: `${task.progress}%` }}
                          className={`h-full rounded-full transition-all ${
                            isCompleted
                              ? 'bg-emerald-600'
                              : remaining.tone === 'danger'
                              ? 'bg-red-600'
                              : 'bg-blue-700'
                          }`}
                        />
                      </div>
                    </div>
                  </td>

                  <td className="py-3.5 pl-2 pr-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditTask(task);
                        }}
                        title="Edit task"
                        className="p-1.5 rounded text-slate-400 hover:text-slate-900 hover:bg-slate-100"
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
                        className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
