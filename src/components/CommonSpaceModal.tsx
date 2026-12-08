import { useState, FormEvent } from 'react';
import { motion } from 'motion/react';
import { X, Check, Layers } from 'lucide-react';
import { Project, ProjectTask } from '../types/project';
import { getFallbackColor, PROJECT_COLOR_PALETTE } from '../data/seedData';

interface CommonSpacePickerProps {
  projects: Project[];
  selectedIds: string[];
  tasksByProject: Record<string, ProjectTask[]>;
  onSave: (projectIds: string[]) => Promise<void>;
  onCancel?: () => void;
  submitLabel?: string;
}

export function CommonSpaceProjectPicker({
  projects,
  selectedIds,
  tasksByProject,
  onSave,
  onCancel,
  submitLabel = 'Save Selection',
}: CommonSpacePickerProps) {
  const [draftIds, setDraftIds] = useState<string[]>(() =>
    selectedIds.filter((id) => projects.some((p) => p.id === id))
  );
  const [saving, setSaving] = useState(false);

  const toggleProject = (id: string) => {
    setDraftIds((prev) =>
      prev.includes(id) ? prev.filter((pId) => pId !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(draftIds);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>
          {draftIds.length} of {projects.length} selected for Common Space
        </span>
        <div className="flex items-center gap-3">
          {projects.length > 0 && draftIds.length < projects.length && (
            <button
              type="button"
              onClick={() => setDraftIds(projects.map((p) => p.id))}
              className="font-medium text-blue-700 hover:underline"
            >
              Select all
            </button>
          )}
          {draftIds.length > 0 && (
            <button
              type="button"
              onClick={() => setDraftIds([])}
              className="font-medium text-slate-600 hover:text-slate-900 hover:underline"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      <div className="space-y-1.5 max-h-72 overflow-y-auto pr-0.5">
        {projects.map((proj) => {
          const checked = draftIds.includes(proj.id);
          const projColor = getFallbackColor(
            proj.color,
            proj.id,
            PROJECT_COLOR_PALETTE
          );
          const taskCount = (tasksByProject[proj.id] ?? []).length;

          return (
            <button
              key={proj.id}
              type="button"
              onClick={() => toggleProject(proj.id)}
              className={`w-full flex items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                checked
                  ? 'border-blue-600 bg-blue-50/70'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                    checked
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {checked && <Check className="h-3 w-3" />}
                </span>
                <span
                  style={{ backgroundColor: projColor }}
                  className="h-3 w-3 shrink-0 rounded-[3px]"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-slate-900">
                    {proj.name}
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    {proj.mode === 'solo' ? 'Solo' : 'Group'} · {taskCount}{' '}
                    {taskCount === 1 ? 'task' : 'tasks'}
                  </div>
                </div>
              </div>

              <span
                className={`text-[11px] font-medium shrink-0 ${
                  checked ? 'text-blue-700' : 'text-slate-400'
                }`}
              >
                {checked ? 'In Common Space' : 'Separated'}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={saving}
          className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
        >
          {saving ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  );
}

interface CommonSpaceModalProps {
  projects: Project[];
  selectedIds: string[];
  tasksByProject: Record<string, ProjectTask[]>;
  onClose: () => void;
  onSave: (projectIds: string[]) => Promise<void>;
}

export function CommonSpaceModal({
  projects,
  selectedIds,
  tasksByProject,
  onClose,
  onSave,
}: CommonSpaceModalProps) {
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
        aria-labelledby="common-space-modal-title"
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 6 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-lg overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-blue-700" />
            <h2
              id="common-space-modal-title"
              className="font-display text-base font-semibold text-slate-900"
            >
              Common Space Projects
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-900 rounded"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <p className="text-xs text-slate-600">
            Choose which projects appear together in Common Space. Unselected
            projects stay completely separated.
          </p>
          <CommonSpaceProjectPicker
            projects={projects}
            selectedIds={selectedIds}
            tasksByProject={tasksByProject}
            onCancel={onClose}
            onSave={async (ids) => {
              await onSave(ids);
              onClose();
            }}
          />
        </div>
      </motion.div>
    </motion.div>
  );
}
