import { TeamMember } from '../types/project';
import { getMemberInitials } from '../utils/dateUtils';

interface AssigneeDisplayProps {
  members: TeamMember[];
  assigneeUids: string[];
  compact?: boolean;
}

export function AssigneeDisplay({
  members,
  assigneeUids,
  compact = false,
}: AssigneeDisplayProps) {
  const assigned = assigneeUids
    .map((uid) => members.find((m) => m.uid === uid))
    .filter((m): m is TeamMember => Boolean(m));

  if (assigned.length === 0) {
    return (
      <span className="text-xs text-slate-400">Unassigned</span>
    );
  }

  const namesText = assigned.map((m) => m.name).join(', ');

  if (compact) {
    return (
      <div className="flex items-center gap-1.5 min-w-0" title={namesText}>
        <div className="flex -space-x-1.5 shrink-0">
          {assigned.slice(0, 3).map((member) => (
            <span
              key={member.uid}
              style={{ backgroundColor: member.color }}
              className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold text-white ring-2 ring-white"
            >
              {getMemberInitials(member.name)}
            </span>
          ))}
          {assigned.length > 3 && (
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-700 ring-2 ring-white tabular-nums">
              +{assigned.length - 3}
            </span>
          )}
        </div>
        <span className="truncate text-xs text-slate-700 font-medium">
          {namesText}
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 min-w-0" title={namesText}>
      <div className="flex -space-x-1.5 shrink-0">
        {assigned.slice(0, 4).map((member) => (
          <span
            key={member.uid}
            style={{ backgroundColor: member.color }}
            className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold text-white ring-2 ring-white"
          >
            {getMemberInitials(member.name)}
          </span>
        ))}
        {assigned.length > 4 && (
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-700 ring-2 ring-white tabular-nums">
            +{assigned.length - 4}
          </span>
        )}
      </div>
      <span className="truncate text-sm text-slate-700">{namesText}</span>
    </div>
  );
}
