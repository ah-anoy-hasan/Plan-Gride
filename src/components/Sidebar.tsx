import { AnimatePresence, motion } from 'motion/react';
import {
  FolderKanban,
  Layers,
  Plus,
  Users,
  User,
  Pencil,
  Trash2,
  Share2,
  X,
  LogOut,
  SlidersHorizontal,
} from 'lucide-react';
import { Project, ProjectMode, TeamMember, UserProfile } from '../types/project';
import { getFallbackColor, PROJECT_COLOR_PALETTE } from '../data/seedData';
import { getMemberInitials } from '../utils/dateUtils';

interface SidebarProps {
  projects: Project[];
  activeProject: Project | null;
  isAllProjects: boolean;
  commonSpaceProjectIds: string[];
  onSelectAllProjects: () => void;
  onManageCommonSpace: () => void;
  members: TeamMember[];
  userProfile: UserProfile;
  onSelectProject: (projectId: string) => void;
  onOpenNewProject: () => void;
  onEditProject: (project: Project) => void;
  onDeleteProject: (projectId: string) => void;
  onChangeMode: (projectId: string, mode: ProjectMode) => void;
  onOpenInvite: () => void;
  onRemoveMember: (memberUid: string) => void;
  onOpenProfile: () => void;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  projects,
  activeProject,
  isAllProjects,
  commonSpaceProjectIds,
  onSelectAllProjects,
  onManageCommonSpace,
  members,
  userProfile,
  onSelectProject,
  onOpenNewProject,
  onEditProject,
  onDeleteProject,
  onChangeMode,
  onOpenInvite,
  onRemoveMember,
  onOpenProfile,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const currentUid = userProfile.uid;
  const isCreator = activeProject?.ownerId === currentUid;
  const commonSpaceCount = projects.filter((p) =>
    commonSpaceProjectIds.includes(p.id)
  ).length;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200 w-64 shrink-0">
      {/* Brand */}
      <div className="flex items-center justify-between px-5 h-14 border-b border-slate-200 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-700 text-white">
            <FolderKanban className="h-4 w-4" />
          </div>
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            PlanGrid
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {/* Common Space */}
        {projects.length > 0 && (
          <section>
            <div className="flex items-center justify-between px-2 mb-1.5">
              <h2 className="text-xs font-semibold text-slate-500">
                Common Space
              </h2>
              <button
                type="button"
                onClick={onManageCommonSpace}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-50 transition-colors whitespace-nowrap shrink-0"
                title="Choose projects for Common Space"
              >
                <SlidersHorizontal className="h-3 w-3" />
                Select
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                onSelectAllProjects();
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left transition-colors ${
                isAllProjects
                  ? 'bg-blue-50 text-blue-800 border border-blue-200'
                  : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900 border border-transparent'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Layers
                  className={`h-4 w-4 shrink-0 ${
                    isAllProjects ? 'text-blue-700' : 'text-slate-500'
                  }`}
                />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">
                    Common Space
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {commonSpaceCount === 0
                      ? 'No projects selected'
                      : `${commonSpaceCount} of ${projects.length} ${
                          projects.length === 1 ? 'project' : 'projects'
                        }`}
                  </div>
                </div>
              </div>
            </button>
          </section>
        )}

        {/* Projects */}
        <section>
          <div className="flex items-center justify-between px-2 mb-2">
            <h2 className="text-xs font-semibold text-slate-500">Projects</h2>
            <button
              type="button"
              onClick={onOpenNewProject}
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              New
            </button>
          </div>

          <ul className="space-y-1">
            {projects.map((proj) => {
              const isActive = !isAllProjects && proj.id === activeProject?.id;
              const canDelete =
                proj.ownerId === currentUid && projects.length > 1;
              const projColor = getFallbackColor(
                proj.color,
                proj.id,
                PROJECT_COLOR_PALETTE
              );

              return (
                <li
                  key={proj.id}
                  className={`group flex items-center justify-between gap-1 rounded-md px-2.5 py-2 transition-colors ${
                    isActive
                      ? 'bg-slate-100 text-slate-900'
                      : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProject(proj.id);
                      onCloseMobile();
                    }}
                    className="flex-1 min-w-0 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        style={{ backgroundColor: projColor }}
                        className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                        aria-hidden="true"
                      />
                      <span className="truncate text-sm font-medium">
                        {proj.name}
                      </span>
                      {commonSpaceProjectIds.includes(proj.id) && (
                        <span
                          title="Included in Common Space"
                          className="inline-flex shrink-0 text-blue-600"
                        >
                          <Layers className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 pl-[18px] text-xs text-slate-500 tabular-nums">
                      {proj.mode === 'solo' ? 'Solo' : 'Group'} ·{' '}
                      {proj.memberUids.length}{' '}
                      {proj.memberUids.length === 1 ? 'member' : 'members'}
                    </div>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0 opacity-70 lg:opacity-0 lg:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => onEditProject(proj)}
                      title="Edit project"
                      className="p-1 text-slate-500 hover:text-slate-900 rounded"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => onDeleteProject(proj.id)}
                        title="Delete project"
                        className="p-1 text-slate-500 hover:text-red-600 rounded"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {activeProject && (
          <>
            <div className="border-t border-slate-200" />

            {/* Team & Share Link */}
            <section>
              <div className="px-2 mb-2.5 flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-500">Team</h2>
                <button
                  type="button"
                  onClick={onOpenInvite}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Share Link
                </button>
              </div>

              <div className="mx-2 mb-3 grid grid-cols-2 gap-1 rounded-md bg-slate-100 p-1 relative">
                {(['solo', 'group'] as const).map((m) => {
                  const active = activeProject.mode === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onChangeMode(activeProject.id, m)}
                      className={`relative z-10 flex items-center justify-center gap-1.5 rounded px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap capitalize ${
                        active
                          ? 'text-slate-900'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="sidebar-mode-indicator"
                          transition={{
                            type: 'spring',
                            stiffness: 460,
                            damping: 36,
                          }}
                          className="absolute inset-0 -z-10 rounded bg-white shadow-xs"
                        />
                      )}
                      {m === 'solo' ? (
                        <User className="h-3.5 w-3.5" />
                      ) : (
                        <Users className="h-3.5 w-3.5" />
                      )}
                      {m}
                    </button>
                  );
                })}
              </div>

              <ul className="space-y-1 px-1">
                {members.map((member) => {
                  const memberIsCreator = member.uid === activeProject.ownerId;
                  return (
                    <li
                      key={member.uid}
                      className="group flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          style={{ backgroundColor: member.color }}
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                        >
                          {getMemberInitials(member.name)}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-slate-900">
                            {member.name}
                          </div>
                          <div className="truncate text-[11px] text-slate-500">
                            {memberIsCreator ? 'Creator · ' : ''}
                            {member.email}
                          </div>
                        </div>
                      </div>
                      {isCreator && member.uid !== currentUid && (
                        <button
                          type="button"
                          onClick={() => onRemoveMember(member.uid)}
                          title={`Remove ${member.name}`}
                          className="opacity-70 lg:opacity-0 lg:group-hover:opacity-100 p-1 text-slate-400 hover:text-red-600 rounded transition-opacity"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          </>
        )}
      </div>

      {/* Signed-in User Account Footer */}
      <div className="border-t border-slate-200 p-3 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenProfile}
          className="flex items-center gap-2.5 min-w-0 flex-1 rounded-md p-1.5 text-left hover:bg-slate-50 transition-colors"
          title="Edit your display name"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[11px] font-semibold text-white">
            {getMemberInitials(userProfile.displayName)}
          </span>
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-slate-900">
              {userProfile.displayName}
            </div>
            <div className="truncate text-[11px] text-slate-500">
              {userProfile.email}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onSignOut}
          title="Sign out"
          className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors shrink-0"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block h-full shrink-0">{sidebarContent}</aside>

      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 bg-slate-900/40"
              onClick={onCloseMobile}
              aria-hidden="true"
            />
            <motion.aside
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ type: 'spring', stiffness: 380, damping: 36 }}
              className="relative z-10 h-full"
            >
              {sidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
