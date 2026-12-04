import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import nodemailer from 'nodemailer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseClientConfig {
  apiKey: string;
  projectId: string;
}

interface RecipientInput {
  name: string;
  email: string;
}

interface NotifyRequestBody {
  eventType?: string;
  projectName: string;
  taskTitle: string;
  assignedDate: string;
  dueDate: string;
  completedDate?: string;
  assignedByName: string;
  workspaceUrl?: string;
  emailSubject?: string;
  notificationTitle?: string;
  notificationMessage?: string;
  recipients: RecipientInput[];
}

function loadFirebaseConfig(): FirebaseClientConfig {
  const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf-8');
  return JSON.parse(raw) as FirebaseClientConfig;
}

const firebaseConfig = loadFirebaseConfig();

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeLine(value: unknown, maxLen: number): string {
  return String(value ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

function formatReadableDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || 'Not set';
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

async function verifyFirebaseIdToken(
  idToken: string
): Promise<{ uid: string; email: string } | null> {
  if (!idToken || !firebaseConfig.apiKey) return null;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      users?: { localId?: string; email?: string; emailVerified?: boolean }[];
    };
    const user = data.users?.[0];
    if (!user?.localId || !user.emailVerified) return null;
    return { uid: user.localId, email: user.email || '' };
  } catch {
    return null;
  }
}

function buildEmailContent(
  recipientName: string,
  payload: {
    eventType: string;
    projectName: string;
    taskTitle: string;
    assignedDate: string;
    dueDate: string;
    completedDate: string;
    assignedByName: string;
    workspaceUrl: string;
    emailSubject: string;
    notificationTitle: string;
    notificationMessage: string;
  }
) {
  const startLabel = formatReadableDate(payload.assignedDate);
  const deadlineLabel = `${formatReadableDate(payload.dueDate)}, 11:59 PM`;

  const defaultSubject =
    payload.eventType === 'completed'
      ? `Completed: "${payload.taskTitle}" — PlanGrid`
      : payload.eventType === 'one_third'
      ? `Deadline Reminder: "${payload.taskTitle}" — PlanGrid`
      : payload.eventType === 'overdue_tomorrow'
      ? `Overdue Tomorrow: "${payload.taskTitle}" — PlanGrid`
      : payload.eventType === 'overdue'
      ? `Overdue: "${payload.taskTitle}" — PlanGrid`
      : `Assigned to "${payload.taskTitle}" — PlanGrid`;

  const defaultHeading =
    payload.eventType === 'completed'
      ? 'Task Completed'
      : payload.eventType === 'one_third'
      ? 'Deadline Reminder (1/3 Time Left)'
      : payload.eventType === 'overdue_tomorrow'
      ? 'Will Be Overdue Tomorrow'
      : payload.eventType === 'overdue'
      ? 'Task Overdue'
      : 'New Task Assignment';

  const defaultMessage =
    payload.eventType === 'completed'
      ? `The task "${payload.taskTitle}" in project "${payload.projectName}" has been marked as completed by ${payload.assignedByName}.`
      : payload.eventType === 'one_third'
      ? `The task "${payload.taskTitle}" in project "${payload.projectName}" has reached 1/3 time left before its deadline.`
      : payload.eventType === 'overdue_tomorrow'
      ? `The task "${payload.taskTitle}" in project "${payload.projectName}" is due tonight at 11:59 PM and will be overdue tomorrow.`
      : payload.eventType === 'overdue'
      ? `The task "${payload.taskTitle}" in project "${payload.projectName}" is now past its deadline.`
      : `You have been assigned to the task "${payload.taskTitle}" in project "${payload.projectName}" by ${payload.assignedByName}.`;

  const subject = payload.emailSubject || defaultSubject;
  const heading = payload.notificationTitle || defaultHeading;
  const message = payload.notificationMessage || defaultMessage;

  const accentColor =
    payload.eventType === 'completed'
      ? '#16A34A'
      : payload.eventType === 'overdue'
      ? '#DC2626'
      : payload.eventType === 'overdue_tomorrow'
      ? '#D97706'
      : '#1D4ED8';

  const text = [
    `Hi ${recipientName || 'there'},`,
    '',
    message,
    '',
    `Starting Date: ${startLabel} (${payload.assignedDate})`,
    `Deadline: ${deadlineLabel} (${payload.dueDate})`,
    ...(payload.completedDate
      ? [`Completion Date: ${formatReadableDate(payload.completedDate)} (${payload.completedDate})`]
      : []),
    ...(payload.workspaceUrl
      ? ['', `Open PlanGrid to view details: ${payload.workspaceUrl}`]
      : []),
    '',
    '— PlanGrid',
  ].join('\n');

  const safeName = escapeHtml(recipientName || 'there');
  const safeHeading = escapeHtml(heading);
  const safeMessage = escapeHtml(message);
  const safeProject = escapeHtml(payload.projectName);
  const safeTask = escapeHtml(payload.taskTitle);
  const safeStart = escapeHtml(`${startLabel} (${payload.assignedDate})`);
  const safeDeadline = escapeHtml(`${deadlineLabel} (${payload.dueDate})`);
  const safeCompleted = payload.completedDate
    ? escapeHtml(`${formatReadableDate(payload.completedDate)} (${payload.completedDate})`)
    : '';
  const safeUrl =
    payload.workspaceUrl && /^https?:\/\//i.test(payload.workspaceUrl)
      ? escapeHtml(payload.workspaceUrl)
      : '';

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;background:#F8FAFC;padding:24px;color:#0F172A;">
      <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:8px;padding:24px;">
        <div style="font-size:13px;font-weight:700;color:${accentColor};margin-bottom:12px;">PlanGrid</div>
        <h2 style="margin:0 0 12px;font-size:18px;font-weight:700;color:#0F172A;">${safeHeading}</h2>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#334155;">
          Hi ${safeName},<br/><br/>
          ${safeMessage}
        </p>
        <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:6px;padding:12px 14px;font-size:13px;margin-bottom:18px;">
          <div style="margin-bottom:6px;"><strong style="color:#475569;">Project:</strong> <span style="color:#0F172A;">${safeProject}</span></div>
          <div style="margin-bottom:6px;"><strong style="color:#475569;">Task:</strong> <span style="color:#0F172A;">${safeTask}</span></div>
          <div style="margin-bottom:6px;"><strong style="color:#475569;">Starting Date:</strong> <span style="color:#0F172A;">${safeStart}</span></div>
          <div style="${safeCompleted ? 'margin-bottom:6px;' : ''}"><strong style="color:#475569;">Deadline:</strong> <span style="color:#0F172A;">${safeDeadline}</span></div>
          ${safeCompleted ? `<div><strong style="color:#475569;">Completion Date:</strong> <span style="color:#15803D;">${safeCompleted}</span></div>` : ''}
        </div>
        ${
          safeUrl
            ? `<a href="${safeUrl}" style="display:inline-block;background:${accentColor};color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:600;padding:10px 16px;border-radius:6px;">Open Task in PlanGrid</a>`
            : ''
        }
      </div>
    </div>
  `.trim();

  return { subject, text, html };
}

function isEmailConfigured(): boolean {
  return Boolean(
    process.env.RESEND_API_KEY ||
      (process.env.SMTP_USER && process.env.SMTP_PASS)
  );
}

async function sendViaResend(
  to: string,
  subject: string,
  text: string,
  html: string
): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error('RESEND_API_KEY is missing.');
  const from = process.env.EMAIL_FROM || 'PlanGrid <onboarding@resend.dev>';

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to: [to], subject, text, html }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`Resend API error (${res.status}): ${errBody}`);
  }
}

async function sendViaSmtp(
  to: string,
  subject: string,
  text: string,
  html: string
): Promise<void> {
  const user = process.env.SMTP_USER;
  const rawPass = process.env.SMTP_PASS;
  if (!user || !rawPass) {
    throw new Error('SMTP_USER and SMTP_PASS are required.');
  }
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const pass = host.includes('gmail') ? rawPass.replace(/\s+/g, '') : rawPass;
  const port = Number(process.env.SMTP_PORT || 465);
  const from = process.env.EMAIL_FROM || `"PlanGrid" <${user}>`;

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  await transporter.sendMail({ from, to, subject, text, html });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization'
    );
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, emailConfigured: isEmailConfigured() });
  });

  app.post('/api/notify-assignment', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const caller = await verifyFirebaseIdToken(token);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const body = (req.body || {}) as Partial<NotifyRequestBody>;
    const eventType = sanitizeLine(body.eventType || 'assigned', 40);
    const taskTitle = sanitizeLine(body.taskTitle, 180);
    const projectName = sanitizeLine(body.projectName, 120);
    const assignedDate = sanitizeLine(body.assignedDate, 10);
    const dueDate = sanitizeLine(body.dueDate, 10);
    const completedDate = sanitizeLine(body.completedDate || '', 10);
    const assignedByName = sanitizeLine(
      body.assignedByName || caller.email,
      80
    );
    const workspaceUrl = sanitizeLine(body.workspaceUrl || '', 500);
    const emailSubject = sanitizeLine(body.emailSubject || '', 240);
    const notificationTitle = sanitizeLine(body.notificationTitle || '', 120);
    const notificationMessage = sanitizeLine(
      body.notificationMessage || '',
      600
    );

    if (!taskTitle || !projectName || !assignedDate || !dueDate) {
      res.status(400).json({ error: 'Missing required task details.' });
      return;
    }

    const rawRecipients = Array.isArray(body.recipients) ? body.recipients : [];
    const recipients = rawRecipients
      .slice(0, 50)
      .map((r) => ({
        name: sanitizeLine(r?.name, 80),
        email: sanitizeLine(r?.email, 254),
      }))
      .filter((r) => isValidEmail(r.email));

    if (recipients.length === 0) {
      res.json({ sent: false, configured: isEmailConfigured(), sentCount: 0 });
      return;
    }

    if (!isEmailConfigured()) {
      res.json({
        sent: false,
        configured: false,
        sentCount: 0,
        message:
          'Server email credentials are not configured yet (add SMTP_USER & SMTP_PASS or RESEND_API_KEY in Secrets).',
      });
      return;
    }

    let sentCount = 0;
    const errors: string[] = [];

    for (const recipient of recipients) {
      const { subject, text, html } = buildEmailContent(recipient.name, {
        eventType,
        projectName,
        taskTitle,
        assignedDate,
        dueDate,
        completedDate,
        assignedByName,
        workspaceUrl,
        emailSubject,
        notificationTitle,
        notificationMessage,
      });

      try {
        if (process.env.RESEND_API_KEY) {
          await sendViaResend(recipient.email, subject, text, html);
        } else {
          await sendViaSmtp(recipient.email, subject, text, html);
        }
        sentCount += 1;
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err));
      }
    }

    if (sentCount === 0 && errors.length > 0) {
      res.status(502).json({
        sent: false,
        configured: true,
        sentCount: 0,
        error: errors[0],
      });
      return;
    }

    res.json({
      sent: sentCount > 0,
      configured: true,
      sentCount,
      ...(errors.length > 0 ? { error: errors[0] } : {}),
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`PlanGrid server listening on port ${port}`);
  });
}

startServer();
