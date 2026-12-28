import { Project, ProjectTask } from '../types';
import { addDays, formatJalaliMonthDay, formatJalaliSlash } from '../utils/date';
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

/**
 * تعطیلات رسمی قمری متغیر (سال ۱۴۰۵) — آفلاین
 * کلید به فرمت YYYY/MM/DD شمسی
 */
export const YEAR_SPECIFIC_HOLIDAYS: Record<string, string> = {
  '1405/01/01': 'عید سعید فطر',
  '1405/01/02': 'تعطیلات عید سعید فطر',
  '1405/01/25': 'شهادت امام جعفر صادق (ع)',
  '1405/03/06': 'عید سعید قربان',
  '1405/03/14': 'عید سعید غدیر خم',
  '1405/04/03': 'تاسوعای حسینی',
  '1405/04/04': 'عاشورای حسینی',
  '1405/05/12': 'اربعین حسینی',
  '1405/05/20': 'رحلت حضرت رسول اکرم (ص) و شهادت امام حسن مجتبی (ع)',
  '1405/05/22': 'شهادت امام رضا (ع)',
  '1405/05/30': 'شهادت امام حسن عسکری (ع)',
  '1405/06/08': 'ولادت حضرت رسول اکرم (ص) و امام جعفر صادق (ع)',
  '1405/08/22': 'شهادت حضرت فاطمه زهرا (س)',
  '1405/10/16': 'ولادت حضرت علی (ع) و روز پدر',
  '1405/10/29': 'مبعث حضرت رسول اکرم (ص)',
  '1405/11/16': 'ولادت حضرت مهدی (عج) - نیمه شعبان',
  '1405/12/21': 'شهادت حضرت علی (ع)',
};

export function getHolidayName(isoDate: string): string | null {
  const full = formatJalaliSlash(isoDate);
  if (YEAR_SPECIFIC_HOLIDAYS[full]) return YEAR_SPECIFIC_HOLIDAYS[full];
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
