import { PackageTemplate, Project } from '../types';
import { DEFAULT_PACKAGES, createInitialProjects } from '../data/defaultPackages';

const PROJECTS_KEY = 'im-planning-projects-v1';
const PACKAGES_KEY = 'im-planning-packages-v1';
const BOT_TOKEN_KEY = 'im-planning-telegram-bot-token-v1';
const DEFAULT_ASSIGNEES_KEY = 'im-planning-default-assignees-v1';
const TEAM_KEY = 'im-planning-team-v1';
const THEME_KEY = 'im-planning-theme-v1';

export function loadTeamMembers(): string[] {
  try {
    const raw = localStorage.getItem(TEAM_KEY);
    if (!raw) return ['علی', 'رضا', 'سارا', 'مهدی'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTeamMembers(members: string[]) {
  try {
    localStorage.setItem(TEAM_KEY, JSON.stringify(members));
  } catch {
    // ignore storage quota errors
  }
}

export function loadTheme(): 'light' | 'dark' {
  return 'dark';
}

export function saveTheme(theme: 'light' | 'dark') {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore storage quota errors
  }
}

export function loadDefaultAssignees(): Record<string, string> {
  try {
    const raw = localStorage.getItem(DEFAULT_ASSIGNEES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveDefaultAssignees(map: Record<string, string>) {
  try {
    localStorage.setItem(DEFAULT_ASSIGNEES_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function loadBotToken(): string {
  try {
    return localStorage.getItem(BOT_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function saveBotToken(token: string) {
  try {
    localStorage.setItem(BOT_TOKEN_KEY, token);
  } catch {
    // ignore storage quota errors
  }
}

export function loadProjects(): Project[] {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (!raw) return createInitialProjects();
    let parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return createInitialProjects();
    // حذف کامل «شروع ماه دوم» از پروژه‌های ذخیره‌شدهٔ قبلی
    parsed = parsed.map((p: Project) => ({
      ...p,
      tasks: Array.isArray(p.tasks)
        ? p.tasks.filter((t) => t.title !== 'شروع ماه دوم')
        : [],
    }));
    return parsed;
  } catch {
    return createInitialProjects();
  }
}

export function saveProjects(projects: Project[]) {
  try {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
  } catch {
    // ignore storage quota errors
  }
}

export function loadPackages(): PackageTemplate[] {
  try {
    const raw = localStorage.getItem(PACKAGES_KEY);
    if (!raw) return DEFAULT_PACKAGES;
    let parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_PACKAGES;
    // حذف کامل «شروع ماه دوم» از پکیج‌های ذخیره‌شدهٔ قبلی
    parsed = parsed.map((p: PackageTemplate) =>
      Array.isArray(p.tasks)
        ? { ...p, tasks: p.tasks.filter((t) => t.title !== 'شروع ماه دوم') }
        : p
    );
    // مهاجرت «پریمیوم» قدیمی (فقط دو‌ضبطه) به گزینهٔ «پریمیوم (دو ضبطه)» مثل پرو
    const hasNew2 = parsed.some((p: PackageTemplate) => p.id === 'pkg-premium-2');
    if (hasNew2) {
      // وقتی گزینهٔ جدید قبلاً وجود دارد، نسخهٔ قدیمی را حذف کن تا تکراری نشود
      parsed = parsed.filter((p: PackageTemplate) => p.id !== 'pkg-premium');
    } else {
      parsed = parsed.map((p: PackageTemplate) => {
        if (p.id !== 'pkg-premium') return p;
        const looksDefault = p.name === 'پریمیوم' && p.shootSessions === 2 && p.contentCount === 20;
        return {
          ...p,
          id: 'pkg-premium-2',
          name: looksDefault ? 'پریمیوم (دو ضبطه)' : p.name,
          description: looksDefault
            ? '۲۰ محتوا، ۲ جلسه ضبط و ۲ جلسه تحلیل (میان‌دوره و پایان دوره)'
            : p.description,
        };
      });
    }
    // اطمینان از اضافه شدن پکیج‌های پیش‌فرض جدید (پرو و پریمیوم) به لیست ذخیره‌شده
    const existingIds = new Set(parsed.map((p: PackageTemplate) => p.id));
    const missing = DEFAULT_PACKAGES.filter((p) => !existingIds.has(p.id));
    return missing.length > 0 ? [...parsed, ...missing] : parsed;
  } catch {
    return DEFAULT_PACKAGES;
  }
}

export function savePackages(packages: PackageTemplate[]) {
  try {
    localStorage.setItem(PACKAGES_KEY, JSON.stringify(packages));
  } catch {
    // ignore storage quota errors
  }
}

const CALENDAR_CAPTION_KEY = 'im_planning_calendar_caption_v1';

export const DEFAULT_CALENDAR_CAPTION =
  '📅 تقویم محتوایی {name} (ماه {month})\nپکیج: {package}\n\n{mention}';

export function loadCalendarCaption(): string {
  try {
    const val = localStorage.getItem(CALENDAR_CAPTION_KEY);
    return val && val.trim() ? val : DEFAULT_CALENDAR_CAPTION;
  } catch {
    return DEFAULT_CALENDAR_CAPTION;
  }
}

export function saveCalendarCaption(caption: string) {
  try {
    localStorage.setItem(CALENDAR_CAPTION_KEY, caption);
  } catch {
    // ignore storage errors
  }
}

