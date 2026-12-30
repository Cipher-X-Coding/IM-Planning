/**
 * ایمپورت یک‌مرحله‌ای به میزیتو — برای نیروی مبتدی.
 * یک دکمه: اتصال (یک‌بار) ← تطبیق اعضا/برچسب‌ها (از پیش پر شده) ← ساخت پروژه و وظایف.
 * همهٔ مراحل داخل همین پنجره انجام می‌شود؛ هیچ چیز نیازی به کپی/Paste ندارد.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  Link2,
  Loader2,
  RefreshCw,
  Rocket,
  Tag,
  TriangleAlert,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  autoMapAssignees,
  autoMapLabels,
  describePrepared,
  extractMizitoLabels,
  fetchMizitoLabels,
  fetchMizitoUsers,
  loadMizitoLabelMap,
  loadMizitoToken,
  loadMizitoUserMap,
  mizitoBulkImport,
  mizitoPrepareImport,
  recordImport,
  saveMizitoLabelMap,
  saveMizitoToken,
  saveMizitoUserMap,
  splitAssignees,
  testMizitoConnection,
  uploadMizitoWorkbook,
  type MizitoIdentity,
  type MizitoLabelRef,
  type MizitoUser,
} from '../utils/mizito';
import { toFaNum } from '../utils/date';

export interface MizitoGroup {
  /** نام پروژه در مسترپلن -> عنوان پروژه در میزیتو */
  name: string;
  /** کلید پروژه برای سابقه ایمپورت */
  key: string;
  rows: import('../utils/mizito').MizitoRow[];
}

interface MizitoImportWizardProps {
  open: boolean;
  onClose: () => void;
  groups: MizitoGroup[];
  identity: MizitoIdentity | null;
  mizitoUsers: MizitoUser[];
  mizitoLabels: MizitoLabelRef[];
  onConnected: (identity: MizitoIdentity, users: MizitoUser[], labels: MizitoLabelRef[]) => void;
  onMessage?: (text: string, kind: 'ok' | 'error') => void;
}

type WizardStep = 'connect' | 'map' | 'running' | 'done';
type RunPhase = 'wait' | 'upload' | 'prepare' | 'import' | 'done' | 'error';

interface GroupRun {
  name: string;
  tasks: number;
  phase: RunPhase;
  hint?: string;
  error?: string;
}

const PHASE_TEXT: Record<RunPhase, string> = {
  wait: 'در صف',
  upload: 'در حال آپلود فایل…',
  prepare: 'در حال پیش‌نمایش…',
  import: 'در حال ساخت پروژه…',
  done: 'ساخته شد',
  error: 'خطا',
};

export const MizitoImportWizard: React.FC<MizitoImportWizardProps> = ({
  open,
  onClose,
  groups,
  identity,
  mizitoUsers,
  mizitoLabels,
  onConnected,
  onMessage,
}) => {
  const [step, setStep] = useState<WizardStep>(identity ? 'map' : 'connect');
  const [token, setToken] = useState(() => loadMizitoToken());
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState('');
  const [users, setUsers] = useState<MizitoUser[]>(mizitoUsers);
  const [labels, setLabels] = useState<MizitoLabelRef[]>(mizitoLabels);
  const [loadingLists, setLoadingLists] = useState(false);
  const [userMap, setUserMap] = useState<Record<string, string>>(() => loadMizitoUserMap());
  const [labelMap, setLabelMap] = useState<Record<string, string>>(() => loadMizitoLabelMap());
  const [runs, setRuns] = useState<GroupRun[]>([]);
  const [doneTitles, setDoneTitles] = useState<string[]>([]);
  const [doneStats, setDoneStats] = useState<{
    members: number;
    labels: number;
    unmappedPeople: number;
    unmappedLabels: number;
  } | null>(null);

  const single = groups.length === 1 ? groups[0].name : '';
  const [titleInput, setTitleInput] = useState(single);
  useEffect(() => setTitleInput(single), [single]);

  const rows = useMemo(() => groups.flatMap((g) => g.rows), [groups]);
  const people = useMemo(
    () => Array.from(new Set(rows.flatMap((r) => splitAssignees(r.people)))).sort(),
    [rows]
  );
  const fileLabels = useMemo(
    () => Array.from(new Set(rows.flatMap((r) => splitAssignees(r.label)))).sort(),
    [rows]
  );

  // بازشدن جادوگر: وضعیت را ریست کن و فهرست‌ها را کامل کن
  useEffect(() => {
    if (!open) return;
    setStep(identity ? 'map' : 'connect');
    setError('');
    setRuns([]);
    setDoneTitles([]);
    setUsers(mizitoUsers);
    setLabels(mizitoLabels);
    if (identity && (mizitoUsers.length === 0 || mizitoLabels.length === 0)) {
      refreshLists();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // تطبیق خودکار برای جاهایی که هنوز چیزی انتخاب نشده
  useEffect(() => {
    if (!open || step !== 'map') return;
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, step, users.length, labels.length]);

  const refreshLists = useCallback(async () => {
    setLoadingLists(true);
    setError('');
    try {
      const u = await fetchMizitoUsers();
      setUsers(u);
      try {
        const raw = await fetchMizitoLabels();
        setLabels(extractMizitoLabels(raw));
      } catch {
        /* برچسب اختیاری است */
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'دریافت فهرست‌های میزیتو ناموفق بود.');
    } finally {
      setLoadingLists(false);
    }
  }, []);

  // اگر توکن ذخیره شده باشد، هنگام باز شدن خودکار وصل شو
  const connectRef = useRef<() => void>(() => {});
  const autoTried = useRef(false);
  useEffect(() => {
    if (open && !identity && !autoTried.current && loadMizitoToken().trim()) {
      autoTried.current = true;
      connectRef.current();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const connect = useCallback(async () => {
    setError('');
    if (!token.trim()) {
      setError('ابتدا توکن را وارد کنید.');
      return;
    }
    setConnecting(true);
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
      setUsers(u);
      setLabels(l);
      onConnected(who, u, l);
      onMessage?.('اتصال به میزیتو برقرار شد.', 'ok');
      setStep('map');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'اتصال برقرار نشد.');
    } finally {
      setConnecting(false);
    }
  }, [token, onConnected, onMessage]);

  connectRef.current = connect;

  const startImport = useCallback(async (retryOnlyFailed = false) => {
    setError('');
    const title = single ? titleInput.trim() || single : '';
    setStep('running');
    setRuns((prev) =>
      retryOnlyFailed && prev.length === groups.length
        ? prev.map((r) => (r.phase === 'done' ? r : { ...r, phase: 'wait', error: undefined }))
        : groups.map((g) => ({ name: g.name, tasks: g.rows.length, phase: 'wait' }))
    );
    const done: string[] = [];
    // عنوان‌های پروژه‌هایی که قبلاً ساخته شده‌اند (فقط در تلاش دوباره)
    if (retryOnlyFailed) {
      runs.forEach((r, i) => {
        if (r.phase === 'done') done.push(single ? title || groups[i].name : groups[i].name);
      });
    }
    try {
      for (let i = 0; i < groups.length; i++) {
        const g = groups[i];
        // پروژه‌هایی که قبلاً ساخته شده‌اند را دوباره نساز (جلوگیری از دبل شدن)
        if (retryOnlyFailed && runs[i]?.phase === 'done') continue;
        const patch = (p: Partial<GroupRun>) =>
          setRuns((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...p } : r)));
        patch({ phase: 'upload' });
        const slug = g.name.replace(/\s+/g, '-') || 'project';
        const up = await uploadMizitoWorkbook(g.rows, `mizito-${slug}`);
        patch({ phase: 'prepare' });
        const prepared = await mizitoPrepareImport(up.contentId, 'excel');
        patch({ hint: describePrepared(prepared).hint });
        patch({ phase: 'import' });
        const res = await mizitoBulkImport({
          contentId: up.contentId,
          importType: 'excel',
          projectTitle: (single ? title : g.name).trim() || g.name,
          memberAssign: userMap,
          labelAssign: labelMap,
          fieldIndexes: [0, 1, 2, 3, 4, 5],
          kanbanDoneListTitle: 'انجام شده',
        });
        if (res.imported === false) {
          throw new Error('میزیتو ساخت پروژه را رد کرد. متن کنسول/پنل را بررسی کنید.');
        }
        patch({ phase: 'done' });
        recordImport(g.key, g.rows.length);
        done.push(single ? title || g.name : g.name);
      }
      setDoneTitles(done);
      setDoneStats({
        members: Object.values(userMap).filter(Boolean).length,
        labels: Object.values(labelMap).filter(Boolean).length,
        unmappedPeople: people.filter((p) => !userMap[p]).length,
        unmappedLabels: fileLabels.filter((l) => !labelMap[l]).length,
      });
      setStep('done');
      onMessage?.('ایمپورت یک‌مرحله‌ای انجام شد.', 'ok');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطای نامشخص';
      setRuns((prev) =>
        prev.map((r, idx) => (r.phase !== 'done' && r.phase !== 'wait' ? { ...r, phase: 'error', error: msg } : r))
      );
      setError(msg);
      onMessage?.('ایمپورت ناموفق بود.', 'error');
    }
  }, [groups, single, titleInput, userMap, labelMap, onMessage, runs, people, fileLabels]);

  if (!open) return null;

  const taskCount = rows.length;
  const projectChips = groups.map((g) => g.name);

  const summaryBar = (
    <div className="flex flex-wrap items-center gap-2 text-[10px]">
      <span className="px-2.5 py-1 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-indigo-200 font-bold">
        {toFaNum(taskCount)} وظیفه
      </span>
      <span className="px-2.5 py-1 rounded-full bg-violet-500/15 border border-violet-400/30 text-violet-200 font-bold">
        {toFaNum(groups.length)} پروژه: {projectChips.join('، ')}
      </span>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4" dir="rtl" role="dialog" aria-modal="true">
      <button
        aria-label="بستن"
        className="absolute inset-0 bg-black/70 backdrop-blur-sm cursor-default"
        onClick={step === 'running' ? undefined : onClose}
      />
      <div className="relative w-[min(560px,94vw)] max-h-[88vh] overflow-y-auto rounded-3xl border border-white/15 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-950 shadow-2xl shadow-indigo-950/40 text-slate-100">
        {/* نوار گرادیانی بالا */}
        <div className="h-1.5 rounded-t-3xl bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500" />

        {/* هدر */}
        <div className="flex items-start justify-between gap-3 px-5 pt-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-600/40 flex items-center justify-center shrink-0">
              <Rocket className="w-6 h-6 text-white" />
            </div>
            <div>
              <h2 className="text-sm font-black text-white">ایمپورت یک‌مرحله‌ای به میزیتو</h2>
              <p className="text-[10px] text-slate-400 mt-0.5 leading-relaxed">
                اتصال ← تطبیق ← ساخت پروژه؛ همه پشت همین یک پنجره
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={step === 'running'}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/5 disabled:opacity-40 disabled:cursor-not-allowed"
            aria-label="بستن پنجره"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pb-5 pt-3 space-y-4">
          {summaryBar}

          {/* مرحلهٔ اتصال (فقط اولین بار) */}
          {step === 'connect' && (
            <div className="space-y-3">
              <label className="block text-[11px] font-semibold text-slate-300">
                توکن میزیتو (فقط یک‌بار لازم است)
              </label>
              <input
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="از کنسول مرورگر: copy(localStorage.token)"
                dir="ltr"
                autoFocus
                className="w-full px-3.5 py-2.5 text-xs font-mono border border-white/10 bg-white/5 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-400/50"
              />
              <p className="text-[10px] text-slate-500 leading-relaxed">
                در تبِ لاگین‌شده میزیتو F12 را بزنید، Console و دستور{' '}
                <code dir="ltr" className="font-mono text-slate-300">copy(localStorage.token)</code> را اجرا کنید و
                همین‌جا Paste کنید. توکن فقط در همین مرورگر ذخیره می‌شود.
              </p>
              <button
                type="button"
                onClick={connect}
                disabled={connecting || !token.trim()}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-xs font-black text-white bg-gradient-to-l from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500 disabled:opacity-40 shadow-lg shadow-indigo-600/30 transition-all active:scale-[0.98]"
              >
                {connecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
                {connecting ? 'در حال اتصال…' : 'اتصال و ادامه'}
              </button>
            </div>
          )}

          {/* مرحلهٔ تطبیق + ساخت */}
          {step === 'map' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                  متصل به میزیتو
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStep('connect')}
                    className="flex items-center gap-1.5 text-[10px] font-bold text-indigo-300 hover:text-indigo-100"
                    title="بازگشت به مرحلهٔ وارد کردن توکن"
                  >
                    تغییر توکن
                  </button>
                  <button
                    type="button"
                    onClick={refreshLists}
                    disabled={loadingLists}
                    className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 hover:text-slate-200"
                  >
                    {loadingLists ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                    بروزرسانی لیست اعضا/برچسب‌ها
                  </button>
                </div>
              </div>

              {loadingLists && users.length === 0 && (
                <div className="space-y-1.5 animate-pulse" aria-hidden>
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-7 rounded-lg bg-white/5" />
                  ))}
                </div>
              )}

              {/* اعضا */}
              {people.length > 0 && (
                <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 space-y-2">
                  <header className="flex items-center gap-1.5 text-[11px] font-bold text-slate-200">
                    <Users className="w-3.5 h-3.5 text-indigo-300" />
                    تعیین اعضا ({toFaNum(people.length)} نقش)
                    <span className="text-[9px] font-normal text-slate-500">— از قبل تطبیق داده شده؛ فقط مرور کنید</span>
                  </header>
                  <div className="max-h-36 overflow-y-auto divide-y divide-white/[0.06] rounded-xl border border-white/5">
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

              {/* برچسب‌ها */}
              {fileLabels.length > 0 && (
                <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 space-y-2">
                  <header className="flex items-center gap-1.5 text-[11px] font-bold text-slate-200">
                    <Tag className="w-3.5 h-3.5 text-violet-300" />
                    تعیین برچسب‌ها ({toFaNum(fileLabels.length)} برچسب)
                  </header>
                  {labels.length === 0 ? (
                    <p className="text-[10px] text-slate-400 leading-relaxed px-1">
                      لیست برچسب‌های میزیتو دریافت نشد؛ وظیفه‌ها بدون برچسب ساخته می‌شوند (بعداً در میزیتو قابل تنظیم است).
                    </p>
                  ) : (
                    <div className="max-h-36 overflow-y-auto divide-y divide-white/[0.06] rounded-xl border border-white/5">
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

              {/* عنوان پروژه (فقط تک‌پروژه) */}
              {single && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">عنوان پروژه در میزیتو</label>
                  <input
                    type="text"
                    value={titleInput}
                    onChange={(e) => setTitleInput(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs border border-white/10 bg-white/5 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-400/50"
                  />
                </div>
              )}

              {/* دکمهٔ اصلی */}
              <button
                type="button"
                onClick={() => startImport(false)}
                disabled={taskCount === 0}
                className="w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-2xl text-sm font-black text-white bg-gradient-to-l from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 disabled:opacity-40 shadow-lg shadow-emerald-600/30 transition-all active:scale-[0.98]"
              >
                <Rocket className="w-5 h-5" />
                ساخت پروژه و {toFaNum(taskCount)} وظیفه در میزیتو
              </button>
              <p className="text-[9px] text-amber-200/70 leading-relaxed flex items-start gap-1">
                <TriangleAlert className="w-3 h-3 shrink-0 mt-0.5" />
                این مسیر از API غیررسمی میزیتو اجرا می‌شود؛ با آپدیت میزیتو ممکن است تغییر کند.
              </p>
            </div>
          )}

          {/* مرحلهٔ اجرا */}
          {(step === 'running' || step === 'done') && (
            <div className="space-y-3">
              {step === 'running' && (
                <p className="text-[11px] text-slate-400">لطفاً این پنجره را نبندید تا همهٔ پروژه‌ها ساخته شوند…</p>
              )}
              <ul className="space-y-2">
                {runs.map((r) => (
                  <li
                    key={r.name}
                    className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2.5"
                  >
                    <span className="shrink-0">
                      {r.phase === 'done' ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                      ) : r.phase === 'error' ? (
                        <X className="w-5 h-5 text-rose-400" />
                      ) : r.phase === 'wait' ? (
                        <Clock className="w-5 h-5 text-slate-500" />
                      ) : (
                        <Loader2 className="w-5 h-5 text-indigo-300 animate-spin" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[11px] font-bold text-slate-100 truncate">
                        {r.name} — {toFaNum(r.tasks)} وظیفه
                      </span>
                      <span className={`block text-[10px] ${r.phase === 'error' ? 'text-rose-300' : 'text-slate-400'}`}>
                        {r.phase === 'error' ? r.error : PHASE_TEXT[r.phase]}
                        {r.hint && r.phase !== 'error' ? ` · ${r.hint}` : ''}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>

              {step === 'done' && (
                <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4 text-center space-y-2 animate-fade-in">
                  <CheckCircle2 className="w-14 h-14 text-emerald-400 mx-auto" />
                  <div className="text-sm font-black text-emerald-200">پروژه در میزیتو ساخته شد! 🎉</div>
                  <div className="text-[11px] text-emerald-100/80">
                    {doneTitles.join('، ')} — {toFaNum(taskCount)} وظیفه
                  </div>
                  {doneStats && (
                    <>
                      <div className="flex flex-wrap justify-center gap-2 text-[10px] pt-1">
                        <span className="px-2.5 py-1 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-indigo-200 font-bold">
                          {toFaNum(doneStats.members)} مسئول وصل شد
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-violet-500/15 border border-violet-400/30 text-violet-200 font-bold">
                          {toFaNum(doneStats.labels)} برچسب وصل شد
                        </span>
                      </div>
                      {doneStats.unmappedPeople + doneStats.unmappedLabels > 0 && (
                        <p className="text-[9px] text-amber-200/75">
                          {toFaNum(doneStats.unmappedPeople)} نقش بدون عضو و {toFaNum(doneStats.unmappedLabels)} برچسب بدون نگاشت ماندند — بعداً از «تنظیمات میزیتو» همان ماه قابل تکمیل است.
                        </p>
                      )}
                    </>
                  )}
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <a
                      href="https://office.mizito.ir"
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-[11px] font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300"
                    >
                      دیدن در میزیتو
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 rounded-xl text-[11px] font-bold text-slate-300 border border-white/15 hover:bg-white/5"
                    >
                      بستن
                    </button>
                  </div>
                </div>
              )}

              {step === 'running' && error && (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold text-rose-300 bg-rose-500/10 border border-rose-400/25 rounded-xl px-3 py-2">
                    {error}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        startImport(true);
                      }}
                      className="px-4 py-2 rounded-xl text-[11px] font-bold text-white bg-indigo-600 hover:bg-indigo-500"
                    >
                      تلاش دوباره (فقط پروژه‌های ناتمام)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRuns([]);
                        setError('');
                        setStep('map');
                      }}
                      className="px-4 py-2 rounded-xl text-[11px] font-bold text-slate-300 border border-white/15 hover:bg-white/5"
                    >
                      بازگشت به تنظیمات
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 rounded-xl text-[11px] font-bold text-slate-300 border border-white/15 hover:bg-white/5"
                    >
                      بستن
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* خطای اتصال/سایر */}
          {step !== 'running' && step !== 'done' && error && (
            <p className="text-[11px] font-semibold text-rose-300 bg-rose-500/10 border border-rose-400/25 rounded-xl px-3 py-2">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
