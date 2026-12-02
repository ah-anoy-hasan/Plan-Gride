import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Copy, Link2, Mail, RefreshCw, X } from 'lucide-react';
import { Project } from '../types/project';
import {
  buildInviteUrl,
  ensureProjectInviteLink,
  resetProjectInviteLink,
} from '../services/firestoreService';

interface InviteModalProps {
  project: Project;
  currentUser: { uid: string; displayName: string };
  onClose: () => void;
  onCopied?: () => void;
}

export function InviteModal({
  project,
  currentUser,
  onClose,
  onCopied,
}: InviteModalProps) {
  const [inviteId, setInviteId] = useState<string>(project.inviteLinkId || '');
  const [loading, setLoading] = useState(!project.inviteLinkId);
  const [resetting, setResetting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const isCreator = project.ownerId === currentUser.uid;

  useEffect(() => {
    let cancelled = false;
    if (project.inviteLinkId) {
      setInviteId(project.inviteLinkId);
      setLoading(false);
      return;
    }

    setLoading(true);
    ensureProjectInviteLink(project, currentUser)
      .then((id) => {
        if (!cancelled) {
          setInviteId(id);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Could not prepare invite link.'
          );
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [project.id, project.inviteLinkId]);

  const shareUrl = inviteId ? buildInviteUrl(inviteId, project.name) : '';

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      onCopied?.();
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback: select input text
    }
  };

  const handleResetLink = async () => {
    if (!isCreator) return;
    setResetting(true);
    setError('');
    try {
      const nextId = await resetProjectInviteLink(project, currentUser);
      setInviteId(nextId);
      setCopied(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not reset invite link.'
      );
    } finally {
      setResetting(false);
    }
  };

  const shareText = encodeURIComponent(
    `Join "${project.name}" on PlanGrid to view tasks and collaborate:`
  );
  const encodedUrl = encodeURIComponent(shareUrl);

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
        aria-labelledby="invite-modal-title"
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 6 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-lg overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-blue-700" />
            <h2
              id="invite-modal-title"
              className="font-display text-base font-semibold text-slate-900"
            >
              Share Project Link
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

        <div className="p-5 space-y-4">
          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <p className="text-xs text-slate-600 leading-relaxed">
            Share this link anywhere. Anyone who opens it can create an account
            with their email and name to join{' '}
            <strong className="font-medium text-slate-900">
              {project.name}
            </strong>
            .
          </p>

          {loading ? (
            <div className="h-10 rounded-md bg-slate-100 animate-pulse" />
          ) : (
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.target.select()}
                className="flex-1 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Link
                  </>
                )}
              </button>
            </div>
          )}

          {!loading && shareUrl && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href={`https://wa.me/?text=${shareText}%20${encodedUrl}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                WhatsApp
              </a>
              <a
                href={`https://t.me/share/url?url=${encodedUrl}&text=${shareText}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Telegram
              </a>
              <a
                href={`mailto:?subject=${encodeURIComponent(
                  `Join "${project.name}" on PlanGrid`
                )}&body=${shareText}%0A%0A${encodedUrl}`}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <Mail className="h-3.5 w-3.5" />
                Email
              </a>
            </div>
          )}

          <div className="rounded-md bg-slate-50 border border-slate-200 px-3 py-2.5 text-xs text-slate-600 leading-relaxed">
            Members can create, edit, and complete tasks. Only the project
            creator can remove members or delete the project.
          </div>

          {isCreator && (
            <div className="flex items-center justify-between pt-2 border-t border-slate-200">
              <button
                type="button"
                disabled={resetting || loading}
                onClick={handleResetLink}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${resetting ? 'animate-spin' : ''}`}
                />
                {resetting ? 'Resetting...' : 'Reset Link'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-slate-300 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Done
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
