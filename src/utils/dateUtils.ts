import { TaskStatus } from '../types/project';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function getDeadlineEnd(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 23, 59, 59, 999);
}

export function getTodayTimeFraction(now: Date = new Date()): number {
  const mins = now.getHours() * 60 + now.getMinutes();
  return Math.min(0.98, Math.max(0.02, mins / 1440));
}

export function formatDateToISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayISO(): string {
  return formatDateToISO(new Date());
}

export function addDaysISO(iso: string, days: number): string {
  const date = parseISODate(iso);
  date.setDate(date.getDate() + days);
  return formatDateToISO(date);
}

export function diffDays(fromISO: string, toISO: string): number {
  const from = parseISODate(fromISO);
  const to = parseISODate(toISO);
  const utcFrom = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const utcTo = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((utcTo - utcFrom) / MS_PER_DAY);
}

export function formatShortDate(iso: string): string {
  const date = parseISODate(iso);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
  });
}

export function formatFullDate(iso: string): string {
  const date = parseISODate(iso);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatMonthYear(date: Date): string {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  });
}

export interface RemainingInfo {
  days: number;
  text: string;
  compactText: string;
  tone: 'neutral' | 'warning' | 'danger' | 'success';
}

export function getRemainingInfo(
  dueDateISO: string,
  todayISO: string,
  status: TaskStatus
): RemainingInfo {
  const days = diffDays(todayISO, dueDateISO);

  if (status === 'completed') {
    return {
      days,
      text: 'Completed',
      compactText: 'Done',
      tone: 'success',
    };
  }

  if (days < 0) {
    const abs = Math.abs(days);
    return {
      days,
      text: `${abs} ${abs === 1 ? 'day' : 'days'} overdue`,
      compactText: `${abs}d overdue`,
      tone: 'danger',
    };
  }

  if (days === 0) {
    return {
      days: 0,
      text: 'Due today · 11:59 PM',
      compactText: 'Today 11:59 PM',
      tone: 'warning',
    };
  }

  if (days <= 3) {
    return {
      days,
      text: `${days} ${days === 1 ? 'day' : 'days'} left`,
      compactText: `${days}d left`,
      tone: 'warning',
    };
  }

  return {
    days,
    text: `${days} days left`,
    compactText: `${days}d left`,
    tone: 'neutral',
  };
}

export interface PassedInfo {
  days: number;
  text: string;
  shortText: string;
  isFuture: boolean;
}

export function getPassedInfo(assignedDateISO: string, todayISO: string): PassedInfo {
  const elapsed = diffDays(assignedDateISO, todayISO);

  if (elapsed < 0) {
    const abs = Math.abs(elapsed);
    return {
      days: 0,
      text: `Starts in ${abs} ${abs === 1 ? 'day' : 'days'}`,
      shortText: `In ${abs}d`,
      isFuture: true,
    };
  }

  if (elapsed === 0) {
    return {
      days: 0,
      text: '0 days passed',
      shortText: '0d passed',
      isFuture: false,
    };
  }

  return {
    days: elapsed,
    text: `${elapsed} ${elapsed === 1 ? 'day' : 'days'} passed`,
    shortText: `${elapsed}d passed`,
    isFuture: false,
  };
}

export function getMemberInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
