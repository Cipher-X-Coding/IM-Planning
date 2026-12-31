import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, ListChecks, Search, X } from 'lucide-react';
import { Project } from '../types';
import { CATEGORIES } from '../data/categories';
import { addDays, formatJalaliSlash, toFaNum } from '../utils/date';
import { previewShift, SHIFT_RULE_LABELS } from '../utils/shiftEngine';

interface ExcelExportViewProps {
  projects: Project[];
  onShiftTask: (
    projectId: string,
    taskId: string,
    deltaDays: number,
    moveRelated: boolean
  ) => void;
  onBulkShiftTasks: (
    selections: { projectId: string; taskId: string }[],
    deltaDays: number
  ) => void;
}

export const ExcelExportView: React.FC<ExcelExportViewProps> = ({
  projects,
  onShiftTask,
  onBulkShiftTasks,
}) => {
  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    projects[0]?.id || 'all'
  );
  const [search, setSearch] = useState('');
  const [shiftModal, setShiftModal] = useState<{
    projectId: string;
    taskId: string;
    title: string;
    currentDate: string;
  } | null>(null);
  const [shiftDelta, setShiftDelta] = useState(1);
  const [moveRelated, setMoveRelated] = useState(true);

  // پیش‌نمایش زنده: قبل از اعمال ببینید هر گروه کجا می‌رود و چرا
  const shiftPreview = useMemo(
    () =>
      shiftModal && shiftDelta !== 0
        ? previewShift(
            projects,
            [{ projectId: shiftModal.projectId, taskId: shiftModal.taskId }],
            shiftDelta,
            { includeGroup: moveRelated }
          )
        : [],
    [projects, shiftModal, shiftDelta, moveRelated]
  );
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const rows = useMemo(() => {
    const list: {
      key: string;
      projectId: string;
      taskId: string;
      title: string;
      jalaliDate: string;
      iso: string;
      tag: string;
      category: keyof typeof CATEGORIES;
      assignee: string;
      dayOffset: number;
    }[] = [];

    for (const p of projects) {
      if (selectedProjectId !== 'all' && p.id !== selectedProjectId) continue;
      for (const t of p.tasks) {
        const cat = CATEGORIES[t.category];
        const isoDate = addDays(p.startDate, t.dayOffset);
        list.push({
          key: `${p.id}:${t.id}`,
          projectId: p.id,
          taskId: t.id,
          title: `${t.title} - ${p.name}`,
          jalaliDate: formatJalaliSlash(isoDate),
          iso: isoDate,
          tag: cat.shortLabel,
          category: t.category,
          assignee: t.assignee || '',
          dayOffset: t.dayOffset,
        });
      }
    }

    return list.sort((a, b) => a.dayOffset - b.dayOffset);
  }, [projects, selectedProjectId]);

  const tags = useMemo(() => Array.from(new Set(rows.map((r) => r.tag))).sort(), [rows]);
  const assignees = useMemo(
    () => Array.from(new Set(rows.map((r) => r.assignee).filter(Boolean))).sort(),
    [rows]
  );

  // وقتی داده عوض می‌شود، انتخاب‌ها پاک می‌شوند
  React.useEffect(() => setSelected(new Set()), [projects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (tagFilter !== 'all' && r.tag !== tagFilter) return false;
      if (assigneeFilter !== 'all' && r.assignee !== assigneeFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.tag.toLowerCase().includes(q) ||
        r.assignee.toLowerCase().includes(q)
      );
    });
  }, [rows, search, tagFilter, assigneeFilter]);

  // گروه‌بندی بر اساس تاریخ (امروز/فردا/این هفته/بعدتر + عقب‌افتاده)
  const groups = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const diff = (iso: string) =>
      Math.round((Date.parse(iso) - Date.parse(todayIso)) / 86400000);
    const buckets = [
      { id: 'past', label: 'عقب‌افتاده', items: [] as typeof filtered },
      { id: 'today', label: 'امروز', items: [] as typeof filtered },
      { id: 'tomorrow', label: 'فردا', items: [] as typeof filtered },
      { id: 'week', label: 'این هفته', items: [] as typeof filtered },
      { id: 'later', label: 'بعدتر', items: [] as typeof filtered },
    ];
    for (const r of filtered) {
      const d = diff(r.iso);
      if (d < 0) buckets[0].items.push(r);
      else if (d === 0) buckets[1].items.push(r);
      else if (d === 1) buckets[2].items.push(r);
      else if (d <= 7) buckets[3].items.push(r);
      else buckets[4].items.push(r);
    }
    return buckets.filter((b) => b.items.length > 0);
  }, [filtered]);

  const toggleSelect = (key: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const bulkShift = () => {
    const byKey = new Map(rows.map((r) => [r.key, r]));
    const selections: { projectId: string; taskId: string }[] = [];
    selected.forEach((k) => {
      const r = byKey.get(k);
      if (r) selections.push({ projectId: r.projectId, taskId: r.taskId });
    });
    if (selections.length > 0) onBulkShiftTasks(selections, 1);
    setSelected(new Set());
  };

  return (
    <div className="space-y-3">
      {/* Tasks List */}
      <div className="bg-slate-900/55 backdrop-blur-2xl border border-white/10 rounded-3xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-400/25 text-indigo-300 flex items-center justify-center shrink-0">
              <ListChecks className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-slate-200">
                لیست وظایف ({toFaNum(filtered.length)} مورد)
              </span>
              <div className="text-[10px] text-slate-500">
                ایمپورت/دانلود اکسل هر ماه حالا کنار همان ماه (آیکون‌ها) است
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="px-3 py-1.5 text-[11px] border rounded-xl focus:outline-none focus:ring-2"
              aria-label="فیلتر پروژه"
            >
              <option value="all">همه پروژه‌ها</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (ماه {toFaNum(p.monthNumber || 1)})
                </option>
              ))}
            </select>
            <select
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
              className="px-3 py-1.5 text-[11px] border rounded-xl focus:outline-none focus:ring-2"
              aria-label="فیلتر تگ"
            >
              <option value="all">همه تگ‌ها</option>
              {tags.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <select
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              className="px-3 py-1.5 text-[11px] border rounded-xl focus:outline-none focus:ring-2"
              aria-label="فیلتر مسئول"
            >
              <option value="all">همه مسئولین</option>
              {assignees.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
            <div className="relative w-48 sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="جستجو در وظایف..."
                className="w-full pr-8 pl-3 py-1.5 text-xs border rounded-xl focus:outline-none focus:ring-2"
              />
            </div>
          </div>
        </div>

        {selected.size > 0 && (
          <div className="px-5 py-2 border-b border-indigo-400/20 bg-indigo-500/10 flex flex-wrap items-center gap-2 text-[10px]">
            <span className="font-bold text-indigo-200">{toFaNum(selected.size)} وظیفه انتخاب شد</span>
            <button
              type="button"
              onClick={bulkShift}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold text-sky-200 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/25 transition-all"
            >
              <ArrowLeftRight className="w-3 h-3" />
              +۱ روز (با وظایف مرتبط)
            </button>
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className="flex items-center gap-1 px-2 py-1 rounded-lg font-bold text-slate-400 hover:text-slate-100 mr-auto"
            >
              <X className="w-3 h-3" />
              لغو انتخاب
            </button>
          </div>
        )}

        <div className="max-h-[520px] overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">موردی پیدا نشد.</div>
          ) : (
            groups.map((g) => (
              <div key={g.id}>
                <div className="sticky top-0 z-10 px-5 py-2 bg-slate-900/95 backdrop-blur border-b border-white/5 flex items-center justify-between">
                  <span className="text-[10px] font-extrabold text-slate-300">{g.label}</span>
                  <span className="text-[10px] text-slate-500">{toFaNum(g.items.length)} وظیفه</span>
                </div>
                <div className="divide-y divide-white/[0.06]">
                  {g.items.map((r) => {
                    const cat = CATEGORIES[r.category];
                    const isSelected = selected.has(r.key);
                    return (
                      <div
                        key={r.key}
                        className={`px-5 py-3 flex items-center justify-between gap-3 transition-colors ${
                          isSelected ? 'bg-indigo-500/[0.07]' : 'hover:bg-white/[0.04]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelect(r.key)}
                            className="w-4 h-4 rounded accent-indigo-500 shrink-0"
                            aria-label={`انتخاب ${r.title}`}
                          />
                          <span className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/5 border border-white/10 text-slate-200">
                            <span className={`w-1.5 h-1.5 rounded-full ${cat.dot}`} />
                            {r.tag}
                          </span>
                          <span className="text-xs sm:text-sm font-medium text-slate-100 truncate">
                            {r.title}
                          </span>
                          {r.assignee && (
                            <span className="hidden lg:inline text-[9px] px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-500 shrink-0">
                              {r.assignee}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="text-xs text-slate-400 font-mono" dir="ltr">
                            {r.jalaliDate}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setShiftDelta(1);
                              setMoveRelated(true);
                              setShiftModal({
                                projectId: r.projectId,
                                taskId: r.taskId,
                                title: r.title,
                                currentDate: r.jalaliDate,
                              });
                            }}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-indigo-300 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-400/20 transition-all active:scale-95"
                            aria-label={`جابه‌جایی ${r.title}`}
                          >
                            <ArrowLeftRight className="w-3 h-3" />
                            <span className="hidden sm:inline">جابه‌جایی</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Shift Task Modal */}
      {shiftModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-fade-in"
          onClick={() => setShiftModal(null)}
        >
          <div
            className="w-full max-w-sm bg-slate-900/95 backdrop-blur-2xl border border-white/15 rounded-3xl shadow-2xl overflow-hidden animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <h3 className="text-sm font-extrabold text-white">جابه‌جایی تاریخ وظیفه</h3>
              <button
                onClick={() => setShiftModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="rounded-2xl bg-white/5 border border-white/10 p-3 text-xs">
                <div className="font-bold text-white">{shiftModal.title}</div>
                <div className="text-slate-400 mt-1">
                  تاریخ فعلی: <span className="font-mono text-slate-200" dir="ltr">{shiftModal.currentDate}</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  تعداد روز جابه‌جایی (مثبت = جلو، منفی = عقب)
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShiftDelta((d) => d - 1)}
                    className="px-3.5 py-2 bg-white/10 hover:bg-white/15 rounded-xl text-sm font-bold text-white"
                  >
                    −۱
                  </button>
                  <input
                    type="number"
                    value={shiftDelta}
                    onChange={(e) => setShiftDelta(Number(e.target.value))}
                    className="flex-1 text-center px-3 py-2 text-sm font-bold border rounded-xl"
                    dir="ltr"
                  />
                  <button
                    type="button"
                    onClick={() => setShiftDelta((d) => d + 1)}
                    className="px-3.5 py-2 bg-white/10 hover:bg-white/15 rounded-xl text-sm font-bold text-white"
                  >
                    +۱
                  </button>
                </div>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer select-none bg-indigo-500/10 border border-indigo-400/25 rounded-2xl p-3">
                <input
                  type="checkbox"
                  checked={moveRelated}
                  onChange={(e) => setMoveRelated(e.target.checked)}
                  className="mt-0.5 rounded border-white/20 text-indigo-500 focus:ring-indigo-500"
                />
                <span>
                  با جابه‌جایی این وظیفه، <strong className="text-white">وظیفه‌های مرتبط</strong> هم جابه‌جا شوند
                </span>
              </label>

              {shiftDelta !== 0 && shiftPreview.length > 0 && (
                <div className="rounded-2xl border border-indigo-400/20 bg-indigo-500/5 p-3 space-y-1.5 max-h-44 overflow-auto">
                  <p className="text-[10px] font-extrabold text-indigo-300">
                    نتیجهٔ پیش‌بینی‌شده — قبل از اعمال
                  </p>
                  {shiftPreview.map((e, i) => (
                    <div key={i} className="flex items-center gap-2 text-[10px]">
                      <span className="shrink-0 text-[9px] font-bold px-1.5 py-0.5 rounded-full border border-indigo-400/30 text-indigo-300 whitespace-nowrap">
                        {SHIFT_RULE_LABELS[e.rule]}
                      </span>
                      <span
                        className="text-slate-300 truncate flex-1"
                        title={e.summary}
                      >
                        {e.title}
                      </span>
                      <span dir="ltr" className="font-mono text-slate-500 shrink-0">
                        {formatJalaliSlash(e.fromIso)} ← {formatJalaliSlash(e.toIso)}
                      </span>
                      <span
                        dir="ltr"
                        className={`font-mono shrink-0 ${e.delta >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}
                      >
                        {e.delta >= 0 ? `+${e.delta}` : e.delta}
                      </span>
                    </div>
                  ))}
                  <p className="text-[9px] text-slate-500">
                    دلیل هر جابه‌جایی کنارش نوشته شده — اگر «درخواست شما» نبود، قوانین جمعه/سقف جلسه/آبشار تریگر شده‌اند.
                  </p>
                </div>
              )}
              {shiftDelta !== 0 && shiftPreview.length === 0 && (
                <p className="text-[10px] text-slate-500">این جابه‌جایی بدون نیاز به اصلاح خودکار اعمال می‌شود.</p>
              )}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  onClick={() => setShiftModal(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 rounded-xl"
                >
                  انصراف
                </button>
                <button
                  onClick={() => {
                    if (shiftDelta !== 0) {
                      onShiftTask(
                        shiftModal.projectId,
                        shiftModal.taskId,
                        shiftDelta,
                        moveRelated
                      );
                    }
                    setShiftModal(null);
                  }}
                  className="px-4 py-2 text-xs font-extrabold text-slate-950 bg-white hover:bg-indigo-100 rounded-xl shadow-lg"
                >
                  اعمال جابه‌جایی
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
