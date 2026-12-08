import { useState, FormEvent } from 'react';
import { motion } from 'motion/react';
import { X, User, Users, Check, Layers } from 'lucide-react';
import { Project, ProjectMode } from '../types/project';
import { PROJECT_COLOR_PALETTE, pickUniqueColor } from '../data/seedData';

interface ProjectModalProps {
  project: Project | null;
  existingProjects: Project[];
  inCommonSpace?: boolean;
  onClose: () => void;
  onSave: (
    data: {
      name: string;
      description?: string;
      mode: ProjectMode;
      color: string;
      inCommonSpace: boolean;
    },
    existingId?: string
  ) => Promise<void>;
}

export function ProjectModal({
  project,
  existingProjects,
  inCommonSpace = false,
  onClose,
  onSave,
}: ProjectModalProps) {
  const defaultColor =
    project?.color ||
    pickUniqueColor(
      existingProjects.map((p) => p.color),
      PROJECT_COLOR_PALETTE
    );

  const [name, setName] = useState(project?.name ?? '');
  const [description, setDescription] = useState(project?.description ?? '');
  const [mode, setMode] = useState<ProjectMode>(project?.mode ?? 'group');
  const [color, setColor] = useState<string>(defaultColor);
  const [includeInCommonSpace, setIncludeInCommonSpace] =
    useState<boolean>(inCommonSpace);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter a project name.');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          name: name.trim(),
          description: description.trim() || undefined,
          mode,
          color,
          inCommonSpace: includeInCommonSpace,
        },
        project?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save project.');
    } finally {
      setSaving(false);
    }
  };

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
        aria-labelledby="project-modal-title"
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 6 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-lg overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2
            id="project-modal-title"
            className="font-display text-base font-semibold text-slate-900"
          >
            {project ? 'Edit Project' : 'New Project'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-900 rounded"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="project-name"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Project Name
            </label>
            <input
              id="project-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
              placeholder="e.g., Q2 Product Launch"
              autoFocus
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Project Color
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {PROJECT_COLOR_PALETTE.map((c) => {
                const selected = color.toUpperCase() === c.toUpperCase();
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    style={{ backgroundColor: c }}
                    aria-label={`Select project color ${c}`}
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
            <label
              htmlFor="project-desc"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Notes (optional)
            </label>
            <input
              id="project-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short scope or goal"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Workspace Mode
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode('solo')}
                className={`flex items-center justify-center gap-2 rounded-md border py-2 px-3 text-xs font-medium transition-colors ${
                  mode === 'solo'
                    ? 'border-blue-700 bg-blue-50 text-blue-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                }`}
              >
                <User className="h-3.5 w-3.5" />
                Solo
              </button>
              <button
                type="button"
                onClick={() => setMode('group')}
                className={`flex items-center justify-center gap-2 rounded-md border py-2 px-3 text-xs font-medium transition-colors ${
                  mode === 'group'
                    ? 'border-blue-700 bg-blue-50 text-blue-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                Group
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIncludeInCommonSpace((prev) => !prev)}
            className={`w-full flex items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-left transition-colors cursor-pointer ${
              includeInCommonSpace
                ? 'border-blue-600 bg-blue-50/70'
                : 'border-slate-200 bg-slate-50/60 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Layers
                className={`h-4 w-4 shrink-0 ${
                  includeInCommonSpace ? 'text-blue-700' : 'text-slate-400'
                }`}
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900">
                  Include in Common Space
                </div>
                <div className="text-[11px] text-slate-500">
                  {includeInCommonSpace
                    ? 'Tasks will also appear in Common Space.'
                    : 'Separated — only visible inside this project.'}
                </div>
              </div>
            </div>
            <span
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                includeInCommonSpace
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : 'border-slate-300 bg-white'
              }`}
            >
              {includeInCommonSpace && <Check className="h-3 w-3" />}
            </span>
          </button>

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
              {saving ? 'Saving...' : project ? 'Save' : 'Create Project'}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
