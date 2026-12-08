import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Crosshair, Plus } from 'lucide-react';
import { Project, ProjectTask, TeamMember } from '../types/project';
import {
  addDaysISO,
  diffDays,
  formatMonthYear,
  getPassedInfo,
  getTodayISO,
  getTodayTimeFraction,
  parseISODate,
} from '../utils/dateUtils';
import {
  getFallbackColor,
  PROJECT_COLOR_PALETTE,
  TASK_COLOR_PALETTE,
} from '../data/seedData';
import { AssigneeDisplay } from './AssigneeDisplay';

type GanttScale = 'day' | 'week';

interface GanttChartViewProps {
  tasks: ProjectTask[];
  members: TeamMember[];
  projectsById?: Record<string, Project>;
  membersByProject?: Record<string, TeamMember[]>;
  showProjectLabel?: boolean;
  onEditTask: (task: ProjectTask) => void;
  onCreateTask: () => void;
  hasFilters: boolean;
  onClearFilters: () => void;
}

export function GanttChartView({
  tasks,
  members,
  projectsById,
  membersByProject,
  showProjectLabel = false,
  onEditTask,
  onCreateTask,
  hasFilters,
  onClearFilters,
}: GanttChartViewProps) {
  const [scale, setScale] = useState<GanttScale>('day');
  const [hoveredTaskId, setHoveredTaskId] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const todayISO = getTodayISO();
  const todayFraction = getTodayTimeFraction(now);
  const dayWidth = scale === 'day' ? 44 : 24;

  const { startISO, totalDays, daysArray, monthSpans, todayOffset } = useMemo(() => {
    let minISO = addDaysISO(todayISO, -6);
    let maxISO = addDaysISO(todayISO, 14);

    for (const task of tasks) {
      if (task.assignedDate < minISO) minISO = task.assignedDate;
      if (task.dueDate > maxISO) maxISO = task.dueDate;
      if (task.completedDate && task.completedDate > maxISO) {
        maxISO = task.completedDate;
      }
    }

    const paddedStart = addDaysISO(minISO, -3);
    const paddedEnd = addDaysISO(maxISO, 20);
    const count = Math.max(24, diffDays(paddedStart, paddedEnd) + 1);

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
    const targetLeft = Math.max(0, todayOffset * dayWidth - el.clientWidth * 0.3);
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
      {/* Compact Gantt Controls & Color Key */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
          <div className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3.5 rounded-[2px] bg-blue-600" />
            <span>Started (task color)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3.5 rounded-[2px] bg-slate-400" />
            <span>Starts later</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3.5 rounded-[2px] bg-emerald-600" />
            <span>Completed</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3.5 rounded-[2px] bg-red-600" />
            <span>Exceeded deadline</span>
          </div>
          <span className="text-slate-400">· Deadlines run till 11:59 PM</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-md bg-slate-200/80 p-0.5 relative">
            {(['day', 'week'] as const).map((mode) => {
              const active = scale === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setScale(mode)}
                  className={`relative z-10 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap capitalize ${
                    active
                      ? 'text-slate-900'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="gantt-scale-indicator"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-0 -z-10 rounded bg-white shadow-xs"
                    />
                  )}
                  {mode}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => scrollToToday('smooth')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
          >
            <Crosshair className="h-3.5 w-3.5 text-blue-700" />
            Today
          </button>
        </div>
      </div>

      {/* Synchronized Split Grid */}
      <div className="flex relative items-stretch">
        {/* Left Fixed Task Pane */}
        <div className="w-[260px] sm:w-[330px] md:w-[376px] shrink-0 border-r border-slate-200 bg-white z-10">
          <div className="h-14 box-border border-b border-slate-200 bg-slate-50 px-3.5 flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Task &amp; Assigned To</span>
            <span className="whitespace-nowrap">Days Passed</span>
          </div>

          <div>
            {tasks.map((task, idx) => {
              const isCompleted = task.status === 'completed';
              const stopDate =
                isCompleted && task.completedDate
                  ? task.completedDate
                  : todayISO;
              const passed = getPassedInfo(task.assignedDate, stopDate);
              const isFuture = !isCompleted && passed.isFuture;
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
              const taskColor = getFallbackColor(
                task.color,
                task.id,
                TASK_COLOR_PALETTE
              );
              const swatchColor = isCompleted
                ? '#16A34A'
                : isFuture
                ? '#94A3B8'
                : taskColor;

              const leftDaysLabel = isCompleted
                ? passed.isFuture
                  ? 'Done'
                  : extraDays > 0
                  ? `${passed.days}d (+${extraDays}d)`
                  : `${passed.days}d`
                : passed.shortText;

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
                <div
                  key={`${task.projectId}-${task.id}`}
                  onClick={() => onEditTask(task)}
                  onMouseEnter={() => setHoveredTaskId(task.id)}
                  onMouseLeave={() => setHoveredTaskId(null)}
                  className={`h-14 box-border border-b border-slate-200 last:border-b-0 px-3.5 flex items-center justify-between gap-3 cursor-pointer transition-colors duration-150 ${
                    hoveredTaskId === task.id ? 'bg-slate-50' : 'bg-white'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        style={{ backgroundColor: swatchColor }}
                        className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                        aria-hidden="true"
                      />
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
                    <div className="mt-0.5 pl-[42px] flex items-center gap-1.5 min-w-0">
                      {showProjectLabel && rowProject && (
                        <>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 shrink-0 max-w-[120px]">
                            <span
                              style={{ backgroundColor: rowProjectColor }}
                              className="h-2 w-2 shrink-0 rounded-[2px]"
                              aria-hidden="true"
                            />
                            <span className="truncate">{rowProject.name}</span>
                          </span>
                          <span className="text-slate-300 text-[11px]" aria-hidden="true">
                            ·
                          </span>
                        </>
                      )}
                      <div className="min-w-0 truncate">
                        <AssigneeDisplay
                          members={rowMembers}
                          assigneeUids={task.assigneeUids}
                          compact
                        />
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        extraDays > 0
                          ? 'text-red-600 font-semibold'
                          : isCompleted
                          ? 'text-emerald-700 font-semibold'
                          : isFuture
                          ? 'text-slate-500 font-medium'
                          : 'text-slate-700 font-semibold'
                      }`}
                    >
                      {leftDaysLabel}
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
            {/* Two-Tier Calendar Header (exact 56px height) */}
            <div className="h-14 box-border border-b border-slate-200 bg-slate-50 sticky top-0 z-20 select-none">
              <div className="flex h-[26px] box-border border-b border-slate-200/80">
                {monthSpans.map((m) => (
                  <div
                    key={`${m.label}-${m.startIdx}`}
                    style={{ width: `${m.span * dayWidth}px` }}
                    className="border-r border-slate-200 px-2.5 flex items-center text-[11px] font-semibold text-slate-700 truncate shrink-0"
                  >
                    {m.label}
                  </div>
                ))}
              </div>

              <div className="flex h-[29px]">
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

            {/* Body Rows & Bars */}
            <div className="relative">
              {/* Vertical Grid Lines */}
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

              {/* Today Vertical Marker */}
              <div
                style={{ left: `${todayOffset * dayWidth + todayFraction * dayWidth}px` }}
                className="pointer-events-none absolute top-0 bottom-0 z-10 w-[1.5px] bg-blue-700/75"
              />

              <div className="relative">
                {tasks.map((task, idx) => {
                  const startOffset = diffDays(startISO, task.assignedDate);
                  const plannedSpanDays = Math.max(
                    1,
                    diffDays(task.assignedDate, task.dueDate) + 1
                  );
                  const isCompleted = task.status === 'completed';
                  const stopDate =
                    isCompleted && task.completedDate
                      ? task.completedDate
                      : todayISO;
                  const passed = getPassedInfo(task.assignedDate, stopDate);
                  const isFuture = !isCompleted && passed.isFuture;

                  // Extra overdue days beyond dueDate (stops at completedDate when 100% completed)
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

                  const taskColor = getFallbackColor(
                    task.color,
                    task.id,
                    TASK_COLOR_PALETTE
                  );

                  const leftPx = startOffset * dayWidth;
                  const plannedWidthPx = Math.max(
                    plannedSpanDays * dayWidth,
                    dayWidth
                  );
                  const extraWidthPx = extraDays * dayWidth;

                  // Till-deadline bar:
                  // - Completed (100%): whole line till deadline is green (#16A34A), and stops there
                  // - Future (not completed): grey
                  // - Active / Exceeded & not completed: own task color remains
                  const elapsedDaysInPlan = isFuture
                    ? 0
                    : Math.min(plannedSpanDays, passed.days + 1);
                  const elapsedWidthPx = isCompleted
                    ? plannedWidthPx
                    : Math.min(plannedWidthPx, elapsedDaysInPlan * dayWidth);

                  const rowProject = projectsById?.[task.projectId];
                  const rowMembers = membersByProject?.[task.projectId] ?? members;
                  const assignedNames = task.assigneeUids
                    .map((uid) => rowMembers.find((m) => m.uid === uid)?.name)
                    .filter(Boolean)
                    .join(', ');

                  const plannedContainerStyle = isCompleted
                    ? {
                        width: `${plannedWidthPx}px`,
                        backgroundColor: '#DCFCE7',
                        borderColor: '#16A34A',
                      }
                    : isFuture
                    ? {
                        width: `${plannedWidthPx}px`,
                        backgroundColor: '#E2E8F0',
                        borderColor: '#94A3B8',
                      }
                    : {
                        width: `${plannedWidthPx}px`,
                        backgroundColor: `${taskColor}22`,
                        borderColor: `${taskColor}88`,
                      };

                  const elapsedFillColor = isCompleted
                    ? '#16A34A'
                    : isFuture
                    ? '#94A3B8'
                    : taskColor;

                  const simpleStatusLabel =
                    task.status === 'completed'
                      ? 'Completed'
                      : task.status === 'in_progress'
                      ? 'Started'
                      : 'Not Started';

                  const statusReadout = isCompleted
                    ? extraDays > 0
                      ? `Completed · +${extraDays}d over`
                      : passed.isFuture
                      ? 'Completed'
                      : `Completed (${passed.days}d)`
                    : extraDays > 0
                    ? `${simpleStatusLabel} · ${passed.text} (+${extraDays}d overdue)`
                    : `${simpleStatusLabel} · ${passed.text}`;

                  return (
                    <div
                      key={`${task.projectId}-${task.id}`}
                      onMouseEnter={() => setHoveredTaskId(task.id)}
                      onMouseLeave={() => setHoveredTaskId(null)}
                      className={`h-14 box-border border-b border-slate-200 last:border-b-0 relative flex items-center transition-colors duration-150 ${
                        hoveredTaskId === task.id ? 'bg-blue-50/35' : ''
                      }`}
                    >
                      <motion.div
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{
                          duration: 0.2,
                          delay: Math.min(idx * 0.025, 0.2),
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        style={{ left: `${leftPx}px` }}
                        className="absolute flex items-center gap-2.5 z-10"
                        title={`${showProjectLabel && rowProject ? `[${rowProject.name}] ` : ''}${task.title} · ${task.assignedDate} → ${task.dueDate} 11:59 PM (${simpleStatusLabel})`}
                      >
                        <motion.button
                          type="button"
                          onClick={() => onEditTask(task)}
                          whileHover={{ y: -1 }}
                          whileTap={{ scale: 0.99 }}
                          transition={{ duration: 0.14 }}
                          className="flex items-center rounded focus-visible:outline-2 focus-visible:outline-blue-700 cursor-pointer"
                        >
                          {/* Planned Span Bar (assignedDate -> dueDate) */}
                          <div
                            style={plannedContainerStyle}
                            className={`relative h-7 border overflow-hidden ${
                              extraWidthPx > 0 ? 'rounded-l' : 'rounded'
                            }`}
                          >
                            {elapsedWidthPx > 0 && (
                              <div
                                style={{
                                  width: `${elapsedWidthPx}px`,
                                  backgroundColor: elapsedFillColor,
                                }}
                                className="h-full transition-[width,background-color] duration-300 ease-out"
                              />
                            )}
                          </div>

                          {/* Red Overdue Extra Days Extension (stops at completedDate when 100% done) */}
                          {extraWidthPx > 0 && (
                            <div
                              style={{ width: `${extraWidthPx}px` }}
                              className="h-7 bg-red-600 border border-l-0 border-red-700 rounded-r flex items-center justify-center overflow-hidden"
                            >
                              {extraWidthPx >= 36 && (
                                <span className="font-mono text-[10px] font-semibold text-white tabular-nums px-1 truncate">
                                  +{extraDays}d
                                </span>
                              )}
                            </div>
                          )}
                        </motion.button>

                        {/* Crisp Readout Beside Bar */}
                        <button
                          type="button"
                          onClick={() => onEditTask(task)}
                          className="flex items-center gap-1.5 text-xs whitespace-nowrap rounded px-1.5 py-0.5 hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          <span
                            className={`font-mono font-semibold tabular-nums ${
                              extraDays > 0
                                ? 'text-red-600'
                                : isCompleted
                                ? 'text-emerald-700'
                                : isFuture
                                ? 'text-slate-500'
                                : 'text-slate-800'
                            }`}
                          >
                            {statusReadout}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-slate-700 font-medium">
                            {assignedNames || 'Unassigned'}
                          </span>
                          {showProjectLabel && rowProject && (
                            <>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-slate-500 font-medium">
                                {rowProject.name}
                              </span>
                            </>
                          )}
                        </button>
                      </motion.div>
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
