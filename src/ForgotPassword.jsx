import { useState } from 'react';
import { apiRequest } from './apiClient.js';

const genericRequestMessage = 'If an active account uses that WMSU email address, a reset code has been sent.';

export default function ForgotPassword({ onBackToLogin }) {
  const [step, setStep] = useState('request');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleRequestCode = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setIsLoading(true);
    try {
      const result = await apiRequest('/api/auth/password/forgot', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setMessage(result.message || genericRequestMessage);
      setStep('reset');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to request a reset code.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsLoading(true);
    try {
      const result = await apiRequest('/api/auth/password/reset', {
        method: 'POST',
        body: JSON.stringify({
          email,
          code,
          password,
          confirm_password: confirmPassword,
        }),
      });
      setMessage(result.message || 'Password reset successfully. You can now sign in.');
      setStep('complete');
      setCode('');
      setPassword('');
      setConfirmPassword('');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to reset your password.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8" aria-labelledby="forgot-password-title">
        <h1 id="forgot-password-title" className="text-2xl font-bold tracking-tight text-slate-900">
          {step === 'complete' ? 'Password updated' : 'Forgot password?'}
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          {step === 'request' && 'Enter the WMSU email address already linked to your account. We’ll email a one-time reset code.'}
          {step === 'reset' && 'Enter the code from your email and choose a new password.'}
          {step === 'complete' && 'Your password has been changed. Sign in with your new password.'}
        </p>

        {error && <p className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{error}</p>}
        {message && <p className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800" role="status">{message}</p>}

        {step === 'request' && (
          <form onSubmit={handleRequestCode} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="reset-email" className="text-xs font-semibold text-slate-700">WMSU email address</label>
              <input
                id="reset-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="student@wmsu.edu.ph"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm text-slate-900 focus:border-[#c50337] focus:outline-none focus:ring-2 focus:ring-[#c50337]/20"
              />
            </div>
            <button type="submit" disabled={isLoading} className="w-full rounded-xl bg-[#c50337] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#02060e] disabled:opacity-60">
              {isLoading ? 'Sending…' : 'Send reset code'}
            </button>
          </form>
        )}

        {step === 'reset' && (
          <form onSubmit={handleResetPassword} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="reset-code" className="text-xs font-semibold text-slate-700">6-digit reset code</label>
              <input
                id="reset-code"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm tracking-[0.3em] text-slate-900 focus:border-[#c50337] focus:outline-none focus:ring-2 focus:ring-[#c50337]/20"
              />
              <p className="text-xs text-slate-500">Code sent to {email}. It expires in 15 minutes.</p>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="reset-new-password" className="text-xs font-semibold text-slate-700">New password</label>
              <input
                id="reset-new-password"
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm text-slate-900 focus:border-[#c50337] focus:outline-none focus:ring-2 focus:ring-[#c50337]/20"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="reset-confirm-password" className="text-xs font-semibold text-slate-700">Confirm new password</label>
              <input
                id="reset-confirm-password"
                name="confirm-password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm text-slate-900 focus:border-[#c50337] focus:outline-none focus:ring-2 focus:ring-[#c50337]/20"
              />
            </div>
            <button type="submit" disabled={isLoading} className="w-full rounded-xl bg-[#c50337] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#02060e] disabled:opacity-60">
              {isLoading ? 'Updating…' : 'Reset password'}
            </button>
            <button type="button" onClick={() => { setError(''); setMessage(''); setStep('request'); }} className="w-full text-sm font-semibold text-[#c50337] hover:underline">
              Request a new code
            </button>
          </form>
        )}

        {step === 'complete' ? (
          <button type="button" onClick={onBackToLogin} className="mt-6 w-full rounded-xl bg-[#c50337] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#02060e]">
            Back to log in
          </button>
        ) : (
          <button type="button" onClick={onBackToLogin} className="mt-5 w-full text-sm font-semibold text-slate-600 hover:text-slate-900">
            Back to log in
          </button>
        )}
      </section>
    </main>
  );
}
