/**
 * اتصال به میزیتو (از طریق API داخلی وب‌اپ، غیررسمی)
 * ------------------------------------------------------------
 * - همه درخواست‌ها از پروکسی لوکالِ `vite.config.ts` به آدرس
 *   `https://app.mizito.ir/api/<module>/<method>` با هدر `x-token` فرستاده می‌شود
 *   (تا CORS مرورگر اجازه ندهد).
 * - توکن فقط در localStorage مرورگر نگه داشته می‌شود و هرگز در لاگ یا کد چاپ نمی‌شود.
 * - این API رسمی نیست؛ ممکن است با آپدیت میزیتو تغییر کند.
 */
import { Project } from '../types';
import { CATEGORIES } from '../data/categories';
import { addDays, formatJalaliSlash, jalaliToGregorianIso } from './date';
import { normalizeSearchText } from './fuzzySearch';

const TOKEN_KEY = 'im_mizito_token_v1';
const SETTINGS_KEY = 'im_mizito_settings_v1';
const SYNCED_KEY = 'im_mizito_synced_v1';
const USER_MAP_KEY = 'im_mizito_user_map_v1';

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

export function loadMizitoToken(): string {
  return safeGet(TOKEN_KEY) || '';
}

export function saveMizitoToken(token: string) {
  if (token.trim()) safeSet(TOKEN_KEY, token.trim());
  else window.localStorage.removeItem(TOKEN_KEY);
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

/** کلید تسک‌های ارسال‌شده تا آپدیت مجدد باعث دوباره‌سازی نشود */
function loadSynced(): Record<string, string> {
  try {
    const raw = safeGet(SYNCED_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function markSynced(key: string) {
  const map = loadSynced();
  map[key] = new Date().toISOString();
  safeSet(SYNCED_KEY, JSON.stringify(map));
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

async function mizitoCall<T = unknown>(
  method: string,
  payload: Record<string, unknown> = {}
): Promise<T> {
  const token = loadMizitoToken();
  if (!token) throw new Error('توکن میزیتو وارد نشده است.');
  const res = await fetch('/api/mizito/call', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, method, payload }),
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(`پاسخ غیرمنتظره از میزیتو (HTTP ${res.status})`);
  }
  if (!res.ok) {
    throw new Error(
      res.status === 401
        ? 'توکن منقضی شده است؛ دوباره از میزیتو توکن بگیرید.'
        : `خطای میزیتو (HTTP ${res.status})`
    );
  }
  return data as T;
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

async function createMizitoLabel(title: string): Promise<string | null> {
  try {
    await mizitoCall('labels.add', { title, color: 'light-blue', type: 'task' });
    const all = await fetchMizitoLabels();
    const list = (all?.labels || all) as { _id?: string; title?: string }[] | undefined;
    if (Array.isArray(list)) {
      const found = list.find((l) => l?.title && l.title.trim() === title.trim());
      if (found?._id) return found._id;
    }
  } catch {
    /* اگر ساخت برچسب نشد، تسک بدون برچسب ارسال می‌شود */
  }
  return null;
}

/** کش برچسب‌ها تا هر بار از میزیتو خوانده نشود */
let labelCache: Record<string, string> | null = null;

async function resolveLabelIds(titles: string[]): Promise<string[]> {
  const ids: string[] = [];
  for (const title of titles) {
    if (!title) continue;
    if (!labelCache) {
      const all = await fetchMizitoLabels();
      const list = (all?.labels || all) as { _id?: string; title?: string }[] | unknown;
      const map: Record<string, string> = {};
      if (Array.isArray(list)) {
        for (const l of list) {
          if (l && typeof l === 'object' && l._id && l.title) map[l.title.trim()] = l._id;
        }
      }
      labelCache = map;
    }
    const existing = labelCache[title.trim()];
    if (existing) {
      ids.push(existing);
      continue;
    }
    const created = await createMizitoLabel(title.trim());
    if (created) {
      labelCache[title.trim()] = created;
      ids.push(created);
    }
  }
  return ids;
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

export function buildMizitoRows(project: Project): MizitoRow[] {
  const synced = loadSynced();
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
        alreadySynced: Boolean(synced[taskKey]),
      };
    });
  return rows;
}

/* ------------------------------------------------------------------ */
/* همگام‌سازی                                                         */
/* ------------------------------------------------------------------ */

export interface MizitoSyncOptions {
  force?: boolean;
  rows: MizitoRow[];
  projectId: string;
  userMap: Record<string, string>;
  labelMode?: 'skip' | 'create';
  onProgress?: (done: number, total: number, current: string) => void;
}

export interface MizitoSyncResult {
  pushed: number;
  skipped: number;
  failed: { title: string; error: string }[];
}

export async function syncRowsToMizito(opts: MizitoSyncOptions): Promise<MizitoSyncResult> {
  const result: MizitoSyncResult = { pushed: 0, skipped: 0, failed: [] };
  if (!opts.projectId) throw new Error('پروژه مقصد در میزیتو انتخاب نشده است.');

  const todo = opts.rows.filter((r) => opts.force || !r.alreadySynced);
  const total = todo.length;

  for (let i = 0; i < total; i++) {
    const row = todo[i];
    opts.onProgress?.(i, total, row.title);
    try {
      const assignee = opts.userMap[row.people] ? [opts.userMap[row.people]] : [];
      const labels =
        opts.labelMode === 'create' ? await resolveLabelIds([row.label]) : [];
      const payload: Record<string, unknown> = {
        title: row.title,
        notes: row.notes,
        assignee,
        project: opts.projectId,
        kanban_board: null,
        labels,
        attachments: [],
        deleted: false,
        alarm_options: null,
        progress: 0,
        weight: 1,
        responsible: null,
        checklist: [],
        from_chat: false,
        from_minute: false,
        insert_to_chat_group: false,
      };
      if (row.deadlineIso) payload.deadline = row.deadlineIso;

      const res = await mizitoCall<unknown>('tasks.add', payload);
      if (res === false) {
        throw new Error('میزیتو پاسخ منفی داد (بررسی کنید پروژه و کاربران معتبر باشند).');
      }
      markSynced(row.taskKey);
      result.pushed++;
    } catch (err) {
      result.failed.push({
        title: row.title,
        error: err instanceof Error ? err.message : 'خطای نامشخص',
      });
    }
    // فاصله ملایم تا سرور میزیتو محدود نکند
    await new Promise((r) => setTimeout(r, 120));
  }

  opts.onProgress?.(total, total, '');
  return result;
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
