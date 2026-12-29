import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { ArrowLeftRight, Download, FileSpreadsheet, Search, X } from 'lucide-react';
import { Project } from '../types';
import { CATEGORIES } from '../data/categories';
import { addDays, formatJalaliSlash, toFaNum } from '../utils/date';
import { buildMizitoRows, downloadMizitoCsv, projectImportKey } from '../utils/mizito';
import { MizitoSyncPanel } from './MizitoSyncPanel';

interface ExcelExportViewProps {
  projects: Project[];
  onShiftTask: (
    projectId: string,
    taskId: string,
    deltaDays: number,
    moveRelated: boolean
  ) => void;
}

export const ExcelExportView: React.FC<ExcelExportViewProps> = ({
  projects,
  onShiftTask,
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

  const rows = useMemo(() => {
    const list: {
      projectId: string;
      taskId: string;
      title: string;
      jalaliDate: string;
      tag: string;
      category: keyof typeof CATEGORIES;
      assignee: string;
      status: string;
      dayOffset: number;
    }[] = [];

    for (const p of projects) {
      if (selectedProjectId !== 'all' && p.id !== selectedProjectId) continue;
      for (const t of p.tasks) {
        const cat = CATEGORIES[t.category];
        const isoDate = addDays(p.startDate, t.dayOffset);
        list.push({
          projectId: p.id,
          taskId: t.id,
          title: `${t.title} - ${p.name}`,
          jalaliDate: formatJalaliSlash(isoDate),
          tag: cat.shortLabel,
          category: t.category,
          assignee: t.assignee || '',
          status: t.done ? 'انجام شده' : 'در انتظار انجام',
          dayOffset: t.dayOffset,
        });
      }
    }

    return list.sort((a, b) => a.dayOffset - b.dayOffset);
  }, [projects, selectedProjectId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.tag.toLowerCase().includes(q) ||
        r.assignee.toLowerCase().includes(q)
    );
  }, [rows, search]);

  const mizitoGroups = useMemo(() => {
    const list =
      selectedProjectId === 'all' ? projects : projects.filter((p) => p.id === selectedProjectId);
    return list.map((p) => ({
      name: p.name,
      key: projectImportKey(p),
      rows: buildMizitoRows(p),
    }));
  }, [projects, selectedProjectId]);

  const mizitoRows = useMemo(() => mizitoGroups.flatMap((g) => g.rows), [mizitoGroups]);

  const exportBaseName =
    selectedProjectId === 'all'
      ? 'mizito-all-projects'
      : `mizito-${
          projects.find((p) => p.id === selectedProjectId)?.name.replace(/\s+/g, '-') || 'project'
        }`;

  const handleDownloadExcel = () => {
    const sheetData = rows.map((r) => ({
      عنوان: r.title,
      'تاریخ شمسی': r.jalaliDate,
      تگ: r.tag,
      مسئول: r.assignee || 'تعیین نشده',
      وضعیت: r.status,
    }));

    const ws = XLSX.utils.json_to_sheet(sheetData);
    ws['!views'] = [{ rightToLeft: true }];
    ws['!cols'] = [{ wch: 40 }, { wch: 15 }, { wch: 12 }, { wch: 22 }, { wch: 16 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'وظایف میزیتو');

    const projName =
      selectedProjectId === 'all'
        ? 'all-projects'
        : projects.find((p) => p.id === selectedProjectId)?.name || 'project';
    XLSX.writeFile(wb, `mizito-${projName.replace(/\s+/g, '-')}.xlsx`);
  };

  return (
    <div className="space-y-5">
      {/* Export Bar */}
      <div className="bg-slate-900/55 backdrop-blur-2xl border border-white/10 rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-400/25 text-emerald-400 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-white">
              خروجی اکسل برای میزیتو
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              ستون‌ها: عنوان، تاریخ شمسی، تگ، مسئول، وضعیت
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="px-3.5 py-2 text-xs sm:text-sm border rounded-xl focus:outline-none focus:ring-2"
          >
            <option value="all">همه پروژه‌ها</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (ماه {toFaNum(p.monthNumber || 1)})
              </option>
            ))}
          </select>

          <button
            onClick={handleDownloadExcel}
            disabled={rows.length === 0}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs sm:text-sm font-extrabold rounded-xl shadow-lg shadow-emerald-500/20 transition-all hover:-translate-y-0.5 active:scale-95"
          >
            <Download className="w-4 h-4" />
            <span>دانلود اکسل (.xlsx)</span>
          </button>

          <button
            onClick={() => downloadMizitoCsv(mizitoRows, exportBaseName)}
            disabled={!mizitoRows.length}
            className="flex items-center gap-2 px-4 py-2 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/25 disabled:opacity-40 text-sky-200 text-xs sm:text-sm font-bold rounded-xl transition-all active:scale-95"
          >
            <Download className="w-4 h-4" />
            <span>CSV قالب میزیتو</span>
          </button>
        </div>
      </div>

      <MizitoSyncPanel groups={mizitoGroups} />

      {/* Tasks List */}
      <div className="bg-slate-900/55 backdrop-blur-2xl border border-white/10 rounded-3xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-bold text-slate-200">
            لیست وظایف ({toFaNum(filtered.length)} مورد)
          </span>
          <div className="relative w-full sm:w-64">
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

        <div className="divide-y divide-white/[0.06] max-h-[520px] overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              موردی پیدا نشد.
            </div>
          ) : (
            filtered.map((r) => {
              const cat = CATEGORIES[r.category];
              return (
                <div
                  key={r.taskId}
                  className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.04] transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/5 border border-white/10 text-slate-200">
                      <span className={`w-1.5 h-1.5 rounded-full ${cat.dot}`} />
                      {r.tag}
                    </span>
                    <span className="text-xs sm:text-sm font-medium text-slate-100 truncate">
                      {r.title}
                    </span>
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
                    >
                      <ArrowLeftRight className="w-3 h-3" />
                      <span className="hidden sm:inline">جابه‌جایی</span>
                    </button>
                  </div>
                </div>
              );
            })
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
