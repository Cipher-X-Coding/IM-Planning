import React, { useState } from 'react';
import { X } from 'lucide-react';
import { PackageTemplate } from '../types';
import { CATEGORIES, PROJECT_COLORS } from '../data/categories';
import {
  JALALI_MONTHS,
  addDays,
  formatJalaliSlash,
  gregorianToJalali,
  jalaliToGregorianIso,
  toFaNum,
  todayIso,
} from '../utils/date';
import { formatContentCode, isSlideContent } from '../utils/packageGenerator';

interface NewProjectModalProps {
  packages: PackageTemplate[];
  onClose: () => void;
  onCreate: (data: {
    name: string;
    client: string;
    packageId: string;
    startDate: string;
    monthNumber: number;
    reelsPerSlide: number;
    color: string;
  }) => void;
}

export const NewProjectModal: React.FC<NewProjectModalProps> = ({
  packages,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [client, setClient] = useState('');
  const [packageId, setPackageId] = useState(packages[0]?.id || '');
  const [initY, initM, initD] = todayIso().split('-').map(Number);
  const [defaultJy, defaultJm, defaultJd] = gregorianToJalali(initY, initM, initD);
  const [jYear, setJYear] = useState(defaultJy);
  const [jMonth, setJMonth] = useState(defaultJm);
  const [jDay, setJDay] = useState(defaultJd);
  const [monthNumber, setMonthNumber] = useState(1);
  const [reelsPerSlide, setReelsPerSlide] = useState(3);
  const [addFourDays, setAddFourDays] = useState(false);
  const [color, setColor] = useState(PROJECT_COLORS[0]);
  const [startMode, setStartMode] = useState<'normal' | 'shoot' | 'publish'>('normal');

  const maxDayInMonth = jMonth <= 6 ? 31 : jMonth <= 11 ? 30 : 29;
  const safeJDay = Math.min(jDay, maxDayInMonth);
  const selectedPkg = packages.find((p) => p.id === packageId) || packages[0];
  const contentCount = selectedPkg?.contentCount || 1;
  const firstCode = formatContentCode(monthNumber, 1);
  const lastCode = formatContentCode(monthNumber, contentCount);
  const slidePositions = Array.from({ length: contentCount }, (_, i) => i + 1).filter((n) =>
    isSlideContent(n, reelsPerSlide)
  );

  const isShootTask = (title: string, category: string) =>
    category === 'shoot' &&
    title.includes('جلسه ضبط') &&
    !title.includes('یادآوری') &&
    !title.includes('فیدبک') &&
    !title.includes('هماهنگی') &&
    !title.includes('آماده');

  const shootOffsets = (selectedPkg?.tasks || [])
    .filter((t) => isShootTask(t.title, t.category))
    .map((t) => t.dayOffset);
  const firstShootOffset = shootOffsets.length > 0 ? Math.min(...shootOffsets) : 5;

  const publishOffsets = (selectedPkg?.tasks || [])
    .filter((t) => t.category === 'publish')
    .map((t) => t.dayOffset);
  const firstPublishOffset = publishOffsets.length > 0 ? Math.min(...publishOffsets) : 11;

  const anchorOffset = startMode === 'shoot' ? firstShootOffset : startMode === 'publish' ? firstPublishOffset : 0;
  const anchorIso = jalaliToGregorianIso(jYear, jMonth, safeJDay);
  const computedStart =
    startMode === 'normal'
      ? addFourDays
        ? addDays(anchorIso, 4)
        : anchorIso
      : addDays(anchorIso, -anchorOffset);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !packageId) return;
    onCreate({
      name: name.trim(),
      client: client.trim() || name.trim(),
      packageId,
      startDate: computedStart,
      monthNumber: Math.max(1, Number(monthNumber) || 1),
      reelsPerSlide: Math.max(1, Number(reelsPerSlide) || 3),
      color,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-slate-900/90 backdrop-blur-2xl border border-white/15 rounded-3xl shadow-2xl overflow-hidden animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 shrink-0">
          <h2 className="text-base font-extrabold text-white">ساخت پروژه جدید</h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* ستون اول: اطلاعات پروژه */}
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  نام پروژه
                </label>
                <input
                  required
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثلاً: بانک ویلا"
                  className="w-full px-3.5 py-2.5 text-sm border rounded-xl focus:outline-none focus:ring-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    پکیج
                  </label>
                  <select
                    value={packageId}
                    onChange={(e) => setPackageId(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border rounded-xl focus:outline-none focus:ring-2"
                  >
                    {packages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    ماه همکاری
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    required
                    value={monthNumber}
                    onChange={(e) => setMonthNumber(Number(e.target.value))}
                    className="w-full px-3 py-2.5 text-sm border rounded-xl focus:outline-none focus:ring-2"
                  />
                </div>
              </div>

              <div className="rounded-2xl bg-indigo-500/10 border border-indigo-400/25 p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between text-indigo-200">
                  <span>کد محتواها:</span>
                  <span className="font-mono font-bold text-white" dir="ltr">
                    {firstCode} … {lastCode}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                  <span className="text-slate-300">هر چند تا ریل، یک اسلایدی برود؟</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={reelsPerSlide}
                    onChange={(e) => setReelsPerSlide(Number(e.target.value))}
                    className="w-16 px-2 py-1 text-center text-xs font-bold border rounded-lg"
                  />
                </div>
                <div className="text-[11px] text-indigo-300">
                  محتواهای اسلایدی:{' '}
                  <span className="font-bold text-white">
                    {slidePositions.length > 0 ? slidePositions.join('، ') : '—'}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  نام مشتری / برند (اختیاری)
                </label>
                <input
                  value={client}
                  onChange={(e) => setClient(e.target.value)}
                  placeholder="اختیاری"
                  className="w-full px-3.5 py-2.5 text-sm border rounded-xl focus:outline-none focus:ring-2"
                />
              </div>
            </div>

            {/* ستون دوم: زمان‌بندی و رنگ */}
            <div className="space-y-4">

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              روش شروع پروژه
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'normal', label: 'شروع نرمال', hint: 'روز ۰ = ارسال تقویم' },
                  { id: 'shoot', label: 'از تاریخ ضبط اول', hint: 'مبدأ = اولین جلسه ضبط' },
                  { id: 'publish', label: 'از تاریخ انتشار اول', hint: 'مبدأ = اولین انتشار' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStartMode(opt.id)}
                  className={`px-2 py-2 rounded-xl border text-[11px] font-bold leading-tight transition-colors ${
                    startMode === opt.id
                      ? 'bg-blue-600/25 border-blue-500/60 text-blue-200'
                      : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {opt.label}
                  <span className="block text-[9px] font-normal opacity-75 mt-0.5">{opt.hint}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              {startMode === 'normal'
                ? 'تاریخ شروع (شمسی - روز ۰)'
                : startMode === 'shoot'
                ? 'تاریخ اولین جلسه ضبط (شمسی)'
                : 'تاریخ اولین انتشار محتوا (شمسی)'}
            </label>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={safeJDay}
                onChange={(e) => setJDay(Number(e.target.value))}
                className="px-2.5 py-2.5 text-sm border rounded-xl"
              >
                {Array.from({ length: maxDayInMonth }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    {toFaNum(d)}
                  </option>
                ))}
              </select>
              <select
                value={jMonth}
                onChange={(e) => setJMonth(Number(e.target.value))}
                className="px-2.5 py-2.5 text-sm border rounded-xl"
              >
                {JALALI_MONTHS.map((mName, idx) => (
                  <option key={mName} value={idx + 1}>
                    {mName}
                  </option>
                ))}
              </select>
              <select
                value={jYear}
                onChange={(e) => setJYear(Number(e.target.value))}
                className="px-2.5 py-2.5 text-sm border rounded-xl"
              >
                {[defaultJy - 1, defaultJy, defaultJy + 1, defaultJy + 2].map((y) => (
                  <option key={y} value={y}>
                    {toFaNum(y)}
                  </option>
                ))}
              </select>
            </div>
            <div className="mt-2 px-3 py-2 rounded-xl bg-slate-800/80 border border-slate-700 text-[11px] text-slate-300 space-y-1">
              <div className="flex items-center justify-between">
                <span>تاریخ شروع برنامه (روز ۰):</span>
                <span className="font-bold text-white">{formatJalaliSlash(computedStart)}</span>
              </div>
              {startMode !== 'normal' && (
                <div className="flex items-center justify-between">
                  <span>{startMode === 'shoot' ? 'اولین جلسه ضبط:' : 'اولین انتشار:'}</span>
                  <span className="font-bold text-blue-300">{formatJalaliSlash(anchorIso)}</span>
                </div>
              )}
            </div>
          </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  رنگ پروژه
                </label>
                <div className="flex items-center gap-2.5">
                  {PROJECT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={`w-7 h-7 rounded-full transition-all ${
                        color === c ? 'scale-110 ring-2 ring-offset-2 ring-offset-slate-900 ring-white' : 'opacity-70 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              {startMode === 'normal' && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-800/80 border border-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={addFourDays}
                    onChange={(e) => setAddFourDays(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded accent-blue-500 cursor-pointer"
                  />
                  <span className="text-xs font-semibold text-slate-200 leading-relaxed">
                    افزودن ۴ روز به شروع پروژه
                    <span className="block text-[11px] font-normal text-slate-400">
                      تاریخ شروع پروژه ۴ روز جلوتر می‌رود تا سناریونویسی از روز پنجم آغاز شود.
                    </span>
                  </span>
                </label>
              )}

            </div>
          </div>

          {/* پیش‌نمایش زندهٔ وظیفه‌هایی که ساخته می‌شود */}
          <details className="rounded-2xl border border-white/10 bg-white/[0.03] group">
            <summary className="px-4 py-2.5 flex items-center justify-between gap-2 text-[11px] font-bold text-slate-300 hover:text-white cursor-pointer select-none">
              <span>
                پیش‌نمایش وظیفه‌ها ({toFaNum(selectedPkg?.tasks.length || 0)} وظیفه)
              </span>
              <span className="text-[9px] font-normal text-slate-500 group-open:hidden">
                لمس برای دیدن فهرست
              </span>
            </summary>
            <div className="border-t border-white/5 max-h-44 overflow-y-auto divide-y divide-white/[0.05]">
              {(selectedPkg?.tasks || []).slice(0, 25).map((t, i) => (
                <div key={i} className="flex items-center justify-between gap-2 px-4 py-1.5">
                  <span className="text-[10px] text-slate-200 truncate">{t.title}</span>
                  <span className="shrink-0 text-[9px] text-slate-500 font-mono">
                    {CATEGORIES[t.category]?.shortLabel || t.category} · روز +{toFaNum(t.dayOffset)}
                  </span>
                </div>
              ))}
              {(selectedPkg?.tasks.length || 0) > 25 && (
                <div className="px-4 py-1.5 text-[9px] text-slate-500">
                  و {toFaNum((selectedPkg?.tasks.length || 0) - 25)} وظیفهٔ دیگر…
                </div>
              )}
            </div>
          </details>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-xs font-semibold text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 rounded-xl transition-colors"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 text-xs font-extrabold text-slate-950 bg-white hover:bg-indigo-100 rounded-xl shadow-lg transition-all active:scale-95"
            >
              ایجاد پروژه
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
