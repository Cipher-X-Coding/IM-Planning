import React, { useMemo, useState } from 'react';
import { Check, Plus, Search } from 'lucide-react';
import { Project, ProjectTask, TaskCategory } from '../types';
import { CATEGORIES, CATEGORY_LIST } from '../data/categories';
import { addDays, formatJalaliFull, toFaNum } from '../utils/date';

interface DailyListViewProps {
  projects: Project[];
  onToggleTask: (projectId: string, taskId: string) => void;
  onEditTask: (projectId: string, task: ProjectTask) => void;
  onAddTask: (projectId: string) => void;
}

export const DailyListView: React.FC<DailyListViewProps> = ({
  projects,
  onToggleTask,
  onEditTask,
  onAddTask,
}) => {
  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    projects[0]?.id || 'all'
  );
  const [categoryFilter, setCategoryFilter] = useState<TaskCategory | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'done'>('all');
  const [search, setSearch] = useState('');

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const groups = new Map<number, { project: Project; task: ProjectTask }[]>();

    for (const p of projects) {
      if (selectedProjectId !== 'all' && p.id !== selectedProjectId) continue;
      for (const t of p.tasks) {
        if (categoryFilter !== 'all' && t.category !== categoryFilter) continue;
        if (statusFilter === 'pending' && t.done) continue;
        if (statusFilter === 'done' && !t.done) continue;
        if (q && !t.title.toLowerCase().includes(q) && !p.name.toLowerCase().includes(q)) {
          continue;
        }
        const list = groups.get(t.dayOffset) || [];
        list.push({ project: p, task: t });
        groups.set(t.dayOffset, list);
      }
    }

    return Array.from(groups.entries()).sort((a, b) => a[0] - b[0]);
  }, [projects, selectedProjectId, categoryFilter, statusFilter, search]);

  const activeProject =
    projects.find((p) => p.id === selectedProjectId) || projects[0];

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجو در وظایف..."
            className="w-full pr-9 pl-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          />
        </div>

        <select
          value={selectedProjectId}
          onChange={(e) => setSelectedProjectId(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
        >
          <option value="all">همه پروژه‌ها</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as TaskCategory | 'all')}
          className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
        >
          <option value="all">همه بخش‌ها</option>
          {CATEGORY_LIST.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'pending' | 'done')}
          className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
        >
          <option value="all">همه وضعیت‌ها</option>
          <option value="pending">در انتظار انجام</option>
          <option value="done">انجام شده</option>
        </select>

        {activeProject && (
          <button
            onClick={() => onAddTask(activeProject.id)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-xl transition-colors"
          >
            <Plus className="w-4 h-4" />
            افزودن کار
          </button>
        )}
      </div>

      {/* Day groups */}
      {grouped.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
          موردی با فیلترهای انتخاب‌شده پیدا نشد.
        </div>
      ) : (
        <div className="space-y-3">
          {grouped.map(([day, items]) => {
            const sampleDate = activeProject
              ? formatJalaliFull(addDays(activeProject.startDate, day))
              : '';
            const doneCount = items.filter((i) => i.task.done).length;

            return (
              <div
                key={day}
                className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm"
              >
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white text-xs font-bold">
                      روز {toFaNum(day)}
                    </span>
                    {sampleDate && (
                      <span className="text-xs text-slate-500">{sampleDate}</span>
                    )}
                  </div>
                  <span className="text-xs font-medium text-slate-500">
                    {toFaNum(doneCount)} از {toFaNum(items.length)} انجام شده
                  </span>
                </div>

                <div className="divide-y divide-slate-100">
                  {items.map(({ project, task }) => {
                    const cat = CATEGORIES[task.category];
                    return (
                      <div
                        key={task.id}
                        onClick={() => onEditTask(project.id, task)}
                        className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleTask(project.id, task.id);
                            }}
                            className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition-colors ${
                              task.done
                                ? 'bg-emerald-500 border-emerald-500 text-white'
                                : 'bg-white border-slate-300 hover:border-indigo-500'
                            }`}
                          >
                            {task.done && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                          </button>

                          <div className="min-w-0">
                            <div
                              className={`text-sm font-medium ${
                                task.done
                                  ? 'text-slate-400 line-through'
                                  : 'text-slate-900'
                              }`}
                            >
                              {task.title}
                            </div>
                            <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500">
                              <span
                                className="w-2 h-2 rounded-full"
                                style={{ backgroundColor: project.color }}
                              />
                              <span>{project.name}</span>
                            </div>
                          </div>
                        </div>

                        <span
                          className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium border ${cat.bg} ${cat.text} ${cat.border}`}
                        >
                          {cat.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
