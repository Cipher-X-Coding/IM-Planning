import { Project, ProjectTask } from '../types';
import { addDays, formatJalaliMonthDay } from '../utils/date';
import { isMainAnalysisTask, isMainShootTask } from '../utils/scheduler';

/**
 * تعطیلات رسمی ثابت تقویم شمسی ایران (برای همه سال‌ها و کاملاً آفلاین)
 * کلید به فرمت MM/DD شمسی
 */
export const FIXED_IRAN_HOLIDAYS: Record<string, string> = {
  '01/01': 'جشن نوروز (روز اول)',
  '01/02': 'جشن نوروز (روز دوم)',
  '01/03': 'جشن نوروز (روز سوم)',
  '01/04': 'جشن نوروز (روز چهارم)',
  '01/12': 'روز جمهوری اسلامی',
  '01/13': 'روز طبیعت (سیزده‌بدر)',
  '03/14': 'رحلت امام خمینی',
  '03/15': 'قیام ۱۵ خرداد',
  '11/22': 'پیروزی انقلاب اسلامی',
  '12/29': 'روز ملی شدن صنعت نفت',
};

export function getHolidayName(isoDate: string): string | null {
  const mmdd = formatJalaliMonthDay(isoDate);
  return FIXED_IRAN_HOLIDAYS[mmdd] || null;
}

export interface HolidayConflict {
  task: ProjectTask;
  isoDate: string;
  jalaliMonthDay: string;
  holidayName: string;
}

export function findProjectHolidayConflicts(project: Project): HolidayConflict[] {
  const conflicts: HolidayConflict[] = [];
  for (const t of project.tasks) {
    if (!isMainShootTask(t) && !isMainAnalysisTask(t)) continue;
    const isoDate = addDays(project.startDate, t.dayOffset);
    const holidayName = getHolidayName(isoDate);
    if (holidayName) {
      conflicts.push({
        task: t,
        isoDate,
        jalaliMonthDay: formatJalaliMonthDay(isoDate),
        holidayName,
      });
    }
  }
  return conflicts;
}
