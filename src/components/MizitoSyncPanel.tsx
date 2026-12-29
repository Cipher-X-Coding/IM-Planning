import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CloudUpload,
  Download,
  Link2,
  Loader2,
  RefreshCw,
  TriangleAlert,
  Users,
  X,
} from 'lucide-react';
import {
  autoMapAssignees,
  clearSyncedMarks,
  downloadMizitoCsv,
  fetchMizitoProjects,
  fetchMizitoUsers,
  loadMizitoSettings,
  loadMizitoToken,
  loadMizitoUserMap,
  MizitoIdentity,
  MizitoProjectRef,
  MizitoRow,
  MizitoUser,
  resetMizitoConnection,
  saveMizitoSettings,
  saveMizitoToken,
  saveMizitoUserMap,
  syncRowsToMizito,
  testMizitoConnection,
} from '../utils/mizito';
import { toFaNum } from '../utils/date';

interface MizitoSyncPanelProps {
  rows: MizitoRow[];
  fileName: string;
  onSynced?: (pushed: number) => void;
}

type Phase = 'idle' | 'connecting' | 'connected' | 'loading' | 'syncing';

export const MizitoSyncPanel: React.FC<MizitoSyncPanelProps> = ({
  rows,
  fileName,
  onSynced,
}) => {
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState(() => loadMizitoToken());
  const [identity, setIdentity] = useState<MizitoIdentity | null>(null);
  const [mizitoProjects, setMizitoProjects] = useState<MizitoProjectRef[]>([]);
  const [mizitoUsers, setMizitoUsers] = useState<MizitoUser[]>([]);
  const [settings, setSettings] = useState(() => loadMizitoSettings());
  const [userMap, setUserMap] = useState<Record<string, string>>(() => loadMizitoUserMap());
  const [createLabels, setCreateLabels] = useState(true);
  const [forceResend, setForceResend] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState('');
  const [progress, setProgress] = useState({ done: 0, total: 0, current: '' });
  const [summary, setSummary] = useState('');

  const pendingCount = useMemo(
    () => rows.filter((r) => forceResend || !r.alreadySynced).length,
    [rows, forceResend]
  );
  const syncedCount = rows.length - rows.filter((r) => !r.alreadySynced).length;

  const people = useMemo(
    () => Array.from(new Set(rows.map((r) => r.people).filter(Boolean))).sort(),
    [rows]
  );

  const run = async (fn: () => Promise<void>, busy: Phase) => {
    setError('');
    setPhase(busy);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطای نامشخص');
    } finally {
      setPhase((p) => (p === 'syncing' ? 'connected' : p));
    }
  };

  const connect = () =>
    run(async () => {
      saveMizitoToken(token);
      if (!token.trim()) throw new Error('ابتدا توکن را وارد کنید.');
      setPhase('connecting');
      const who = await testMizitoConnection();
      setIdentity(who);
      const [ps, us] = await Promise.all([fetchMizitoProjects(), fetchMizitoUsers()]);
      setMizitoProjects(ps);
      setMizitoUsers(us);
      setPhase('connected');
      if (!settings.projectId && ps.length) {
        const next = { projectId: ps[0]._id, projectTitle: ps[0].title };
        setSettings(next);
        saveMizitoSettings(next);
      }
    }, 'connecting');

  const doSync = () =>
    run(async () => {
      setPhase('syncing');
      setProgress({ done: 0, total: pendingCount, current: '' });
      const res = await syncRowsToMizito({
        rows,
        force: forceResend,
        projectId: settings.projectId,
        userMap,
        labelMode: createLabels ? 'create' : 'skip',
        onProgress: (done, total, current) => setProgress({ done, total, current }),
      });
      setSummary(
        `${toFaNum(res.pushed)} وظیفه ارسال شد` +
          (res.failed.length ? `، ${toFaNum(res.failed.length)} خطا` : '')
      );
      if (res.failed.length) setError(res.failed[0].error);
      onSynced?.(res.pushed);
      setPhase('connected');
    }, 'syncing');

  const busy = phase === 'connecting' || phase === 'loading' || phase === 'syncing';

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
            <h3 className="text-sm font-extrabold text-white">اتصال به میزیتو (بدون اکسل)</h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {identity
                ? `متصل — ${toFaNum(mizitoProjects.length)} پروژه و ${toFaNum(mizitoUsers.length)} کاربر`
                : 'با توکن حساب میزیتو، وظایف مستقیم ساخته می‌شوند'}
              {rows.length ? ` — ${toFaNum(syncedCount)} ارسال‌شده` : ''}
            </p>
          </div>
        </div>
        <Chevron open={open} />
      </button>

      {open && (
        <div className="px-5 pb-5 space-y-4 border-t border-white/10 pt-4 animate-fade-in">
          <div className="flex items-start gap-2.5 rounded-2xl bg-amber-500/10 border border-amber-400/25 p-3 text-[11px] text-amber-200 leading-relaxed">
            <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              این اتصال از API <strong>غیررسمی</strong> وب‌اپ میزیتو استفاده می‌کند؛ با آپدیت میزیتو ممکن است
              از کار بیفتد و طبق شرایط میزیتو، استفاده خودکار نیاز به مجوز کتبی آن‌ها دارد. توکن فقط در همین
              مرورگر ذخیره می‌شود.
            </span>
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
                {phase === 'connecting' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Link2 className="w-4 h-4" />
                )}
                <span>تست اتصال</span>
              </button>
              {identity && (
                <button
                  type="button"
                  onClick={() => {
                    resetMizitoConnection();
                    setToken('');
                    setIdentity(null);
                    setMizitoProjects([]);
                    setMizitoUsers([]);
                    setSummary('');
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
              {/* Destination project */}
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    پروژه مقصد در میزیتو
                  </label>
                  <select
                    value={settings.projectId}
                    onChange={(e) => {
                      const found = mizitoProjects.find((p) => p._id === e.target.value);
                      const next = {
                        projectId: e.target.value,
                        projectTitle: found?.title || '',
                      };
                      setSettings(next);
                      saveMizitoSettings(next);
                    }}
                    className="w-full px-3.5 py-2 text-xs border rounded-xl focus:outline-none focus:ring-2"
                  >
                    {!mizitoProjects.length && <option value="">پروژه‌ای یافت نشد</option>}
                    {mizitoProjects.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    نگاشت مسئول‌ها ({toFaNum(people.length)} نفر)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...userMap, ...autoMapAssignees(people, mizitoUsers) };
                        setUserMap(next);
                        saveMizitoUserMap(next);
                      }}
                      className="flex items-center gap-1.5 px-3 py-2 text-[11px] font-bold text-indigo-200 bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/25 rounded-xl transition-all active:scale-95"
                    >
                      <Users className="w-3.5 h-3.5" />
                      تشخیص خودکار
                    </button>
                    <span className="text-[11px] text-slate-400">
                      {toFaNum(Object.keys(userMap).filter((k) => people.includes(k)).length)} از{' '}
                      {toFaNum(people.length)} متصل
                    </span>
                  </div>
                </div>
              </div>

              {people.length > 0 && (
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] divide-y divide-white/[0.06] max-h-40 overflow-y-auto">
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
                        className="w-40 px-2.5 py-1.5 text-[11px] border rounded-lg focus:outline-none focus:ring-1"
                      >
                        <option value="">بدون مسئول</option>
                        {mizitoUsers.map((u) => (
                          <option key={u._id} value={u._id}>
                            {(u.first_name || '') + ' ' + (u.last_name || '')}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}

              {/* Options */}
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={createLabels}
                    onChange={(e) => setCreateLabels(e.target.checked)}
                    className="rounded border-white/20 text-indigo-500 focus:ring-indigo-500"
                  />
                  ساخت برچسب دسته‌ها در میزیتو
                </label>
                <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={forceResend}
                    onChange={(e) => setForceResend(e.target.checked)}
                    className="rounded border-white/20 text-indigo-500 focus:ring-indigo-500"
                  />
                  ارسال مجدد همه (حتی قبلاً ارسال‌شده)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    clearSyncedMarks();
                    setSummary('حافظه ارسال‌ها پاک شد.');
                  }}
                  className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 rounded-lg"
                >
                  <RefreshCw className="w-3 h-3" />
                  پاک کردن حافظه ارسال
                </button>
              </div>

              {/* Action row */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={doSync}
                  disabled={busy || !settings.projectId || pendingCount === 0}
                  className="flex items-center gap-2 px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold rounded-xl shadow-lg shadow-emerald-500/20 transition-all active:scale-95"
                >
                  {phase === 'syncing' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CloudUpload className="w-4 h-4" />
                  )}
                  <span>
                    {phase === 'syncing'
                      ? `در حال ارسال… ${toFaNum(progress.done)}/${toFaNum(progress.total)}`
                      : `ارسال ${toFaNum(pendingCount)} وظیفه به میزیتو`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadMizitoCsv(rows, fileName)}
                  disabled={!rows.length}
                  className="flex items-center gap-2 px-4 py-2.5 bg-white/5 hover:bg-white/10 disabled:opacity-40 text-slate-200 text-xs font-bold rounded-xl border border-white/10 transition-all active:scale-95"
                >
                  <Download className="w-4 h-4" />
                  <span>دانلود CSV (قالب میزیتو)</span>
                </button>
              </div>

              {phase === 'syncing' && progress.total > 0 && (
                <div className="space-y-1.5">
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-200"
                      style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }}
                    />
                  </div>
                  {progress.current && (
                    <p className="text-[11px] text-slate-400 truncate">
                      آخرین: {progress.current}
                    </p>
                  )}
                </div>
              )}

              {summary && (
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {summary}
                </p>
              )}
            </>
          )}

          {error && (
            <p className="text-[11px] font-semibold text-rose-300 bg-rose-500/10 border border-rose-400/25 rounded-xl px-3 py-2">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
};

const Chevron: React.FC<{ open: boolean }> = ({ open }) => (
  <span
    className={`text-[11px] font-bold text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
  >
    ▼
  </span>
);
