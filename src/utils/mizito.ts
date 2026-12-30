/**
 * اتصال به میزیتو (از طریق API داخلی وب‌اپ، غیررسمی)
 * ------------------------------------------------------------
 * - همه درخواست‌ها از پروکسی لوکالِ `vite.config.ts` به آدرس
 *   `https://app.mizito.ir/api/<module>/<method>` با هدر `x-token` فرستاده می‌شود
 *   (تا CORS مرورگر اجازه ندهد).
 * - توکن فقط در localStorage مرورگر نگه داشته می‌شود و هرگز در لاگ یا کد چاپ نمی‌شود.
 * - این API رسمی نیست؛ ممکن است با آپدیت میزیتو تغییر کند.
 */
import type { Project } from '../types';
import { CATEGORIES } from '../data/categories';
import { addDays, formatJalaliSlash, jalaliToGregorianIso } from './date';
import { normalizeSearchText } from './fuzzySearch';

const TOKEN_KEY = 'im_mizito_token_v1';
const SETTINGS_KEY = 'im_mizito_settings_v1';
const SYNCED_KEY = 'im_mizito_synced_v1';
const USER_MAP_KEY = 'im_mizito_user_map_v1';
const HOST_KEY = 'im_mizito_host_v1';

/** ستون‌های قالب واردات اکسل میزیتو (دقیقاً همان ۶ ستون) */
export const MIZITO_COLUMNS = [
  'عنوان وظیفه',
  'توضیحات وظیفه',
  'برچسب ها',
  'افراد',
  'زمان وظیفه',
  'عنوان لیست',
] as const;

export type MizitoColumn = (typeof MIZITO_COLUMNS)[number];

export interface MizitoRow {
  taskKey: string;
  projectId: string;
  taskId: string;
  title: string;
  notes: string;
  label: string;
  people: string;
  jalaliDate: string;
  objectTitle: string;
  deadlineIso: string | null;
  alreadySynced: boolean;
}

export interface MizitoUser {
  _id: string;
  first_name?: string;
  last_name?: string;
  deleted?: boolean;
}

export interface MizitoProjectRef {
  _id: string;
  title: string;
}

export interface MizitoSettings {
  projectId: string;
  projectTitle: string;
}

/* ------------------------------------------------------------------ */
/* ذخیره‌سازی محلی                                                     */
/* ------------------------------------------------------------------ */

function safeGet(key: string): string | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string) {
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

function cleanToken(raw: string): string {
  return String(raw || '').trim().replace(/^["']|["']$/g, '').replace(/\s+/g, '');
}

export function loadMizitoToken(): string {
  return safeGet(TOKEN_KEY) || '';
}

export function saveMizitoToken(token: string) {
  const value = cleanToken(token);
  if (value) safeSet(TOKEN_KEY, value);
  else window.localStorage.removeItem(TOKEN_KEY);
}

/** آدرس API میزیتو؛ کلاینت تست‌شده پیش‌فرض app.mizito.ir است */
export const MIZITO_HOSTS = ['https://app.mizito.ir', 'https://office.mizito.ir'];

export function loadMizitoHost(): string {
  return safeGet(HOST_KEY) || MIZITO_HOSTS[0];
}

export function saveMizitoHost(host: string) {
  safeSet(HOST_KEY, host || MIZITO_HOSTS[0]);
}

export function loadMizitoSettings(): MizitoSettings {
  try {
    const raw = safeGet(SETTINGS_KEY);
    return raw ? (JSON.parse(raw) as MizitoSettings) : { projectId: '', projectTitle: '' };
  } catch {
    return { projectId: '', projectTitle: '' };
  }
}

export function saveMizitoSettings(settings: MizitoSettings) {
  safeSet(SETTINGS_KEY, JSON.stringify(settings));
}

/** نگاشت نام مسئول در مسترپلن -> شناسه کاربر در میزیتو */
export function loadMizitoUserMap(): Record<string, string> {
  try {
    const raw = safeGet(USER_MAP_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function saveMizitoUserMap(map: Record<string, string>) {
  safeSet(USER_MAP_KEY, JSON.stringify(map));
}

const LABEL_MAP_KEY = 'im_mizito_label_map_v1';

export function loadMizitoLabelMap(): Record<string, string> {
  try {
    const raw = safeGet(LABEL_MAP_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function saveMizitoLabelMap(map: Record<string, string>) {
  safeSet(LABEL_MAP_KEY, JSON.stringify(map));
}

export interface MizitoLabelRef {
  id: string;
  title: string;
}

/**
 * پاسخ خام labels/getAll را (به هر شکلی که برگردد) به لیست برچسب‌های یکتا تبدیل می‌کند.
 * همان منطق اسکریپت کنسول: راه‌رفتن بازگشتی روی JSON و برداشتن جفت‌های id+title.
 */
export function extractMizitoLabels(raw: unknown): MizitoLabelRef[] {
  const out: MizitoLabelRef[] = [];
  const seen = new Set<string>();
  const walk = (n: unknown, depth: number) => {
    if (depth > 5 || !n) return;
    if (Array.isArray(n)) {
      n.forEach((v) => walk(v, depth + 1));
      return;
    }
    if (typeof n === 'object') {
      const obj = n as Record<string, unknown>;
      const id = obj._id || obj.id;
      const title = obj.title || obj.name || obj.label || obj.text || obj.short_name || obj.shortName;
      if (typeof id === 'string' && typeof title === 'string') {
        const t = title.trim();
        if (t && t.length < 80 && !seen.has(id)) {
          seen.add(id);
          out.push({ id, title: t });
          return;
        }
      }
      Object.keys(obj).forEach((k) => walk(obj[k], depth + 1));
    }
  };
  walk(raw, 0);
  return out;
}

/** حدس خودکار نگاشت برچسب فایل -> برچسب میزیتو */
export function autoMapLabels(
  fileLabels: string[],
  labels: MizitoLabelRef[]
): Record<string, string> {
  const map: Record<string, string> = {};
  const norm = (s: string) => normalizeSearchText(s || '').replace(/\s+/g, ' ').trim();
  for (const label of fileLabels) {
    const target = norm(label);
    if (!target) continue;
    let best: MizitoLabelRef | null = null;
    let bestScore = 0;
    for (const it of labels) {
      const full = norm(it.title);
      if (!full) continue;
      let s = 0;
      if (full === target) s = 100;
      else if (full.includes(target) || target.includes(full)) s = 70;
      else {
        const pt = target.split(' ').filter(Boolean);
        const ut = full.split(' ').filter(Boolean);
        const common = pt.filter((x) => ut.includes(x)).length;
        if (common && common >= Math.ceil(Math.min(pt.length, ut.length) / 2)) s = 30 + common * 10;
      }
      if (s > bestScore) {
        bestScore = s;
        best = it;
      }
    }
    if (best && bestScore >= 30) map[label] = best.id;
  }
  return map;
}

/** سابقه ایمپورت‌های گروهی (کلید -> زمان و تعداد) */
function loadSynced(): Record<string, string> {
  try {
    const raw = safeGet(SYNCED_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveSynced(map: Record<string, string>) {
  safeSet(SYNCED_KEY, JSON.stringify(map));
}

export function recordImport(key: string, count: number) {
  const map = loadSynced();
  map[key] = `${new Date().toISOString()}|${count}`;
  saveSynced(map);
}

export function loadImportHistory(): Record<string, string> {
  return loadSynced();
}

export function clearSyncedMarks() {
  safeSet(SYNCED_KEY, JSON.stringify({}));
}

export function resetMizitoConnection() {
  try {
    window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

/* ------------------------------------------------------------------ */
/* لایه شبکه (پروکسی لوکال)                                             */
/* ------------------------------------------------------------------ */

/** پاسخ خطا را به پیام قابل‌فهم تبدیل می‌کند */
const stripHtml = (s: string) =>
  String(s || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** پروکسی (vite/electron) بدنهٔ غیرJSON بالادست را داخل JSON می‌پیچد:
 *  { ok:false, upstreamStatus, upstreamType, upstreamUrl, error, body } */
interface MizitoProxyWrap {
  ok?: boolean;
  upstreamStatus?: number;
  upstreamType?: string;
  upstreamUrl?: string;
  error?: string;
  body?: string;
}

function unwrapProxyPayload(text: string): MizitoProxyWrap | null {
  try {
    const p = text ? (JSON.parse(text) as MizitoProxyWrap) : null;
    if (
      p &&
      typeof p === 'object' &&
      ('upstreamStatus' in p || 'upstreamUrl' in p) &&
      ('body' in p || 'error' in p)
    ) {
      return p;
    }
    return null;
  } catch {
    return null;
  }
}

/** استخراج «دلیل واقعی» بالادست از بسته‌بندی پروکسی (یا بدنهٔ خام) */
function upstreamSnippet(text: string): string | null {
  const wrapped = unwrapProxyPayload(text);
  if (wrapped) {
    const parts: string[] = [];
    parts.push(
      `بالادست HTTP ${wrapped.upstreamStatus ?? '?'}${wrapped.upstreamType ? ` · ${wrapped.upstreamType}` : ''}`
    );
    const detail = stripHtml(String(wrapped.body || '')).slice(0, 260) || wrapped.error;
    if (detail) parts.push(detail);
    if (wrapped.upstreamUrl) parts.push(wrapped.upstreamUrl);
    return parts.join(' — ');
  }
  const raw = stripHtml(text).slice(0, 200);
  return raw || null;
}

function describeHttpError(res: Response, text: string): string {
  let parsed: { error?: string; body?: string; upstreamStatus?: number; upstreamUrl?: string } | null =
    null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  if (res.status === 404 || res.status === 405) {
    return [
      `مسیر آپدیت/پروکسی روی سرور فعال نیست (HTTP ${res.status}).`,
      'سرور dev که الان بالا است قدیمی است: آن را کامل ببندید (Ctrl+C) و دوباره «npm run dev» را اجرا کنید.',
      parsed?.body ? `متن پاسخ: ${String(parsed.body).slice(0, 160)}` : '',
    ]
      .filter(Boolean)
      .join(' ');
  }
  if (res.status === 502) {
    const up = upstreamSnippet(text);
    return [
      'ارتباط این کامپیوتر با میزیتو برقرار نشد.',
      'اینترنت، فیلترشکن/پراکسی یا آنتی‌ویروس را بررسی کنید (سرور dev باید بتواند به app.mizito.ir وصل شود).',
      parsed?.error ? `جزئیات: ${parsed.error}` : '',
      up ? `پاسخ بالادست: ${up}` : '',
    ]
      .filter(Boolean)
      .join(' ');
  }
  if (res.status === 400) {
    const up = upstreamSnippet(text);
    const authHint = /token|auth|session|login|مجوز|نشست/i.test(
      String(parsed?.body || text || '')
    )
      ? 'به‌نظر می‌رسد توکن منقضی/نامعتبر است.'
      : '';
    const lines = [
      'میزیتو درخواست را با ۴۰۰ رد کرد (هر دو سرور و با/بدون User-Agent کروم امتحان شد).',
      authHint ||
        '۱) «تست اتصال» را در «تنظیمات سیستم ← توکن میزیتو» بزنید؛ اگر قرمز بود توکن را تازه بگیرید (copy(localStorage.token) از office.mizito.ir).',
      '۲) اگر «تست اتصال» سبز است ولی این خطا باقی است، احتمالاً contentId فایل آپلودشده دیگر معتبر نیست — یک بار دیگر دکمهٔ ایمپورت را بزنید تا فایل دوباره آپلود شود.',
      '۳) «تشخیص خودکار سرور» را بزنید؛ اگر یک ردیف ✅ شد همان هاست ذخیره می‌شود.',
    ];
    if (up) lines.push(`پاسخ بالادست: ${up}`);
    return lines.filter(Boolean).join(' ');
  }
  if (res.status === 401) {
    return 'توکن میزیتو منقضی یا نامعتبر است؛ از office.mizito.ir دوباره copy(localStorage.token) را بگیرید.';
  }
  if (parsed?.error) {
    return `${parsed.error}${parsed.upstreamStatus ? ` (HTTP ${parsed.upstreamStatus})` : ''}${
      parsed.body ? ` — ${String(parsed.body).slice(0, 160)}` : ''
    }`;
  }
  return `خطای غیرمنتظره (HTTP ${res.status})${text ? ` — ${text.slice(0, 160)}` : ''}`;
}

export interface MizitoProbeCase {
  label: string;
  status: number;
  type: string;
  json: boolean;
  preview: string;
}

export interface MizitoProbeReport {
  tokenLength: number;
  tokenStart: string;
  workingUrl: string | null;
  results: MizitoProbeCase[];
}

/** چند آدرس/هدر را با هم می‌زند تا معلوم شود کدام برای این حساب کار می‌کند */
export async function probeMizitoConnection(rawToken: string): Promise<MizitoProbeReport> {
  const res = await fetch('/api/mizito/probe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: cleanToken(rawToken) }),
  });
  const data = await res.json().catch(() => null);
  if (!data || !data.ok) {
    throw new Error(data?.error || 'تشخیص اتصال ناموفق بود (سرور dev را ری‌استارت کنید).');
  }
  return data as MizitoProbeReport;
}

/** اسکریپتی که در کنسولِ تبِ لاگین‌شده میزیتو اجرا می‌شود */
export const MIZITO_CONSOLE_SCRIPT = `(async () => {
  for (const host of ['https://app.mizito.ir', 'https://office.mizito.ir']) {
    try {
      const r = await fetch(host + '/api/workspace/userId', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-token': localStorage.token },
        body: '{}',
      });
      const t = await r.text();
      console.log(host, '->', r.status, t.slice(0, 160));
    } catch (e) {
      console.log(host, '-> error', e.message);
    }
  }
})();`;

/** بررسی می‌کند که پروکسی میزیتو در همین سرور dev بارگذاری شده باشد */
export async function probeMizitoProxy(): Promise<boolean> {
  try {
    const res = await fetch('/api/mizito/ping');
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data?.mizitoProxy);
  } catch {
    return false;
  }
}

/** ترتیب امتحان سرورها: سرور ذخیره‌شده اول، بعد بقیه */
function hostCandidates(): string[] {
  const saved = loadMizitoHost();
  return [saved, ...MIZITO_HOSTS.filter((h) => h !== saved)];
}

async function mizitoCall<T = unknown>(
  method: string,
  payload: Record<string, unknown> = {}
): Promise<T> {
  const token = loadMizitoToken();
  if (!token) throw new Error('توکن میزیتو وارد نشده است.');
  if (!(await probeMizitoProxy())) {
    throw new Error(
      'پروکسی میزیتو روی این سرور فعال نیست. برنامه را با «npm run dev» اجرا کنید (نه build/preview) و بعد از آپدیت، یک بار سرور را ری‌استارت کنید.'
    );
  }
  const saved = loadMizitoHost();
  let lastError: Error | null = null;
  for (const host of hostCandidates()) {
    try {
      const res = await fetch('/api/mizito/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, method, payload, apiHost: host }),
      });
      const text = await res.text();
      if (!res.ok) {
        lastError = new Error(describeHttpError(res, text));
        console.info(
          '[mizito]',
          method,
          '→',
          host,
          '→ HTTP',
          res.status,
          '—',
          stripHtml(unwrapProxyPayload(text)?.body || text).slice(0, 140)
        );
        // 4xx/5xx از لبهٔ میزیتو => سرور/هدر محتمل؛ بعدی را امتحان کن
        if ([400, 401, 403, 404, 502, 503].includes(res.status)) continue;
        throw lastError;
      }
      try {
        const parsed = (text ? JSON.parse(text) : null) as T;
        if (host !== saved) {
          saveMizitoHost(host);
          console.info('[mizito] سرور ذخیره‌شده رد شد؛ به‌جای آن روی', host, 'وصل شد؛ ذخیره شد.');
        }
        return parsed;
      } catch {
        lastError = new Error(`پاسخ غیرJSON از میزیتو (HTTP ${res.status}) — ${text.slice(0, 160)}`);
        continue;
      }
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      continue;
    }
  }
  throw lastError || new Error('میزیتو پاسخ قابل‌قبولی نداد.');
}

export interface MizitoIdentity {
  uid?: string;
  wid?: string;
  workspaces?: { _id: string; title: string; active?: boolean }[];
}

export async function testMizitoConnection(): Promise<MizitoIdentity> {
  const data = await mizitoCall<MizitoIdentity>('workspace.userId');
  if (!data || !data.uid) throw new Error('اتصال برقرار نشد.');
  return data;
}

export async function fetchMizitoProjects(): Promise<MizitoProjectRef[]> {
  const data = await mizitoCall<{ projects?: MizitoProjectRef[] }>('projects.getList');
  return Array.isArray(data?.projects) ? data.projects : [];
}

export async function fetchMizitoUsers(): Promise<MizitoUser[]> {
  const data = await mizitoCall<{ users?: MizitoUser[] }>('workspace.getUsers');
  return Array.isArray(data?.users) ? data.users : [];
}

export async function fetchMizitoLabels(): Promise<Record<string, unknown>> {
  const data = await mizitoCall<Record<string, unknown>>('labels.getAll', { type: 'task' });
  return data || {};
}

/* ------------------------------------------------------------------ */
/* ساخت ردیف‌ها                                                       */
/* ------------------------------------------------------------------ */

function gregorianIsoToMizitoDeadline(isoDate: string): string {
  // 06:30 UTC = 10:00 تهران، همان روز (تا تاریخ به روز قبل سرک نکند)
  return `${isoDate}T06:30:00.000Z`;
}

export function jalaliTextToIso(jalali: string): string | null {
  const parts = jalali.split(/[/\-\.]/).map((s) => Number(s));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [yy, mm, dd] = parts as [number, number, number];
  try {
    return jalaliToGregorianIso(yy, mm, dd);
  } catch {
    return null;
  }
}

/**
 * مقدار سلول «افراد» را به توکن‌های نقش/نام جدا می‌کند.
 * چون در مسترپلن یک وظیفه معمولاً چند نقش دارد («تحلیلگر، گرافیست» / «فیلمبردار، دستیار فیلمبردار، سناریونویس»)،
 * میزیتو هم موقع «تعیین اعضا» هر توکن را جدا می‌بیند؛ کلید نگاشت‌ها باید همان توکن‌ها باشند.
 */
export function splitAssignees(raw: string): string[] {
  return String(raw || '')
    .split(/[،,;؛|/\-–]+|\s+و\s+/g)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** کلید سابقه ایمپورت برای یک پروژه (با تغییر تاریخ شروع یا تعداد وظایف عوض می‌شود) */
export function projectImportKey(project: Project): string {
  return `${project.id}:${project.startDate}:${project.tasks.length}`;
}

export function buildMizitoRows(project: Project): MizitoRow[] {
  const history = loadSynced();
  const already = Boolean(history[projectImportKey(project)]);
  const rows = project.tasks
    .slice()
    .sort((a, b) => a.dayOffset - b.dayOffset)
    .map<MizitoRow>((t) => {
      const isoDate = addDays(project.startDate, t.dayOffset);
      const jalaliDate = formatJalaliSlash(isoDate);
      const taskKey = `${project.id}:${t.id}:${isoDate}`;
      return {
        taskKey,
        projectId: project.id,
        taskId: t.id,
        title: `${t.title} - ${project.name}`,
        notes: [t.notes, `پروژه: ${project.name}`, `مشتری: ${project.client}`]
          .filter(Boolean)
          .join('\n'),
        label: CATEGORIES[t.category]?.shortLabel || t.category,
        people: t.assignee || '',
        jalaliDate,
        objectTitle: project.name,
        deadlineIso: gregorianIsoToMizitoDeadline(isoDate),
        alreadySynced: already,
      };
    });
  return rows;
}

/* ------------------------------------------------------------------ */
/* ایمپورت گروهی (همان بخش Import داخل پروژه‌های میزیتو)               */
/* ------------------------------------------------------------------ */
/* جریان کار دقیقاً مثل ویزارد وب میزیتو است:
   ۱) آپلود فایل اکسل در `POST /api/content/upload` -> شناسه محتوا (contentId)
   ۲) `projects.importPrepare` -> پیش‌نمایش ردیف‌ها
   ۳) `projects.import`       -> ساخت یکجا پروژه و همه وظایف            */

import * as XLSX from 'xlsx';

function toWorkbookBlob(rows: MizitoRow[], sheetTitle = 'وظایف میزیتو'): Blob {
  const data = rows.map((r) => ({
    'عنوان وظیفه': r.title,
    'توضیحات وظیفه': r.notes.replace(/\r?\n/g, ' / '),
    'برچسب ها': r.label,
    'افراد': r.people || '',
    'زمان وظیفه': r.jalaliDate,
    'عنوان لیست': r.objectTitle,
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  ws['!views'] = [{ rightToLeft: true }];
  ws['!cols'] = [{ wch: 42 }, { wch: 46 }, { wch: 14 }, { wch: 22 }, { wch: 14 }, { wch: 26 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetTitle.slice(0, 31));
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

const JWT_SHAPE = /^eyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{3,}$/;

/** آیا این رشته یک JWT با payload حاوی `content` است؟ (همان چیزی که ویزارد «ایمپورت» به عنوان contentId می‌خواهد) */
function jwtHasContentKey(s: string): boolean {
  try {
    const part = s.split('.')[1];
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    const obj = JSON.parse(json) as Record<string, unknown>;
    return Boolean(obj && typeof obj === 'object' && 'content' in obj);
  } catch {
    return false;
  }
}

/**
 * جستجوی عمیق برای شناسه فایل (contentId) در پاسخ آپلود.
 * مزیتو «شناسه محتوا» را به صورت JWT می‌خواهد (payload آن حاوی `content` است —
 * همان چیزی که ویزارد در درخواست importPrepare می‌فرستد)، نه _id شیء رسانه.
 * اولویت: JWT با کلید content ← JWT هایی که کلیدشان jwt/token/contentId است ←
 * در نهایت کلیدهای قدیمی (_id و id و …) به عنوان fallback.
 */
function extractContentId(media: unknown): string {
  const keyPriority = ['contentId', 'content_id', 'jwt', 'token'];
  const wanted = ['contentId', 'content_id', '_id', 'id', 'jwt', 'token'];
  const candidates: string[] = [];
  const seen: string[] = [];
  const walk = (node: unknown, depth: number, path: string) => {
    if (depth > 5 || node == null) return;
    const last = (path.split('.').pop() || '').replace(/\[\d+\]$/, '');
    if (typeof node === 'string' || typeof node === 'number') {
      const s = String(node).trim();
      if (JWT_SHAPE.test(s)) {
        const keyIdx = keyPriority.indexOf(last);
        const prio = (jwtHasContentKey(s) ? 0 : 10) + (keyIdx === -1 ? 5 : keyIdx);
        candidates.push(`${prio}:${s}`);
        return;
      }
      if (wanted.includes(last)) seen.push(`${wanted.indexOf(last)}:${s}`);
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((v, i) => walk(v, depth + 1, `${path}[${i}]`));
      return;
    }
    if (typeof node === 'object') {
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        if (k === 'access_token') continue; // توکن نشست در این JWT ها هست
        walk(v, depth + 1, path ? `${path}.${k}` : k);
      }
    }
  };
  walk(media, 0, '');
  candidates.sort((a, b) => Number(a.split(':')[0]) - Number(b.split(':')[0]));
  const jwtHit = candidates[0]?.split(':').slice(1).join(':');
  if (jwtHit) {
    console.info('[mizito] contentId ← JWT', jwtHasContentKey(jwtHit) ? '(دارای کلید content)' : '(بدون کلید content)', `len=${jwtHit.length}`);
    return jwtHit;
  }
  seen.sort();
  const hit = seen[0]?.split(':').slice(1).join(':');
  if (!hit) throw new Error('شناسه فایل در پاسخ آپلود پیدا نشد (ساختار پاسخ عوض شده است).');
  console.info('[mizito] contentId ← شناسهٔ خام (fallback)', `len=${hit.length}`);
  return hit;
}

export interface MizitoUploadResult {
  contentId: string;
  raw: unknown;
}

export async function uploadMizitoWorkbook(rows: MizitoRow[], fileName: string): Promise<MizitoUploadResult> {
  const token = loadMizitoToken();
  if (!token) throw new Error('توکن میزیتو وارد نشده است.');
  if (!(await probeMizitoProxy())) {
    throw new Error('پروکسی میزیتو فعال نیست؛ سرور dev را ری‌استارت کنید.');
  }
  const blob = toWorkbookBlob(rows);
  const saved = loadMizitoHost();
  let lastError: Error | null = null;
  for (const host of hostCandidates()) {
    const form = new FormData();
    form.append('sendAsFile', 'true');
    form.append('upload', blob, fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`);
    let res: Response;
    try {
      res = await fetch('/api/mizito/upload', {
        method: 'POST',
        headers: { 'x-mizito-token': token, 'x-mizito-host': host },
        body: form,
      });
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      continue;
    }
    const text = await res.text();
    let media: unknown = null;
    try {
      media = text ? JSON.parse(text) : null;
    } catch {
      lastError = new Error(`پاسخ غیرJSON از آپلود (HTTP ${res.status}) — ${text.slice(0, 160)}`);
      continue;
    }
    if (!res.ok) {
      lastError = new Error(describeHttpError(res, text));
      console.info(
        '[mizito] upload →',
        host,
        '→ HTTP',
        res.status,
        '—',
        stripHtml(unwrapProxyPayload(text)?.body || text).slice(0, 140)
      );
      if ([400, 401, 403, 404, 502, 503].includes(res.status)) continue;
      throw lastError;
    }
    if (host !== saved) {
      saveMizitoHost(host);
      console.info('[mizito] آپلود از طریق', host, 'موفق شد؛ ذخیره شد.');
    }
    if (media && typeof media === 'object') {
      console.info('[mizito] آپلود ✅ ← کلیدهای پاسخ:', Object.keys(media as Record<string, unknown>).slice(0, 16).join(', '));
    }
    return { contentId: extractContentId(media), raw: media };
  }
  throw lastError || new Error('آپلود به میزیتو انجام نشد.');
}

export type MizitoImportType = 'excel' | 'csv' | 'trello';

export interface MizitoBulkImportOptions {
  contentId: string;
  importType?: MizitoImportType;
  projectTitle: string;
  memberAssign?: Record<string, string>;
  labelAssign?: Record<string, string>;
  fieldIndexes?: Record<string, number> | number[];
  kanbanDoneListTitle?: string;
}

export interface MizitoBulkImportResult {
  prepared: unknown;
  imported: unknown;
}

/** مرحله ۲ ویزارد: نمایش ردیف‌های تشخیص‌داده‌شده */
export async function mizitoPrepareImport(
  contentId: string,
  importType: MizitoImportType = 'excel'
): Promise<unknown> {
  return mizitoCall<unknown>('projects.importPrepare', { contentId, importType });
}

/** مرحله ۳ ویزارد: ایجاد یکجا پروژه با همه وظایف */
export async function mizitoBulkImport(
  opts: MizitoBulkImportOptions
): Promise<MizitoBulkImportResult> {
  if (!opts.projectTitle.trim()) throw new Error('عنوان پروژه مقصد را وارد کنید.');
  const prepared = await mizitoCall<unknown>('projects.importPrepare', {
    contentId: opts.contentId,
    importType: opts.importType || 'excel',
  });
  const imported = await mizitoCall<unknown>('projects.import', {
    contentId: opts.contentId,
    importType: opts.importType || 'excel',
    projectTitle: opts.projectTitle.trim(),
    memberAssign: JSON.stringify(opts.memberAssign || {}),
    labelAssign: JSON.stringify(opts.labelAssign || {}),
    fieldIndexes:
      opts.fieldIndexes && (opts.fieldIndexes as unknown[]).length ? opts.fieldIndexes : [0, 1, 2, 3, 4, 5],
    kanbanDoneListTitle: opts.kanbanDoneListTitle || '',
  });
  return { prepared, imported };
}

/** خلاصه قابل‌فهم از پاسخ importPrepare برای نمایش در UI */
export function describePrepared(prepared: unknown): { rows: number; errors: number; hint: string } {
  const json = JSON.stringify(prepared) || '';
  const rowCount = (prepared as { count?: number; rows?: unknown[]; total?: number } | null) || {};
  const rows =
    rowCount.count ||
    rowCount.total ||
    (Array.isArray(rowCount.rows) ? rowCount.rows.length : 0) ||
    (json.match(/"title"/g) || []).length;
  const errors = (json.match(/error/gi) || []).length;
  return {
    rows: Number(rows) || 0,
    errors: Number(errors) || 0,
    hint: rows ? `${toFaNumSafe(Number(rows))} ردیف قابل انتقال` : 'پیش‌نمایش برگشت؛ ساختار را بررسی کنید',
  };
}

function toFaNumSafe(n: number) {
  return String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
}

/* ------------------------------------------------------------------ */
/* خروجی CSV مطابق قالب واردات میزیتو                                 */
/* ------------------------------------------------------------------ */

export function mizitoRowsToCsv(rows: MizitoRow[]): string {
  const esc = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
  const header = MIZITO_COLUMNS.map(esc).join(',');
  const body = rows.map((r) =>
    [r.title, r.notes, r.label, r.people || '', r.jalaliDate, r.objectTitle]
      .map((v) => esc(String(v).replace(/\r?\n/g, ' / ')))
      .join(',')
  );
  return `\uFEFF${header}\n${body.join('\n')}`;
}

export function downloadMizitoCsv(rows: MizitoRow[], fileName: string) {
  const blob = new Blob([mizitoRowsToCsv(rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName.endsWith('.csv') ? fileName : `${fileName}.csv`;
  a.setAttribute('dir', 'rtl');
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** حدس خودکار نگاشت نام مسئول -> کاربر میزیتو */
export function autoMapAssignees(
  people: string[],
  users: MizitoUser[]
): Record<string, string> {
  const map: Record<string, string> = {};
  const norm = (s: string) => normalizeSearchText(s || '').replace(/\s+/g, ' ').trim();
  for (const person of people) {
    if (!person) continue;
    const target = norm(person);
    if (!target) continue;
    const hit = users.find((u) => {
      if (u.deleted) return false; // اعضای حذف‌شده از فضای کار را نگاشت نکن
      const full = norm(`${u.first_name || ''} ${u.last_name || ''}`);
      return full === target || full.includes(target) || target.includes(full);
    });
    if (hit) map[person] = hit._id;
  }
  return map;
}

/* ------------------------------------------------------------------ */
/* مسیر جایگزین: ایمپورت از کنسول تب میزیتو (بدون پروکسی)                */
/* ------------------------------------------------------------------ */
/* وقتی سرور خارج از تب میزیتو (مثل پروکسی سرور dev) با HTTP 400 رد می‌شود،
   اما همان درخواست‌ها از داخل تب لاگین‌شده میزیتو موفق‌اند، راه مطمئن همین
   مسیر است: دانلود فایل اکسل + اجرای اسکریپت در Console که فایل را انتخاب،
   آپلود، پیش‌نمایش و در نهایت پروژه را یکجا می‌سازد. */

/** دانلود فایل اکسل میزیتو (همان قالب ۶ ستونی) بدون ارسال به سرور */
export function downloadMizitoWorkbook(rows: MizitoRow[], fileName: string) {
  const blob = toWorkbookBlob(rows);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`;
  a.setAttribute('dir', 'rtl');
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface MizitoConsoleImportOptions {
  projectTitle: string;
  /** نام‌های distinct مسئولین موجود در ستون «افراد» */
  people: string[];
  /** نام‌های distinct برچسب‌های موجود در ستون «برچسب ها» */
  labels?: string[];
  /** نگاشت دستی (نام -> شناسه کاربر میزیتو)؛ مقادیر خالی نادیده گرفته می‌شود */
  memberAssign?: Record<string, string>;
  labelAssign?: Record<string, string>;
  fieldIndexes?: Record<string, number> | number[];
  importType?: MizitoImportType;
  kanbanDoneListTitle?: string;
}

/**
 * اسکریپتی خودکفا تولید می‌کند که کاربر در کنسولِ تبِ لاگین‌شده میزیتو
 * (app.mizito.ir یا office.mizito.ir) پیست می‌کند. اسکریپت:
 *   ۱) روی صفحه یک دکمه «انتخاب فایل اکسل» می‌گذارد
 *   ۲) فایل دانلودشده را در /api/content/upload آپلود می‌کند
 *   ۳) شناسه محتوا را از پاسخ استخراج می‌کند
 *   ۴) projects.importPrepare را می‌زند (پیش‌نمایش)
 *   ۵) اعضا را (نگاشت دستی + تطبیق تقریبی با کاربراهای getUsers) تعیین می‌کند
 *   ۶) با تأیید کاربر، projects.import را می‌زند و پروژه را یکجا می‌سازد
 * همه درخواست‌ها same-origin و با توکن داخل localStorage تب میزیتو انجام می‌شود.
 */
export function buildMizitoConsoleImportScript(opts: MizitoConsoleImportOptions): string {
  const manualAssign = Object.fromEntries(
    Object.entries(opts.memberAssign || {}).filter(([, v]) => Boolean(v))
  );
  const embedded = {
    projectTitle: (opts.projectTitle || '').trim() || 'ایمپورت مسترپلن',
    importType: opts.importType || 'excel',
    people: opts.people,
    memberAssign: manualAssign,
    labelAssign: opts.labelAssign || {},
    labels: opts.labels || [],
    fieldIndexes:
      opts.fieldIndexes && (opts.fieldIndexes as unknown[]).length ? opts.fieldIndexes : [0, 1, 2, 3, 4, 5],
    kanbanDoneListTitle: opts.kanbanDoneListTitle || '',
  };
  const json = JSON.stringify(embedded).replace(/</g, '\\u003c');

  return `(async () => {
  var OPT = ${json};
  var TOKEN = '';
  try { TOKEN = localStorage.token || ''; } catch (e) {}
  var say = function (m) { console.log('%c[ایمپورت مسترپلن] ' + m, 'color:#7dd3fc;font-weight:bold'); };
  var fail = function (m, extra) { console.error('%c[ایمپورت مسترپلن] ' + m, 'color:#fda4af;font-weight:bold', extra === undefined ? '' : extra); };
  if (!TOKEN) { fail('توکن در localStorage این تب نیست؛ مطمئن شوید داخل تب میزیتو (لاگین‌شده) هستید.'); return; }

  var normalize = function (s) {
    s = String(s || '');
    s = s.replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ه').replace(/ۀ/g, 'ه');
    s = s.replace(/[\\u0640\\u200c\\u200f\\u2060\\ufeff]/g, '');
    s = s.replace(/[\\u064b-\\u065f\\u0670]/g, '');
    s = s.replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); });
    s = s.replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); });
    return s.toLowerCase().replace(/\\s+/g, ' ').trim();
  };

  var extractContentId = function (media) {
    var JWT_SHAPE = /^eyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{3,}$/;
    var jwtHasContent = function (s) {
      try {
        var b64 = s.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        while (b64.length % 4) b64 += '=';
        var obj = JSON.parse(atob(b64));
        return !!(obj && typeof obj === 'object' && Object.prototype.hasOwnProperty.call(obj, 'content'));
      } catch (e) { return false; }
    };
    var keyPriority = ['contentId', 'content_id', 'jwt', 'token'];
    var wanted = ['contentId', 'content_id', '_id', 'id', 'jwt', 'token'];
    var candidates = [], seen = [];
    var walk = function (n, d, p) {
      if (d > 5 || n === null || n === undefined) return;
      var last = String(p).split('.').pop() || '';
      last = last.replace(/\[\d+\]$/, '');
      if (typeof n === 'string' || typeof n === 'number') {
        var s = String(n).trim();
        if (JWT_SHAPE.test(s)) {
          var ki = keyPriority.indexOf(last);
          candidates.push(((jwtHasContent(s) ? 0 : 10) + (ki === -1 ? 5 : ki)) + ':' + s);
          return;
        }
        if (wanted.indexOf(last) >= 0) seen.push(wanted.indexOf(last) + ':' + s);
        return;
      }
      if (Array.isArray(n)) { n.forEach(function (v, i) { walk(v, d + 1, p + '[' + i + ']'); }); return; }
      if (typeof n === 'object') {
        Object.keys(n).forEach(function (k) {
          if (k === 'access_token') return;
          walk(n[k], d + 1, p ? p + '.' + k : k);
        });
      }
    };
    walk(media, 0, '');
    candidates.sort(function (a, b) { return Number(a.split(':')[0]) - Number(b.split(':')[0]); });
    if (candidates.length) return candidates[0].split(':').slice(1).join(':');
    seen.sort();
    return seen.length ? seen[0].split(':').slice(1).join(':') : null;
  };

  var api = async function (path, body) {
    var r = await fetch('/api/' + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-token': TOKEN },
      body: JSON.stringify(body || {}),
    });
    var t = await r.text();
    var j = null;
    try { j = t ? JSON.parse(t) : null; } catch (e) {}
    return { status: r.status, json: j, text: t };
  };

  var splitTokens = function (raw) {
    return String(raw || '')
      .split(/[،,;؛|/\\u2013-]+|\\s+و\\s+/g)
      .map(function (t) { return String(t || '').trim(); })
      .filter(Boolean);
  };

  var normalizeText = function (s) {
    s = String(s || '');
    s = s.replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ه').replace(/ۀ/g, 'ه');
    s = s.replace(/[\u0640\u200c\u200f\u2060\ufeff]/g, '').replace(/[\u064b-\u065f\u0670]/g, '');
    return s.toLowerCase().replace(/\\s+/g, ' ').trim();
  };

  var fetchAllUsers = async function () {
    var resp = await api('workspace/getUsers', {});
    console.log('[ایمپورت مسترپلن] workspace/getUsers ->', resp.status, resp.text);
    var d = resp.json, users = [];
    if (Array.isArray(d)) users = d;
    else if (d && Array.isArray(d.users)) users = d.users;
    else if (d && Array.isArray(d.data)) users = d.data;
    else if (d && d.data && Array.isArray(d.data.users)) users = d.data.users;
    else if (d && d.workspace && Array.isArray(d.workspace.users)) users = d.workspace.users;
    return users.filter(function (u) { return u && (u._id || u.id) && !u.deleted; });
  };

  var fetchAllLabels = async function () {
    var resp = await api('labels/getAll', { type: 'task' });
    console.log('[ایمپورت مسترپلن] labels/getAll ->', resp.status);
    if (!(resp.status >= 200 && resp.status < 300)) return [];
    var labels = [], seen = {};
    var walk = function (n, depth) {
      if (depth > 5 || !n) return;
      if (Array.isArray(n)) { n.forEach(function (v) { walk(v, depth + 1); }); return; }
      if (typeof n === 'object') {
        var id = n._id || n.id;
        var title = n.title || n.name || n.label || n.text || n.short_name || n.shortName;
        if (typeof id === 'string' && typeof title === 'string') {
          var t = title.trim();
          if (t && t.length < 80 && !seen[id]) { seen[id] = true; labels.push({ id: id, title: t }); return; }
        }
        Object.keys(n).forEach(function (k) { walk(n[k], depth + 1); });
      }
    };
    walk(resp.json, 0);
    return labels;
  };

  var matchItem = function (text, items, titleOf) {
    var t = normalizeText(text);
    if (!t) return null;
    var best = null, bestScore = 0;
    items.forEach(function (it) {
      var full = normalizeText(titleOf(it));
      if (!full) return;
      var s = 0;
      if (full === t) s = 100;
      else if (full.indexOf(t) >= 0 || t.indexOf(full) >= 0) s = 70;
      else {
        var pt = t.split(' ').filter(Boolean), ut = full.split(' ').filter(Boolean);
        var common = pt.filter(function (x) { return ut.indexOf(x) >= 0; }).length;
        if (common && common >= Math.ceil(Math.min(pt.length, ut.length) / 2)) s = 30 + common * 10;
      }
      if (s > bestScore) { bestScore = s; best = it; }
    });
    return bestScore >= 30 ? best : null;
  };

  var makeSelect = function (options, autoId) {
    var sel = document.createElement('select');
    sel.style.cssText = 'background:#1e293b;color:#e2e8f0;border:1px solid rgba(255,255,255,.18);border-radius:8px;padding:5px 8px;font-family:Tahoma;font-size:12px;max-width:190px';
    var o0 = document.createElement('option');
    o0.value = ''; o0.textContent = 'هیچ‌کدام';
    sel.appendChild(o0);
    options.forEach(function (op) {
      var o = document.createElement('option');
      o.value = op.id; o.textContent = op.title;
      if (autoId && op.id === autoId) o.selected = true;
      sel.appendChild(o);
    });
    return sel;
  };

  var makeMappingTable = function (heading, names, options, autoIds) {
    var wrap = document.createElement('div');
    wrap.style.cssText = 'max-height:30vh;overflow-y:auto;margin-top:8px;border:1px solid rgba(255,255,255,.14);border-radius:10px;padding:8px';
    var h = document.createElement('div');
    h.textContent = heading;
    h.style.cssText = 'font-weight:bold;color:#a5b4fc;margin-bottom:4px';
    wrap.appendChild(h);
    var selects = {};
    names.forEach(function (name) {
      var row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:3px 0;border-top:1px solid rgba(255,255,255,.06)';
      var lab = document.createElement('span');
      lab.textContent = name; lab.title = name;
      lab.style.cssText = 'color:#e2e8f0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:160px';
      var sel = makeSelect(options, autoIds[name] || '');
      row.appendChild(lab); row.appendChild(sel);
      wrap.appendChild(row);
      selects[name] = sel;
    });
    return { wrap: wrap, selects: selects };
  };


  var styleTag = document.createElement('style');
  styleTag.textContent =
    '.rm-backdrop{position:fixed;inset:0;z-index:2147483646;background:rgba(2,6,23,.62);backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);opacity:0;transition:opacity .4s ease}' +
    '.rm-backdrop.rm-in{opacity:1}' +
    '.rm-modal{position:fixed;top:50%;left:50%;transform:translate(-50%,-44%) scale(.95);opacity:0;z-index:2147483647;width:min(580px,calc(100vw - 28px));max-height:88vh;overflow-y:auto;overflow-x:hidden;direction:rtl;text-align:right;color:#e2e8f0;font-family:Vazirmatn,Tahoma,sans-serif;font-size:12.5px;line-height:1.9;background:linear-gradient(168deg,#1e2740 0%,#101a30 45%,#0b1120 100%);border:1px solid rgba(148,163,184,.22);border-radius:22px;box-shadow:0 34px 90px rgba(0,0,0,.62),inset 0 1px 0 rgba(255,255,255,.07),0 0 110px rgba(99,102,241,.16);transition:transform .5s cubic-bezier(.22,1.35,.36,1),opacity .35s ease}' +
    '.rm-modal.rm-in{transform:translate(-50%,-50%) scale(1);opacity:1}' +
    '.rm-topbar{height:4px;background:linear-gradient(90deg,#22d3ee 0%,#818cf8 35%,#a78bfa 65%,#f472b6 100%);border-radius:22px 22px 0 0}' +
    '.rm-head{display:flex;align-items:center;gap:12px;padding:16px 18px 4px 18px}' +
    '.rm-badge{flex:0 0 auto;width:52px;height:52px;border-radius:15px;background:linear-gradient(145deg,#6366f1,#8b5cf6);display:flex;align-items:center;justify-content:center;box-shadow:0 8px 22px rgba(139,92,246,.45),inset 0 1px 0 rgba(255,255,255,.35)}' +
    '.rm-titles{flex:1 1 auto;min-width:0}' +
    '.rm-title{font-size:15px;font-weight:800;color:#f1f5f9;letter-spacing:-.2px}' +
    '.rm-sub{font-size:11px;color:#94a3b8;margin-top:1px}' +
    '.rm-x{flex:0 0 auto;width:32px;height:32px;border-radius:10px;border:1px solid rgba(148,163,184,.25);background:rgba(148,163,184,.08);color:#94a3b8;font-size:15px;cursor:pointer;transition:all .2s}' +
    '.rm-x:hover{background:rgba(244,63,94,.18);color:#fda4af;border-color:rgba(244,63,94,.4)}' +
    '.rm-steps{display:flex;align-items:center;gap:4px;padding:10px 18px 2px 18px}' +
    '.rm-step{display:flex;align-items:center;gap:6px;min-width:0}' +
    '.rm-dot{flex:0 0 auto;width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;color:#a5b4fc;background:rgba(99,102,241,.16);border:1px solid rgba(129,140,248,.4);transition:all .3s}' +
    '.rm-lbl{font-size:10px;color:#cbd5e1;white-space:nowrap}' +
    '.rm-line{flex:1 1 auto;height:2px;border-radius:2px;background:rgba(148,163,184,.18);min-width:6px;transition:background .35s}' +
    '.rm-line-done{background:linear-gradient(90deg,#34d399,#22d3ee)}' +
    '.rm-step.rm-active .rm-dot{background:linear-gradient(145deg,#6366f1,#8b5cf6);color:#fff;border-color:transparent;box-shadow:0 0 0 4px rgba(129,140,248,.22);animation:rmPulse 1.6s ease-in-out infinite}' +
    '.rm-step.rm-active .rm-lbl{color:#e0e7ff;font-weight:700}' +
    '.rm-step.rm-done .rm-dot{background:#10b981;border-color:transparent;color:#052e21}' +
    '.rm-step.rm-done .rm-lbl{color:#6ee7b7}' +
    '.rm-step.rm-error .rm-dot{background:#f43f5e;border-color:transparent;color:#fff;animation:none}' +
    '.rm-pad{padding:10px 18px 12px 18px}' +
    '.rm-dz{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-align:center;border:1.6px dashed rgba(129,140,248,.45);border-radius:16px;background:radial-gradient(120% 140% at 50% 0%,rgba(99,102,241,.14) 0%,rgba(99,102,241,.03) 60%,transparent 100%);padding:20px 14px;cursor:pointer;transition:all .25s;margin-bottom:8px}' +
    '.rm-dz:hover{border-color:#818cf8;background:radial-gradient(120% 140% at 50% 0%,rgba(99,102,241,.22) 0%,rgba(99,102,241,.06) 60%,transparent 100%);box-shadow:0 0 32px rgba(99,102,241,.22)}' +
    '.rm-dz-t{font-size:13px;font-weight:800;color:#e0e7ff}' +
    '.rm-dz-s{font-size:10.5px;color:#94a3b8}' +
    '.rm-chip{display:flex;align-items:center;gap:10px;border:1px solid rgba(52,211,153,.4);background:rgba(16,185,129,.1);border-radius:14px;padding:10px 12px;margin-bottom:8px}' +
    '.rm-chip-ic{font-size:22px}' +
    '.rm-chip-meta{min-width:0;flex:1 1 auto}' +
    '.rm-chip-name{font-size:12px;font-weight:700;color:#d1fae5;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.rm-chip-size{font-size:10px;color:#6ee7b7}' +
    '.rm-chip-ok{flex:0 0 auto;width:26px;height:26px;border-radius:50%;background:#10b981;color:#052e21;font-weight:900;display:flex;align-items:center;justify-content:center;font-size:14px}' +
    '.rm-map{margin-bottom:6px}' +
    '.rm-map select{width:100%}' +
    '.rm-status{display:flex;align-items:center;gap:8px;margin-top:8px;border-radius:12px;background:rgba(148,163,184,.07);border:1px solid rgba(148,163,184,.12);padding:8px 12px}' +
    '.rm-status-txt{white-space:pre-line;color:#cbd5e1}' +
    '.rm-pulse{flex:0 0 auto;width:10px;height:10px;border-radius:50%;background:#38bdf8;box-shadow:0 0 0 0 rgba(56,189,248,.6);animation:rmPulseDot 1.5s ease-out infinite}' +
    '.rm-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;border-top:1px solid rgba(148,163,184,.14);padding:10px 18px 14px 18px}' +
    '.rm-brand{font-size:10.5px;color:#64748b;letter-spacing:.4px}' +
    '.rm-brand b{color:#a5b4fc;font-weight:800}' +
    '.rm-brand span{color:#38bdf8}' +
    '.rm-actions{display:flex;align-items:center;gap:8px}' +
    '.rm-btn{font-family:inherit;font-size:12px;font-weight:800;border-radius:12px;padding:9px 18px;cursor:pointer;border:0;transition:all .2s}' +
    '.rm-ghost{background:transparent;color:#94a3b8;border:1px solid rgba(148,163,184,.3)}' +
    '.rm-ghost:hover{color:#e2e8f0;border-color:rgba(226,232,240,.45)}' +
    '.rm-go{background:linear-gradient(145deg,#10b981,#34d399);color:#052e21;box-shadow:0 10px 26px rgba(16,185,129,.35),inset 0 1px 0 rgba(255,255,255,.5)}' +
    '.rm-go:hover{transform:translateY(-1px);box-shadow:0 14px 32px rgba(16,185,129,.45),inset 0 1px 0 rgba(255,255,255,.5)}' +
    '.rm-go:disabled{opacity:.55;cursor:default;transform:none}' +
    '.rm-hidden{display:none !important}' +
    '.rm-success{display:flex;flex-direction:column;align-items:center;gap:10px;padding:26px 18px 30px 18px;text-align:center}' +
    '.rm-ok-title{font-size:17px;font-weight:900;color:#f0fdf4;margin-top:2px}' +
    '.rm-ok-sub{font-size:12px;color:#a7f3d0}' +
    '.rm-ok-note{font-size:11px;color:#94a3b8;margin-top:4px}' +
    '.rm-ok-note b{color:#e2e8f0}' +
    '.rm-track{width:220px;height:6px;border-radius:99px;background:rgba(148,163,184,.15);overflow:hidden}' +
    '.rm-fill{height:100%;width:100%;border-radius:99px;background:linear-gradient(90deg,#34d399,#22d3ee);transition:width .08s linear}' +
    '.rm-okring{animation:rmPop .7s cubic-bezier(.22,1.6,.36,1) both}' +
    '@keyframes rmPop{0%{transform:scale(.3);opacity:0}60%{transform:scale(1.18)}100%{transform:scale(1);opacity:1}}' +
    '@keyframes rmPulse{0%,100%{box-shadow:0 0 0 4px rgba(129,140,248,.22)}50%{box-shadow:0 0 0 7px rgba(129,140,248,.1)}}' +
    '@keyframes rmPulseDot{0%{box-shadow:0 0 0 0 rgba(56,189,248,.55)}70%{box-shadow:0 0 0 7px rgba(56,189,248,0)}100%{box-shadow:0 0 0 0 rgba(56,189,248,0)}}';
  document.head.appendChild(styleTag);

  var backdrop = document.createElement('div');
  backdrop.className = 'rm-backdrop';
  document.body.appendChild(backdrop);

  var host = document.createElement('div');
  host.dir = 'rtl';
  host.className = 'rm-modal';

  var topbar = document.createElement('div');
  topbar.className = 'rm-topbar';
  host.appendChild(topbar);

  var head = document.createElement('div');
  head.className = 'rm-head';
  head.innerHTML = '<div class="rm-badge"><svg width="27" height="27" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4.2" width="14" height="16.8" rx="2.6"/><path d="M9 4a2 2 0 0 1 6 0"/><path d="M9.6 13.2l1.9 1.9 3.6-4.2"/></svg></div>' +
    '<div class="rm-titles"><div class="rm-title">ایمپورت مسترپلن به میزیتو</div><div class="rm-sub">فایل اکسل خروجی مسترپلن را در همین صفحه به پروژهٔ میزیتو تبدیل کنید</div></div>' +
    '<button type="button" class="rm-x" aria-label="بستن">✕</button>';
  host.appendChild(head);

  var CHECK_SVG = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="#052e21" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>';
  var stepsRow = document.createElement('div');
  stepsRow.className = 'rm-steps';
  var stepDefs = ['فایل', 'آپلود', 'پیش‌نمایش', 'تطبیق اعضا', 'ساخت'];
  var stepEls = [];
  stepDefs.forEach(function (lbl, i) {
    var st = document.createElement('div');
    st.className = 'rm-step';
    st.innerHTML = '<span class="rm-dot">' + (i + 1) + '</span><span class="rm-lbl">' + lbl + '</span>';
    stepsRow.appendChild(st);
    stepEls.push(st);
    if (i < stepDefs.length - 1) { var line = document.createElement('div'); line.className = 'rm-line'; stepsRow.appendChild(line); }
  });
  host.appendChild(stepsRow);
  var setStep = function (n) {
    stepEls.forEach(function (st, i) {
      var dot = st.querySelector('.rm-dot');
      st.classList.toggle('rm-done', i < n - 1);
      st.classList.toggle('rm-active', i === n - 1);
      st.classList.toggle('rm-error', false);
      if (i < n - 1) dot.innerHTML = CHECK_SVG; else dot.textContent = String(i + 1);
    });
    var lines = stepsRow.querySelectorAll('.rm-line');
    for (var li = 0; li < lines.length; li++) lines[li].classList.toggle('rm-line-done', li < n - 1);
  };
  var markStepError = function (n) {
    var st = stepEls[n - 1];
    if (!st) return;
    st.classList.remove('rm-active');
    st.classList.add('rm-error');
    st.querySelector('.rm-dot').textContent = '!';
  };

  var bodyMain = document.createElement('div');
  bodyMain.className = 'rm-pad';

  var fileLabel = document.createElement('label');
  fileLabel.className = 'rm-dz';
  fileLabel.innerHTML = '<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#c7d2fe" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4"/><path d="M7.5 8.5L12 4l4.5 4.5"/><path d="M4 16v3.2A1.8 1.8 0 0 0 5.8 21h12.4a1.8 1.8 0 0 0 1.8-1.8V16"/></svg><span class="rm-dz-t">انتخاب فایل اکسل مسترپلن</span><span class="rm-dz-s">فایلی با پسوند .xlsx یا .csv انتخاب کنید</span>';
  var fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.xlsx,.xls,.csv';
  fileInput.className = 'rm-hidden';
  fileLabel.appendChild(fileInput);
  bodyMain.appendChild(fileLabel);

  var fileChip = document.createElement('div');
  fileChip.className = 'rm-chip rm-hidden';
  bodyMain.appendChild(fileChip);

  var mapWrap = document.createElement('div');
  mapWrap.className = 'rm-map';
  bodyMain.appendChild(mapWrap);

  var statusRow = document.createElement('div');
  statusRow.className = 'rm-status';
  statusRow.innerHTML = '<span class="rm-pulse"></span><span class="rm-status-txt">آماده‌اید؛ فایل را انتخاب کنید.</span>';
  var status = statusRow.querySelector('.rm-status-txt');
  bodyMain.appendChild(statusRow);
  host.appendChild(bodyMain);

  var footer = document.createElement('div');
  footer.className = 'rm-foot';
  footer.innerHTML = '<div class="rm-brand"><b>مسترپلن</b> <span>✕</span> میزیتو</div>';
  var actions = document.createElement('div');
  actions.className = 'rm-actions';
  var cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'rm-btn rm-ghost';
  cancelBtn.textContent = 'انصراف';
  var confirmBtn = document.createElement('button');
  confirmBtn.type = 'button';
  confirmBtn.className = 'rm-btn rm-go rm-hidden';
  confirmBtn.textContent = 'ساخت پروژه و وظایف در میزیتو';
  actions.appendChild(cancelBtn); actions.appendChild(confirmBtn);
  footer.appendChild(actions);
  host.appendChild(footer);

  var successView = document.createElement('div');
  successView.className = 'rm-success rm-hidden';
  successView.innerHTML = '<div class="rm-okring"><svg viewBox="0 0 64 64" width="92" height="92"><circle cx="32" cy="32" r="27" fill="rgba(16,185,129,.13)" stroke="#34d399" stroke-width="3.2"/><path d="M20.5 33.2l7.6 7.6L43.8 24" fill="none" stroke="#34d399" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/></svg></div>' +
    '<div class="rm-ok-title">پروژه با موفقیت ساخته شد 🎉</div>' +
    '<div class="rm-ok-sub">«' + String(OPT.projectTitle || '') + '» به میزیتو اضافه شد</div>' +
    '<div class="rm-ok-note">در حال بازگشت به میزیتو… <b class="rm-cd">۳</b></div>' +
    '<div class="rm-track"><div class="rm-fill"></div></div>' +
    '<button type="button" class="rm-btn rm-go rm-now">همین حالا برمی‌گردم</button>';
  host.appendChild(successView);

  document.body.appendChild(host);
  setTimeout(function () { backdrop.classList.add('rm-in'); host.classList.add('rm-in'); }, 24);

  var close = function () {
    try { backdrop.remove(); host.remove(); styleTag.remove(); } catch (e) {}
  };
  head.querySelector('.rm-x').onclick = function () { say('لغو شد؛ چیزی ساخته نشد.'); close(); };
  cancelBtn.onclick = function () { say('لغو شد؛ چیزی ساخته نشد.'); close(); };
  setStep(1);

  var showSuccess = function () {
    setStep(5);
    bodyMain.classList.add('rm-hidden');
    footer.classList.add('rm-hidden');
    successView.classList.remove('rm-hidden');
    var cdEl = successView.querySelector('.rm-cd');
    var fill = successView.querySelector('.rm-fill');
    var btnNow = successView.querySelector('.rm-now');
    var total = 3400, start = Date.now(), timer = null;
    var leave = function () {
      if (timer) clearInterval(timer);
      close();
      try { window.location.reload(); } catch (e) {}
    };
    var tick = function () {
      var remain = Math.max(0, total - (Date.now() - start));
      var secs = Math.ceil(remain / 1000);
      if (cdEl) cdEl.textContent = secs >= 3 ? '۳' : secs === 2 ? '۲' : secs === 1 ? '۱' : '۰';
      if (fill) fill.style.width = Math.max(0, Math.round(100 * remain / total)) + '%';
      if (remain <= 0) leave();
    };
    timer = setInterval(tick, 40);
    if (btnNow) btnNow.onclick = leave;
    tick();
  };

  var chosen = await new Promise(function (resolve) {
    fileInput.onchange = function () { resolve(fileInput.files && fileInput.files[0]); };
  });
  if (!chosen) { close(); return; }

  say('فایل انتخاب شد: ' + chosen.name + ' (' + chosen.size + ' بایت)');
  fileLabel.classList.add('rm-hidden');
  fileChip.innerHTML = '<span class="rm-chip-ic">📄</span><span class="rm-chip-meta"><span class="rm-chip-name">' + chosen.name + '</span><span class="rm-chip-size">' + Math.max(1, Math.round(chosen.size / 1024)) + ' کیلوبایت</span></span><span class="rm-chip-ok">✓</span>';
  fileChip.classList.remove('rm-hidden');
  setStep(2);
  status.textContent = 'در حال آپلود فایل به میزیتو…';

  var fd = new FormData();
  fd.append('sendAsFile', 'true');
  fd.append('upload', chosen, chosen.name);
  var up = await fetch('/api/content/upload', { method: 'POST', headers: { 'x-token': TOKEN }, body: fd });
  var upText = await up.text();
  say('content/upload -> HTTP ' + up.status);
  console.log('[ایمپورت مسترپلن] پاسخ آپلود:', upText);
  var media = null;
  try { media = upText ? JSON.parse(upText) : null; } catch (e) {}
  if (!up.ok || !media) {
    markStepError(2);
    status.textContent = 'آپلود ناموفق بود (HTTP ' + up.status + ')\\nمتن پاسخ در کنسول چاپ شد.';
    status.style.color = '#fda4af';
    fail('آپلود ناموفق', String(upText).slice(0, 500));
    return;
  }
  var contentId = extractContentId(media);
  if (!contentId) {
    status.textContent = 'فایل آپلود شد ولی شناسه محتوا پیدا نشد.\\nپاسخ خام در کنسول چاپ شد.';
    status.style.color = '#fda4af';
    fail('contentId پیدا نشد');
    return;
  }
  say('contentId = ' + contentId);

  setStep(3);
  status.textContent = 'در حال دریافت پیش‌نمایش ردیف‌ها (importPrepare)…';
  var importTypeCandidates = [OPT.importType, 'excel', 'xlsx', 'xls', 'csv', 'EXCEL', '__omit__']
    .filter(function (v, i, a) { return a.indexOf(v) === i; });
  var prep = null, workingImportType = OPT.importType;
  for (var ci = 0; ci < importTypeCandidates.length; ci++) {
    var it = importTypeCandidates[ci];
    var probeBody = it === '__omit__' ? { contentId: contentId } : { contentId: contentId, importType: it };
    var attempt = await api('projects/importPrepare', probeBody);
    console.log('[ایمپورت مسترپلن] importPrepare', JSON.stringify(probeBody), '-> HTTP', attempt.status, String(attempt.text).slice(0, 300));
    prep = attempt;
    if (attempt.status >= 200 && attempt.status < 300) { workingImportType = it === '__omit__' ? '' : it; break; }
  }
  if (!prep || !(prep.status >= 200 && prep.status < 300)) {
    markStepError(3);
    status.textContent = 'پیش‌نمایش رد شد (HTTP ' + (prep && prep.status) + ')\\nهمه حالت‌های importType تست شد؛ متن کنسول را بفرستید.';
    status.style.color = '#fda4af';
    fail('importPrepare ناموفق (همه حالت‌ها)', String(prep && prep.text).slice(0, 500));
    say('اگر همه ۴۰۰ بودند: در تب میزیتو «انتقال اطلاعات از فایل اکسل» را باز کنید، F12 → Network، تا مرحله پیش‌نمایش بروید (بدون زدن دکمه نهایی)، درخواست importPrepare / import را کپی کنید (Copy as cURL) و برای ما بفرستید.');
    return;
  }
  say('importPrepare موفق با importType = ' + (workingImportType || '(بدون importType)'));
  console.log('[ایمپورت مسترپلن] پاسخ پیش‌نمایش:', prep.json || prep.text);

  var users = await fetchAllUsers();
  var userOptions = users.map(function (u) {
    return {
      id: u._id || u.id,
      title: ((u.first_name || '') + ' ' + (u.last_name || '')).trim() || u.phone || u.username || String(u._id || u.id),
    };
  });
  var manualMap = OPT.memberAssign || {};
  var filePeople = [];
  (OPT.people || []).forEach(function (p) { splitTokens(p).forEach(function (t) { if (filePeople.indexOf(t) < 0) filePeople.push(t); }); });
  var autoPeople = {};
  filePeople.forEach(function (p) {
    if (manualMap[p]) { autoPeople[p] = manualMap[p]; return; }
    var hit = matchItem(p, userOptions, function (u) { return u.title; });
    if (hit) autoPeople[p] = hit.id;
  });
  var mizitoLabels = await fetchAllLabels();
  var fileLabels = [];
  (OPT.labels || []).forEach(function (l) { var t = String(l || '').trim(); if (t && fileLabels.indexOf(t) < 0) fileLabels.push(t); });
  var autoLabels = {};
  fileLabels.forEach(function (l) {
    var hit = matchItem(l, mizitoLabels, function (x) { return x.title; });
    if (hit) autoLabels[l] = hit.id;
  });

  var peopleUI = makeMappingTable('تعیین اعضا (نقش ← عضو)', filePeople, userOptions, autoPeople);
  mapWrap.appendChild(peopleUI.wrap);
  var labelsUI = null;
  if (fileLabels.length && mizitoLabels.length) {
    labelsUI = makeMappingTable('تعیین برچسب‌ها', fileLabels, mizitoLabels, autoLabels);
    mapWrap.appendChild(labelsUI.wrap);
  } else if (fileLabels.length) {
    say('برچسب‌های میزیتو دریافت نشد؛ وظیفه‌ها بدون برچسب می‌روند (یا بعداً دستی تنظیم کنید).');
  }

  setStep(4);
  status.textContent = 'اعضا و برچسب‌ها را تطبیق دهید، سپس «ساخت پروژه» را بزنید.';
  confirmBtn.classList.remove('rm-hidden');

  await new Promise(function (resolve) { confirmBtn.onclick = function () { resolve(true); }; });

  var memberAssign = {};
  Object.keys(peopleUI.selects).forEach(function (k) { var v = peopleUI.selects[k].value; if (v) memberAssign[k] = v; });
  var labelAssign = {};
  if (labelsUI) Object.keys(labelsUI.selects).forEach(function (k) { var v = labelsUI.selects[k].value; if (v) labelAssign[k] = v; });
  console.log('[ایمپورت مسترپلن] memberAssign نهایی:', memberAssign);
  console.log('[ایمپورت مسترپلن] labelAssign نهایی:', labelAssign);


  confirmBtn.classList.add('rm-hidden');
  cancelBtn.classList.add('rm-hidden');
  confirmBtn.disabled = true;
  setStep(5);
  status.textContent = 'در حال ساخت پروژه و وظایف…';
  var fieldIndexes =
    !OPT.fieldIndexes || (Array.isArray(OPT.fieldIndexes) && OPT.fieldIndexes.length === 0)
      ? [0, 1, 2, 3, 4, 5]
      : OPT.fieldIndexes;
  var importBody = {
    contentId: contentId,
    projectTitle: OPT.projectTitle,
    memberAssign: JSON.stringify(memberAssign),
    labelAssign: JSON.stringify(labelAssign),
    fieldIndexes: fieldIndexes,
    kanbanDoneListTitle: OPT.kanbanDoneListTitle,
  };
  if (workingImportType) importBody.importType = workingImportType;
  var imp = await api('projects/import', importBody);
  say('projects/import -> HTTP ' + imp.status);
  console.log('[ایمپورت مسترپلن] پاسخ ایمپورت:', imp.json || imp.text);
  var ok = imp.status >= 200 && imp.status < 300 && imp.json !== false;
  if (ok) {
    showSuccess();
  } else {
    markStepError(5);
    status.textContent = 'میزیتو ساخت پروژه را رد کرد (HTTP ' + imp.status + ').\\nمتن پاسخ در کنسول است.';
    status.style.color = '#fda4af';
    cancelBtn.textContent = 'بستن';
    cancelBtn.classList.remove('rm-hidden');
  }
})().catch(function (e) {
  console.error('%c[ایمپورت مسترپلن] خطای غیرمنتظره:', 'color:#fda4af;font-weight:bold', e);
});`;
}
