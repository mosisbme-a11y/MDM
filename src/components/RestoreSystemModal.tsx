import React, { useState, useRef } from 'react';
import { RotateCcw, Upload, Download, AlertTriangle, CheckCircle, Database, RefreshCw, X, ShieldAlert } from 'lucide-react';
import { resetSystemSettingsToDefaults } from '../utils/systemSettings';
import { Language } from '../utils/localization';

interface RestoreSystemModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  onTriggerSuccess: (msg: string) => void;
}

export const RestoreSystemModal: React.FC<RestoreSystemModalProps> = ({
  isOpen,
  onClose,
  language,
  onTriggerSuccess
}) => {
  const [isConfirmingReset, setIsConfirmingReset] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleExportBackup = () => {
    try {
      const backupData = {
        timestamp: new Date().toISOString(),
        version: '1.0',
        systemName: 'Medical Device Management System',
        localStorageSnapshot: { ...localStorage }
      };
      const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `epss-system-complete-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onTriggerSuccess(language === 'am' ? 'ሙሉ የስርዓት መጠባበቂያ ፋይል በተሳካ ሁኔታ ወርዷል' : 'Complete system backup downloaded successfully');
    } catch (err) {
      console.error('Backup export failed:', err);
    }
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const data = JSON.parse(content);
        if (data && data.localStorageSnapshot) {
          Object.keys(data.localStorageSnapshot).forEach((key) => {
            localStorage.setItem(key, data.localStorageSnapshot[key]);
          });
          onTriggerSuccess(language === 'am' ? 'መጠባበቂያ ፋይል በተሳካ ሁኔታ ተመልሷል! ገጹን እንደገና በመጫን ላይ...' : 'System restored from backup successfully! Reloading...');
          setTimeout(() => {
            window.location.reload();
          }, 1200);
        } else {
          alert('Invalid backup file format.');
        }
      } catch (err) {
        console.error('Restore failed:', err);
        alert('Failed to parse backup file.');
      }
    };
    reader.readAsText(file);
  };

  const handleFactoryReset = () => {
    setIsRestoring(true);
    try {
      resetSystemSettingsToDefaults();
      localStorage.removeItem('epss_custom_theme');
      localStorage.removeItem('epss_confirmed_batches');
      onTriggerSuccess(language === 'am' ? 'ስርዓቱ ወደ ነባሪ ሁኔታ ተመልሷል' : 'System successfully restored to factory defaults');
      setTimeout(() => {
        setIsRestoring(false);
        setIsConfirmingReset(false);
        onClose();
        window.location.reload();
      }, 1000);
    } catch (err) {
      console.error('Factory reset failed:', err);
      setIsRestoring(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 px-6 py-5 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-cyan-500/20 border border-cyan-400/30 rounded-xl text-cyan-300">
              <RotateCcw className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-black tracking-tight">System Restore & Factory Reset</h2>
              <p className="text-xs text-slate-300">Manage backups, restore configurations, or reset to defaults</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Backup Export */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-100 text-blue-700 rounded-xl">
                <Download className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-900 uppercase">Export Complete System Backup</h3>
                <p className="text-[11px] text-slate-500">Download all settings, state, and custom records as JSON.</p>
              </div>
            </div>
            <button
              onClick={handleExportBackup}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-sm transition shrink-0 cursor-pointer"
            >
              Export JSON
            </button>
          </div>

          {/* Backup Import */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-indigo-100 text-indigo-700 rounded-xl">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-900 uppercase">Restore from Backup File</h3>
                <p className="text-[11px] text-slate-500">Upload a previously saved EPSS system backup JSON file.</p>
              </div>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleImportBackup}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-sm transition shrink-0 cursor-pointer"
            >
              Upload & Restore
            </button>
          </div>

          {/* Factory Reset Section */}
          <div className="bg-rose-50/70 border border-rose-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-rose-100 text-rose-700 rounded-xl">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-rose-900 uppercase">Factory Default Reset</h3>
                <p className="text-[11px] text-rose-700">Reset all system settings, themes, and preferences to factory defaults.</p>
              </div>
            </div>

            {!isConfirmingReset ? (
              <button
                onClick={() => setIsConfirmingReset(true)}
                className="w-full py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-sm transition cursor-pointer"
              >
                Reset to Factory Defaults
              </button>
            ) : (
              <div className="bg-white p-4 rounded-xl border border-rose-300 space-y-3 animate-in fade-in duration-150">
                <p className="text-xs font-bold text-rose-900 text-center">
                  Are you absolutely sure? This action cannot be undone.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsConfirmingReset(false)}
                    className="flex-1 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold rounded-lg transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleFactoryReset}
                    disabled={isRestoring}
                    className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg shadow transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    {isRestoring && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isRestoring ? 'Restoring...' : 'Confirm Reset'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
