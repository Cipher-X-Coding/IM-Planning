import React from 'react';
import { CheckCircle2, FolderKanban, ListTodo, TrendingUp } from 'lucide-react';
import { Project } from '../types';
import { toFaNum } from '../utils/date';

interface StatsBarProps {
  projects: Project[];
}

export const StatsBar: React.FC<StatsBarProps> = ({ projects }) => {
  const totalTasks = projects.reduce((sum, p) => sum + p.tasks.length, 0);
  const doneTasks = projects.reduce(
    (sum, p) => sum + p.tasks.filter((t) => t.done).length,
    0
  );
  const pct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

  const cards = [
    {
      label: 'پروژه‌های فعال',
      value: toFaNum(projects.length),
      icon: <FolderKanban className="w-5 h-5 text-indigo-600" />,
      bg: 'bg-indigo-50',
    },
    {
      label: 'کل وظایف',
      value: toFaNum(totalTasks),
      icon: <ListTodo className="w-5 h-5 text-sky-600" />,
      bg: 'bg-sky-50',
    },
    {
      label: 'انجام شده',
      value: toFaNum(doneTasks),
      icon: <CheckCircle2 className="w-5 h-5 text-emerald-600" />,
      bg: 'bg-emerald-50',
    },
    {
      label: 'درصد پیشرفت',
      value: `${toFaNum(pct)}٪`,
      icon: <TrendingUp className="w-5 h-5 text-amber-600" />,
      bg: 'bg-amber-50',
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {cards.map((c) => (
        <div
          key={c.label}
          className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center gap-3.5 shadow-sm"
        >
          <div className={`w-11 h-11 rounded-xl ${c.bg} flex items-center justify-center shrink-0`}>
            {c.icon}
          </div>
          <div>
            <div className="text-xs text-slate-500 font-medium">{c.label}</div>
            <div className="text-xl font-bold text-slate-900 mt-0.5">{c.value}</div>
          </div>
        </div>
      ))}
    </div>
  );
};
