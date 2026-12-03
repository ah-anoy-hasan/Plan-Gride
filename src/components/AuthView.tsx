import { FormEvent, useState } from 'react';
import { motion } from 'motion/react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { FolderKanban, MailCheck, RefreshCw } from 'lucide-react';
import { auth } from '../firebase';
import { GMAIL_SCOPES, setGmailAccessToken } from '../services/gmailService';

interface AuthViewProps {
  unverifiedUser: User | null;
  inviteProjectName: string | null;
  onAuthComplete: (user: User, preferredName?: string) => Promise<void>;
}

export function AuthView({
  unverifiedUser,
  inviteProjectName,
  onAuthComplete,
}: AuthViewProps) {
  const [mode, setMode] = useState<'signup' | 'signin'>('signup');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [providerHelp, setProviderHelp] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);

  const handleEmailAuth = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setProviderHelp(false);

    const cleanEmail = email.trim();
    const cleanName = fullName.trim();

    if (mode === 'signup' && !cleanName) {
      setError('Enter your name so teammates can see who you are.');
      return;
    }
    if (!cleanEmail || !password) {
      setError('Enter both your email address and password.');
      return;
    }
    if (mode === 'signup' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(
          auth,
          cleanEmail,
          password
        );
        await updateProfile(cred.user, { displayName: cleanName });
        await sendEmailVerification(cred.user);
        setVerificationSent(true);
        if (cred.user.emailVerified) {
          await onAuthComplete(cred.user, cleanName);
        }
      } else {
        const cred = await signInWithEmailAndPassword(
          auth,
          cleanEmail,
          password
        );
        if (cred.user.emailVerified) {
          await onAuthComplete(cred.user);
        }
      }
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: string }).code)
          : '';
      if (code === 'auth/operation-not-allowed') {
        setProviderHelp(true);
        setError(
          'Email/Password sign-in is not enabled in Firebase Console yet.'
        );
      } else if (code === 'auth/email-already-in-use') {
        setError('An account already exists with this email. Try signing in.');
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setError('Invalid email address or password.');
      } else if (code === 'auth/invalid-email') {
        setError('Please enter a valid email address.');
      } else {
        setError(
          err instanceof Error ? err.message : 'Authentication failed.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setProviderHelp(false);
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      for (const scope of GMAIL_SCOPES) {
        provider.addScope(scope);
      }
      const cred = await signInWithPopup(auth, provider);
      const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
      if (oauthCred?.accessToken) {
        setGmailAccessToken(oauthCred.accessToken);
      }
      await onAuthComplete(cred.user);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: string }).code)
          : '';
      if (code !== 'auth/popup-closed-by-user') {
        setError(
          err instanceof Error ? err.message : 'Google sign-in failed.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVerification = async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    setError('');
    try {
      await auth.currentUser.reload();
      if (auth.currentUser.emailVerified) {
        await onAuthComplete(auth.currentUser);
      } else {
        setError('Email is not verified yet. Open the link sent to your inbox.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification check failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    setError('');
    try {
      await sendEmailVerification(auth.currentUser);
      setVerificationSent(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not resend verification email.'
      );
    } finally {
      setLoading(false);
    }
  };

  if (unverifiedUser) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-7 space-y-5 shadow-xs"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-700 text-white">
              <MailCheck className="h-4 w-4" />
            </div>
            <h1 className="font-display text-lg font-bold text-slate-900">
              Verify your email
            </h1>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed">
            A verification link was sent to{' '}
            <span className="font-medium text-slate-900">
              {unverifiedUser.email}
            </span>
            . Open the link in your inbox, then continue below.
          </p>

          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          {verificationSent && !error && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              Verification email sent.
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={loading}
              onClick={handleCheckVerification}
              className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
            >
              <RefreshCw className="h-4 w-4" />
              I&apos;ve Verified — Continue
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={handleResendVerification}
                className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Resend Email
              </button>
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Switch Account
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 10, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-7 space-y-5 shadow-xs"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-700 text-white">
              <FolderKanban className="h-4 w-4" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              PlanGrid
            </span>
          </div>

          <div className="inline-flex rounded-md bg-slate-100 p-0.5 text-xs relative">
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError('');
              }}
              className={`relative z-10 rounded px-2.5 py-1 font-medium transition-colors ${
                mode === 'signup'
                  ? 'text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {mode === 'signup' && (
                <motion.span
                  layoutId="auth-mode-indicator"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute inset-0 -z-10 rounded bg-white shadow-xs"
                />
              )}
              Create Account
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError('');
              }}
              className={`relative z-10 rounded px-2.5 py-1 font-medium transition-colors ${
                mode === 'signin'
                  ? 'text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {mode === 'signin' && (
                <motion.span
                  layoutId="auth-mode-indicator"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute inset-0 -z-10 rounded bg-white shadow-xs"
                />
              )}
              Sign In
            </button>
          </div>
        </div>

        {inviteProjectName && (
          <div className="rounded-md border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900">
            You were invited to join{' '}
            <strong className="font-semibold">{inviteProjectName}</strong>. Enter
            your email and name below to join the team.
          </div>
        )}

        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            {mode === 'signup' ? 'Create your account' : 'Sign in to workspace'}
          </h1>
        </div>

        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700 space-y-1.5">
            <p>{error}</p>
            {providerHelp && (
              <p className="text-red-800">
                Enable <strong>Email/Password</strong> in Firebase Console
                (Authentication → Sign-in method), or use Google below.
              </p>
            )}
          </div>
        )}

        <form onSubmit={handleEmailAuth} className="space-y-3.5">
          {mode === 'signup' && (
            <div>
              <label
                htmlFor="auth-name"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Your Name
              </label>
              <input
                id="auth-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Visible to project members"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'signup' ? 'Minimum 6 characters' : '••••••••'}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
          >
            {loading
              ? 'Please wait...'
              : mode === 'signup'
              ? 'Create Account'
              : 'Sign In'}
          </button>
        </form>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-slate-200" />
          <span className="mx-3 text-xs text-slate-400">or</span>
          <div className="flex-grow border-t border-slate-200" />
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleGoogleSignIn}
          className="w-full inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          Continue with Google
        </button>
      </motion.div>
    </div>
  );
}
