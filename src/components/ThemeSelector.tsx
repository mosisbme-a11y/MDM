import React from 'react';
import { Palette, Check, Sun, Moon, Droplets, Layout, Image as ImageIcon, Video } from 'lucide-react';
import biomedicalLabBg from '../assets/images/image_bae38d12_1797102669922.jpg';
import biomedicalColorBg from '../assets/images/biomedical_color_studio_1797365299720.jpg';
import clinicalNightLabBg from '../assets/images/login_background_1797143532273.jpg';

export interface ThemeOption {
  id: string;
  name: string;
  bgClass: string;
  icon: React.ElementType;
  description: string;
  type?: 'color' | 'image' | 'video';
  source?: string;
}

export const THEMES: ThemeOption[] = [
  {
    id: 'biomedical-color-hd',
    name: 'Biomedical Color Studio',
    bgClass: 'bg-sky-950',
    icon: ImageIcon,
    description: 'High-resolution full-color biomedical lab & imaging suite',
    type: 'image',
    source: biomedicalColorBg
  },
  {
    id: 'bae38d12-facility',
    name: 'Biomedical Engineering Lab',
    bgClass: 'bg-slate-900',
    icon: ImageIcon,
    description: 'Modern medical equipment engineering & calibration lab',
    type: 'image',
    source: biomedicalLabBg
  },
  {
    id: 'hospital-view',
    name: 'Clinical Command Center',
    bgClass: 'bg-slate-950',
    icon: ImageIcon,
    description: 'High-contrast sapphire diagnostic command workstation',
    type: 'image',
    source: clinicalNightLabBg
  },
  {
    id: 'medical-blue',
    name: 'Ocean Sapphire & Teal',
    bgClass: 'bg-gradient-to-br from-sky-100 via-cyan-50 to-teal-100',
    icon: Droplets,
    description: 'Vivid clinical sapphire blue and emerald teal palette',
    type: 'color'
  },
  {
    id: 'warm-taupe',
    name: 'Amber Gold & Sandstone',
    bgClass: 'bg-gradient-to-br from-amber-100 via-stone-100 to-orange-100',
    icon: Palette,
    description: 'Warm amber, champagne, and bronze gradient tone',
    type: 'color'
  },
  {
    id: 'classic',
    name: 'Indigo Horizon',
    bgClass: 'bg-gradient-to-br from-indigo-100 via-slate-100 to-sky-100',
    icon: Layout,
    description: 'Clean indigo and cool silver enterprise gradient',
    type: 'color'
  },
  {
    id: 'clean-white',
    name: 'Pure Clinical White',
    bgClass: 'bg-white',
    icon: Sun,
    description: 'Crisp minimalist white surface',
    type: 'color'
  },
  {
    id: 'midnight-lab',
    name: 'Emerald & Slate',
    bgClass: 'bg-gradient-to-br from-emerald-100 via-teal-50 to-slate-200',
    icon: Moon,
    description: 'Fresh emerald and slate executive palette',
    type: 'color'
  },
  {
    id: 'tech-video',
    name: 'Digital Pulse',
    bgClass: 'bg-slate-900',
    icon: Video,
    description: 'Ambient animated laboratory background',
    type: 'video',
    source: 'https://assets.mixkit.co/videos/preview/mixkit-abstract-technology-lines-and-dots-in-blue-background-27258-large.mp4'
  }
];

interface ThemeSelectorProps {
  currentTheme: string;
  onThemeChange: (themeId: string) => void;
}

export const ThemeSelector: React.FC<ThemeSelectorProps> = ({ currentTheme, onThemeChange }) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const activeTheme = THEMES.find(t => t.id === currentTheme) || THEMES[0];

  return (
    <div className="relative" ref={containerRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 hover:text-white rounded-lg border border-slate-700 transition cursor-pointer"
        title="Change Background Theme"
      >
        <Palette className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Theme</span>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-64 bg-white rounded-xl shadow-xl border border-slate-200 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          <div className="p-3 border-b border-slate-100 bg-slate-50">
            <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Select Background Theme</h3>
          </div>
          <div className="p-1 max-h-96 overflow-y-auto">
            {THEMES.map((theme) => {
              const Icon = theme.icon;
              const isSelected = currentTheme === theme.id;
              return (
                <button
                  key={theme.id}
                  onClick={() => {
                    onThemeChange(theme.id);
                    setIsOpen(false);
                  }}
                  className={`w-full flex items-start gap-3 p-2.5 rounded-lg transition text-left cursor-pointer ${
                    isSelected ? 'bg-cyan-50 border border-cyan-100' : 'hover:bg-slate-50 border border-transparent'
                  }`}
                >
                  <div className={`p-1.5 rounded-md shrink-0 ${isSelected ? 'bg-cyan-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className={`text-xs font-bold ${isSelected ? 'text-cyan-900' : 'text-slate-900'}`}>{theme.name}</span>
                      {isSelected && <Check className="w-3 h-3 text-cyan-600" />}
                    </div>
                    <p className="text-[10px] text-slate-500 mt-0.5 truncate">{theme.description}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
