/**
 * تنظیمات میزیتوِ مخصوص هر ماه (پروژه):
 *  - تعیین مسئولین (تطبیق نقش ← عضو میزیتو) و برچسب‌ها، همان‌جا برای همین ماه،
 *  - دکمه‌های «ایمپورت این ماه»، «دانلود اکسل» و «CSV» — همه داخل همین پنجره،
 *  تا دیگر هیچ بخش جداگانه‌ای لازم نباشد.
 * توکن و نگاشت‌ها در سطح مرورگر (localStorage) اشتراکی هستند.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileDown,
  FileText,
  Link2,
  Loader2,
  RefreshCw,
  Rocket,
  Tag,
  TriangleAlert,
  Users,
  X,
} from 'lucide-react';
import { Project } from '../types';
import { toFaNum, formatJalaliSlash } from '../utils/date';
import {
  autoMapAssignees,
  autoMapLabels,
  buildMizitoRows,
  downloadMizitoCsv,
  downloadMizitoWorkbook,
  extractMizitoLabels,
  fetchMizitoLabels,
  fetchMizitoUsers,
  loadMizitoLabelMap,
  loadMizitoToken,
  loadMizitoUserMap,
  saveMizitoLabelMap,
  saveMizitoToken,
  saveMizitoUserMap,
  splitAssignees,
  testMizitoConnection,
  type MizitoIdentity,
  type MizitoLabelRef,
  type MizitoUser,
} from '../utils/mizito';

interface MizitoMonthModalProps {
  project: Project | null;
  onClose: () => void;
  /** باز کردن جادوگر ایمپورت یک‌مرحله‌ای برای همین ماه */
  onImport: (project: Project) => void;
}

export const MizitoMonthModal: React.FC<MizitoMonthModalProps> = ({ project, onClose, onImport }) => {
  const [identity, setIdentity] = useState<MizitoIdentity | null>(null);
  const [token, setToken] = useState(() => loadMizitoToken());
  const [busy, setBusy] = useState(false);
  const [loadingLists, setLoadingLists] = useState(false);
  const [error, setError] = useState('');
  const [users, setUsers] = useState<MizitoUser[]>([]);
  const [labels, setLabels] = useState<MizitoLabelRef[]>([]);
  const [userMap, setUserMap] = useState<Record<string, string>>(() => loadMizitoUserMap());
  const [labelMap, setLabelMap] = useState<Record<string, string>>(() => loadMizitoLabelMap());

  const rows = useMemo(() => (project ? buildMizitoRows(project) : []), [project]);
  const people = useMemo(
    () => Array.from(new Set(rows.flatMap((r) => splitAssignees(r.people)))).sort(),
    [rows]
  );
  const fileLabels = useMemo(
    () => Array.from(new Set(rows.flatMap((r) => splitAssignees(r.label)))).sort(),
    [rows]
  );
  const baseName = project
    ? `mizito-${project.name.replace(/\s+/g, '-')}-ماه-${project.monthNumber || 1}`
    : 'mizito';

  const connect = useCallback(
    async (silent = false) => {
      if (!token.trim()) {
        if (!silent) setError('ابتدا توکن را وارد کنید.');
        return;
      }
      setBusy(true);
      setError('');
      try {
        saveMizitoToken(token.trim());
        const who = await testMizitoConnection();
        const u = await fetchMizitoUsers();
        let l: MizitoLabelRef[] = [];
        try {
          l = extractMizitoLabels(await fetchMizitoLabels());
        } catch {
          /* برچسب‌ها اختیاری‌اند */
        }
        setIdentity(who);
        setUsers(u);
        setLabels(l);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'اتصال برقرار نشد.');
      } finally {
        setBusy(false);
      }
    },
    [token]
  );

  // اگر توکن ذخیره‌شده باشد، هنگام باز شدن خودکار وصل شو
  useEffect(() => {
    if (project && token.trim() && !identity) {
      connect(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id]);

  const refreshLists = useCallback(async () => {
    setLoadingLists(true);
    setError('');
    try {
      const u = await fetchMizitoUsers();
      setUsers(u);
      try {
        setLabels(extractMizitoLabels(await fetchMizitoLabels()));
      } catch {
        /* برچسب اختیاری است */
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'دریافت لیست‌ها ناموفق بود.');
    } finally {
      setLoadingLists(false);
    }
  }, []);

  // تطبیق خودکار شکاف‌ها (انتخاب‌های دستی کاربر حفظ می‌شود)
  useEffect(() => {
    if (!identity) return;
    if (users.length) {
      const auto = autoMapAssignees(people, users);
      setUserMap((prev) => {
        const next = { ...auto, ...prev };
        saveMizitoUserMap(next);
        return next;
      });
    }
    if (labels.length) {
      const auto = autoMapLabels(fileLabels, labels);
      setLabelMap((prev) => {
        const next = { ...auto, ...prev };
        saveMizitoLabelMap(next);
        return next;
      });
    }
  }, [identity, users.length, labels.length, people, fileLabels]);

  if (!project) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-fade-in"
      onClick={onClose}
      dir="rtl"
    >
      <div
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-slate-900/95 backdrop-blur-2xl border border-white/15 rounded-3xl shadow-2xl animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* نوار گرادیانی */}
        <div className="h-1.5 rounded-t-3xl bg-gradient-to-r from-violet-500 via-indigo-500 to-sky-500" />

        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-violet-500/15 border border-violet-400/30 text-violet-300 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-white truncate">
                تنظیمات میزیتو «{project.name}» — ماه {toFaNum(project.monthNumber || 1)}
              </h3>
              <p className="text-[10px] text-slate-400 mt-0.5" dir="ltr">
                {formatJalaliSlash(project.startDate)}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-[10px] text-slate-400 leading-relaxed">
            مسئولین و برچسب‌های این ماه را همین‌جا یک‌بار وصل کنید؛ انتخاب‌ها ذخیره می‌شوند و دفعه‌های بعد
            خودکار اعمال می‌شوند. بعدش فقط روی دکمهٔ 🚀 در ردیف ماه بزنید و پروژه یکجا ساخته می‌شود.
          </p>

          {/* اتصال */}
          {!identity ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 space-y-2">
              <label className="block text-[11px] font-semibold text-slate-300">
                توکن میزیتو (یک‌بار لازم است)
              </label>
              <input
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="از کنسول مرورگر: copy(localStorage.token)"
                dir="ltr"
                className="w-full px-3.5 py-2 text-xs font-mono border border-white/10 bg-white/5 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-400/50"
              />
              <button
                type="button"
                onClick={() => connect(false)}
                disabled={busy || !token.trim()}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-black text-white bg-gradient-to-l from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500 disabled:opacity-40"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
                {busy ? 'در حال اتصال…' : 'اتصال به میزیتو'}
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-[11px] font-bold text-emerald-300">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                متصل به میزیتو — {toFaNum(users.length)} کاربر، {toFaNum(labels.length)} برچسب
              </span>
              <button
                type="button"
                onClick={refreshLists}
                disabled={loadingLists}
                className="flex items-center gap-1 text-[10px] text-emerald-200/80 hover:text-emerald-100"
              >
                {loadingLists ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                بروزرسانی لیست
              </button>
            </div>
          )}

          {loadingLists && users.length === 0 && (
            <div className="space-y-1.5 animate-pulse" aria-hidden>
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-7 rounded-lg bg-white/5" />
              ))}
            </div>
          )}

          {/* مسئولین این ماه */}
          {identity && people.length > 0 && (
            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 space-y-2">
              <header className="flex items-center gap-1.5 text-[11px] font-bold text-slate-200">
                <Users className="w-3.5 h-3.5 text-indigo-300" />
                مسئولین این ماه ({toFaNum(people.length)} نقش)
              </header>
              <div className="max-h-40 overflow-y-auto divide-y divide-white/[0.06] rounded-xl border border-white/5">
                {people.map((p) => (
                  <div key={p} className="flex items-center justify-between gap-2 px-2.5 py-1.5">
                    <span className="text-[11px] text-slate-200 truncate">{p}</span>
                    <select
                      value={userMap[p] || ''}
                      onChange={(e) => {
                        const next = { ...userMap, [p]: e.target.value };
                        setUserMap(next);
                        saveMizitoUserMap(next);
                      }}
                      className="w-40 px-2 py-1 text-[10px] border border-white/10 bg-slate-900 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-400/50"
                    >
                      <option value="">هیچکدام</option>
                      {users.map((u) => (
                        <option key={u._id} value={u._id}>
                          {(u.first_name || '') + ' ' + (u.last_name || '')}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* برچسب‌های این ماه */}
          {identity && fileLabels.length > 0 && (
            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 space-y-2">
              <header className="flex items-center gap-1.5 text-[11px] font-bold text-slate-200">
                <Tag className="w-3.5 h-3.5 text-violet-300" />
                برچسب‌های این ماه ({toFaNum(fileLabels.length)} برچسب)
              </header>
              {labels.length === 0 ? (
                <p className="text-[10px] text-slate-400 leading-relaxed px-1">
                  لیست برچسب‌های میزیتو دریافت نشد؛ با «بروزرسانی لیست» دوباره تلاش کنید.
                </p>
              ) : (
                <div className="max-h-40 overflow-y-auto divide-y divide-white/[0.06] rounded-xl border border-white/5">
                  {fileLabels.map((l) => (
                    <div key={l} className="flex items-center justify-between gap-2 px-2.5 py-1.5">
                      <span className="text-[11px] text-slate-200 truncate">{l}</span>
                      <select
                        value={labelMap[l] || ''}
                        onChange={(e) => {
                          const next = { ...labelMap, [l]: e.target.value };
                          setLabelMap(next);
                          saveMizitoLabelMap(next);
                        }}
                        className="w-40 px-2 py-1 text-[10px] border border-white/10 bg-slate-900 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-400/50"
                      >
                        <option value="">هیچکدام</option>
                        {labels.map((it) => (
                          <option key={it.id} value={it.id}>
                            {it.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {error && (
            <p className="text-[11px] font-semibold text-rose-300 bg-rose-500/10 border border-rose-400/25 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          {/* اکشن‌ها */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onImport(project)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-2xl text-[11px] font-black text-white bg-gradient-to-l from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500 shadow-lg shadow-indigo-600/30 transition-all active:scale-95"
            >
              <Rocket className="w-4 h-4" />
              ایمپورت این ماه به میزیتو
            </button>
            <button
              type="button"
              onClick={() => downloadMizitoWorkbook(rows, baseName)}
              title="فایل ۶ ستونی برای ویزارد میزیتو"

              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-[10px] font-bold text-emerald-200 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-400/25 transition-all active:scale-95"
            >
              <FileDown className="w-3.5 h-3.5" />
              فایل میزیتو (قالب ایمپورت)
            </button>
            <button
              type="button"
              onClick={() => downloadMizitoCsv(rows, baseName)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-[10px] font-bold text-sky-200 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-400/25 transition-all active:scale-95"
            >
              <FileText className="w-3.5 h-3.5" />
              CSV قالب میزیتو
            </button>
          </div>

          <p className="text-[9px] text-amber-200/70 leading-relaxed flex items-start gap-1 border-t border-amber-400/10 pt-2">
            <TriangleAlert className="w-3 h-3 shrink-0 mt-0.5" />
            این مسیر از API غیررسمی میزیتو اجرا می‌شود؛ با آپدیت میزیتو ممکن است تغییر کند.
          </p>
        </div>
      </div>
    </div>
  );
};
