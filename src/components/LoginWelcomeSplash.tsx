import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Activity, HeartPulse, PackageCheck, ShieldCheck } from 'lucide-react';
import { EPSSLogo } from './EPSSLogo';

export type SplashMode = 'login' | 'refresh';

interface LoginWelcomeSplashProps {
  visible: boolean;
  mode?: SplashMode;
  userName?: string;
  roleLabel?: string;
  isLoadingData?: boolean;
  onDismiss: () => void;
  minDisplayMs?: number;
}

const ECG_PATH =
  'M0,40 L72,40 L88,40 L98,28 L108,52 L118,12 L130,68 L142,24 L152,40 L176,40 L204,40 L216,32 L228,48 L240,40 L312,40 L328,40 L338,26 L348,54 L360,10 L372,70 L384,26 L394,40 L480,40';

export const LoginWelcomeSplash: React.FC<LoginWelcomeSplashProps> = ({
  visible,
  mode = 'login',
  userName,
  roleLabel,
  isLoadingData = false,
  onDismiss,
  minDisplayMs
}) => {
  const effectiveMinMs = minDisplayMs ?? (mode === 'login' ? 1600 : 750);
  const [minTimeElapsed, setMinTimeElapsed] = useState(false);

  useEffect(() => {
    if (!visible) {
      setMinTimeElapsed(false);
      return;
    }
    setMinTimeElapsed(false);
    const minTimer = window.setTimeout(() => setMinTimeElapsed(true), effectiveMinMs);
    return () => window.clearTimeout(minTimer);
  }, [visible, effectiveMinMs, mode]);

  useEffect(() => {
    if (visible && minTimeElapsed && !isLoadingData) {
      onDismiss();
    }
  }, [visible, minTimeElapsed, isLoadingData, onDismiss]);

  const isLoginMode = mode === 'login';
  const statusLabel = isLoadingData
    ? isLoginMode
      ? 'Synchronizing medical device records'
      : 'Refreshing medical device records'
    : 'Ready';

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="dialog"
          aria-live="polite"
          aria-label={
            isLoginMode
              ? 'Welcome to Medical Device Management System'
              : 'Medical Device Management System synchronizing'
          }
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          onClick={() => {
            if (!isLoadingData) onDismiss();
          }}
          className={`fixed inset-0 z-[100] flex flex-col items-center justify-center p-6 select-none overflow-hidden bg-[radial-gradient(circle_at_18%_18%,#0f5680_0%,#09203f_44%,#050b18_100%)] ${
            isLoadingData ? 'cursor-default' : 'cursor-pointer'
          }`}
        >
          {/* Static lightweight radial glow accents (no looping blur filter cost) */}
          <div className="pointer-events-none absolute -top-32 -left-28 w-[28rem] h-[28rem] rounded-full bg-[radial-gradient(circle,rgba(34,211,238,0.22)_0%,transparent_70%)]" />
          <div className="pointer-events-none absolute -bottom-32 -right-28 w-[28rem] h-[28rem] rounded-full bg-[radial-gradient(circle,rgba(16,185,129,0.20)_0%,transparent_70%)]" />
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.03)_1px,transparent_1px)] [background-size:44px_44px]" />

          {/* Center medical-device telemetry animation */}
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 max-w-2xl w-full text-center flex flex-col items-center"
          >
            {/* Orbiting Medical Device Emblem Hub (GPU-only transforms) */}
            <div className="relative flex items-center justify-center w-44 h-44 sm:w-48 sm:h-48 mb-6">
              {/* Outer subtle static ring */}
              <div className="absolute inset-0 rounded-full border border-cyan-400/20" />

              {/* Gently rotating dashed telemetry ring */}
              <motion.svg
                viewBox="0 0 200 200"
                className="absolute inset-0 w-full h-full will-change-transform"
                animate={{ rotate: 360 }}
                transition={{ duration: 18, repeat: Infinity, ease: 'linear' }}
              >
                <defs>
                  <linearGradient id="mdmsRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.95" />
                    <stop offset="55%" stopColor="#34d399" stopOpacity="0.85" />
                    <stop offset="100%" stopColor="#fcd34d" stopOpacity="0.65" />
                  </linearGradient>
                </defs>
                <circle
                  cx="100"
                  cy="100"
                  r="92"
                  fill="none"
                  stroke="url(#mdmsRingGrad)"
                  strokeWidth="2.5"
                  strokeDasharray="110 70 40 70"
                  strokeLinecap="round"
                />
                <circle
                  cx="100"
                  cy="100"
                  r="76"
                  fill="none"
                  stroke="rgba(56,189,248,0.28)"
                  strokeWidth="1.2"
                  strokeDasharray="6 10"
                />
              </motion.svg>

              {/* Orbiting medical device nodes */}
              <motion.div
                className="absolute inset-0 will-change-transform"
                animate={{ rotate: -360 }}
                transition={{ duration: 24, repeat: Infinity, ease: 'linear' }}
              >
                <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 p-1.5 rounded-full bg-slate-900/90 border border-cyan-400/50 text-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.35)]">
                  <HeartPulse className="w-3.5 h-3.5" />
                </div>
                <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 p-1.5 rounded-full bg-slate-900/90 border border-emerald-400/50 text-emerald-300 shadow-[0_0_16px_rgba(52,211,153,0.35)]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                </div>
                <div className="absolute top-1/2 -left-2.5 -translate-y-1/2 p-1.5 rounded-full bg-slate-900/90 border border-sky-400/50 text-sky-300 shadow-[0_0_16px_rgba(56,189,248,0.35)]">
                  <Activity className="w-3.5 h-3.5" />
                </div>
                <div className="absolute top-1/2 -right-2.5 -translate-y-1/2 p-1.5 rounded-full bg-slate-900/90 border border-amber-300/50 text-amber-200 shadow-[0_0_16px_rgba(252,211,77,0.30)]">
                  <PackageCheck className="w-3.5 h-3.5" />
                </div>
              </motion.div>

              {/* Soft pulse halo */}
              <motion.div
                className="absolute w-28 h-28 rounded-full border border-cyan-300/40 will-change-transform"
                animate={{ scale: [1, 1.24, 1], opacity: [0.45, 0, 0.45] }}
                transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
              />

              {/* Central EPSS Crest */}
              <div className="relative p-3 rounded-2xl bg-white/95 shadow-[0_18px_48px_rgba(6,182,212,0.28)] border border-cyan-200/70">
                <EPSSLogo size="md" variant="full" showBadge={false} />
              </div>
            </div>

            {/* Eyebrow */}
            {isLoginMode ? (
              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.08 }}
                className="text-xs sm:text-sm font-black uppercase tracking-[0.38em] text-cyan-300 mb-2.5"
              >
                Welcome to
              </motion.p>
            ) : (
              <p className="text-[11px] font-bold uppercase tracking-[0.34em] text-cyan-300/90 mb-2">
                Live Sync
              </p>
            )}

            {/* Smart-colored two-line headline */}
            <h1
              className={`font-black tracking-tight leading-[1.08] uppercase ${
                isLoginMode ? 'text-3xl sm:text-5xl' : 'text-2xl sm:text-3xl'
              }`}
            >
              <span className="block bg-gradient-to-r from-sky-200 via-cyan-300 to-teal-300 bg-clip-text text-transparent">
                Medical Device
              </span>
              <span className="block mt-1 bg-gradient-to-r from-emerald-300 via-teal-200 to-amber-200 bg-clip-text text-transparent">
                Management System
              </span>
            </h1>

            {/* Smooth GPU ECG / Vital-Sign Pulse Waveform */}
            <div className="relative w-64 sm:w-80 h-12 mt-5 overflow-hidden">
              <svg
                viewBox="0 0 480 80"
                className="w-full h-full"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="mdmsEcgGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.15" />
                    <stop offset="35%" stopColor="#22d3ee" stopOpacity="1" />
                    <stop offset="68%" stopColor="#34d399" stopOpacity="1" />
                    <stop offset="100%" stopColor="#fcd34d" stopOpacity="0.2" />
                  </linearGradient>
                </defs>
                {/* Faint baseline trace */}
                <path
                  d={ECG_PATH}
                  fill="none"
                  stroke="rgba(148,163,184,0.18)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Sweeping active pulse */}
                <motion.path
                  d={ECG_PATH}
                  fill="none"
                  stroke="url(#mdmsEcgGrad)"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0.22, pathOffset: 0, opacity: 0.95 }}
                  animate={{ pathOffset: [0, 1] }}
                  transition={{ duration: 2.2, repeat: Infinity, ease: 'linear' }}
                />
              </svg>
            </div>

            {/* Signed-in greeting (shown in login welcome mode) */}
            {isLoginMode && userName && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.16 }}
                className="mt-2 text-sm sm:text-base font-medium text-slate-200"
              >
                Hello, <span className="font-bold text-white">{userName}</span>
                {roleLabel ? (
                  <span className="text-cyan-300/90 font-semibold"> &middot; {roleLabel}</span>
                ) : null}
              </motion.div>
            )}

            {/* Smooth flowing indicator bar */}
            <div className="mt-6 w-56 sm:w-64 h-1 rounded-full bg-white/15 overflow-hidden relative">
              {isLoadingData ? (
                <motion.div
                  className="absolute inset-y-0 w-1/2 rounded-full bg-gradient-to-r from-sky-400 via-cyan-300 to-emerald-400 will-change-transform"
                  initial={{ x: '-100%' }}
                  animate={{ x: '220%' }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                />
              ) : (
                <motion.div
                  initial={{ width: '65%' }}
                  animate={{ width: '100%' }}
                  transition={{ duration: 0.35, ease: 'easeOut' }}
                  className="h-full bg-gradient-to-r from-sky-400 via-cyan-300 to-emerald-400"
                />
              )}
            </div>

            {/* Clean status text — never uses "wait" */}
            <p className="mt-3 flex items-center gap-2 text-[11px] font-semibold tracking-[0.16em] uppercase text-slate-300/90">
              <span
                className={`inline-block w-1.5 h-1.5 rounded-full ${
                  isLoadingData ? 'bg-cyan-300 animate-pulse' : 'bg-emerald-400'
                }`}
              />
              <span>{statusLabel}</span>
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
