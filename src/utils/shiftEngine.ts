/**
 * موتور جابه‌جایی تاریخ وظایف «مسترپلن»
 *
 * قوانین (مورد توافق کاربر، ۲۰۲۶-۱۲-۲۹):
 * - گروه‌های مرتبط:
 *    ۱) گروه محتوا: همهٔ وظایف همان کد محتوا (ادیت / ارسال ادیت / طراحی کاور / انتشار / تریال)
 *    ۲) گروه ضبط: سناریونویسی روز اول/دوم ضبط، ارسال فایل سناریو، هماهنگی لوکیشن، یادآوری،
 *       خود جلسه، فیدبک، ارسال رافکات — همگی هم‌شمارهٔ همان ضبط (تک‌ضبطی هم یک گروه است)
 *    ۳) گروه تحلیل: یادآوری جلسه تحلیل + گزارش دوره‌ای همان نوبت + خود جلسه تحلیل و بررسی
 *    ۴) وظایف مستقل: فقط خودشان
 * - جلو بردن (delta>0):
 *    - اگر انتشار/تریال دو محتوای متفاوت همروز شوند، محتوای بعدی با حفظ فاصلهٔ داخلی
 *      به حداقل روزهای لازم جلو می‌رود؛ آبشار تا پاک‌سازی کل زنجیره ادامه دارد.
 *      (فقط انتشار↔انتشار و تریال↔تریال؛ انتشار با تریال تداخل نیست)
 *    - هر محتوایی که ادیت/انتشارش قبل از جدیدترین «ارسال رافکات» بیفتد، کل گروهش
 *      به حداقل مقدار لازم جلو برده می‌شود تا ادیت حداقل ۱ روز بعد از رافکات باشد.
 * - عقب بردن (delta<0): بدون آبشار و بدون مرز روز صفر؛ فقط همان گروه.
 * - جمعه‌نبودن جلسهٔ ضبط و تحلیل و سقف (۱ ضبط/روز، ۲ تحلیل/روز) بعد از هر جابه‌جایی
 *   روی وظایف جابه‌جاشده اعمال می‌شود (کمینهٔ لازم، با هشدار در notes).
 * - وظایف انتخاب‌شده در جابه‌جایی گروهی، با group-deduplication پردازش می‌شوند
 *   (هر گروه حداکثر یک‌بار جابه‌جا می‌شود).
 * - هر جابه‌جایی/کششِ خودکار در `trace` بازگردانده می‌شود (rule + قدم‌ها) تا UI بتواند
 *   «چرا» را به کاربر نشان دهد (باکس «گزارش جابه‌جایی» و پیش‌نمایش داخل مودال جابه‌جایی).
 */
import { Project, ProjectTask } from '../types';
import { getPersianWeekday } from './date';

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function normalizeDigits(s: string): string {
  let out = '';
  for (const ch of s) {
    const fa = FA_DIGITS.indexOf(ch);
    if (fa >= 0) {
      out += String(fa);
      continue;
    }
    const ar = AR_DIGITS.indexOf(ch);
    if (ar >= 0) {
      out += String(ar);
      continue;
    }
    out += ch;
  }
  return out;
}

const CONTENT_RE = /محتوای(?:\s+(?:ریل|اسلایدی))?\s+([0-9۰-۹٠-٩]+)/;
const SHOOT_RE = /ضبط(?:\s+([0-9۰-۹٠-٩]+))?/;
const ANALYSIS_TOKEN_RE = /(اول|نهایی|[0-9۰-۹٠-٩]+)/;

export type GroupKind = 'content' | 'shoot' | 'analysis' | 'task';

/** کلید گروه محتوا (کد ۴ رقمی مثل 0701 یا شمارهٔ قدیمی مثل 1) یا null */
export function contentKeyOf(title: string): string | null {
  const m = title.match(CONTENT_RE);
  if (!m) return null;
  return `c:${normalizeDigits(m[1])}`;
}

/** کلید گروه ضبط یا null (برای وظایف ضبط) */
export function shootKeyOf(title: string): string | null {
  if (!title.includes('ضبط')) return null;
  const m = title.match(SHOOT_RE);
  const token = m && m[1] ? normalizeDigits(m[1]) : 'single';
  return `s:${token}`;
}

/** کلید گروه تحلیل/گزارش یا null */
export function analysisKeyOf(title: string): string | null {
  if (!title.includes('تحلیل') && !title.includes('گزارش دوره‌ای')) return null;
  const m = title.match(ANALYSIS_TOKEN_RE);
  const token = m ? normalizeDigits(m[1]) : 'single';
  return `a:${token}`;
}

/** نوع و کلید گروه یک وظیفه */
export function groupOf(task: Pick<ProjectTask, 'title'>): { kind: GroupKind; key: string } {
  const c = contentKeyOf(task.title);
  if (c) return { kind: 'content', key: c };
  const s = shootKeyOf(task.title);
  if (s) return { kind: 'shoot', key: s };
  const a = analysisKeyOf(task.title);
  if (a) return { kind: 'analysis', key: a };
  return { kind: 'task', key: '' };
}

/** شناسهٔ کلید گروه برای dedupe در جابه‌جایی گروهی */
export function groupDedupeKey(projectId: string, task: Pick<ProjectTask, 'title'>): string {
  const g = groupOf(task);
  return g.kind === 'task' ? `${projectId}:self:${task.title}` : `${projectId}:${g.key}`;
}

export type ShiftRule =
  | 'base'
  | 'friday-guard'
  | 'shoot-capacity'
  | 'analysis-capacity'
  | 'raf-feasibility'
  | 'publish-cascade'
  | 'trial-cascade';

export const SHIFT_RULE_LABELS: Record<ShiftRule, string> = {
  base: 'درخواست شما',
  'friday-guard': 'جمعه',
  'shoot-capacity': 'سقف جلسه ضبط',
  'analysis-capacity': 'سقف جلسه تحلیل',
  'raf-feasibility': 'کشش رافکات',
  'publish-cascade': 'همروزی انتشار',
  'trial-cascade': 'همروزی تریال',
};

export interface ShiftTraceEntry {
  projectId: string;
  title: string;
  fromOffset: number;
  toOffset: number;
  fromIso: string;
  toIso: string;
  delta: number;
  rule: ShiftRule;
  summary: string;
}

export interface ShiftSelection {
  projectId: string;
  taskId: string;
}

export interface ShiftOptions {
  /** false => فقط خود وظیفه(ها) جابه‌جا شوند (حالت «بدون وظایف مرتبط») */
  includeGroup: boolean;
}

export interface ShiftOutcome {
  projects: Project[];
  movedCount: number;
  notes: string[];
  trace: ShiftTraceEntry[];
}

const MIN_CONTENT_RE = /ادیت\s*محتوای/;
const RAW_FOOTAGE_HINT = 'ارسال رافکات';
const IS_FRIDAY = (iso: string) => getPersianWeekday(iso) === 'جمعه';
const CANDIDATE_DELTAS = [-1, 1, -2, 2, -3, 3];

/** کپی پروژه با اعمال به‌روزرسانی روی وظیفه‌ها */
function withUpdatedTasks(
  project: Project,
  updater: (tasks: ProjectTask[]) => ProjectTask[]
): Project {
  return { ...project, tasks: updater(project.tasks) };
}

/** آخرین روز «ارسال رافکات» در یک پروژه */
function latestRawFootageDay(project: Project): number {
  let latest = Number.NEGATIVE_INFINITY;
  for (const t of project.tasks) {
    if (t.title.includes(RAW_FOOTAGE_HINT) && t.dayOffset > latest) latest = t.dayOffset;
  }
  return latest;
}

/** کلیدهای محتوایی → وظایف */
function contentGroupsOf(project: Project): Map<string, ProjectTask[]> {
  const map = new Map<string, ProjectTask[]>();
  for (const t of project.tasks) {
    const key = contentKeyOf(t.title);
    if (!key) continue;
    const arr = map.get(key) || [];
    arr.push(t);
    map.set(key, arr);
  }
  return map;
}

/** کدام وظیفه «جلسه اصلی» (برای قوانین زمان‌بندی) — کاملاً هم‌سنگ scheduler.isMainShootTask */
function isMainShootTaskLocal(t: ProjectTask): boolean {
  return (
    t.category === 'shoot' &&
    t.title.includes('جلسه ضبط') &&
    !t.title.includes('یادآوری') &&
    !t.title.includes('فیدبک') &&
    !t.title.includes('هماهنگی') &&
    !t.title.includes('آماده') &&
    !t.title.includes('سناریو')
  );
}
function isMainAnalysisTaskLocal(t: ProjectTask): boolean {
  return (
    t.category === 'report' &&
    t.title.includes('تحلیل') &&
    !t.title.includes('یادآوری')
  );
}

interface WorkState {
  projects: Project[];
  notes: string[];
  movedCount: number;
  trace: ShiftTraceEntry[];
}

const pushTrace = (state: WorkState, entry: ShiftTraceEntry) => state.trace.push(entry);

const isoAt = (startDate: string, dayOffset: number): string =>
  new Date(
    Date.UTC(
      Number(startDate.slice(0, 4)),
      Number(startDate.slice(5, 7)) - 1,
      Number(startDate.slice(8, 10))
    ) +
      dayOffset * 86400000
  )
    .toISOString()
    .slice(0, 10);

const toFaDelta = (d: number): string => {
  const fa = String(Math.abs(d)).replace(/\d/g, (x) => FA_DIGITS[Number(x)]);
  return d >= 0 ? `+${fa}` : `−${fa}`;
};

const groupLabel = (g: { kind: string; key: string }, fallbackTitle: string): string => {
  if (g.kind === 'content') return `محتوای ${g.key.replace(/^c:/, '')}`;
  if (g.kind === 'shoot') {
    const token = g.key.replace(/^s:/, '');
    return token === 'single' ? 'گروه ضبط' : `گروه ضبط ${token}`;
  }
  if (g.kind === 'analysis') {
    const token = g.key.replace(/^a:/, '');
    return token === 'single' ? 'گروه تحلیل' : `گروه تحلیل ${token}`;
  }
  return fallbackTitle;
};

function mutateProject(
  state: WorkState,
  projectId: string,
  fn: (project: Project) => Project,
  applied: { count: number }
): void {
  state.projects = state.projects.map((p) => {
    if (p.id !== projectId) return p;
    return fn(p);
  });
  void applied;
}

/** اعمال دلتای خالص به مجموعه وظیفه‌ها (بدون آبشار) */
function shiftTaskIds(
  state: WorkState,
  projectId: string,
  taskIds: Set<string>,
  delta: number
): number {
  let moved = 0;
  state.projects = state.projects.map((p) => {
    if (p.id !== projectId) return p;
    return withUpdatedTasks(p, (tasks) =>
      tasks.map((t) => {
        if (!taskIds.has(t.id)) return t;
        moved++;
        return { ...t, dayOffset: t.dayOffset + delta };
      })
    );
  });
  return moved;
}

/** وظایف هم‌گروه یک وظیفه در پروژهٔ مشخص */
function groupTaskIds(project: Project, task: ProjectTask, includeGroup: boolean): Set<string> {
  const ids = new Set<string>();
  if (!includeGroup) {
    ids.add(task.id);
    return ids;
  }
  const g = groupOf(task);
  if (g.kind === 'task') {
    ids.add(task.id);
    return ids;
  }
  for (const t of project.tasks) {
    const gt = groupOf(t);
    if (gt.kind === g.kind && gt.key === g.key) ids.add(t.id);
  }
  return ids;
}

/** قاعدهٔ جمعه + سقف جلسات برای یک پروژه (روی کل پروژه اعمال نمی‌شود؛ فقط وظایف داده‌شده) */
function applyScheduleGuard(
  state: WorkState,
  projectId: string,
  targetTaskIds: Set<string>,
  allProjects: Project[]
): void {
  const shootCount = new Map<string, number>();
  const analysisCount = new Map<string, number>();
  // شمارش سراسری (به‌جز همین وظایف هدف)
  for (const p of allProjects) {
    for (const t of p.tasks) {
      if (p.id === projectId && targetTaskIds.has(t.id)) continue;
      const iso = new Date(
        Date.UTC(
          Number(p.startDate.slice(0, 4)),
          Number(p.startDate.slice(5, 7)) - 1,
          Number(p.startDate.slice(8, 10))
        ) +
          t.dayOffset * 86400000
      )
        .toISOString()
        .slice(0, 10);
      if (isMainShootTaskLocal(t)) shootCount.set(iso, (shootCount.get(iso) || 0) + 1);
      else if (isMainAnalysisTaskLocal(t)) analysisCount.set(iso, (analysisCount.get(iso) || 0) + 1);
    }
  }

  const target = state.projects.find((p) => p.id === projectId);
  if (!target) return;
  const isMain = (t: ProjectTask) => isMainShootTaskLocal(t) || isMainAnalysisTaskLocal(t);
  const guarded = target.tasks.filter((t) => targetTaskIds.has(t.id) && isMain(t));
  if (guarded.length === 0) return;

  // موجودی اولیهٔ خودِ وظایف هدف روی روز مقصدشان برداشته می‌شود (چون قرار است حرکت کنند)؛
  // اگر نتوانستند جابه‌جا شوند، به حالت قبلی برمی‌گردند.
  const isoOf = (t: ProjectTask) =>
    new Date(
      Date.UTC(
        Number(target.startDate.slice(0, 4)),
        Number(target.startDate.slice(5, 7)) - 1,
        Number(target.startDate.slice(8, 10))
      ) +
        t.dayOffset * 86400000
    )
      .toISOString()
      .slice(0, 10);

  for (const t of guarded) {
    const needShoot = isMainShootTaskLocal(t);
    const currentIso = isoOf(t);
    const fits = (iso: string) => {
      if (IS_FRIDAY(iso)) return false;
      return needShoot ? (shootCount.get(iso) || 0) < 1 : (analysisCount.get(iso) || 0) < 2;
    };
    if (fits(currentIso)) {
      if (needShoot) shootCount.set(currentIso, (shootCount.get(currentIso) || 0) + 1);
      else analysisCount.set(currentIso, (analysisCount.get(currentIso) || 0) + 1);
      continue;
    }
    const rule: ShiftRule = IS_FRIDAY(currentIso)
      ? 'friday-guard'
      : needShoot
        ? 'shoot-capacity'
        : 'analysis-capacity';
    let applied = false;
    for (const delta of CANDIDATE_DELTAS) {
      const candidateOffset = t.dayOffset + delta;
      const candidateIso = isoOf({ ...t, dayOffset: candidateOffset });
      if (fits(candidateIso)) {
        // کل گروه این وظیفه به همان اندازه جابه‌جا شود (حفظ یکپارچگی گروه)
        const ids = groupTaskIds(target, t, true);
        shiftTaskIds(state, projectId, ids, delta);
        state.notes.push(
          needShoot
            ? `«${t.title}» با ${delta > 0 ? `+${delta}` : delta} روز از جمعه/تداخل جلسه فرار کرد؛ گروهش هم همراه جابه‌جا شد.`
            : `«${t.title}» با ${delta > 0 ? `+${delta}` : delta} روز از جمعه/تداخل تحلیل فرار کرد؛ گروهش هم همراه جابه‌جا شد.`
        );
        // اصلاح state برای تکرارهای بعدی همین حلقه
        const refreshed = state.projects.find((p) => p.id === projectId);
        if (refreshed) {
          for (const rt of refreshed.tasks) {
            if (ids.has(rt.id) && isMainShootTaskLocal(rt))
              shootCount.set(isoOf(rt), (shootCount.get(isoOf(rt)) || 0) + 1);
            else if (ids.has(rt.id) && isMainAnalysisTaskLocal(rt))
              analysisCount.set(isoOf(rt), (analysisCount.get(isoOf(rt)) || 0) + 1);
          }
        }
        pushTrace(state, {
          projectId,
          title: t.title,
          fromOffset: t.dayOffset,
          toOffset: t.dayOffset + delta,
          fromIso: currentIso,
          toIso: candidateIso,
          delta,
          rule,
          summary:
            rule === 'friday-guard'
              ? 'روز مقصد جمعه بود؛ کل گروه همراه جابه‌جا شد.'
              : rule === 'shoot-capacity'
                ? 'سقف ضبط (۱ جلسه در روز) تکمیل بود؛ کل گروه همراه جابه‌جا شد.'
                : 'سقف تحلیل (۲ جلسه در روز) تکمیل بود؛ کل گروه همراه جابه‌جا شد.',
        });
        applied = true;
        break;
      }
    }
    if (!applied) {
      pushTrace(state, {
        projectId,
        title: t.title,
        fromOffset: t.dayOffset,
        toOffset: t.dayOffset,
        fromIso: currentIso,
        toIso: currentIso,
        delta: 0,
        rule,
        summary: 'در ±۳ روز هم روز معتبری پیدا نشد؛ ماند روی همان روز — دستی بررسی کنید.',
      });
      state.notes.push(`«${t.title}» روی روز نامعتبر (جمعه/تداخل) ماند؛ نیاز به بازبینی دستی.`);
    }
  }
}

/**
 * اصلاح خودکار: ادیت قبل از جدیدترین «ارسال رافکات»
 * فقط محتواهایی که به‌خاطرِ همین جابه‌جایی تازه‌نامعتبر شده‌اند (ادیتشان در بازهٔ
 * (R0, R1] می‌افتد که R1 = رافکاتِ جدید و R0 = رافکاتِ قبلی) جلو کشیده می‌شوند.
 * محتواهای قدیمی‌تر دست‌نخورده می‌مانند (ممکن است از ضبط قبلی تأمین شوند).
 */
function applyRawFootageFeasibility(
  state: WorkState,
  projectId: string,
  previousLatestRaf: number
): void {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return;
  const latestRaf = latestRawFootageDay(project);
  if (!Number.isFinite(latestRaf)) return;
  const prevRaf = Number.isFinite(previousLatestRaf) ? previousLatestRaf : latestRaf;
  if (latestRaf <= prevRaf) return; // رافکات جلو نیفتاده، چیز تازه‌ای خراب نشده

  const groups = contentGroupsOf(project);
  const sortedKeys = Array.from(groups.keys()).sort();
  const projectNow = state.projects.find((p) => p.id === projectId);
  if (!projectNow) return;
  for (const key of sortedKeys) {
    const members = groups.get(key)!;
    const editMembers = members.filter((t) => MIN_CONTENT_RE.test(t.title));
    if (editMembers.length === 0) continue;
    const minEdit = Math.min(...editMembers.map((t) => t.dayOffset));
    if (minEdit <= prevRaf || minEdit > latestRaf) continue; // فقط تازه‌نامعتبرها
    const shift = latestRaf + 1 - minEdit;
    const ids = new Set(members.map((t) => t.id));
    shiftTaskIds(state, projectId, ids, shift);
    const code = key.replace(/^c:/, '');
    pushTrace(state, {
      projectId,
      title: `محتوای ${code}`,
      fromOffset: minEdit,
      toOffset: minEdit + shift,
      fromIso: isoAt(projectNow.startDate, minEdit),
      toIso: isoAt(projectNow.startDate, minEdit + shift),
      delta: shift,
      rule: 'raf-feasibility',
      summary: 'ادیت/انتشارش قبل از رافکاتِ تازه بود؛ کل گروه محتوا جلو کشیده شد.',
    });
    state.notes.push(
      `محتوای ${code} به‌خاطر تأخیر رافکات، ${shift} روز جلو کشیده شد (ادیت حداقل ۱ روز بعد از رافکات).`
    );
  }
}

/** اصلاح آبشاری تداخل انتشار/تریال (فقط رو به جلو، حداقل لازم) */
function applyPublishTrialCascade(state: WorkState, projectId: string): void {
  for (let iteration = 0; iteration < 60; iteration++) {
    const project = state.projects.find((p) => p.id === projectId);
    if (!project) return;
    const groups = contentGroupsOf(project);
    let changed = false;

    for (const [marker, kindLabel] of [
      ['انتشار محتوای', 'انتشار'],
      ['تریال محتوای', 'تریال'],
    ] as const) {
      // روز → لیست (کد محتوا، وظیفه) که روی آن روز این رخداد دارد
      const byDay = new Map<number, { code: string; task: ProjectTask }[]>();
      for (const t of project.tasks) {
        if (!t.title.includes(marker)) continue;
        const key = contentKeyOf(t.title);
        if (!key) continue;
        const arr = byDay.get(t.dayOffset) || [];
        arr.push({ code: key.replace(/^c:/, ''), task: t });
        byDay.set(t.dayOffset, arr);
      }
      for (const [day, items] of Array.from(byDay.entries()).sort((a, b) => a[0] - b[0])) {
        const uniqueCodes = new Set(items.map((i) => i.code));
        if (uniqueCodes.size < 2) continue;
        const sorted = Array.from(uniqueCodes).sort();
        for (const code of sorted.slice(1)) {
          const groupMembers = project.tasks.filter((t) => contentKeyOf(t.title) === `c:${code}`);
          // حداقل انتقال برای حذف همروزی انتشار/تریالِ هم‌نوع
          const markerTask = groupMembers.find((t) => t.title.includes(marker))!;
          const fromOffset = Math.min(...groupMembers.map((t) => t.dayOffset));
          let shift = 1;
          while (shift <= 60) {
            const markerDay = markerTask.dayOffset + shift;
            const clash = project.tasks.some(
              (t) =>
                t.id !== markerTask.id &&
                t.title.includes(marker) &&
                contentKeyOf(t.title) !== null &&
                t.dayOffset === markerDay
            );
            if (!clash) break;
            shift += 1;
          }
          const ids = new Set(groupMembers.map((t) => t.id));
          shiftTaskIds(state, projectId, ids, shift);
          pushTrace(state, {
            projectId,
            title: `محتوای ${code}`,
            fromOffset,
            toOffset: fromOffset + shift,
            fromIso: isoAt(project.startDate, fromOffset),
            toIso: isoAt(project.startDate, fromOffset + shift),
            delta: shift,
            rule: marker === 'تریال محتوای' ? 'trial-cascade' : 'publish-cascade',
            summary: `در روز ${day} با محتوای دیگر همروز بود؛ کل گروه محتوا جلو کشیده شد.`,
          });
          state.notes.push(
            `محتوای ${code} به‌خاطر همروزی ${kindLabel} با محتوای دیگر، ${shift} روز جلو کشیده شد.`
          );
          changed = true;
          break; // پروژه تغییر کرد؛ حلقه از نو مقداردهی می‌شود
        }
        if (changed) break;
      }
      if (changed) break;
    }

    if (!changed) return;
  }
  state.notes.push('آبشار رفع تداخل انتشار/تریال به سقف تکرار رسید؛ لطفاً برنامه را مرور کنید.');
}

/**
 * اعمال جابه‌جایی (یک یا چند وظیفه / جابه‌جایی گروهی) روی کل پروژه‌ها.
 */
export function applyShift(
  projects: Project[],
  selections: ShiftSelection[],
  deltaDays: number,
  options: ShiftOptions
): ShiftOutcome {
  const state: WorkState = {
    projects: projects.map((p) => ({ ...p, tasks: p.tasks.map((t) => ({ ...t })) })),
    notes: [],
    movedCount: 0,
    trace: [],
  };
  if (selections.length === 0 || deltaDays === 0) {
    return { projects: state.projects, movedCount: 0, notes: [], trace: [] };
  }

  const includeGroup = options.includeGroup;
  const seenGroups = new Set<string>();
  const primaryByProject = new Map<string, Set<string>>();
  // جدیدترین رافکات قبل از هر تغییری (برای پیدا کردن تازه‌نامعتبرها)
  const rafBefore = new Map<string, number>();
  for (const p of state.projects) rafBefore.set(p.id, latestRawFootageDay(p));

  for (const sel of selections) {
    const project = state.projects.find((p) => p.id === sel.projectId);
    if (!project) continue;
    const target = project.tasks.find((t) => t.id === sel.taskId);
    if (!target) continue;

    const dedupe = includeGroup
      ? groupDedupeKey(sel.projectId, target)
      : `${sel.projectId}:self:${target.id}`;
    if (seenGroups.has(dedupe)) continue;
    seenGroups.add(dedupe);

    const ids = groupTaskIds(project, target, includeGroup);
    const beforeOffsets = new Map<string, number>();
    for (const t of project.tasks) if (ids.has(t.id)) beforeOffsets.set(t.id, t.dayOffset);
    const moved = shiftTaskIds(state, sel.projectId, ids, deltaDays);
    state.movedCount += moved;
    if (moved > 0) {
      const fromOff = target.dayOffset;
      pushTrace(state, {
        projectId: sel.projectId,
        title: groupLabel(groupOf(target), target.title),
        fromOffset: fromOff,
        toOffset: fromOff + deltaDays,
        fromIso: isoAt(project.startDate, fromOff),
        toIso: isoAt(project.startDate, fromOff + deltaDays),
        delta: deltaDays,
        rule: 'base',
        summary: `${toFaDelta(deltaDays)} روز — درخواست شما (${moved} وظیفه جابه‌جا شد).`,
      });
    }
    const primary = primaryByProject.get(sel.projectId) || new Set<string>();
    ids.forEach((id) => primary.add(id));
    primaryByProject.set(sel.projectId, primary);
    if (deltaDays < 0) {
      // عقب بردن: بدون آبشار؛ فقط همان گروه رفت. جمعه/تداخل همان گروه بررسی می‌شود.
    }
  }

  // قاعدهٔ جمعه + سقف جلسات (هر دو جهت؛ فقط روی وظایف جابه‌جاشدهٔ اصلی)
  for (const [projectId, ids] of primaryByProject) {
    applyScheduleGuard(state, projectId, ids, state.projects);
  }

  // فقط در جلو بردن: بررسی رافکات و آبشار انتشار/تریال
  if (deltaDays > 0) {
    for (const projectId of primaryByProject.keys()) {
      applyRawFootageFeasibility(state, projectId, rafBefore.get(projectId) ?? Number.NEGATIVE_INFINITY);
      applyPublishTrialCascade(state, projectId);
    }
  }

  if (state.movedCount > 0 && includeGroup) {
    state.notes.unshift(`${state.movedCount} وظیفه جابه‌جا شد.`);
  }

  return { projects: state.projects, movedCount: state.movedCount, notes: state.notes, trace: state.trace };
}

/** پیش‌نمایشِ جابه‌جایی (بدون commit — روی کلون اجرا می‌شود) */
export function previewShift(
  projects: Project[],
  selections: ShiftSelection[],
  deltaDays: number,
  options: ShiftOptions
): ShiftTraceEntry[] {
  if (selections.length === 0 || deltaDays === 0) return [];
  return applyShift(projects, selections, deltaDays, options).trace;
}
