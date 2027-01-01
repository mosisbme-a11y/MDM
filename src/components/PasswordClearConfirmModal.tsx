import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Eye, EyeOff, Loader2, Lock, ShieldAlert, Trash2, User, X } from 'lucide-react';
import { AuthUser } from '../types';
import { verifyCurrentUserPassword } from '../utils/authService';
import { ClearDataConfirmRequest } from '../utils/clearDataGuard';

interface PasswordClearConfirmModalProps {
  isOpen: boolean;
  request: ClearDataConfirmRequest | null;
  currentUser: AuthUser | null;
  onClose: () => void;
}

export const PasswordClearConfirmModal: React.FC<PasswordClearConfirmModalProps> = ({
  isOpen,
  request,
  currentUser,
  onClose
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setPassword('');
      setShowPassword(false);
      setIsVerifying(false);
      setErrorMessage(null);
      const timer = setTimeout(() => {
        passwordInputRef.current?.focus();
      }, 60);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [isOpen, request]);

  if (!isOpen || !request) return null;

  const userEmail = currentUser?.email?.trim() || '';
  const userName = currentUser?.name?.trim() || currentUser?.username?.trim() || userEmail;

  const handleClose = () => {
    if (isVerifying) return;
    setPassword('');
    setErrorMessage(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isVerifying) return;

    if (!userEmail) {
      setErrorMessage('Active user email is missing. Please sign in again.');
      return;
    }

    if (!password) {
      setErrorMessage('Please enter your user password to authorize clearing data.');
      passwordInputRef.current?.focus();
      return;
    }

    setIsVerifying(true);
    setErrorMessage(null);

    try {
      const verification = await verifyCurrentUserPassword(userEmail, password);
      if (!verification.success) {
        setErrorMessage(verification.error || 'Incorrect password. Please try again.');
        setIsVerifying(false);
        passwordInputRef.current?.focus();
        passwordInputRef.current?.select();
        return;
      }

      await request.onConfirm();
      setPassword('');
      setIsVerifying(false);
      onClose();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to clear data. Please try again.');
      setIsVerifying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="password-clear-modal-title"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-rose-50 border-b border-rose-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 id="password-clear-modal-title" className="text-sm font-black text-slate-900">
                {request.title}
              </h3>
              <p className="text-[11px] font-semibold text-rose-700 mt-0.5">
                User Password Authorization Required
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isVerifying}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-rose-100/70 transition disabled:opacity-50 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-700 leading-relaxed space-y-1">
              <p>{request.description}</p>
              {typeof request.recordCount === 'number' && request.recordCount > 0 && (
                <p className="font-bold text-rose-700">
                  Records affected: {request.recordCount.toLocaleString()}
                </p>
              )}
            </div>
          </div>

          {/* Signed-in account context */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
              <User className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Verify Password For Signed-In User
              </div>
              <div className="text-xs font-bold text-slate-900 truncate">{userName || 'Current User'}</div>
              {userEmail && userEmail !== userName && (
                <div className="text-[11px] font-mono text-slate-500 truncate">{userEmail}</div>
              )}
            </div>
          </div>

          {/* Password input */}
          <div className="space-y-1.5">
            <label htmlFor="clear-data-user-password" className="block text-xs font-bold text-slate-700">
              Enter User Account Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={passwordInputRef}
                id="clear-data-user-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                autoComplete="current-password"
                disabled={isVerifying}
                placeholder="Enter your login password..."
                className="w-full pl-9 pr-10 py-2.5 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-500 text-slate-900 disabled:bg-slate-100"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                disabled={isVerifying}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Use the password for your signed-in account (<strong className="text-slate-700">{userEmail}</strong>). Admins can also assign or reset user passwords anytime in <strong>Settings → Users</strong>.
            </p>
          </div>

          {errorMessage && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleClose}
              disabled={isVerifying}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition disabled:opacity-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isVerifying || !password}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-rose-300 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-sm cursor-pointer disabled:cursor-not-allowed"
            >
              {isVerifying ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <>
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{request.confirmLabel || 'Verify & Clear Data'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
