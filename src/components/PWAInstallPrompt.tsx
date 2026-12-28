import React, { useState } from 'react';
import { Download, Share, PlusSquare, Smartphone, X, CheckCircle2, ExternalLink } from 'lucide-react';
import { usePWAInstall, useOnlineStatus } from '../hooks/usePWAInstall';

interface InstallGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  isIOS: boolean;
  isInAppBrowser: boolean;
}

const InstallGuideModal: React.FC<InstallGuideModalProps> = ({
  isOpen,
  onClose,
  isIOS,
  isInAppBrowser,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 p-5 shadow-2xl space-y-4 text-left">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="EPSS MDM App Icon"
              className="w-11 h-11 rounded-xl border border-slate-200 shadow-xs shrink-0"
            />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {isInAppBrowser
                  ? 'Open in Browser to Install'
                  : isIOS
                  ? 'Install on iPhone / iPad'
                  : 'Install EPSS MDM App'}
              </h3>
              <p className="text-[11px] text-slate-500">Medical Device Management System</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            aria-label="Close install instructions"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isInAppBrowser ? (
          <div className="space-y-2.5 text-xs text-slate-700 bg-slate-50 rounded-xl p-3.5 border border-slate-200">
            <p className="font-semibold text-slate-900 flex items-center gap-1.5">
              <ExternalLink className="w-4 h-4 text-cyan-700 shrink-0" />
              <span>You opened this link inside an in-app viewer.</span>
            </p>
            <p>
              Tap the <strong>More (⋯ / ⋮)</strong> menu in the corner and choose{' '}
              <strong>Open in Chrome</strong> or <strong>Open in Safari</strong>, then install the app to your home screen.
            </p>
          </div>
        ) : isIOS ? (
          <div className="space-y-2.5 text-xs text-slate-700 bg-slate-50 rounded-xl p-3.5 border border-slate-200">
            <div className="flex items-start gap-2.5">
              <Share className="w-4 h-4 text-[#0b6fb8] shrink-0 mt-0.5" />
              <span>
                Tap the <strong>Share</strong> button in the Safari toolbar.
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <PlusSquare className="w-4 h-4 text-[#0b6fb8] shrink-0 mt-0.5" />
              <span>
                Scroll down and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-2 text-xs text-slate-700 bg-slate-50 rounded-xl p-3.5 border border-slate-200">
            <p>
              Use your browser&apos;s <strong>Install app</strong> icon in the address bar (or open the browser menu and select{' '}
              <strong>Install Medical Device Management System</strong> / <strong>Add to Home Screen</strong>).
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-[#0b6fb8] hover:bg-[#095d9b] text-white text-xs font-bold transition cursor-pointer"
        >
          Got It
        </button>
      </div>
    </div>
  );
};

interface PWAInstallButtonProps {
  variant?: 'default' | 'compact' | 'sidebar' | 'settings';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'default' }) => {
  const { isInstallable, isInstalled, isIOS, isInAppBrowser, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // If already running as an installed PWA, hide the install control
  if (isInstalled) {
    return variant === 'settings' ? (
      <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
        <span>App Already Installed</span>
      </div>
    ) : null;
  }

  if (isInstallable) {
    if (variant === 'compact') {
      return (
        <button
          type="button"
          onClick={() => void install()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0b6fb8] hover:bg-[#095d9b] text-white text-[11px] font-bold shadow-xs transition cursor-pointer shrink-0"
          title="Install Medical Device Management System App"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Install App</span>
        </button>
      );
    }

    if (variant === 'sidebar') {
      return (
        <button
          type="button"
          onClick={() => void install()}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#0b6fb8] hover:bg-[#095d9b] text-white text-xs font-bold shadow-xs transition cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Install App</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center gap-2 rounded-xl bg-[#0b6fb8] hover:bg-[#095d9b] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition cursor-pointer"
      >
        <Download className="w-4 h-4" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS || isInAppBrowser || variant === 'settings') {
    const label = isIOS
      ? 'Install on iOS'
      : isInAppBrowser
      ? 'Install App'
      : 'How to Install App';

    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={
            variant === 'compact'
              ? 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/90 hover:bg-white border border-slate-300 text-slate-800 text-[11px] font-bold shadow-xs transition cursor-pointer shrink-0'
              : variant === 'sidebar'
              ? 'w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-200 text-xs font-bold transition cursor-pointer'
              : 'inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-800 shadow-xs transition cursor-pointer'
          }
        >
          <Smartphone className="w-3.5 h-3.5 text-[#0b6fb8]" />
          <span>{label}</span>
        </button>

        <InstallGuideModal
          isOpen={showGuide}
          onClose={() => setShowGuide(false)}
          isIOS={isIOS}
          isInAppBrowser={isInAppBrowser}
        />
      </>
    );
  }

  return null;
};

export const PWAInstallNotificationBanner: React.FC = () => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isAndroid,
    isInAppBrowser,
    isInIframe,
    isDismissed,
    dismissBanner,
    install,
  } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Never show when already installed as standalone app or dismissed in this session
  if (isInstalled || isDismissed) return null;

  // Show automatic notification when browser supports one-click install (Chrome/Edge/Android)
  // or on iOS/Android/mobile link visits (excluding embedded preview iframe when native prompt is unavailable)
  const shouldNotify =
    isInstallable ||
    (!isInIframe && (isIOS || isAndroid || isInAppBrowser));

  if (!shouldNotify) return null;

  return (
    <>
      <div
        role="dialog"
        aria-label="Install application notification"
        className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-md z-[60] bg-white/95 backdrop-blur-md border border-cyan-200 rounded-2xl shadow-2xl p-3.5 sm:p-4 flex items-center gap-3.5 animate-in fade-in slide-in-from-bottom-4 duration-300"
      >
        <img
          src="/pwa-192x192.png"
          alt="EPSS MDM"
          className="w-11 h-11 rounded-xl border border-slate-200 shadow-xs shrink-0"
        />

        <div className="min-w-0 flex-1">
          <div className="text-xs font-extrabold text-slate-900 truncate">
            Install EPSS Medical Device App
          </div>
          <p className="text-[11px] text-slate-600 leading-snug mt-0.5">
            {isInstallable
              ? 'Add this app to your device for instant launch and offline access.'
              : isInAppBrowser
              ? 'Open in Chrome or Safari to install this app on your home screen.'
              : 'Add this web app to your home screen for full-screen quick access.'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isInstallable ? (
            <button
              type="button"
              onClick={() => void install()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0b6fb8] hover:bg-[#095d9b] text-white text-xs font-bold shadow-sm transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowGuide(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0b6fb8] hover:bg-[#095d9b] text-white text-xs font-bold shadow-sm transition cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Install</span>
            </button>
          )}
          <button
            type="button"
            onClick={dismissBanner}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            title="Dismiss"
            aria-label="Dismiss install notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <InstallGuideModal
        isOpen={showGuide}
        onClose={() => setShowGuide(false)}
        isIOS={isIOS}
        isInAppBrowser={isInAppBrowser}
      />
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-white shadow-lg">
      <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
      <span>Offline Mode — Cached data active</span>
    </div>
  );
};
