import { useState } from 'react';
import { motion } from 'motion/react';
import { Check, Mail, Send, X } from 'lucide-react';
import { TeamMember } from '../types/project';
import {
  authorizeGmailSend,
  buildAssignmentEmailText,
  getGmailAccessToken,
  sendTaskAssignmentEmail,
} from '../services/gmailService';
import { getMemberInitials } from '../utils/dateUtils';

export interface PendingAssignmentEmail {
  projectName: string;
  taskTitle: string;
  assignedDate: string;
  dueDate: string;
  assignedByName: string;
  recipients: TeamMember[];
}

interface EmailNotifyModalProps {
  pending: PendingAssignmentEmail;
  onClose: () => void;
  onSent: (count: number) => void;
}

export function EmailNotifyModal({
  pending,
  onClose,
  onSent,
}: EmailNotifyModalProps) {
  const [selectedUids, setSelectedUids] = useState<string[]>(() =>
    pending.recipients.map((r) => r.uid)
  );
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const hasToken = Boolean(getGmailAccessToken());
  const selectedRecipients = pending.recipients.filter((r) =>
    selectedUids.includes(r.uid)
  );

  const previewTarget = selectedRecipients[0] ?? pending.recipients[0];
  const preview = previewTarget
    ? buildAssignmentEmailText({
        toEmail: previewTarget.email,
        toName: previewTarget.name,
        taskTitle: pending.taskTitle,
        projectName: pending.projectName,
        assignedDate: pending.assignedDate,
        dueDate: pending.dueDate,
        assignedByName: pending.assignedByName,
      })
    : null;

  const toggleRecipient = (uid: string) => {
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleConfirmSend = async () => {
    if (selectedRecipients.length === 0) return;
    setSending(true);
    setError('');
    try {
      let token = getGmailAccessToken();
      if (!token) {
        token = await authorizeGmailSend();
      }

      for (const member of selectedRecipients) {
        await sendTaskAssignmentEmail(token, {
          toEmail: member.email,
          toName: member.name,
          taskTitle: pending.taskTitle,
          projectName: pending.projectName,
          assignedDate: pending.assignedDate,
          dueDate: pending.dueDate,
          assignedByName: pending.assignedByName,
        });
      }

      onSent(selectedRecipients.length);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not send email notification.'
      );
    } finally {
      setSending(false);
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
        aria-labelledby="email-notify-title"
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 6 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-lg overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-blue-700" />
            <h2
              id="email-notify-title"
              className="font-display text-base font-semibold text-slate-900"
            >
              Send Email Notification
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-900 rounded transition-colors"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Send an email via your Gmail account to notify{' '}
            <strong className="font-semibold text-slate-900">
              {selectedRecipients.length}{' '}
              {selectedRecipients.length === 1 ? 'assignee' : 'assignees'}
            </strong>{' '}
            that they were assigned to{' '}
            <strong className="font-semibold text-slate-900">
              &ldquo;{pending.taskTitle}&rdquo;
            </strong>
            .
          </p>

          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-700">
              Recipients
            </div>
            <div className="max-h-36 overflow-y-auto space-y-1.5 rounded-md border border-slate-200 bg-slate-50/50 p-2">
              {pending.recipients.map((member) => {
                const checked = selectedUids.includes(member.uid);
                return (
                  <button
                    key={member.uid}
                    type="button"
                    onClick={() => toggleRecipient(member.uid)}
                    className={`w-full flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors ${
                      checked
                        ? 'border-blue-600 bg-blue-50/70 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        style={{ backgroundColor: member.color }}
                        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                      >
                        {getMemberInitials(member.name)}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate font-medium">{member.name}</div>
                        <div className="truncate text-[11px] text-slate-500">
                          {member.email}
                        </div>
                      </div>
                    </div>
                    {checked && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-blue-700" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {preview && (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-500">
                Email Preview
              </div>
              <div className="text-xs font-semibold text-slate-900">
                {preview.subject}
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs text-slate-600 leading-relaxed">
                {preview.body}
              </pre>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              disabled={sending}
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Skip
            </button>
            <button
              type="button"
              disabled={sending || selectedRecipients.length === 0}
              onClick={handleConfirmSend}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
            >
              <Send className="h-3.5 w-3.5" />
              {sending
                ? 'Sending...'
                : hasToken
                ? 'Send Email'
                : 'Continue with Gmail & Send'}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
