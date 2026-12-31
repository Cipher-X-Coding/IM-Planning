import { PackageTemplate, Project, TemplateTask } from '../types';
import { todayIso } from '../utils/date';
import { formatContentCode, generatePackageTasks, isSlideContent } from '../utils/packageGenerator';

const economyTasks: TemplateTask[] = [
  { id: 'eco-0-1', dayOffset: 0, title: 'ارسال تقویم محتوایی', category: 'calendar' },
  { id: 'eco-1-1', dayOffset: 1, title: 'سناریونویسی روز اول', category: 'script' },
  { id: 'eco-2-1', dayOffset: 2, title: 'سناریونویسی روز دوم', category: 'script' },
  { id: 'eco-3-1', dayOffset: 3, title: 'طراحی و ارسال فایل سناریو', category: 'script' },
  { id: 'eco-3-2', dayOffset: 3, title: 'هماهنگی لوکیشن و تجهیزات', category: 'shoot' },
  { id: 'eco-4-1', dayOffset: 4, title: 'یادآوری جلسه ضبط', category: 'shoot' },
  { id: 'eco-5-1', dayOffset: 5, title: 'جلسه ضبط', category: 'shoot' },
  { id: 'eco-6-1', dayOffset: 6, title: 'فیدبک جلسه ضبط', category: 'shoot' },
  { id: 'eco-7-1', dayOffset: 7, title: 'ارسال رافکات برای ادیتور', category: 'edit' },
  // روز 8 خالی (استراحت / بافر)
  { id: 'eco-9-1', dayOffset: 9, title: 'ادیت محتوای 1', category: 'edit' },
  { id: 'eco-9-2', dayOffset: 9, title: 'ارسال ادیت محتوای 1', category: 'edit' },
  { id: 'eco-10-1', dayOffset: 10, title: 'طراحی کاور محتوای 1', category: 'cover' },
  { id: 'eco-10-2', dayOffset: 10, title: 'ادیت محتوای 2', category: 'edit' },
  { id: 'eco-10-3', dayOffset: 10, title: 'ارسال ادیت محتوای 2', category: 'edit' },
  { id: 'eco-11-1', dayOffset: 11, title: 'انتشار محتوای 1', category: 'publish' },
  { id: 'eco-11-2', dayOffset: 11, title: 'ادیت محتوای 3', category: 'edit' },
  { id: 'eco-11-3', dayOffset: 11, title: 'ارسال ادیت محتوای 3', category: 'edit' },
  { id: 'eco-12-1', dayOffset: 12, title: 'ادیت محتوای 4', category: 'edit' },
  { id: 'eco-12-2', dayOffset: 12, title: 'ارسال ادیت محتوای 4', category: 'edit' },
  { id: 'eco-12-3', dayOffset: 12, title: 'تریال محتوای 1', category: 'trial' },
  { id: 'eco-13-1', dayOffset: 13, title: 'ادیت محتوای 5', category: 'edit' },
  { id: 'eco-13-2', dayOffset: 13, title: 'ارسال ادیت محتوای 5', category: 'edit' },
  { id: 'eco-13-3', dayOffset: 13, title: 'طراحی کاور محتوای 2', category: 'cover' },
  { id: 'eco-14-1', dayOffset: 14, title: 'انتشار محتوای 2', category: 'publish' },
  { id: 'eco-14-2', dayOffset: 14, title: 'ادیت محتوای 6', category: 'edit' },
  { id: 'eco-14-3', dayOffset: 14, title: 'ارسال ادیت محتوای 6', category: 'edit' },
  { id: 'eco-15-1', dayOffset: 15, title: 'ادیت محتوای 7', category: 'edit' },
  { id: 'eco-15-2', dayOffset: 15, title: 'ارسال ادیت محتوای 7', category: 'edit' },
  { id: 'eco-15-3', dayOffset: 15, title: 'تریال محتوای 2', category: 'trial' },
  { id: 'eco-16-1', dayOffset: 16, title: 'ادیت محتوای 8', category: 'edit' },
  { id: 'eco-16-2', dayOffset: 16, title: 'ارسال ادیت محتوای 8', category: 'edit' },
  { id: 'eco-16-3', dayOffset: 16, title: 'طراحی کاور محتوای 3', category: 'cover' },
  { id: 'eco-17-1', dayOffset: 17, title: 'انتشار محتوای 3', category: 'publish' },
  { id: 'eco-17-2', dayOffset: 17, title: 'ادیت محتوای 9', category: 'edit' },
  { id: 'eco-17-3', dayOffset: 17, title: 'ارسال ادیت محتوای 9', category: 'edit' },
  { id: 'eco-18-1', dayOffset: 18, title: 'ادیت محتوای 10', category: 'edit' },
  { id: 'eco-18-2', dayOffset: 18, title: 'ارسال ادیت محتوای 10', category: 'edit' },
  { id: 'eco-18-3', dayOffset: 18, title: 'تریال محتوای 3', category: 'trial' },
  { id: 'eco-19-1', dayOffset: 19, title: 'طراحی کاور محتوای 4', category: 'cover' },
  { id: 'eco-20-1', dayOffset: 20, title: 'انتشار محتوای 4', category: 'publish' },
  { id: 'eco-21-1', dayOffset: 21, title: 'تریال محتوای 4', category: 'trial' },
  { id: 'eco-22-1', dayOffset: 22, title: 'طراحی کاور محتوای 5', category: 'cover' },
  { id: 'eco-23-1', dayOffset: 23, title: 'انتشار محتوای 5', category: 'publish' },
  { id: 'eco-24-1', dayOffset: 24, title: 'تریال محتوای 5', category: 'trial' },
  { id: 'eco-25-1', dayOffset: 25, title: 'طراحی کاور محتوای 6', category: 'cover' },
  { id: 'eco-26-1', dayOffset: 26, title: 'انتشار محتوای 6', category: 'publish' },
  { id: 'eco-27-1', dayOffset: 27, title: 'تریال محتوای 6', category: 'trial' },
  { id: 'eco-28-1', dayOffset: 28, title: 'طراحی کاور محتوای 7', category: 'cover' },
  { id: 'eco-29-1', dayOffset: 29, title: 'انتشار محتوای 7', category: 'publish' },
  { id: 'eco-30-1', dayOffset: 30, title: 'تریال محتوای 7', category: 'trial' },
  { id: 'eco-30-2', dayOffset: 30, title: 'شروع ماه دوم', category: 'calendar' },
  { id: 'eco-31-1', dayOffset: 31, title: 'طراحی کاور محتوای 8', category: 'cover' },
  { id: 'eco-32-1', dayOffset: 32, title: 'انتشار محتوای 8', category: 'publish' },
  { id: 'eco-33-1', dayOffset: 33, title: 'تریال محتوای 8', category: 'trial' },
  { id: 'eco-34-1', dayOffset: 34, title: 'طراحی کاور محتوای 9', category: 'cover' },
  { id: 'eco-35-1', dayOffset: 35, title: 'انتشار محتوای 9', category: 'publish' },
  { id: 'eco-36-1', dayOffset: 36, title: 'تریال محتوای 9', category: 'trial' },
  { id: 'eco-37-1', dayOffset: 37, title: 'طراحی کاور محتوای 10', category: 'cover' },
  { id: 'eco-38-1', dayOffset: 38, title: 'انتشار محتوای 10', category: 'publish' },
  { id: 'eco-39-1', dayOffset: 39, title: 'تریال محتوای 10', category: 'trial' },
  { id: 'eco-39-2', dayOffset: 39, title: 'گزارش دوره‌ای', category: 'report' },
  { id: 'eco-39-3', dayOffset: 39, title: 'یادآوری جلسه تحلیل', category: 'report' },
  { id: 'eco-40-1', dayOffset: 40, title: 'جلسه تحلیل و بررسی', category: 'report' },
];

export const DEFAULT_PACKAGES: PackageTemplate[] = [
  {
    id: 'pkg-economy',
    name: 'اکونومی',
    description: '۱۰ محتوای ویدیویی، ۱ جلسه ضبط و ۱ جلسه تحلیل و بررسی در بازه ۴۰ روزه',
    totalDays: 40,
    contentCount: 10,
    shootSessions: 1,
    analysisSessions: 1,
    color: '#4f46e5',
    tasks: economyTasks,
  },
  {
    id: 'pkg-pro-1',
    name: 'پرو (تک ضبطه)',
    description: '۱۶ محتوا، ۱ جلسه ضبط و ۲ جلسه تحلیل (پس از انتشار نصف محتواها و پایان دوره)',
    totalDays: 40,
    contentCount: 16,
    shootSessions: 1,
    analysisSessions: 2,
    color: '#0284c7',
    tasks: generatePackageTasks({
      idPrefix: 'pro1',
      totalDays: 40,
      contentCount: 16,
      shootSessions: 1,
      analysisSessions: 2,
    }),
  },
  {
    id: 'pkg-pro-2',
    name: 'پرو (دو ضبطه)',
    description: '۱۶ محتوا، ۲ جلسه ضبط و ۲ جلسه تحلیل (پس از انتشار نصف محتواها و پایان دوره)',
    totalDays: 40,
    contentCount: 16,
    shootSessions: 2,
    analysisSessions: 2,
    color: '#0d9488',
    tasks: generatePackageTasks({
      idPrefix: 'pro2',
      totalDays: 40,
      contentCount: 16,
      shootSessions: 2,
      analysisSessions: 2,
    }),
  },
  {
    id: 'pkg-premium-1',
    name: 'پریمیوم (تک ضبطه)',
    description: '۲۰ محتوا، ۱ جلسه ضبط و ۲ جلسه تحلیل (میان‌دوره و پایان دوره)',
    totalDays: 40,
    contentCount: 20,
    shootSessions: 1,
    analysisSessions: 2,
    color: '#e11d48',
    tasks: generatePackageTasks({
      idPrefix: 'prem1',
      totalDays: 40,
      contentCount: 20,
      shootSessions: 1,
      analysisSessions: 2,
    }),
  },
  {
    id: 'pkg-premium-2',
    name: 'پریمیوم (دو ضبطه)',
    description: '۲۰ محتوا، ۲ جلسه ضبط و ۲ جلسه تحلیل (میان‌دوره و پایان دوره)',
    totalDays: 40,
    contentCount: 20,
    shootSessions: 2,
    analysisSessions: 2,
    color: '#be123d',
    tasks: generatePackageTasks({
      idPrefix: 'prem2',
      totalDays: 40,
      contentCount: 20,
      shootSessions: 2,
      analysisSessions: 2,
    }),
  },
];

function applyContentCode(
  title: string,
  monthNumber: number,
  reelsPerSlide: number,
  contentIndex?: number
): string {
  const idx =
    contentIndex != null
      ? contentIndex
      : (() => {
          const match = title.match(/محتوای\s+(\d+)/);
          return match ? Number(match[1]) : null;
        })();
  if (idx != null) {
    const code = formatContentCode(monthNumber, idx);
    const kind = isSlideContent(idx, reelsPerSlide) ? 'اسلایدی' : 'ریل';
    return title.replace(/محتوای\s+\d+/, `محتوای ${kind} ${code}`);
  }
  return title;
}

export function createProjectFromPackage(
  pkg: PackageTemplate,
  name: string,
  client: string,
  startDate: string,
  color: string,
  monthNumber = 1,
  reelsPerSlide = 3
): Project {
  const id = `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    name,
    client,
    packageId: pkg.id,
    packageName: pkg.name,
    startDate,
    monthNumber,
    reelsPerSlide,
    color,
    tasks: pkg.tasks.map((t, idx) => ({
      id: `${id}-t-${idx}`,
      dayOffset: t.dayOffset,
      title: applyContentCode(t.title, monthNumber, reelsPerSlide, t.contentIndex),
      category: t.category,
    })),
  };
}

export function createInitialProjects(): Project[] {
  const prem = DEFAULT_PACKAGES.find((p) => p.id === 'pkg-premium-2') || DEFAULT_PACKAGES[0];
  const p1 = createProjectFromPackage(
    prem,
    'بانک ویلا',
    'بانک ویلا',
    todayIso(),
    '#e11d48',
    7
  );
  return [p1];
}
