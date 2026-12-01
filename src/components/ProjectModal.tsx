import { useState, FormEvent } from 'react';
import { X, User, Users } from 'lucide-react';
import { Project, ProjectMode } from '../types/project';

interface ProjectModalProps {
  project: Project | null;
  onClose: () => void;
  onSave: (
    data: {
      name: string;
      description?: string;
      mode: ProjectMode;
    },
    existingId?: string
  ) => Promise<void>;
}

export function ProjectModal({
  project,
  onClose,
  onSave,
}: ProjectModalProps) {
  const [name, setName] = useState(project?.name ?? '');
  const [description, setDescription] = useState(project?.description ?? '');
  const [mode, setMode] = useState<ProjectMode>(project?.mode ?? 'group');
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-modal-title"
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
      </div>
    </div>
  );
}
