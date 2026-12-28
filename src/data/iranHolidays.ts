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
 * تعطیلات رسمی قمری متغیر (۱۴۰۴ و ۱۴۰۵) — آفلاین
 * کلید به فرمت YYYY/MM/DD شمسی
 */
export const YEAR_SPECIFIC_HOLIDAYS: Record<string, string> = {
  // ۱۴۰۴
  '1404/01/11': 'عید سعید فطر',
  '1404/01/12': 'تعطیلات عید سعید فطر',
  '1404/02/04': 'شهادت امام جعفر صادق (ع)',
  '1404/03/16': 'عید سعید قربان',
  '1404/03/24': 'عید سعید غدیر خم',
  '1404/04/14': 'تاسوعای حسینی',
  '1404/04/15': 'عاشورای حسینی',
  '1404/05/23': 'اربعین حسینی',
  '1404/05/31': 'رحلت حضرت رسول اکرم (ص) و شهادت امام حسن مجتبی (ع)',
  '1404/06/02': 'شهادت امام رضا (ع)',
  '1404/06/10': 'شهادت امام حسن عسکری (ع)',
  '1404/06/19': 'ولادت حضرت رسول اکرم (ص) و امام جعفر صادق (ع)',
  '1404/09/03': 'شهادت حضرت فاطمه زهرا (س)',
  '1404/10/13': 'ولادت حضرت علی (ع) و روز پدر',
  '1404/10/27': 'مبعث حضرت رسول اکرم (ص)',
  '1404/11/15': 'ولادت حضرت مهدی (عج) - نیمه شعبان',
  '1404/12/20': 'شهادت حضرت علی (ع)',

  // ۱۴۰۵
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

/**
 * تعطیلات و مناسبت‌های مهم میلادی (کلید MM-DD میلادی)
 */
export const FIXED_GREGORIAN_HOLIDAYS: Record<string, string> = {
  '01-01': 'سال نو میلادی (New Year)',
  '02-14': 'روز ولنتاین',
  '03-08': 'روز جهانی زن',
  '05-01': 'روز جهانی کارگر',
  '12-25': 'کریسمس (Christmas)',
  '12-31': 'شب سال نو میلادی',
};

export function getHolidayName(isoDate: string): string | null {
  const fullJalali = formatJalaliSlash(isoDate);
  if (YEAR_SPECIFIC_HOLIDAYS[fullJalali]) return YEAR_SPECIFIC_HOLIDAYS[fullJalali];
  const mmddJalali = formatJalaliMonthDay(isoDate);
  if (FIXED_IRAN_HOLIDAYS[mmddJalali]) return FIXED_IRAN_HOLIDAYS[mmddJalali];
  const mmddGregorian = isoDate.slice(5, 10);
  if (FIXED_GREGORIAN_HOLIDAYS[mmddGregorian]) return FIXED_GREGORIAN_HOLIDAYS[mmddGregorian];
  return null;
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
