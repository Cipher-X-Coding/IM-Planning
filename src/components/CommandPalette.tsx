import React, { useEffect, useMemo, useState } from 'react';
import {
  FolderKanban,
  Image as ImageIcon,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import { Project } from '../types';
import { toFaNum } from '../utils/date';

interface CommandPaletteProps {
  open: boolean;
  projects: Project[];
  theme: 'light' | 'dark';
  onClose: () => void;
  onNewProject: () => void;
  onOpenWorkspace: () => void;
  onOpenSettings: () => void;
  onToggleTheme: () => void;
  onOpenProjectCalendar: (project: Project) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  projects,
  theme,
  onClose,
  onNewProject,
  onOpenWorkspace,
  onOpenSettings,
  onToggleTheme,
  onOpenProjectCalendar,
}) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const actions = useMemo(() => {
    const base = [
      {
        id: 'new',
        label: 'ساخت پروژه جدید',
        icon: <Plus className="w-4 h-4 text-indigo-500" />,
        run: onNewProject,
      },
      {
        id: 'workspace',
        label: 'دیدن همه پروژه‌ها و خروجی اکسل',
        icon: <FolderKanban className="w-4 h-4 text-sky-500" />,
        run: onOpenWorkspace,
      },
      {
        id: 'settings',
        label: 'تنظیمات سیستم (اعضای تیم و ربات تلگرام)',
        icon: <Settings className="w-4 h-4 text-slate-500" />,
        run: onOpenSettings,
      },
      {
        id: 'theme',
        label: theme === 'dark' ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک',
        icon:
          theme === 'dark' ? (
            <Sun className="w-4 h-4 text-amber-500" />
          ) : (
            <Moon className="w-4 h-4 text-indigo-400" />
          ),
        run: onToggleTheme,
      },
    ];

    const projActions = projects.map((p) => ({
      id: `cal-${p.id}`,
      label: `تقویم محتوایی: ${p.name} (ماه ${toFaNum(p.monthNumber || 1)})`,
      icon: <ImageIcon className="w-4 h-4 text-emerald-500" />,
      run: () => onOpenProjectCalendar(p),
    }));

    const all = [...base, ...projActions];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter((a) => a.label.toLowerCase().includes(q));
  }, [
    projects,
    query,
    theme,
    onNewProject,
    onOpenWorkspace,
    onOpenSettings,
    onToggleTheme,
    onOpenProjectCalendar,
  ]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center pt-[12vh] p-4 bg-slate-900/45 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-slate-900/95 backdrop-blur-2xl border border-white/15 rounded-3xl shadow-2xl overflow-hidden animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3.5 border-b border-white/10">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجوی سریع در مسترپلن..."
            className="flex-1 bg-transparent border-0 text-sm text-white placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-slate-300">
            ESC
          </kbd>
        </div>

        <div className="max-h-72 overflow-y-auto p-2 space-y-1">
          {actions.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              نتیجه‌ای پیدا نشد.
            </div>
          ) : (
            actions.map((a) => (
              <button
                key={a.id}
                onClick={() => {
                  a.run();
                  onClose();
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-right text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-slate-800 transition-colors"
              >
                {a.icon}
                <span className="truncate">{a.label}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
