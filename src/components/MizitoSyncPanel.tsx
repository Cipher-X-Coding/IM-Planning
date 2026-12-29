import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  CloudUpload,
  Download,
  FileSpreadsheet,
  Stethoscope,
  Link2,
  Loader2,
  RefreshCw,
  TriangleAlert,
  Users,
  Wrench,
  X,
  Terminal,
  FileDown,
  Copy,
  Tag,
  Rocket,
} from 'lucide-react';
import {
  autoMapAssignees,
  clearSyncedMarks,
  describePrepared,
  downloadMizitoCsv,
  downloadMizitoWorkbook,
  buildMizitoConsoleImportScript,
  fetchMizitoUsers,
  fetchMizitoLabels,
  extractMizitoLabels,
  autoMapLabels,
  loadMizitoLabelMap,
  saveMizitoLabelMap,
  MizitoLabelRef,
  loadMizitoHost,
  loadMizitoToken,
  MIZITO_CONSOLE_SCRIPT,
  MizitoProbeReport,
  probeMizitoConnection,
  loadMizitoUserMap,
  MIZITO_HOSTS,
  saveMizitoHost,
  probeMizitoProxy,
  MizitoIdentity,
  MizitoImportType,
  MizitoRow,
  MizitoUser,
  projectImportKey,
  recordImport,
  splitAssignees,
  resetMizitoConnection,
  saveMizitoToken,
  saveMizitoUserMap,
  testMizitoConnection,
  mizitoPrepareImport,
  mizitoBulkImport,
  uploadMizitoWorkbook,
} from '../utils/mizito';
import { toFaNum } from '../utils/date';
import { MizitoImportWizard } from './MizitoImportWizard';

export interface MizitoGroup {
  /** نام پروژه در مسترپلن -> عنوان پروژه در میزیتو */
  name: string;
  /** کلید پروژه برای سابقه ایمپورت */
  key: string;
  rows: MizitoRow[];
}

interface MizitoSyncPanelProps {
  groups: MizitoGroup[];
  onMessage?: (text: string, kind: 'ok' | 'error') => void;
}

type Step = 'idle' | 'connecting' | 'connected' | 'uploading' | 'importing';

export const MizitoSyncPanel: React.FC<MizitoSyncPanelProps> = ({ groups, onMessage }) => {
  const rows = useMemo(() => groups.flatMap((g) => g.rows), [groups]);
  const single = groups.length === 1 ? groups[0].name : '';
  const [open, setOpen] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [token, setToken] = useState(() => loadMizitoToken());
  const [identity, setIdentity] = useState<MizitoIdentity | null>(null);
  const [mizitoUsers, setMizitoUsers] = useState<MizitoUser[]>([]);
  const [userMap, setUserMap] = useState<Record<string, string>>(() => loadMizitoUserMap());
  const [importTitle, setImportTitle] = useState(single);
  const [contentIds, setContentIds] = useState<{ name: string; contentId: string }[]>([]);
  const [prepared, setPrepared] = useState<unknown>(null);
  const [rawUpload, setRawUpload] = useState<unknown>(null);
  const [importResult, setImportResult] = useState('');
  const [importType, setImportType] = useState<MizitoImportType>('excel');
  const [kanbanDoneList, setKanbanDoneList] = useState('انجام شده');
  const [fieldIndexesRaw, setFieldIndexesRaw] = useState('[0, 1, 2, 3, 4, 5]');
  const [mizitoLabels, setMizitoLabels] = useState<MizitoLabelRef[]>([]);
  const [labelMap, setLabelMap] = useState<Record<string, string>>(() => loadMizitoLabelMap());
  const [loadingLabels, setLoadingLabels] = useState(false);
  const [step, setStep] = useState<Step>('idle');
  const [error, setError] = useState('');
  const [proxyOk, setProxyOk] = useState<boolean | null>(null);
  const [apiHost, setApiHost] = useState(() => loadMizitoHost());
  const [probe, setProbe] = useState<MizitoProbeReport | null>(null);
  const [probing, setProbing] = useState(false);

  useEffect(() => {
    if (open) probeMizitoProxy().then(setProxyOk);
  }, [open]);

  const people = useMemo(
    () =>
      Array.from(new Set(rows.flatMap((r) => splitAssignees(r.people))))
        .sort(),
    [rows]
  );
  const labels = useMemo(
    () => Array.from(new Set(rows.flatMap((r) => splitAssignees(r.label)))).sort(),
    [rows]
  );
  const importedAlready = groups.length > 0 && groups.every((g) => g.rows.length && g.rows[0].alreadySynced);
  const handleWizardConnected = (who: MizitoIdentity, users: MizitoUser[], labels: MizitoLabelRef[]) => {
    setIdentity(who);
    setMizitoUsers(users);
    setMizitoLabels(labels);
  };

  const guard = async (busy: Step, fn: () => Promise<void>) => {
    setError('');
    setImportResult('');
    setStep(busy);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطای نامشخص');
      onMessage?.('ارسال به میزیتو ناموفق بود.', 'error');
    } finally {
      setStep('connected');
    }
  };

  /** کپی اسکریپت ایمپورت برای اجرا در کنسولِ تب لاگین‌شده میزیتو (مسیر بدون پروکسی) */
  const copyConsoleScript = () => {
    const labelAssign = labelMap;
    let fieldIndexes: Record<string, number> | number[] = [];
    try {
      fieldIndexes = JSON.parse(fieldIndexesRaw || '[]');
    } catch {
      fieldIndexes = [];
    }
    const title = single ? importTitle || single : importTitle.trim() || 'ایمپورت مسترپلن';
    const script = buildMizitoConsoleImportScript({
      projectTitle: title,
      people,
      memberAssign: userMap,
      labelAssign,
      fieldIndexes,
      importType,
      kanbanDoneListTitle: kanbanDoneList,
      labels,
    });
    navigator.clipboard?.writeText(script);
    onMessage?.('اسکریپت ایمپورت کپی شد؛ در کنسولِ تب میزیتو Paste کنید.', 'ok');
  };

  const consoleExportName = single
    ? `mizito-${single.replace(/\s+/g, '-')}`
    : 'mizito-all-projects';

  const connect = () =>
    guard('connecting', async () => {
      if (!token.trim()) throw new Error('ابتدا توکن را وارد کنید.');
      const ok = await probeMizitoProxy();
      setProxyOk(ok);
      if (!ok) {
        throw new Error(
          'پروکسی میزیتو روی سرور فعلی بارگذاری نشده است. بعد از آپدیت حتماً یک بار «npm run dev» را از اول اجرا کنید.'
        );
      }
      saveMizitoToken(token);
      const who = await testMizitoConnection();
      setIdentity(who);
      setMizitoUsers(await fetchMizitoUsers());
      try {
        const raw = await fetchMizitoLabels();
        setMizitoLabels(extractMizitoLabels(raw));
      } catch {
        /* برچسب‌ها اختیاری‌اند؛ بدون آن‌ها labelAssign خالی می‌ماند */
      }
      onMessage?.('اتصال به میزیتو برقرار شد.', 'ok');
    });

  /** مرحله ۱ و ۲ ویزارد: آپلود فایل اکسل هر پروژه و گرفتن پیش‌نمایش */
  const uploadAndPreview = () =>
    guard('uploading', async () => {
      const ids: { name: string; contentId: string }[] = [];
      let lastRaw: unknown = null;
      let lastPrepared: unknown = null;
      for (const g of groups) {
        const slug = g.name.replace(/\s+/g, '-') || 'project';
        const up = await uploadMizitoWorkbook(g.rows, `mizito-${slug}`);
        lastRaw = up.raw;
        ids.push({ name: g.name, contentId: up.contentId });
        lastPrepared = await mizitoPrepareImport(up.contentId, importType);
      }
      setRawUpload(lastRaw);
      setContentIds(ids);
      setPrepared(lastPrepared);
      onMessage?.(
        groups.length === 1
          ? 'فایل در میزیتو آپلود شد؛ پیش‌نمایش آماده است.'
          : `${toFaNum(groups.length)} فایل آپلود شد؛ پیش‌نمایش آماده است.`,
        'ok'
      );
    });

  /** مرحله ۳ ویزارد: ساخت یکجا پروژه و همه وظایف */
  const runImport = () =>
    guard('importing', async () => {
      if (!contentIds.length) throw new Error('اول فایل را آپلود و پیش‌نمایش بگیرید.');
      const labelAssign = labelMap;
      let fieldIndexes: Record<string, number> | number[] = [];
      try {
        fieldIndexes = JSON.parse(fieldIndexesRaw || '[]');
      } catch {
        throw new Error('«fieldIndexes» باید JSON معتبر باشد.');
      }
      const titles: string[] = [];
      let lastImported: unknown = null;
      for (let i = 0; i < contentIds.length; i++) {
        const item = contentIds[i];
        const group = groups[i] || groups.find((g) => g.name === item.name);
        const title = single ? importTitle || single : item.name;
        const res = await mizitoBulkImport({
          contentId: item.contentId,
          importType,
          projectTitle: title,
          memberAssign: userMap,
          labelAssign,
          fieldIndexes,
          kanbanDoneListTitle: kanbanDoneList,
        });
        lastImported = res.imported;
        titles.push(title);
        if (group) recordImport(group.key, group.rows.length);
      }
      setImportResult(
        typeof lastImported === 'boolean'
          ? `${titles.length === 1 ? `پروژه «${titles[0]}»` : `${toFaNum(titles.length)} پروژه`} با ${toFaNum(rows.length)} وظیفه در میزیتو ساخته شد.`
          : `پاسخ میزیتو: ${JSON.stringify(lastImported).slice(0, 220)}`
      );
      onMessage?.('ایمپورت گروهی انجام شد.', 'ok');
    });

  const busy = step === 'connecting' || step === 'uploading' || step === 'importing';
  const preview = prepared ? describePrepared(prepared) : null;

  return (
    <div className="bg-slate-900/55 backdrop-blur-2xl border border-white/10 rounded-3xl overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-5 py-4 flex items-center justify-between gap-3 text-right hover:bg-white/[0.04] transition-colors"
      >
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-2xl bg-indigo-500/15 border border-indigo-400/25 text-indigo-300 flex items-center justify-center shrink-0">
            <CloudUpload className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-white">ایمپورت گروهی در میزیتو (بخش Import)</h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {identity
                ? `متصل — ${toFaNum(mizitoUsers.length)} کاربر`
                : 'یک فایل اکسل با همه وظایف به میزیتو داده می‌شود؛ بدون ساخت تک‌تک وظایف'}
              {importedAlready ? ' — این پروژه قبلاً ایمپورت شده' : ''}
            </p>
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="px-5 pb-5 space-y-4 border-t border-white/10 pt-4 animate-fade-in">
          <div className="flex items-start gap-2.5 rounded-2xl bg-amber-500/10 border border-amber-400/25 p-3 text-[11px] text-amber-200 leading-relaxed">
            <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              این مسیر همان دکمه «انتقال اطلاعات از فایل اکسل» داخل پروژه‌های میزیتو است که از API{' '}
              <strong>غیررسمی</strong> وب‌اپ اجرا می‌شود؛ با آپدیت میزیتو ممکن است تغییر کند و طبق شرایط
              میزیتو، استفاده خودکار نیاز به مجوز کتبی آن‌ها دارد.
            </span>
          </div>

          {/* دکمهٔ یک‌مرحله‌ای: برای نیروی مبتدی — همهٔ مراحل پشت همین یک دکمه */}
          <div className="relative overflow-hidden rounded-2xl border border-indigo-400/30 bg-gradient-to-br from-indigo-600/30 via-violet-600/20 to-slate-900 p-4 shadow-lg shadow-indigo-950/30">
            <div aria-hidden className="pointer-events-none absolute -top-16 -left-16 w-56 h-56 rounded-full bg-indigo-500/20 blur-3xl" />
            <div aria-hidden className="pointer-events-none absolute -bottom-16 -right-16 w-56 h-56 rounded-full bg-violet-500/20 blur-3xl" />
            <div className="relative flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-600/40 flex items-center justify-center shrink-0">
                  <Rocket className="w-6 h-6 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-black text-white">ایمپورت یک‌مرحله‌ای به میزیتو</div>
                  <div className="text-[10px] text-indigo-100/80 mt-0.5 leading-relaxed">
                    یک دکمه: اتصال، آپلود، پیش‌نمایش و ساخت پروژه و {toFaNum(rows.length)} وظیفه — هیچی لازم نیست کپی شود
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[9px]">
                    <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 font-bold">
                      {toFaNum(groups.length)} پروژه{groups.length > 1 ? `: ${groups.map((g) => g.name).join('، ')}` : single ? `: ${single}` : ''}
                    </span>
                    {importedAlready && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-200 font-bold">
                        قبلاً ایمپورت شده
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWizardOpen(true)}
                disabled={rows.length === 0}
                className="flex items-center gap-2 px-6 py-3 rounded-2xl text-xs font-black text-white bg-gradient-to-l from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500 disabled:opacity-40 shadow-lg shadow-indigo-600/40 transition-all active:scale-95 shrink-0"
              >
                <Rocket className="w-4 h-4" />
                شروع ایمپورت
              </button>
            </div>
          </div>

          {/* تنظیمات پیشرفته و مسیر دستی — برای آشناها؛ برای کاربر مبتدی بسته بماند */}
          <details className="rounded-2xl border border-white/10 bg-white/[0.02]">
            <summary className="px-4 py-3 flex items-center gap-2 text-[11px] font-bold text-slate-400 hover:text-slate-200 cursor-pointer select-none">
              <Wrench className="w-4 h-4 text-slate-500 shrink-0" />
              تنظیمات پیشرفته و مسیر دستی
              <span className="mr-auto text-[10px] font-normal text-slate-500">برای نیروی مبتدی لازم نیست</span>
            </summary>
            <div className="px-4 pb-4 pt-1 space-y-4 border-t border-white/5">
          <div
            className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[11px] font-semibold border ${
              proxyOk === false
                ? 'bg-rose-500/10 border-rose-400/25 text-rose-200'
                : proxyOk
                ? 'bg-emerald-500/10 border-emerald-400/25 text-emerald-300'
                : 'bg-white/5 border-white/10 text-slate-300'
            }`}
          >
            <span>
              {proxyOk === null
                ? 'بررسی پروکسی داخلی...'
                : proxyOk
                ? 'پروکسی داخلی میزیتو فعال است'
                : 'پروکسی داخلی روی این سرور نیست'}
            </span>
            {proxyOk === false && (
              <span className="font-normal text-rose-200/80">
                سرور dev را کامل ببندید و دوباره «npm run dev» را اجرا کنید
              </span>
            )}
          </div>

          {/* Token */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-300">توکن میزیتو (x-token)</label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="از کنسول مرورگر: copy(localStorage.token)"
                className="flex-1 min-w-[220px] px-3.5 py-2 text-xs font-mono border rounded-xl focus:outline-none focus:ring-2"
                dir="ltr"
              />
              <button
                type="button"
                onClick={connect}
                disabled={busy || !token.trim()}
                className="flex items-center gap-2 px-4 py-2 bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 text-white text-xs font-extrabold rounded-xl transition-all active:scale-95"
              >
                {step === 'connecting' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Link2 className="w-4 h-4" />
                )}
                <span>تست اتصال</span>
              </button>
              <button
                type="button"
                disabled={!token.trim() || probing}
                onClick={async () => {
                  setProbing(true);
                  setError('');
                  try {
                    setProbe(await probeMizitoConnection(token));
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'خطا');
                  } finally {
                    setProbing(false);
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-slate-200 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl disabled:opacity-40"
              >
                {probing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Stethoscope className="w-3.5 h-3.5" />}
                تشخیص خودکار اتصال
              </button>

              {probe && (
                <div className="rounded-2xl border border-white/10 bg-black/30 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className={probe.workingUrl ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>
                      {probe.workingUrl ? `کار می‌کند: ${probe.workingUrl}` : 'هیچ‌کدام JSON برنگرداند'}
                    </span>
                    <span className="text-slate-500" dir="ltr">
                      token: {probe.tokenLength} chars · {probe.tokenStart}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {probe.results.map((r) => (
                      <div
                        key={r.label}
                        className="flex items-start gap-2 text-[10px] leading-relaxed border-t border-white/5 pt-1"
                      >
                        <span
                          className={`shrink-0 font-mono ${
                            r.json && r.status === 200
                              ? 'text-emerald-300'
                              : r.status === 400
                              ? 'text-amber-300'
                              : 'text-rose-300'
                          }`}
                        >
                          {r.status || '—'}
                        </span>
                        <span className="text-slate-300 shrink-0">{r.label}</span>
                        <span className="text-slate-500 break-all" dir="ltr">
                          {r.preview}
                        </span>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(MIZITO_CONSOLE_SCRIPT);
                      onMessage?.('اسکریپت تست کپی شد؛ در کنسول میزیتو Paste کنید.', 'ok');
                    }}
                    className="text-[11px] font-bold text-indigo-300 hover:text-indigo-200 underline underline-offset-2"
                  >
                    کپی اسکریپت تست در کنسول میزیتو
                  </button>
                </div>
              )}

              {identity && (
                <button
                  type="button"
                  onClick={() => {
                    resetMizitoConnection();
                    setToken('');
                    setIdentity(null);
                    setMizitoUsers([]);
                    setMizitoLabels([]);
                    setContentIds([]);
                    setPrepared(null);
                  }}
                  className="flex items-center gap-1 px-3 py-2 text-[11px] font-semibold text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 rounded-xl"
                >
                  <X className="w-3.5 h-3.5" />
                  قطع
                </button>
              )}
            </div>
          </div>

          {identity && (
            <>
              {/* people mapping */}
              {people.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-300">
                      تعیین اعضا ({toFaNum(people.length)} نقش/نام)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...userMap, ...autoMapAssignees(people, mizitoUsers) };
                        setUserMap(next);
                        saveMizitoUserMap(next);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-indigo-200 bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/25 rounded-lg transition-all active:scale-95"
                    >
                      <Users className="w-3.5 h-3.5" />
                      تشخیص خودکار
                    </button>
                  </div>
                  <p className="text-[10px] text-amber-200/80 leading-relaxed">
                    این‌ها نقش/نام‌های داخل ستون «افراد» هستند (نه لزوماً نام واقعی عضو میزیتو). هر نقش را یک‌بار به
                    عضو درست وصل کنید؛ انتخاب‌ها ذخیره می‌شوند و دفعه‌های بعد خودشان اعمال می‌شوند. اگر نقشی وصل نشود،
                    وظیفه‌هایش بدون مسئول ساخته می‌شوند.
                  </p>
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] divide-y divide-white/[0.06] max-h-44 overflow-y-auto">
                    {people.map((p) => (
                      <div key={p} className="px-3.5 py-2 flex items-center justify-between gap-3">
                        <span className="text-xs font-medium text-slate-200 truncate">{p}</span>
                        <select
                          value={userMap[p] || ''}
                          onChange={(e) => {
                            const next = { ...userMap, [p]: e.target.value };
                            setUserMap(next);
                            saveMizitoUserMap(next);
                          }}
                          className="w-44 px-2.5 py-1.5 text-[11px] border rounded-lg focus:outline-none focus:ring-1"
                        >
                          <option value="">هیچکدام</option>
                          {mizitoUsers.map((u) => (
                            <option key={u._id} value={u._id}>
                              {(u.first_name || '') + ' ' + (u.last_name || '')}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* تعیین برچسب‌ها (نگاشت تعاملی) */}
              {labels.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-300">
                      تعیین برچسب‌ها ({toFaNum(labels.length)} برچسب)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          setLoadingLabels(true);
                          setError('');
                          try {
                            const raw = await fetchMizitoLabels();
                            setMizitoLabels(extractMizitoLabels(raw));
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'دریافت برچسب‌ها ناموفق بود.');
                          } finally {
                            setLoadingLabels(false);
                          }
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-slate-200 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg transition-all active:scale-95"
                      >
                        {loadingLabels ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                        بروزرسانی لیست
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = { ...labelMap, ...autoMapLabels(labels, mizitoLabels) };
                          setLabelMap(next);
                          saveMizitoLabelMap(next);
                        }}
                        disabled={mizitoLabels.length === 0}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-indigo-200 bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/25 rounded-lg transition-all active:scale-95 disabled:opacity-40"
                      >
                        <Tag className="w-3.5 h-3.5" />
                        تشخیص خودکار
                      </button>
                    </div>
                  </div>
                  <p className="text-[10px] text-amber-200/80 leading-relaxed">
                    این‌ها توکن‌های برچسب داخل ستون «برچسب ها» هستند. هر برچسب را یک‌بار به برچسب میزیتو وصل
                    کنید؛ انتخاب‌ها ذخیره می‌شوند و دفعه‌های بعد خودشان اعمال می‌شوند. اگر برچسبی وصل نشود،
                    وظیفه‌هایش بدون برچسب ساخته می‌شوند.
                  </p>
                  {mizitoLabels.length === 0 ? (
                    <p className="text-[10px] text-slate-400 bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 leading-relaxed">
                      لیست برچسب‌های میزیتو دریافت نشده است. روی «بروزرسانی لیست» بزنید؛ اگر باز هم خالی ماند،
                      وظیفه‌ها بدون برچسب ساخته می‌شوند (بعداً در خود میزیتو قابل تنظیم‌اند).
                    </p>
                  ) : (
                    <div className="rounded-2xl border border-white/10 bg-white/[0.03] divide-y divide-white/[0.06] max-h-44 overflow-y-auto">
                      {labels.map((l) => (
                        <div key={l} className="px-3.5 py-2 flex items-center justify-between gap-3">
                          <span className="text-xs font-medium text-slate-200 truncate">{l}</span>
                          <select
                            value={labelMap[l] || ''}
                            onChange={(e) => {
                              const next = { ...labelMap, [l]: e.target.value };
                              setLabelMap(next);
                              saveMizitoLabelMap(next);
                            }}
                            className="w-44 px-2.5 py-1.5 text-[11px] border rounded-lg focus:outline-none focus:ring-1"
                          >
                            <option value="">هیچکدام</option>
                            {mizitoLabels.map((it) => (
                              <option key={it.id} value={it.id}>
                                {it.title}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* project title */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  عنوان پروژه در میزیتو
                </label>
                <input
                  type="text"
                  value={importTitle}
                  onChange={(e) => setImportTitle(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs border rounded-xl focus:outline-none focus:ring-2"
                />
              </div>

              {/* advanced */}
              <div className="rounded-2xl border border-white/10 bg-white/[0.02]">
                <button
                  type="button"
                  onClick={() => setAdvanced((v) => !v)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between text-[11px] font-bold text-slate-300 hover:text-white"
                >
                  <span className="flex items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5" />
                    تنظیمات ویزارد (نوع انتقال / آدرس API / ستون‌ها)
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${advanced ? 'rotate-180' : ''}`}
                  />
                </button>
                {advanced && (
                  <div className="px-3.5 pb-3.5 space-y-3 animate-fade-in">
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                          نوع انتقال
                        </label>
                        <select
                          value={importType}
                          onChange={(e) => setImportType(e.target.value as MizitoImportType)}
                          className="w-full px-3 py-1.5 text-[11px] border rounded-lg focus:outline-none focus:ring-1"
                        >
                          <option value="excel">فایل اکسل</option>
                          <option value="csv">فایل CSV</option>
                          <option value="trello">ترلو</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                          لیست وظایف انجام‌شده (کانبان)
                        </label>
                        <input
                          type="text"
                          value={kanbanDoneList}
                          onChange={(e) => setKanbanDoneList(e.target.value)}
                          className="w-full px-3 py-1.5 text-[11px] border rounded-lg focus:outline-none focus:ring-1"
                        />
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-500 leading-relaxed">
                      فقط «نوع انتقال» و «آدرس API» را لازم است تنظیم کنید.{' '}
                      <span className="text-slate-400">
                        fieldIndexes را پیش‌فرض (۰ تا ۵) بگذارید
                      </span>{' '}
                      مگر اینکه پیش‌نمایش، ستون‌ها را اشتباه تشخیص داده باشد؛ برچسب‌ها با جدول بالا نگاشت می‌شوند.
                    </p>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        آدرس API میزیتو
                      </label>
                      <select
                        value={apiHost}
                        onChange={(e) => {
                          setApiHost(e.target.value);
                          saveMizitoHost(e.target.value);
                          setContentIds([]);
                          setPrepared(null);
                        }}
                        className="w-full px-3 py-1.5 text-[11px] font-mono border rounded-lg focus:outline-none focus:ring-1"
                        dir="ltr"
                      >
                        {MIZITO_HOSTS.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                      <p className="mt-1 text-[10px] text-slate-500 leading-relaxed" dir="ltr">
                        {'curl -X POST ' + apiHost + '/api/workspace/userId -H "content-type: application/json" -H "x-token: <TOKEN>" -d "{}"'}
                      </p>
                    </div>
                    <p className="text-[10px] text-slate-500 leading-relaxed">
                      نگاشت برچسب‌ها با همان جدول «تعیین برچسب‌ها»ی بالا انجام و ذخیره می‌شود؛ دستی نیازی نیست.
                    </p>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        fieldIndexes (اگر خالی بماند همهٔ ستون‌ها ۰ تا ۵ ارسال می‌شود) — ترتیب ستون‌ها: عنوان، توضیحات، برچسب، افراد، زمان، لیست
                      </label>
                      <textarea
                        value={fieldIndexesRaw}
                        onChange={(e) => setFieldIndexesRaw(e.target.value)}
                        rows={2}
                        dir="ltr"
                        className="w-full px-3 py-2 text-[11px] font-mono border rounded-lg focus:outline-none focus:ring-1"
                      />
                    </div>
                    {contentIds.length > 0 && (
                      <p className="text-[11px] text-slate-400" dir="ltr">
                        contentId:{' '}
                        <span className="font-mono">
                          {contentIds.map((c) => c.contentId).join(', ')}
                        </span>
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* actions */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={uploadAndPreview}
                  disabled={busy || rows.length === 0}
                  className="flex items-center gap-2 px-4 py-2.5 bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold rounded-xl shadow-lg shadow-sky-500/20 transition-all active:scale-95"
                >
                  {step === 'uploading' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="w-4 h-4" />
                  )}
                  <span>
                    {contentIds.length
                      ? 'آپلود و پیش‌نمایش مجدد'
                      : `۱. آپلود ${toFaNum(rows.length)} وظیفه در میزیتو`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={runImport}
                  disabled={busy || !contentIds.length}
                  className="flex items-center gap-2 px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold rounded-xl shadow-lg shadow-emerald-500/20 transition-all active:scale-95"
                >
                  {step === 'importing' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CloudUpload className="w-4 h-4" />
                  )}
                  <span>۲. ساخت پروژه و همه وظایف یکجا</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    downloadMizitoCsv(rows, single ? `mizito-${single.replace(/\s+/g, '-')}` : 'mizito-all-projects')
                  }
                  disabled={!rows.length}
                  className="flex items-center gap-2 px-4 py-2.5 bg-white/5 hover:bg-white/10 disabled:opacity-40 text-slate-200 text-xs font-bold rounded-xl border border-white/10 transition-all active:scale-95"
                >
                  <Download className="w-4 h-4" />
                  <span>اگر خودکار نشد: دانلود CSV</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    clearSyncedMarks();
                    setPrepared(null);
                    setContentIds([]);
                  }}
                  className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 rounded-lg"
                >
                  <RefreshCw className="w-3 h-3" />
                  پاک کردن سابقه ایمپورت
                </button>
              </div>

              {preview && (
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-200">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {preview.hint}
                  {preview.errors ? ` — ${toFaNum(preview.errors)} مورد «error» در پاسخ` : ''}
                </p>
              )}

              {importResult && (
                <p className="text-[11px] font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-400/25 rounded-xl px-3 py-2">
                  {importResult}
                </p>
              )}

              {(advanced || error) && (
                <details className="rounded-2xl border border-white/10 bg-black/30 px-3.5 py-2">
                  <summary className="text-[11px] font-bold text-slate-300 cursor-pointer">
                    پاسخ خام میزیتو (برای رفع خطا)
                  </summary>
                  <pre className="mt-2 text-[10px] font-mono text-slate-400 overflow-x-auto max-h-52" dir="ltr">
                    {JSON.stringify({ upload: rawUpload, prepared }, null, 2)}
                  </pre>
                </details>
              )}
            </>
          )}

            </div>
          </details>

          {error && (
            <p className="text-[11px] font-semibold text-rose-300 bg-rose-500/10 border border-rose-400/25 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          {/* مسیر جایگزین: اسکریپت کنسول میزیتو (بدون پروکسی) — بسته بماند؛ فقط وقتی کنسول کار می‌کند لازم است */}
          <details className="rounded-2xl border border-white/10 bg-white/[0.02]">
            <summary className="px-4 py-3 flex items-center gap-2 text-[11px] font-bold text-slate-400 hover:text-slate-200 cursor-pointer select-none">
              <Terminal className="w-4 h-4 text-emerald-400/70 shrink-0" />
              مسیر جایگزین: اسکریپت کنسول میزیتو (بدون پروکسی)
              <span className="mr-auto text-[10px] font-normal text-slate-500">
                فقط وقتی دکمهٔ «ساخت پروژه» بالا کار نکند
              </span>
            </summary>
            <div className="px-4 pb-4 pt-3 border-t border-white/5 space-y-2.5">
              <p className="text-[10px] text-slate-400 leading-relaxed">
                خودتان تأیید کردید ایمپورت با دکمهٔ همین صفحه کار می‌کند؛ پس این مسیر را بسته نگه داشته‌ایم و
                فقط برای مواقع اضطراری (مثلاً ۴۰۰ شدن پروکسی از این کامپیوتر) بازش کنید.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadMizitoWorkbook(rows, consoleExportName)}
                  disabled={!rows.length}
                  className="flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-[11px] font-extrabold rounded-xl transition-all active:scale-95"
                >
                  <FileDown className="w-4 h-4" />
                  ۱. دانلود فایل اکسل ({toFaNum(rows.length)} وظیفه)
                </button>
                <button
                  type="button"
                  onClick={copyConsoleScript}
                  disabled={!rows.length}
                  className="flex items-center gap-2 px-4 py-2 bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 text-emerald-200 border border-emerald-400/30 text-[11px] font-extrabold rounded-xl transition-all active:scale-95"
                >
                  <Copy className="w-4 h-4" />
                  ۲. کپی اسکریپت ایمپورت
                </button>
              </div>
              <ol className="text-[10px] text-slate-300 leading-loose space-y-0.5">
                <li>۱. روی «دانلود فایل اکسل» بزنید و فایل را همان‌جا نگه دارید.</li>
                <li>
                  ۲. به تبِ لاگین‌شده میزیتو (مثل{' '}
                  <span dir="ltr" className="font-mono text-slate-400">office.mizito.ir</span>) بروید، F12 را بزنید و
                  وارد تب Console شوید.
                </li>
                <li>۳. اسکریپت کپی‌شده را Paste و Enter بزنید؛ یک پنجرهٔ ایمپورت وسط صفحه ظاهر می‌شود.</li>
                <li>۴. روی «انتخاب فایل اکسل» بزنید و همان فایل دانلودی را انتخاب کنید.</li>
                <li>۵. جدول «تعیین اعضا» و «تعیین برچسب‌ها» را مرور کنید؛ تطبیق تقریبی از قبل انتخاب شده است و فقط در صورت نیاز تغییرش دهید.</li>
                <li>۶. دکمهٔ سبز «ساخت پروژه و وظایف» را بزنید؛ بعد از موفقیت، پنجره خودش بسته و صفحه خودکار Refresh می‌شود.</li>
              </ol>
              <div className="text-[10px] leading-relaxed text-amber-200/80 border-t border-amber-400/20 pt-2">
                <strong>اگر همه حالت‌ها با ۴۰۰ رد شدند:</strong> همان فایل اکسل را دستی توی ویزارد اصلی میزیتو
                («انتقال اطلاعات از فایل اکسل») آپلود کنید — قالب ستون‌هایش دقیقاً همان قالب نمونه خود میزیتو است.
                و برای بررسی فنی، بعد از مرحلهٔ پیش‌نمایش (بدون زدن دکمهٔ نهایی) در Network مرورگر، درخواست
                importPrepare را «Copy as cURL» کنید و بفرستید.
              </div>
            </div>
          </details>
        </div>
      )}
      <MizitoImportWizard
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        groups={groups}
        identity={identity}
        mizitoUsers={mizitoUsers}
        mizitoLabels={mizitoLabels}
        onConnected={handleWizardConnected}
        onMessage={onMessage}
      />
    </div>
  );
};
