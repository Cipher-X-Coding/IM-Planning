import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Check } from 'lucide-react';
import { Project, ProjectTask } from '../types';
import { CATEGORIES } from '../data/categories';
import {
  addDays,
  formatJalaliDayNum,
  formatJalaliMonthYear,
  todayIso,
} from '../utils/date';

interface CalendarViewProps {
  projects: Project[];
  onToggleTask: (projectId: string, taskId: string) => void;
  onEditTask: (projectId: string, task: ProjectTask) => void;
}

interface MappedTask {
  project: Project;
  task: ProjectTask;
}

const WEEKDAYS = ['شنبه', 'یک‌شنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه'];

export const CalendarView: React.FC<CalendarViewProps> = ({
  projects,
  onToggleTask,
  onEditTask,
}) => {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const today = todayIso();

  const tasksByDate = useMemo(() => {
    const map = new Map<string, MappedTask[]>();
    for (const p of projects) {
      for (const t of p.tasks) {
        const d = addDays(p.startDate, t.dayOffset);
        const list = map.get(d) || [];
        list.push({ project: p, task: t });
        map.set(d, list);
      }
    }
    return map;
  }, [projects]);

  const cells = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const first = new Date(year, month, 1);
    const last = new Date(year, month + 1, 0);
    // Saturday = 0, Sunday = 1, ..., Friday = 6
    const startOffset = (first.getDay() + 1) % 7;
    const totalDays = last.getDate();

    const arr: { iso: string | null }[] = [];
    for (let i = 0; i < startOffset; i++) arr.push({ iso: null });
    for (let d = 1; d <= totalDays; d++) {
      const mStr = String(month + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      arr.push({ iso: `${year}-${mStr}-${dStr}` });
    }
    while (arr.length % 7 !== 0) arr.push({ iso: null });
    return arr;
  }, [cursor]);

  const prevMonth = () =>
    setCursor((c) => new Date(c.getFullYear(), c.getMonth() - 1, 1));
  const nextMonth = () =>
    setCursor((c) => new Date(c.getFullYear(), c.getMonth() + 1, 1));
  const goToday = () => {
    const now = new Date();
    setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 bg-slate-50">
        <div className="flex items-center gap-2">
          <button
            onClick={prevMonth}
            className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600 transition-colors"
            title="ماه قبل"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 min-w-[140px] text-center">
            {formatJalaliMonthYear(cursor)}
          </h2>
          <button
            onClick={nextMonth}
            className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600 transition-colors"
            title="ماه بعد"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>

        <button
          onClick={goToday}
          className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-100 text-slate-700 transition-colors"
        >
          امروز
        </button>
      </div>

      {/* Weekdays */}
      <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/70">
        {WEEKDAYS.map((w) => (
          <div
            key={w}
            className="py-2 text-center text-xs font-semibold text-slate-600 border-l border-slate-100 last:border-l-0"
          >
            {w}
          </div>
        ))}
      </div>

      {/* Days grid */}
      <div className="grid grid-cols-7">
        {cells.map((cell, idx) => {
          if (!cell.iso) {
            return (
              <div
                key={`empty-${idx}`}
                className="min-h-[105px] bg-slate-50/50 border-b border-l border-slate-100"
              />
            );
          }

          const items = tasksByDate.get(cell.iso) || [];
          const isToday = cell.iso === today;

          return (
            <div
              key={cell.iso}
              className={`min-h-[115px] p-1.5 border-b border-l border-slate-100 flex flex-col gap-1 ${
                isToday ? 'bg-indigo-50/50' : 'bg-white'
              }`}
            >
              <div className="flex items-center justify-between px-1 mb-0.5">
                <span
                  className={`text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center ${
                    isToday
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-700'
                  }`}
                >
                  {formatJalaliDayNum(cell.iso)}
                </span>
                {items.length > 0 && (
                  <span className="text-[10px] text-slate-400 font-medium">
                    {items.length} کار
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-1 overflow-y-auto max-h-[120px]">
                {items.map(({ project, task }) => {
                  const cat = CATEGORIES[task.category];
                  return (
                    <div
                      key={task.id}
                      onClick={() => onEditTask(project.id, task)}
                      className={`rounded-md px-1.5 py-1 text-[10px] leading-tight border cursor-pointer flex items-start gap-1 ${
                        task.done
                          ? 'bg-slate-50 border-slate-200 text-slate-400 line-through'
                          : `${cat.bg} ${cat.border} ${cat.text}`
                      }`}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleTask(project.id, task.id);
                        }}
                        className={`mt-0.5 w-3 h-3 rounded flex items-center justify-center shrink-0 border ${
                          task.done
                            ? 'bg-emerald-500 border-emerald-500 text-white'
                            : 'bg-white border-slate-300'
                        }`}
                      >
                        {task.done && <Check className="w-2 h-2" strokeWidth={3} />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <span className="truncate block">{task.title}</span>
                        <span className="text-[9px] font-semibold opacity-75">
                          #{cat.shortLabel}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
