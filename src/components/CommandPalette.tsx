import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  FileDown,
  FolderKanban,
  Image as ImageIcon,
  Plus,
  Rocket,
  Search,
  Settings,
  Users,
} from 'lucide-react';
import { Project } from '../types';
import { CATEGORIES } from '../data/categories';
import { addDays, formatJalaliSlash, toFaNum } from '../utils/date';
import { fuzzyMatchScore } from '../utils/fuzzySearch';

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
  onMizitoImportLatest: () => void;
  onMizitoDownloadLatest: () => void;
  onMizitoSettingsLatest: () => void;
}

interface SearchItem {
  id: string;
  group: 'اکشن' | 'پروژه' | 'تسک';
  label: string;
  subtitle?: string;
  badge?: string;
  icon: React.ReactNode;
  score: number;
  run: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  projects,
  onClose,
  onNewProject,
  onOpenWorkspace,
  onOpenSettings,
  onOpenProjectCalendar,
  onMizitoImportLatest,
  onMizitoDownloadLatest,
  onMizitoSettingsLatest,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  const results = useMemo<SearchItem[]>(() => {
    const q = query.trim();
    const items: SearchItem[] = [];

    // ۱. اکشن‌های سیستم
    const baseActions = [
      {
        id: 'new',
        label: 'ساخت پروژه جدید',
        subtitle: 'ایجاد پروژه و زمان‌بندی خودکار',
        fields: ['ساخت پروژه جدید', 'افزودن پروژه', 'ایجاد', 'new project'],
        icon: <Plus className="w-4 h-4 text-blue-400" />,
        run: onNewProject,
      },
      {
        id: 'workspace',
        label: 'مشاهده همه پروژه‌ها و خروجی اکسل',
        subtitle: 'تایم‌لاین، تقویم، لیست روزانه و وظایف',
        fields: ['همه پروژه‌ها', 'فضای کاری', 'اکسل', 'تایم لاین', 'تقویم', 'workspace'],
        icon: <FolderKanban className="w-4 h-4 text-sky-400" />,
        run: onOpenWorkspace,
      },
      {
        id: 'mizito-import-latest',
        label: 'ایمپورت آخرین ماه به میزیتو',
        subtitle: 'جادوگر یک‌دکمه‌ای؛ ساخت پروژه و وظایف',
        fields: ['ایمپورت میزیتو', 'میزیتو', 'import mizito', 'mizito', 'ارسال به میزیتو'],
        icon: <Rocket className="w-4 h-4 text-indigo-400" />,
        run: onMizitoImportLatest,
      },
      {
        id: 'mizito-excel-latest',
        label: 'دانلود اکسل آخرین ماه',
        subtitle: 'فایل اکسل وظایف همان ماه',
        fields: ['اکسل', 'دانلود اکسل', 'excel', 'دانلود فایل'],
        icon: <FileDown className="w-4 h-4 text-emerald-400" />,
        run: onMizitoDownloadLatest,
      },
      {
        id: 'mizito-settings-latest',
        label: 'تنظیمات میزیتو آخرین ماه',
        subtitle: 'مسئولین و برچسب‌های همان ماه',
        fields: ['تنظیمات میزیتو', 'مسئولین', 'برچسب‌ها', 'اعضا', 'نگاشت'],
        icon: <Users className="w-4 h-4 text-violet-400" />,
        run: onMizitoSettingsLatest,
      },
      {
        id: 'settings',
        label: 'تنظیمات سیستم',
        subtitle: 'اعضای تیم، ربات تلگرام و کپشن تقویم',
        fields: ['تنظیمات', 'اعضا', 'تلگرام', 'ربات', 'کپشن', 'settings'],
        icon: <Settings className="w-4 h-4 text-slate-400" />,
        run: onOpenSettings,
      },
    ];

    for (const a of baseActions) {
      const score = fuzzyMatchScore(q, a.fields);
      if (score > 0) {
        items.push({
          id: a.id,
          group: 'اکشن',
          label: a.label,
          subtitle: a.subtitle,
          icon: a.icon,
          score: q ? score + 10 : 100,
          run: a.run,
        });
      }
    }

    // ۲. پروژه‌ها
    for (const p of projects) {
      const jalaliStart = formatJalaliSlash(p.startDate);
      const monthStr = `ماه ${p.monthNumber || 1} ماه ${toFaNum(p.monthNumber || 1)}`;
      const score = fuzzyMatchScore(q, [
        p.name,
        p.client,
        p.packageName,
        monthStr,
        jalaliStart,
        'تقویم محتوایی',
      ]);
      if (score > 0) {
        items.push({
          id: `proj-${p.id}`,
          group: 'پروژه',
          label: `${p.name} — ماه ${toFaNum(p.monthNumber || 1)}`,
          subtitle: `${p.packageName} · شروع ${jalaliStart}`,
          badge: 'تقویم محتوایی',
          icon: <ImageIcon className="w-4 h-4 text-emerald-400" />,
          score: q ? score + 20 : 90,
          run: () => onOpenProjectCalendar(p),
        });
      }
    }

    // ۳. تسک‌های تمام پروژه‌ها (وقتی کاربر چیزی تایپ کرده باشد)
    if (q) {
      for (const p of projects) {
        for (const t of p.tasks) {
          const taskIso = addDays(p.startDate, t.dayOffset);
          const taskJalali = formatJalaliSlash(taskIso);
          const catLabel = CATEGORIES[t.category]?.label || '';
          const score = fuzzyMatchScore(q, [
            t.title,
            catLabel,
            t.assignee,
            t.notes,
            taskJalali,
            p.name,
            `ماه ${p.monthNumber || 1}`,
          ]);
          if (score > 0) {
            items.push({
              id: `task-${p.id}-${t.id}`,
              group: 'تسک',
              label: t.title,
              subtitle: `${p.name} (ماه ${toFaNum(p.monthNumber || 1)}) · ${taskJalali}${
                t.assignee ? ` · ${t.assignee}` : ''
              }`,
              badge: catLabel,
              icon: t.done ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <Circle className="w-4 h-4 text-slate-400" />
              ),
              score,
              run: () => onOpenWorkspace(),
            });
          }
        }
      }
    }

    return items.sort((a, b) => b.score - a.score).slice(0, 40);
  }, [
    projects,
    query,
    onNewProject,
    onOpenWorkspace,
    onOpenSettings,
    onOpenProjectCalendar,
    onMizitoImportLatest,
    onMizitoDownloadLatest,
    onMizitoSettingsLatest,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (results.length ? (prev + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        results.length ? (prev - 1 + results.length) % results.length : 0
      );
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault();
      results[activeIndex].run();
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center pt-[10vh] p-4 bg-black/65 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-slate-900/95 backdrop-blur-2xl border border-slate-700 rounded-2xl shadow-2xl overflow-hidden animate-slide-up"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-2.5 px-4 py-3.5 border-b border-slate-800">
          <Search className="w-4 h-4 text-blue-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجوی هوشمند پروژه، تسک، تاریخ، کد محتوا یا مسئول..."
            className="flex-1 bg-transparent border-0 text-sm text-white placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <span className="text-[11px] text-slate-400 shrink-0">
              {toFaNum(results.length)} نتیجه
            </span>
          )}
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300">
            ESC
          </kbd>
        </div>

        <div className="max-h-96 overflow-y-auto p-2 space-y-1">
          {results.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              نتیجه‌ای پیدا نشد.
            </div>
          ) : (
            results.map((item, idx) => (
              <button
                key={item.id}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => {
                  item.run();
                  onClose();
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-right transition-colors ${
                  idx === activeIndex
                    ? 'bg-blue-600/20 border border-blue-500/40 text-white'
                    : 'border border-transparent text-slate-200 hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="shrink-0">{item.icon}</span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{item.label}</div>
                    {item.subtitle && (
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {item.subtitle}
                      </div>
                    )}
                  </div>
                </div>
                <span className="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-300">
                  {item.badge || item.group}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
