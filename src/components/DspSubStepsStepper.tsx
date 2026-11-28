import React from 'react';
import { Archive } from 'lucide-react';
import { EpssSubTab } from '../types';

export interface DspSubStepItem {
  id: string;
  label: string;
  subTab: EpssSubTab;
}

interface DspSubStepsStepperProps {
  stageLabel: string;
  subSteps: DspSubStepItem[];
  currentSubStep: string;
  onSelectSubStep: (sub: DspSubStepItem) => void;
  showSavedDrafts?: boolean;
  savedDraftsCount?: number;
  onOpenSavedDrafts?: () => void;
}

interface StepPalette {
  topBar: string;
  iconColor: string;
  activeRing: string;
  activeBg: string;
  activeLabel: string;
}

const STEP_PALETTES: StepPalette[] = [
  {
    topBar: 'from-emerald-400 via-teal-500 to-cyan-500',
    iconColor: 'text-teal-600',
    activeRing: 'ring-2 ring-teal-500 border-teal-400 shadow-md shadow-teal-500/15',
    activeBg: 'bg-teal-50/60',
    activeLabel: 'text-teal-950'
  },
  {
    topBar: 'from-cyan-400 via-sky-500 to-blue-500',
    iconColor: 'text-sky-600',
    activeRing: 'ring-2 ring-sky-500 border-sky-400 shadow-md shadow-sky-500/15',
    activeBg: 'bg-sky-50/60',
    activeLabel: 'text-sky-950'
  },
  {
    topBar: 'from-indigo-400 via-indigo-500 to-violet-500',
    iconColor: 'text-indigo-600',
    activeRing: 'ring-2 ring-indigo-500 border-indigo-400 shadow-md shadow-indigo-500/15',
    activeBg: 'bg-indigo-50/60',
    activeLabel: 'text-indigo-950'
  },
  {
    topBar: 'from-blue-500 via-blue-600 to-indigo-600',
    iconColor: 'text-blue-600',
    activeRing: 'ring-2 ring-blue-600 border-blue-500 shadow-md shadow-blue-500/15',
    activeBg: 'bg-blue-50/60',
    activeLabel: 'text-blue-950'
  },
  {
    topBar: 'from-violet-500 via-purple-500 to-purple-600',
    iconColor: 'text-violet-600',
    activeRing: 'ring-2 ring-violet-500 border-violet-400 shadow-md shadow-violet-500/15',
    activeBg: 'bg-violet-50/60',
    activeLabel: 'text-violet-950'
  },
  {
    topBar: 'from-purple-500 via-fuchsia-500 to-purple-700',
    iconColor: 'text-purple-600',
    activeRing: 'ring-2 ring-purple-500 border-purple-400 shadow-md shadow-purple-500/15',
    activeBg: 'bg-purple-50/60',
    activeLabel: 'text-purple-950'
  }
];

const renderStepIcon = (stepId: string, colorClass: string) => {
  switch (stepId) {
    // 1.1: Document + Paper Plane (DSP Request to MOH)
    case '1.1':
    case '2.2':
    case '3.2':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`w-10 h-10 ${colorClass}`} stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 8h15l7 7v11" />
          <path d="M27 8v7h7" />
          <path d="M25 40H12a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2" />
          <line x1="15" y1="19" x2="27" y2="19" />
          <line x1="15" y1="24" x2="25" y2="24" />
          <line x1="15" y1="29" x2="21" y2="29" />
          <path d="M25 34l16-8-5 15-4-5-7-2z" fill="white" />
          <path d="M41 26L32 36" />
        </svg>
      );

    // 1.2: Inbox Tray + Document with Checkmark (DSP Received from MOH)
    case '1.2':
    case '2.1':
    case '2.3':
    case '3.1':
    case '4.1':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`w-10 h-10 ${colorClass}`} stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 26V10a2 2 0 0 1 2-2h10l6 6v12" />
          <path d="M27 8v6h6" />
          <path d="M20 20l3 3 6-6" />
          <path d="M9 26h9l2.5 4h7L30 26h9v11a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3V26z" />
        </svg>
      );

    // 1.3.1: Route Map Pins (Map HF to Hub)
    case '1.3.1':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`w-10 h-10 ${colorClass}`} stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 34c-3.5-4.3-5.5-7.5-5.5-10.5a5.5 5.5 0 1 1 11 0c0 3-2 6.2-5.5 10.5z" />
          <circle cx="14" cy="23.5" r="2" />
          <path d="M34 23c-3.5-4.3-5.5-7.5-5.5-10.5a5.5 5.5 0 1 1 11 0c0 3-2 6.2-5.5 10.5z" />
          <circle cx="34" cy="12.5" r="2" />
          <path d="M14 37.5c6 2.5 11-1 10-7.5-.7-4.5 4.5-6 10-4" />
          <circle cx="24" cy="30" r="2.2" fill="white" />
        </svg>
      );

    // 1.3.2: Document Transfer to Warehouse / Hub (Send DSP to Hub)
    case '1.3.2':
    case '2.5':
    case '4.3':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`w-10 h-10 ${colorClass}`} stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 9h10l4 4v11a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2z" />
          <line x1="12" y1="16" x2="20" y2="16" />
          <line x1="12" y1="20" x2="18" y2="20" />
          <path d="M13 30c0 4 3 6 7 6" />
          <path d="M17.5 33.5L20.5 36l-3 2.5" />
          <path d="M23 26l9.5-6.5L42 26v13H23V26z" fill="white" />
          <rect x="27" y="30" width="11" height="9" />
          <line x1="27" y1="34.5" x2="38" y2="34.5" />
        </svg>
      );

    // 1.3.3: Three Stacked Isometric Cubes (Item Aggregation)
    case '1.3.3':
    case '2.4':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`w-10 h-10 ${colorClass}`} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {/* Top Cube */}
          <path d="M24 8l8 4.5v9L24 26l-8-4.5v-9L24 8z" />
          <path d="M16 12.5L24 17l8-4.5" />
          <line x1="24" y1="17" x2="24" y2="26" />
          {/* Bottom Left Cube */}
          <path d="M15 24l8 4.5v9L15 42l-8-4.5v-9L15 24z" fill="white" />
          <path d="M7 28.5L15 33l8-4.5" />
          <line x1="15" y1="33" x2="15" y2="42" />
          {/* Bottom Right Cube */}
          <path d="M33 24l8 4.5v9L33 42l-8-4.5v-9L33 24z" fill="white" />
          <path d="M25 28.5L33 33l8-4.5" />
          <line x1="33" y1="33" x2="33" y2="42" />
        </svg>
      );

    // 1.3.4 / 4.2: Gear + Cart + Cycle + Check (Order Process)
    default:
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`w-10 h-10 ${colorClass}`} stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          {/* Gear top-left */}
          <circle cx="15" cy="14" r="3" />
          <path d="M15 8.5v2M15 17.5v2M9.5 14h2M18.5 14h2M11.1 10.1l1.4 1.4M17.5 16.5l1.4 1.4M18.9 10.1l-1.4 1.4M12.5 16.5l-1.4 1.4" />
          {/* Cycle arrows */}
          <path d="M25 13h9a3 3 0 0 1 3 3v5" />
          <path d="M28 10.5L24.5 13l3.5 2.5" />
          <path d="M25 36h-9a3 3 0 0 1-3-3v-6" />
          {/* Shopping cart */}
          <path d="M19 21h14l-1.8 7H21l-2-7z" />
          <circle cx="22.5" cy="31" r="1.4" />
          <circle cx="30" cy="31" r="1.4" />
          {/* Check circle bottom-right */}
          <circle cx="35.5" cy="34.5" r="5.5" fill="white" />
          <path d="M33.2 34.6l1.5 1.6 3.1-3.2" />
        </svg>
      );
  }
};

export const DspSubStepsStepper: React.FC<DspSubStepsStepperProps> = ({
  stageLabel,
  subSteps,
  currentSubStep,
  onSelectSubStep,
  showSavedDrafts = false,
  savedDraftsCount = 0,
  onOpenSavedDrafts
}) => {
  return (
    <div
      className="rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-3"
      style={{
        backgroundColor: '#EFF3F8',
        backgroundImage: 'radial-gradient(rgba(148, 163, 184, 0.28) 1px, transparent 1px)',
        backgroundSize: '14px 14px'
      }}
    >
      {/* Top Strip: Stage Sub-Steps Heading + Optional Saved Drafts */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <span className="text-[11px] font-black text-slate-600 uppercase tracking-widest">
          {stageLabel} Sub-Steps
        </span>

        {showSavedDrafts && onOpenSavedDrafts && (
          <button
            type="button"
            onClick={onOpenSavedDrafts}
            className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border border-amber-200 shadow-2xs"
          >
            <Archive className="w-3.5 h-3.5 text-amber-600" />
            <span>Saved Drafts</span>
            {savedDraftsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-bold leading-none">
                {savedDraftsCount}
              </span>
            )}
          </button>
        )}
      </div>

      {/* Connected Workflow Cards Row */}
      <div className="flex items-stretch gap-2 overflow-x-auto pb-1">
        {subSteps.map((sub, idx) => {
          const isSubSelected = currentSubStep === sub.id;
          const palette = STEP_PALETTES[idx % STEP_PALETTES.length];

          return (
            <React.Fragment key={sub.id}>
              <button
                type="button"
                onClick={() => onSelectSubStep(sub)}
                title={sub.label}
                aria-current={isSubSelected ? 'step' : undefined}
                className={`group relative flex-1 min-w-[138px] rounded-xl border transition-all duration-200 cursor-pointer flex flex-col items-center justify-between overflow-hidden text-center px-3 pt-4 pb-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  isSubSelected
                    ? `${palette.activeBg} ${palette.activeRing} -translate-y-0.5`
                    : 'bg-white/95 border-slate-200/90 shadow-xs hover:bg-white hover:border-slate-300 hover:-translate-y-0.5 hover:shadow-md'
                }`}
              >
                {/* Top Gradient Accent Bar */}
                <span
                  className={`absolute top-0 left-3 right-3 h-1 rounded-b-full bg-gradient-to-r ${palette.topBar} transition-opacity ${
                    isSubSelected ? 'opacity-100 h-1.5 left-0 right-0 rounded-none' : 'opacity-85 group-hover:opacity-100'
                  }`}
                />

                {/* Icon */}
                <div className="mt-1 mb-2.5 flex items-center justify-center transition-transform duration-200 group-hover:scale-105">
                  {renderStepIcon(sub.id, palette.iconColor)}
                </div>

                {/* Centered Uppercase Label */}
                <span
                  className={`text-[11px] font-extrabold uppercase tracking-wide leading-tight ${
                    isSubSelected ? palette.activeLabel : 'text-slate-800'
                  }`}
                >
                  {sub.label}
                </span>
              </button>

              {idx < subSteps.length - 1 && (
                <div
                  className="flex items-center justify-center text-slate-400 shrink-0 px-0.5 select-none"
                  aria-hidden="true"
                >
                  <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="4" y1="12" x2="19" y2="12" />
                    <polyline points="14 7 19 12 14 17" />
                  </svg>
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
