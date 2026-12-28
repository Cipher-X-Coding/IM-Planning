import React, { useMemo, useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { Project, ProjectTask, TaskCategory } from '../types';
import { CATEGORIES, CATEGORY_LIST } from '../data/categories';
import { addDays, formatJalaliShort, toFaNum, todayIso } from '../utils/date';

interface TimelineViewProps {
  projects: Project[];
  onToggleTask: (projectId: string, taskId: string) => void;
  onEditTask: (projectId: string, task: ProjectTask) => void;
  onAddTask: (projectId: string, dayOffset?: number) => void;
  onDeleteProject: (projectId: string) => void;
}

export const TimelineView: React.FC<TimelineViewProps> = ({
  projects,
  onToggleTask,
  onEditTask,
  onAddTask,
  onDeleteProject,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<TaskCategory | 'all'>('all');
  const [showDates, setShowDates] = useState(true);
  const today = todayIso();

  const maxDay = useMemo(() => {
    let max = 40;
    for (const p of projects) {
      for (const t of p.tasks) {
        if (t.dayOffset > max) max = t.dayOffset;
      }
    }
    return max;
  }, [projects]);

  const days = useMemo(() => Array.from({ length: maxDay + 1 }, (_, i) => i), [maxDay]);

  if (projects.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
        <p className="text-slate-600 font-medium">هنوز پروژه‌ای ثبت نشده است.</p>
        <p className="text-sm text-slate-400 mt-1">از دکمه «پروژه جدید» در بالا شروع کنید.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar: Category filters + date toggle */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
              selectedCategory === 'all'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            همه بخش‌ها
          </button>
          {CATEGORY_LIST.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(active ? 'all' : cat.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-all ${
                  active
                    ? `${cat.bg} ${cat.text} ${cat.border} ring-2 ring-offset-1 ring-slate-200`
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${cat.dot}`} />
                {cat.label}
              </button>
            );
          })}
        </div>

        <label className="flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={showDates}
            onChange={(e) => setShowDates(e.target.checked)}
            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          نمایش تاریخ شمسی
        </label>
      </div>

      {/* Scrollable Timeline Matrix */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="border-collapse w-max min-w-full">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="sticky right-0 z-20 bg-slate-50 border-l border-slate-200 px-4 py-3 text-right text-xs font-bold text-slate-700 w-[230px] min-w-[230px]">
                  پروژه / پکیج
                </th>
                {days.map((d) => {
                  const isTodayAny = projects.some((p) => addDays(p.startDate, d) === today);
                  return (
                    <th
                      key={d}
                      className={`border-l border-slate-200/80 px-2 py-2.5 text-center w-[150px] min-w-[150px] align-top ${
                        isTodayAny ? 'bg-indigo-50/70' : ''
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-800">
                        روز {toFaNum(d)}
                      </div>
                      {showDates && projects[0] && (
                        <div className="text-[11px] font-normal text-slate-500 mt-0.5">
                          {formatJalaliShort(addDays(projects[0].startDate, d))}
                        </div>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {projects.map((project) => {
                const total = project.tasks.length;
                const done = project.tasks.filter((t) => t.done).length;
                const pct = total > 0 ? Math.round((done / total) * 100) : 0;

                const byDay = new Map<number, ProjectTask[]>();
                for (const t of project.tasks) {
                  if (selectedCategory !== 'all' && t.category !== selectedCategory) continue;
                  const arr = byDay.get(t.dayOffset) || [];
                  arr.push(t);
                  byDay.set(t.dayOffset, arr);
                }

                return (
                  <tr key={project.id} className="border-b border-slate-200 last:border-b-0">
                    {/* Sticky Project Info Column */}
                    <td className="sticky right-0 z-10 bg-white border-l border-slate-200 p-3.5 align-top w-[230px] min-w-[230px]">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: project.color }}
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-900 truncate">
                              {project.name}
                            </div>
                            <div className="text-xs text-slate-500 truncate mt-0.5">
                              {project.client} · پکیج {project.packageName}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="mt-3">
                        <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                          <span>پیشرفت</span>
                          <span className="font-semibold text-slate-700">
                            {toFaNum(done)} / {toFaNum(total)} ({toFaNum(pct)}٪)
                          </span>
                        </div>
                        <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{ width: `${pct}%`, backgroundColor: project.color }}
                          />
                        </div>
                      </div>

                      {/* Row actions */}
                      <div className="flex items-center gap-1.5 mt-3">
                        <button
                          onClick={() => onAddTask(project.id)}
                          className="flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                        >
                          <Plus className="w-3 h-3" />
                          افزودن کار
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`آیا پروژه «${project.name}» حذف شود؟`)) {
                              onDeleteProject(project.id);
                            }
                          }}
                          title="حذف پروژه"
                          className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors mr-auto"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>

                    {/* Day Cells */}
                    {days.map((d) => {
                      const dayTasks = byDay.get(d) || [];
                      const cellDate = addDays(project.startDate, d);
                      const isToday = cellDate === today;

                      return (
                        <td
                          key={d}
                          className={`border-l border-slate-100 p-1.5 align-top w-[150px] min-w-[150px] ${
                            isToday ? 'bg-indigo-50/40' : d % 2 === 0 ? 'bg-white' : 'bg-slate-50/40'
                          }`}
                        >
                          <div className="flex flex-col gap-1.5 min-h-[64px]">
                            {dayTasks.map((task) => {
                              const cat = CATEGORIES[task.category];
                              return (
                                <div
                                  key={task.id}
                                  className={`group rounded-lg border px-2 py-1.5 text-[11px] leading-snug transition-all cursor-pointer ${
                                    task.done
                                      ? 'bg-slate-50 border-slate-200 text-slate-400 line-through'
                                      : `${cat.bg} ${cat.border} ${cat.text} hover:shadow-sm`
                                  }`}
                                  onClick={() => onEditTask(project.id, task)}
                                >
                                  <div className="flex items-start gap-1.5">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onToggleTask(project.id, task.id);
                                      }}
                                      className={`mt-0.5 w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 border transition-colors ${
                                        task.done
                                          ? 'bg-emerald-500 border-emerald-500 text-white'
                                          : 'bg-white border-slate-300 hover:border-indigo-500'
                                      }`}
                                      title={task.done ? 'علامت به عنوان انجام نشده' : 'علامت به عنوان انجام شده'}
                                    >
                                      {task.done && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                                    </button>
                                    <div className="min-w-0 flex-1">
                                      <span className="font-medium break-words block">{task.title}</span>
                                      <span
                                        className={`inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded text-[9px] font-semibold ${
                                          task.done
                                            ? 'bg-slate-200/70 text-slate-500'
                                            : 'bg-white/80 text-current border border-current/15'
                                        }`}
                                      >
                                        <span className={`w-1.5 h-1.5 rounded-full ${task.done ? 'bg-slate-400' : cat.dot}`} />
                                        {cat.shortLabel}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
