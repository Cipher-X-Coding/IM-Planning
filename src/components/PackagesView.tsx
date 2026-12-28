import React, { useState } from 'react';
import { CalendarDays, Clapperboard, Film, LineChart, Plus, Trash2 } from 'lucide-react';
import { PackageTemplate } from '../types';
import { CATEGORY_LIST, PROJECT_COLORS } from '../data/categories';
import { toFaNum } from '../utils/date';
import { generatePackageTasks } from '../utils/packageGenerator';

interface PackagesViewProps {
  packages: PackageTemplate[];
  onUsePackage: (pkg: PackageTemplate) => void;
  onAddPackage: (pkg: PackageTemplate) => void;
  onDeletePackage: (pkgId: string) => void;
}

export const PackagesView: React.FC<PackagesViewProps> = ({
  packages,
  onUsePackage,
  onAddPackage,
  onDeletePackage,
}) => {
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [contentCount, setContentCount] = useState(12);
  const [shootSessions, setShootSessions] = useState(2);
  const [analysisSessions, setAnalysisSessions] = useState(1);
  const [totalDays, setTotalDays] = useState(40);
  const [color, setColor] = useState(PROJECT_COLORS[1]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const id = `pkg-${Date.now()}`;
    const generatedTasks = generatePackageTasks({
      idPrefix: id,
      totalDays,
      contentCount,
      shootSessions,
      analysisSessions,
    });
    onAddPackage({
      id,
      name: name.trim(),
      description:
        description.trim() ||
        `${toFaNum(contentCount)} محتوا، ${toFaNum(shootSessions)} جلسه ضبط و ${toFaNum(analysisSessions)} جلسه تحلیل در بازه ${toFaNum(totalDays)} روزه`,
      totalDays,
      contentCount,
      shootSessions,
      analysisSessions,
      color,
      tasks: generatedTasks,
    });
    setName('');
    setDescription('');
    setShowCreate(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">مدیریت پکیج‌ها</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            قالب‌های آماده برای ساخت سریع پروژه‌های تولید محتوا
          </p>
        </div>
        <button
          onClick={() => setShowCreate((v) => !v)}
          className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-xl transition-colors"
        >
          <Plus className="w-4 h-4" />
          پکیج جدید
        </button>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4"
        >
          <h3 className="text-sm font-bold text-slate-900">ساخت پکیج جدید</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">نام پکیج</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثلاً: استاندارد، پلاس، VIP"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">توضیحات</label>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="توضیح کوتاه درباره تعداد محتوا و جلسات"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">تعداد محتوا</label>
              <input
                type="number"
                min={1}
                value={contentCount}
                onChange={(e) => setContentCount(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">تعداد جلسه ضبط</label>
              <input
                type="number"
                min={0}
                value={shootSessions}
                onChange={(e) => setShootSessions(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">تعداد جلسه تحلیل</label>
              <input
                type="number"
                min={0}
                value={analysisSessions}
                onChange={(e) => setAnalysisSessions(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">مدت زمان (روز)</label>
              <input
                type="number"
                min={1}
                value={totalDays}
                onChange={(e) => setTotalDays(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">رنگ پکیج</label>
              <div className="flex items-center gap-2 pt-1.5">
                {PROJECT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`w-6 h-6 rounded-full transition-transform ${
                      color === c ? 'scale-110 ring-2 ring-offset-2 ring-slate-400' : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 justify-end">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl"
            >
              ذخیره پکیج
            </button>
          </div>
        </form>
      )}

      {/* Package Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {packages.map((pkg) => {
          const catCounts = CATEGORY_LIST.map((c) => ({
            cat: c,
            count: pkg.tasks.filter((t) => t.category === c.id).length,
          })).filter((x) => x.count > 0);

          return (
            <div
              key={pkg.id}
              className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-4 h-10 rounded-full shrink-0"
                      style={{ backgroundColor: pkg.color }}
                    />
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        پکیج {pkg.name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">{pkg.description}</p>
                    </div>
                  </div>
                  {pkg.id !== 'pkg-economy' && (
                    <button
                      onClick={() => {
                        if (confirm(`پکیج «${pkg.name}» حذف شود؟`)) {
                          onDeletePackage(pkg.id);
                        }
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      title="حذف پکیج"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Meta stats */}
                <div className="grid grid-cols-4 gap-2 mt-4">
                  <div className="bg-slate-50 rounded-xl p-2.5 text-center">
                    <Film className="w-4 h-4 text-slate-500 mx-auto mb-1" />
                    <div className="text-sm font-bold text-slate-900">
                      {toFaNum(pkg.contentCount)}
                    </div>
                    <div className="text-[10px] text-slate-500">محتوا</div>
                  </div>
                  <div className="bg-slate-50 rounded-xl p-2.5 text-center">
                    <Clapperboard className="w-4 h-4 text-slate-500 mx-auto mb-1" />
                    <div className="text-sm font-bold text-slate-900">
                      {toFaNum(pkg.shootSessions)}
                    </div>
                    <div className="text-[10px] text-slate-500">جلسه ضبط</div>
                  </div>
                  <div className="bg-slate-50 rounded-xl p-2.5 text-center">
                    <LineChart className="w-4 h-4 text-slate-500 mx-auto mb-1" />
                    <div className="text-sm font-bold text-slate-900">
                      {toFaNum(pkg.analysisSessions)}
                    </div>
                    <div className="text-[10px] text-slate-500">جلسه تحلیل</div>
                  </div>
                  <div className="bg-slate-50 rounded-xl p-2.5 text-center">
                    <CalendarDays className="w-4 h-4 text-slate-500 mx-auto mb-1" />
                    <div className="text-sm font-bold text-slate-900">
                      {toFaNum(pkg.totalDays)}
                    </div>
                    <div className="text-[10px] text-slate-500">روز</div>
                  </div>
                </div>

                {/* Category breakdown */}
                <div className="flex flex-wrap gap-1.5 mt-4">
                  {catCounts.map(({ cat, count }) => (
                    <span
                      key={cat.id}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${cat.bg} ${cat.text} ${cat.border}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${cat.dot}`} />
                      {cat.label}: {toFaNum(count)}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <span className="text-xs text-slate-500">
                  مجموعاً {toFaNum(pkg.tasks.length)} تسک پیش‌فرض
                </span>
                <button
                  onClick={() => onUsePackage(pkg)}
                  className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-xl transition-colors"
                >
                  ساخت پروژه از این پکیج
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
