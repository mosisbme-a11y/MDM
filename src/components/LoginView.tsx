import React, { useState } from 'react';
import { Lock, User, Eye, EyeOff, ArrowRight, ArrowLeft, KeyRound, CheckCircle2 } from 'lucide-react';
import { AuthUser } from '../types';
import { EPSSLogo } from './EPSSLogo';
import { ThemeSelector, THEMES } from './ThemeSelector';
import { signInWithPassword, changePasswordWithCurrent } from '../utils/authService';
import { isSupabaseConfigured } from '../lib/supabase';
import { CentralSyncStatus } from '../utils/centralSyncService';
import { PWAInstallButton } from './PWAInstallPrompt';

interface LoginViewProps {
  onLogin: (user: AuthUser, remember: boolean) => void;
  currentTheme: string;
  onThemeChange: (themeId: string) => void;
  syncStatus?: CentralSyncStatus | null;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLogin, currentTheme, onThemeChange }) => {
  const [mode, setMode] = useState<'login' | 'change-password'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const activeTheme = THEMES.find(t => t.id === currentTheme);
  const isMediaTheme = activeTheme?.type === 'image' || activeTheme?.type === 'video';

  const switchMode = (nextMode: 'login' | 'change-password') => {
    setMode(nextMode);
    setErrorMessage('');
    setSuccessMessage('');
    setPassword('');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    setShowPassword(false);
    setShowNewPassword(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const email = username.trim();
    if (!email || !email.includes('@')) {
      setErrorMessage('Please enter the email address of your account.');
      return;
    }
    if (!password) {
      setErrorMessage('Please enter your password.');
      return;
    }

    setIsLoading(true);
    try {
      const result = await signInWithPassword(email, password, rememberMe);
      if (result.user) {
        onLogin(result.user, rememberMe);
      } else {
        setErrorMessage(result.error || 'Sign in failed.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unexpected error during sign in. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const email = username.trim();
    if (!email || !email.includes('@')) {
      setErrorMessage('Please enter your account email address.');
      return;
    }
    if (!currentPassword) {
      setErrorMessage('Please enter your current password.');
      return;
    }
    if (newPassword.length < 8) {
      setErrorMessage('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setErrorMessage('New password and confirmation do not match.');
      return;
    }
    if (newPassword === currentPassword) {
      setErrorMessage('New password must be different from your current password.');
      return;
    }

    setIsLoading(true);
    try {
      const result = await changePasswordWithCurrent(email, currentPassword, newPassword);
      if (result.success) {
        setMode('login');
        setPassword('');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
        setShowPassword(false);
        setShowNewPassword(false);
        setSuccessMessage('Password updated successfully. Please sign in with your new password.');
      } else {
        setErrorMessage(result.error || 'Could not update password.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unexpected error updating password. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className={`min-h-screen flex flex-col justify-center items-center py-8 px-4 relative overflow-hidden bg-cover bg-center bg-no-repeat font-sans ${isMediaTheme ? 'bg-transparent' : (activeTheme?.bgClass || 'bg-gradient-to-br from-sky-100 via-cyan-50 to-teal-100')}`}
    >
      {/* Install App & Theme selector floating top right */}
      <div className="absolute top-4 right-4 z-30 flex items-center gap-2">
        <PWAInstallButton variant="compact" />
        <ThemeSelector currentTheme={currentTheme} onThemeChange={onThemeChange} />
      </div>

      {/* Center Card Wrapper */}
      <div className="w-full max-w-md relative z-20">
        <div className="bg-white/85 backdrop-blur-xl border border-white/60 rounded-3xl shadow-2xl p-6 sm:p-8 space-y-5 text-center">

          {/* Logo & System Header */}
          <div className="flex flex-col items-center justify-center space-y-1.5">
            <EPSSLogo size="lg" variant="full" showBadge={false} className="mb-1" />
            <p className="text-[11px] font-black uppercase tracking-[0.28em] text-teal-700">
              {mode === 'login' ? 'Welcome to' : 'Account Security'}
            </p>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight leading-tight uppercase">
              <span className="bg-gradient-to-r from-[#0b4f8c] via-cyan-700 to-teal-600 bg-clip-text text-transparent">
                Medical Device
              </span>
              <span className="block bg-gradient-to-r from-emerald-700 via-teal-600 to-sky-700 bg-clip-text text-transparent">
                Management System
              </span>
            </h1>
          </div>

          {/* Inner Form Card */}
          <div className="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-5 text-left shadow-inner space-y-4">

            {!isSupabaseConfigured && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
                Notice: Demo mode active. Standard admin credentials work out of the box.
              </div>
            )}

            {successMessage && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-start gap-2">
                <CheckCircle2 size={15} className="text-emerald-600 shrink-0 mt-0.5" />
                <span>{successMessage}</span>
              </div>
            )}

            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                {errorMessage}
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleSubmit} className="space-y-3.5">
                {/* Email Input */}
                <div className="space-y-1">
                  <div className="relative rounded-xl border border-slate-300 bg-white/90 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-transparent transition overflow-hidden">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <User size={16} />
                    </div>
                    <input
                      type="email"
                      name="email"
                      autoComplete="off"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Enter your email address"
                      className="w-full pl-10 pr-3 py-2.5 text-sm font-medium text-slate-900 bg-transparent focus:outline-none placeholder-slate-400"
                    />
                  </div>
                </div>

                {/* Password Input */}
                <div className="space-y-1">
                  <div className="relative rounded-xl border border-slate-300 bg-white/90 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-transparent transition overflow-hidden">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Lock size={16} />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-10 pr-10 py-2.5 text-sm font-medium text-slate-900 bg-transparent focus:outline-none placeholder-slate-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  <div className="flex justify-between items-center text-[11px] text-slate-500 pt-0.5">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-blue-500 border-slate-300"
                      />
                      <span>Remember me</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => switchMode('change-password')}
                      className="font-semibold text-teal-700 hover:text-cyan-700 hover:underline cursor-pointer transition-colors"
                    >
                      Change password
                    </button>
                  </div>
                </div>

                {/* Sign In Pill Button */}
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-3 px-6 rounded-full bg-gradient-to-r from-blue-600 via-blue-500 to-cyan-500 hover:from-blue-700 hover:to-cyan-600 text-white font-bold text-sm shadow-lg shadow-blue-500/25 transition-all transform active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <span>{isLoading ? 'Signing In...' : 'Sign In'}</span>
                  <ArrowRight size={16} />
                </button>
              </form>
            ) : (
              <form onSubmit={handleChangePassword} className="space-y-3">
                <div className="flex items-center justify-between pb-1 border-b border-slate-200/80">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <KeyRound size={14} className="text-teal-600" />
                    <span>Change Password</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    <ArrowLeft size={12} />
                    <span>Back</span>
                  </button>
                </div>

                {/* Email */}
                <div className="relative rounded-xl border border-slate-300 bg-white/90 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-transparent transition overflow-hidden">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <User size={16} />
                  </div>
                  <input
                    type="email"
                    name="change-password-email"
                    autoComplete="off"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter your email address"
                    className="w-full pl-10 pr-3 py-2.5 text-sm font-medium text-slate-900 bg-transparent focus:outline-none placeholder-slate-400"
                  />
                </div>

                {/* Current Password */}
                <div className="relative rounded-xl border border-slate-300 bg-white/90 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-transparent transition overflow-hidden">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock size={16} />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="current-password"
                    autoComplete="current-password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Current password"
                    className="w-full pl-10 pr-10 py-2.5 text-sm font-medium text-slate-900 bg-transparent focus:outline-none placeholder-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide current password' : 'Show current password'}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>

                {/* New Password */}
                <div className="relative rounded-xl border border-slate-300 bg-white/90 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-transparent transition overflow-hidden">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <KeyRound size={16} />
                  </div>
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    name="new-password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password (min 8 characters)"
                    className="w-full pl-10 pr-10 py-2.5 text-sm font-medium text-slate-900 bg-transparent focus:outline-none placeholder-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>

                {/* Confirm New Password */}
                <div className="relative rounded-xl border border-slate-300 bg-white/90 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-transparent transition overflow-hidden">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock size={16} />
                  </div>
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    name="confirm-new-password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Confirm new password"
                    className="w-full pl-10 pr-3 py-2.5 text-sm font-medium text-slate-900 bg-transparent focus:outline-none placeholder-slate-400"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-3 px-6 rounded-full bg-gradient-to-r from-teal-600 via-cyan-600 to-blue-600 hover:from-teal-700 hover:to-blue-700 text-white font-bold text-sm shadow-lg shadow-cyan-500/25 transition-all transform active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <span>{isLoading ? 'Updating Password...' : 'Update Password'}</span>
                  <ArrowRight size={16} />
                </button>
              </form>
            )}
          </div>

        </div>
      </div>
    </div>
  );
};
