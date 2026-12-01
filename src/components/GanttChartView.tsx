import { useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, Plus } from 'lucide-react';
import { ProjectTask, TeamMember } from '../types/project';
import {
  addDaysISO,
  diffDays,
  formatMonthYear,
  getPassedInfo,
  getRemainingInfo,
  getTodayISO,
  parseISODate,
} from '../utils/dateUtils';
import { AssigneeDisplay } from './AssigneeDisplay';

type GanttScale = 'day' | 'week';

interface GanttChartViewProps {
  tasks: ProjectTask[];
  members: TeamMember[];
  onEditTask: (task: ProjectTask) => void;
  onCreateTask: () => void;
  hasFilters: boolean;
  onClearFilters: () => void;
}

export function GanttChartView({
  tasks,
  members,
  onEditTask,
  onCreateTask,
  hasFilters,
  onClearFilters,
}: GanttChartViewProps) {
  const [scale, setScale] = useState<GanttScale>('day');
  const [hoveredTaskId, setHoveredTaskId] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const todayISO = getTodayISO();
  const dayWidth = scale === 'day' ? 44 : 22;

  const { startISO, totalDays, daysArray, monthSpans, todayOffset } = useMemo(() => {
    let minISO = addDaysISO(todayISO, -7);
    let maxISO = addDaysISO(todayISO, 14);

    for (const task of tasks) {
      if (task.assignedDate < minISO) minISO = task.assignedDate;
      if (task.dueDate > maxISO) maxISO = task.dueDate;
    }

    const paddedStart = addDaysISO(minISO, -3);
    const paddedEnd = addDaysISO(maxISO, 12);
    const count = Math.max(21, diffDays(paddedStart, paddedEnd) + 1);

    const days: {
      iso: string;
      dayNum: number;
      weekdayShort: string;
      isWeekend: boolean;
      isToday: boolean;
      isMonday: boolean;
    }[] = [];

    const months: { label: string; startIdx: number; span: number }[] = [];

    for (let i = 0; i < count; i++) {
      const iso = addDaysISO(paddedStart, i);
      const date = parseISODate(iso);
      const dayOfWeek = date.getDay();
      const monthLabel = formatMonthYear(date);

      if (months.length === 0 || months[months.length - 1].label !== monthLabel) {
        months.push({ label: monthLabel, startIdx: i, span: 1 });
      } else {
        months[months.length - 1].span += 1;
      }

      days.push({
        iso,
        dayNum: date.getDate(),
        weekdayShort: date.toLocaleDateString('en-US', { weekday: 'narrow' }),
        isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
        isToday: iso === todayISO,
        isMonday: dayOfWeek === 1,
      });
    }

    return {
      startISO: paddedStart,
      totalDays: count,
      daysArray: days,
      monthSpans: months,
      todayOffset: diffDays(paddedStart, todayISO),
    };
  }, [tasks, todayISO]);

  const scrollToToday = (behavior: ScrollBehavior = 'smooth') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const targetLeft = Math.max(0, todayOffset * dayWidth - el.clientWidth * 0.32);
    el.scrollTo({ left: targetLeft, behavior });
  };

  useEffect(() => {
    scrollToToday('auto');
  }, [scale, startISO]);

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

  const timelineWidth = totalDays * dayWidth;

  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      {/* Compact Gantt Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-4 py-2">
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
          <div className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3.5 rounded-xs bg-blue-700" />
            <span>Elapsed</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3.5 rounded-xs border border-blue-300 bg-blue-100" />
            <span>Remaining</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3.5 rounded-xs bg-emerald-600" />
            <span>Done</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-md bg-slate-200/70 p-0.5">
            <button
              type="button"
              onClick={() => setScale('day')}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                scale === 'day'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Day
            </button>
            <button
              type="button"
              onClick={() => setScale('week')}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                scale === 'week'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Week
            </button>
          </div>

          <button
            type="button"
            onClick={() => scrollToToday('smooth')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Crosshair className="h-3.5 w-3.5 text-blue-700" />
            Today
          </button>
        </div>
      </div>

      {/* Synchronized Split Grid */}
      <div className="flex relative">
        {/* Left Fixed Task Pane */}
        <div className="w-[250px] sm:w-[330px] md:w-[370px] shrink-0 border-r border-slate-200 bg-white z-10">
          <div className="h-14 border-b border-slate-200 bg-slate-50 px-3 flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Task &amp; Assignees</span>
            <span className="whitespace-nowrap">Days Passed</span>
          </div>

          <div className="divide-y divide-slate-200">
            {tasks.map((task, idx) => {
              const passed = getPassedInfo(task.assignedDate, todayISO);
              const isCompleted = task.status === 'completed';

              return (
                <div
                  key={task.id}
                  onClick={() => onEditTask(task)}
                  onMouseEnter={() => setHoveredTaskId(task.id)}
                  onMouseLeave={() => setHoveredTaskId(null)}
                  className={`h-14 px-3 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    hoveredTaskId === task.id ? 'bg-slate-50' : 'bg-white'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span
                        className={`truncate text-sm font-medium ${
                          isCompleted
                            ? 'line-through text-slate-400'
                            : 'text-slate-900'
                        }`}
                      >
                        {task.title}
                      </span>
                    </div>
                    <div className="mt-0.5 pl-6">
                      <AssigneeDisplay
                        members={members}
                        assigneeUids={task.assigneeUids}
                        compact
                      />
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        passed.isFuture
                          ? 'text-slate-400'
                          : isCompleted
                          ? 'text-emerald-700 font-medium'
                          : 'text-blue-700 font-semibold'
                      }`}
                    >
                      {passed.shortText}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Scrollable Gantt Timeline */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-x-auto gantt-scroll relative bg-white"
        >
          <div style={{ width: `${timelineWidth}px` }} className="relative">
            {/* Two-Tier Calendar Header */}
            <div className="h-14 border-b border-slate-200 bg-slate-50 sticky top-0 z-10 select-none">
              <div className="flex h-[26px] border-b border-slate-200/80">
                {monthSpans.map((m) => (
                  <div
                    key={`${m.label}-${m.startIdx}`}
                    style={{ width: `${m.span * dayWidth}px` }}
                    className="border-r border-slate-200 px-2.5 flex items-center text-[11px] font-semibold text-slate-700 truncate"
                  >
                    {m.label}
                  </div>
                ))}
              </div>

              <div className="flex h-[30px]">
                {daysArray.map((d) => (
                  <div
                    key={d.iso}
                    style={{ width: `${dayWidth}px` }}
                    className={`border-r border-slate-200/70 flex flex-col items-center justify-center font-mono text-[10px] tabular-nums shrink-0 ${
                      d.isToday
                        ? 'bg-blue-700 text-white font-semibold'
                        : d.isWeekend
                        ? 'bg-slate-100/80 text-slate-400'
                        : 'text-slate-600'
                    }`}
                  >
                    {scale === 'day' ? (
                      <>
                        <span className="leading-none opacity-80">
                          {d.weekdayShort}
                        </span>
                        <span className="leading-tight">{d.dayNum}</span>
                      </>
                    ) : (
                      <span className="leading-none">
                        {d.isMonday || d.isToday ? d.dayNum : ''}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="relative">
              <div className="absolute inset-0 flex pointer-events-none">
                {daysArray.map((d) => (
                  <div
                    key={d.iso}
                    style={{ width: `${dayWidth}px` }}
                    className={`h-full border-r border-slate-100 shrink-0 ${
                      d.isWeekend ? 'bg-slate-50/70' : ''
                    }`}
                  />
                ))}
              </div>

              <div
                style={{ left: `${todayOffset * dayWidth + dayWidth / 2}px` }}
                className="pointer-events-none absolute top-0 bottom-0 z-10 w-[1.5px] bg-blue-700/80"
              />

              <div className="divide-y divide-slate-200 relative">
                {tasks.map((task) => {
                  const startOffset = diffDays(startISO, task.assignedDate);
                  const totalSpanDays = Math.max(
                    1,
                    diffDays(task.assignedDate, task.dueDate) + 1
                  );
                  const passed = getPassedInfo(task.assignedDate, todayISO);
                  const remaining = getRemainingInfo(
                    task.dueDate,
                    todayISO,
                    task.status
                  );

                  const leftPx = startOffset * dayWidth;
                  const barWidthPx = Math.max(totalSpanDays * dayWidth, dayWidth);

                  const elapsedDaysForBar = passed.isFuture
                    ? 0
                    : Math.min(totalSpanDays, passed.days + 1);
                  const elapsedWidthPx =
                    task.status === 'completed'
                      ? barWidthPx
                      : Math.min(barWidthPx, elapsedDaysForBar * dayWidth);

                  const assignedNames = task.assigneeUids
                    .map((uid) => members.find((m) => m.uid === uid)?.name)
                    .filter(Boolean)
                    .join(', ');

                  const isCompleted = task.status === 'completed';
                  const isOverdue = remaining.tone === 'danger';

                  return (
                    <div
                      key={task.id}
                      onMouseEnter={() => setHoveredTaskId(task.id)}
                      onMouseLeave={() => setHoveredTaskId(null)}
                      className={`h-14 relative flex items-center transition-colors ${
                        hoveredTaskId === task.id ? 'bg-blue-50/30' : ''
                      }`}
                    >
                      <div
                        style={{ left: `${leftPx}px` }}
                        className="absolute flex items-center gap-2.5 z-20"
                        title={`${task.title} · ${task.assignedDate} → ${task.dueDate} (${task.progress}%)`}
                      >
                        <button
                          type="button"
                          onClick={() => onEditTask(task)}
                          style={{ width: `${barWidthPx}px` }}
                          className={`relative h-7 rounded border overflow-hidden text-left transition-transform hover:scale-[1.01] focus-visible:outline-2 focus-visible:outline-blue-700 ${
                            isCompleted
                              ? 'border-emerald-700 bg-emerald-50'
                              : isOverdue
                              ? 'border-red-400 bg-red-50'
                              : 'border-blue-300 bg-blue-50'
                          }`}
                        >
                          {elapsedWidthPx > 0 && (
                            <div
                              style={{ width: `${elapsedWidthPx}px` }}
                              className={`h-full transition-all ${
                                isCompleted
                                  ? 'bg-emerald-600'
                                  : isOverdue
                                  ? 'bg-red-600'
                                  : 'bg-blue-700'
                              }`}
                            />
                          )}

                          {barWidthPx >= 64 && (
                            <span
                              className={`absolute inset-y-0 left-2 flex items-center font-mono text-[11px] font-medium tabular-nums pointer-events-none ${
                                elapsedWidthPx >= 46
                                  ? 'text-white'
                                  : 'text-slate-800'
                              }`}
                            >
                              {passed.shortText}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => onEditTask(task)}
                          className="flex items-center gap-1.5 text-xs whitespace-nowrap rounded px-1.5 py-0.5 hover:bg-slate-100 transition-colors"
                        >
                          <span
                            className={`font-mono font-semibold tabular-nums ${
                              passed.isFuture
                                ? 'text-slate-500'
                                : isCompleted
                                ? 'text-emerald-700'
                                : isOverdue
                                ? 'text-red-700'
                                : 'text-blue-700'
                            }`}
                          >
                            {passed.text}
                          </span>
                          <span className="text-slate-400" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-slate-700 font-medium">
                            {assignedNames || 'Unassigned'}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
