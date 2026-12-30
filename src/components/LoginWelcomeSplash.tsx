import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { EPSSLogo } from './EPSSLogo';

interface LoginWelcomeSplashProps {
  visible: boolean;
  userName?: string;
  roleLabel?: string;
  isLoadingData?: boolean;
  onDismiss: () => void;
  durationMs?: number;
  maxWaitMs?: number;
}

export const LoginWelcomeSplash: React.FC<LoginWelcomeSplashProps> = ({
  visible,
  userName,
  roleLabel,
  isLoadingData = false,
  onDismiss,
  durationMs = 5000,
  maxWaitMs = 12000
}) => {
  const [minTimeElapsed, setMinTimeElapsed] = React.useState(false);

  useEffect(() => {
    if (!visible) {
      setMinTimeElapsed(false);
      return;
    }
    const minTimer = window.setTimeout(() => setMinTimeElapsed(true), durationMs);
    const maxTimer = window.setTimeout(onDismiss, maxWaitMs);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        onDismiss();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
      window.removeEventListener('keydown', handleKey);
    };
  }, [visible, onDismiss, durationMs, maxWaitMs]);

  useEffect(() => {
    if (visible && minTimeElapsed && !isLoadingData) {
      onDismiss();
    }
  }, [visible, minTimeElapsed, isLoadingData, onDismiss]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="dialog"
          aria-label="Welcome to Medical Device Management System"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          onClick={onDismiss}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center p-6 cursor-pointer select-none bg-[radial-gradient(circle_at_20%_20%,#0e4f78_0%,#09203f_42%,#050b18_100%)] overflow-hidden"
        >
          {/* Subtle ambient color glow layers */}
          <div className="pointer-events-none absolute -top-28 -left-24 w-96 h-96 rounded-full bg-cyan-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-28 -right-24 w-96 h-96 rounded-full bg-emerald-500/20 blur-3xl" />
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.03)_1px,transparent_1px)] [background-size:44px_44px]" />

          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 max-w-2xl w-full text-center flex flex-col items-center"
          >
            {/* Logo frame */}
            <motion.div
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4, delay: 0.05 }}
              className="mb-6 p-3.5 rounded-2xl bg-white/95 shadow-[0_20px_60px_rgba(6,182,212,0.28)] border border-cyan-200/60"
            >
              <EPSSLogo size="lg" variant="full" showBadge={false} />
            </motion.div>

            {/* Eyebrow */}
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.14 }}
              className="text-xs sm:text-sm font-black uppercase tracking-[0.38em] text-cyan-300 mb-3"
            >
              Welcome to
            </motion.p>

            {/* Smart-colored two-line headline */}
            <motion.h1
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, delay: 0.22 }}
              className="text-3xl sm:text-5xl font-black tracking-tight leading-[1.08] uppercase"
            >
              <span className="block bg-gradient-to-r from-sky-200 via-cyan-300 to-teal-300 bg-clip-text text-transparent">
                Medical Device
              </span>
              <span className="block mt-1 bg-gradient-to-r from-emerald-300 via-teal-200 to-amber-200 bg-clip-text text-transparent">
                Management System
              </span>
            </motion.h1>

            {/* Subtle color accent divider */}
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.55, delay: 0.34, ease: 'easeOut' }}
              className="h-1 w-36 mt-6 mb-5 rounded-full bg-gradient-to-r from-sky-400 via-emerald-400 to-amber-300 origin-center"
            />

            {/* Signed-in greeting */}
            {userName && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.42 }}
                className="text-sm sm:text-base font-medium text-slate-200"
              >
                Hello, <span className="font-bold text-white">{userName}</span>
                {roleLabel ? (
                  <span className="text-cyan-300/90 font-semibold"> &middot; {roleLabel}</span>
                ) : null}
              </motion.div>
            )}

            {/* Progress bar */}
            <div className="mt-8 w-56 sm:w-64 h-1 rounded-full bg-white/15 overflow-hidden">
              <motion.div
                initial={{ width: '0%' }}
                animate={{ width: '100%' }}
                transition={{ duration: durationMs / 1000, ease: 'linear' }}
                className="h-full bg-gradient-to-r from-sky-400 via-cyan-300 to-emerald-400"
              />
            </div>

            <p className="mt-3 text-[11px] font-medium tracking-wider uppercase text-slate-400">
              {minTimeElapsed && isLoadingData
                ? 'Loading your latest data...'
                : 'Click anywhere to continue'}
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
