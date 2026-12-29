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
  'عنوان ابست',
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
    return [
      'ارتباط این کامپیوتر با میزیتو برقرار نشد.',
      'اینترنت، فیلترشکن/پراکسی یا آنتی‌ویروس را بررسی کنید (سرور dev باید بتواند به app.mizito.ir وصل شود).',
      parsed?.error ? `جزئیات: ${parsed.error}` : '',
    ]
      .filter(Boolean)
      .join(' ');
  }
  if (res.status === 400) {
    return [
      'میزیتو درخواست را با ۴۰۰ رد کرد (یعنی به سرور رسید ولی شکل درخواست را نپذیرفت).',
      'آدرس API را از «تنظیمات ویزارد» عوض کنید یا توکن را دوباره و بدون فاصله/گیومه Paste کنید.',
      parsed?.body ? `متن پاسخ: ${String(parsed.body).slice(0, 200)}` : '',
    ]
      .filter(Boolean)
      .join(' ');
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
  const res = await fetch('/api/mizito/call', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, method, payload, apiHost: loadMizitoHost() }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(describeHttpError(res, text));
  try {
    return (text ? JSON.parse(text) : null) as T;
  } catch {
    throw new Error(`پاسخ غیرJSON از میزیتو (HTTP ${res.status}) — ${text.slice(0, 160)}`);
  }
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
        title: `${t.title}`,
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
    'عنوان ابست': r.objectTitle,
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

/** جستجوی عمیق برای شناسه محتوا در پاسخ آپلود */
function extractContentId(media: unknown): string {
  const wanted = ['contentId', 'content_id', '_id', 'id', 'jwt', 'token'];
  const seen: string[] = [];
  const walk = (node: unknown, depth: number, path: string) => {
    if (depth > 4 || node == null) return;
    if (typeof node === 'string' || typeof node === 'number') {
      const last = path.split('.').pop() || '';
      if (wanted.includes(last)) seen.push(`${wanted.indexOf(last)}:${String(node)}`);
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
  seen.sort();
  const hit = seen[0]?.split(':').slice(1).join(':');
  if (!hit) throw new Error('شناسه فایل در پاسخ آپلود پیدا نشد (ساختار پاسخ عوض شده است).');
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
  const form = new FormData();
  form.append('sendAsFile', 'true');
  form.append('upload', blob, fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`);
  const res = await fetch('/api/mizito/upload', {
    method: 'POST',
    headers: { 'x-mizito-token': token, 'x-mizito-host': loadMizitoHost() },
    body: form,
  });
  const text = await res.text();
  let media: unknown = null;
  try {
    media = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(`پاسخ غیرJSON از آپلود (HTTP ${res.status}) — ${text.slice(0, 160)}`);
  }
  if (!res.ok) throw new Error(describeHttpError(res, text));
  return { contentId: extractContentId(media), raw: media };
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
    memberAssign: opts.memberAssign || {},
    labelAssign: opts.labelAssign || {},
    fieldIndexes: opts.fieldIndexes || [],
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
      const full = norm(`${u.first_name || ''} ${u.last_name || ''}`);
      return full === target || full.includes(target) || target.includes(full);
    });
    if (hit) map[person] = hit._id;
  }
  return map;
}
