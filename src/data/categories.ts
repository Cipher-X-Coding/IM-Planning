import { CategoryMeta, TaskCategory } from '../types';

export const CATEGORIES: Record<TaskCategory, CategoryMeta> = {
  calendar: {
    id: 'calendar',
    label: 'تقویم و برنامه‌ریزی',
    shortLabel: 'تقویم',
    bg: 'bg-sky-50',
    text: 'text-sky-700',
    border: 'border-sky-200',
    dot: 'bg-sky-500',
  },
  script: {
    id: 'script',
    label: 'سناریونویسی',
    shortLabel: 'سناریو',
    bg: 'bg-violet-50',
    text: 'text-violet-700',
    border: 'border-violet-200',
    dot: 'bg-violet-500',
  },
  shoot: {
    id: 'shoot',
    label: 'ضبط و هماهنگی',
    shortLabel: 'ضبط',
    bg: 'bg-rose-50',
    text: 'text-rose-700',
    border: 'border-rose-200',
    dot: 'bg-rose-500',
  },
  edit: {
    id: 'edit',
    label: 'ادیت و رافکات',
    shortLabel: 'ادیت',
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    dot: 'bg-amber-500',
  },
  cover: {
    id: 'cover',
    label: 'طراحی کاور',
    shortLabel: 'کاور',
    bg: 'bg-fuchsia-50',
    text: 'text-fuchsia-700',
    border: 'border-fuchsia-200',
    dot: 'bg-fuchsia-500',
  },
  publish: {
    id: 'publish',
    label: 'انتشار',
    shortLabel: 'انتشار',
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
    dot: 'bg-emerald-500',
  },
  trial: {
    id: 'trial',
    label: 'تریال',
    shortLabel: 'تریال',
    bg: 'bg-cyan-50',
    text: 'text-cyan-700',
    border: 'border-cyan-200',
    dot: 'bg-cyan-500',
  },
  report: {
    id: 'report',
    label: 'گزارش و تحلیل',
    shortLabel: 'تحلیل',
    bg: 'bg-indigo-50',
    text: 'text-indigo-700',
    border: 'border-indigo-200',
    dot: 'bg-indigo-500',
  },
};

export const CATEGORY_LIST = Object.values(CATEGORIES);

export const PROJECT_COLORS = [
  '#4f46e5', // indigo
  '#0284c7', // sky
  '#059669', // emerald
  '#d97706', // amber
  '#e11d48', // rose
  '#7c3aed', // violet
  '#0d9488', // teal
  '#ea580c', // orange
];
