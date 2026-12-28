import { TaskCategory, TemplateTask } from '../types';
import { toFaNum } from './date';

export interface GenerateScheduleOptions {
  idPrefix: string;
  totalDays: number;
  contentCount: number;
  shootSessions: number;
  analysisSessions: number;
}

export function formatContentCode(monthNumber: number, contentIndex: number): string {
  const mm = String(Math.max(1, monthNumber)).padStart(2, '0');
  const cc = String(Math.max(1, contentIndex)).padStart(2, '0');
  return `${mm}${cc}`;
}

/**
 * تشخیص ریل یا اسلایدی بودن هر محتوا:
 * - همیشه دومین محتوا (index = 2) اسلایدی است.
 * - بعد از آن به ازای هر `reelsPerSlide` ریل، یک اسلایدی قرار می‌گیرد.
 *   مثلاً reelsPerSlide = 3 => اسلایدی‌ها: 2، 6، 10، 14، 18
 */
export function isSlideContent(contentIndex: number, reelsPerSlide = 3): boolean {
  if (contentIndex === 2) return true;
  if (contentIndex < 2) return false;
  const step = Math.max(1, reelsPerSlide) + 1;
  return (contentIndex - 2) % step === 0;
}

/**
 * تولید هوشمند برنامه روزبه‌روز برای هر پکیج:
 * - به ازای هر جلسه ضبط، سناریونویسی اختصاصی همان ضبط (روز اول، روز دوم، طراحی و ارسال فایل سناریو)
 *   و وظایف ضبط (هماهنگی، یادآوری، ضبط، فیدبک، رافکات) تولید می‌شود.
 * - محتواها (ادیت، ارسال ادیت، طراحی کاور، انتشار، تریال) به طور مساوی
 *   از شروع انتشار تا پایان دوره تقسیم می‌شوند.
 * - جلسات تحلیل: اگر ۲ جلسه باشد، اولی بعد از انتشار نصف محتواها و دومی پس از آخرین انتشار قرار می‌گیرد.
 */
export function generatePackageTasks(opts: GenerateScheduleOptions): TemplateTask[] {
  const { idPrefix, totalDays, contentCount, shootSessions, analysisSessions } = opts;
  const tasks: TemplateTask[] = [];
  let seq = 0;

  const push = (
    dayOffset: number,
    title: string,
    category: TaskCategory,
    contentIndex?: number
  ) => {
    const clampedDay = Math.max(0, Math.min(totalDays, Math.round(dayOffset)));
    tasks.push({
      id: `${idPrefix}-${seq++}`,
      dayOffset: clampedDay,
      title,
      category,
      contentIndex,
    });
  };

  // ۱. ارسال تقویم محتوایی در روز ۰
  push(0, 'ارسال تقویم محتوایی', 'calendar');

  // ۲. جلسات ضبط + سناریونویسی اختصاصی هر ضبط
  const safeShoots = Math.max(0, shootSessions);
  for (let s = 1; s <= safeShoots; s++) {
    const suffix = safeShoots > 1 ? ` ${toFaNum(s)}` : '';
    const baseShootDay =
      safeShoots === 1
        ? Math.min(5, Math.max(4, totalDays - 2))
        : Math.round(
            5 + ((s - 1) * Math.max(1, totalDays * 0.55 - 5)) / Math.max(1, safeShoots - 1)
          );

    // سناریونویسی مرتبط با همین جلسه ضبط
    push(baseShootDay - 4, `سناریونویسی روز اول ضبط${suffix}`, 'script');
    push(baseShootDay - 3, `سناریونویسی روز دوم ضبط${suffix}`, 'script');
    push(baseShootDay - 2, `طراحی و ارسال فایل سناریو ضبط${suffix}`, 'script');

    // وظایف جلسه ضبط
    push(baseShootDay - 2, `هماهنگی لوکیشن و تجهیزات ضبط${suffix}`, 'shoot');
    push(baseShootDay - 1, `یادآوری جلسه ضبط${suffix}`, 'shoot');
    push(baseShootDay, `جلسه ضبط${suffix}`, 'shoot');
    push(baseShootDay + 1, `فیدبک جلسه ضبط${suffix}`, 'shoot');
    push(baseShootDay + 2, `ارسال رافکات برای ادیتور ضبط${suffix}`, 'edit');
  }

  // ۳. توزیع مساوی محتواها (ادیت، کاور، انتشار، تریال) از شروع انتشار تا پایان دوره
  const safeContent = Math.max(1, contentCount);
  const firstShootBase = safeShoots > 0 ? Math.min(5, Math.max(4, totalDays - 2)) : 3;
  const publishStart = Math.min(totalDays, firstShootBase + 6);
  const publishEnd = Math.max(publishStart, totalDays - 2);
  const span = Math.max(0, publishEnd - publishStart);

  for (let i = 1; i <= safeContent; i++) {
    const ratio = safeContent === 1 ? 0 : (i - 1) / (safeContent - 1);
    const pubDay = Math.round(publishStart + ratio * span);
    const coverDay = Math.max(publishStart - 1, pubDay - 1);
    const trialDay = Math.min(totalDays - 1, pubDay + 1);
    const editDay = Math.max(firstShootBase + 4, pubDay - 2);

    push(editDay, `ادیت محتوای ${i}`, 'edit', i);
    push(editDay, `ارسال ادیت محتوای ${i}`, 'edit', i);
    push(coverDay, `طراحی کاور محتوای ${i}`, 'cover', i);
    push(pubDay, `انتشار محتوای ${i}`, 'publish', i);
    push(trialDay, `تریال محتوای ${i}`, 'trial', i);
  }

  // ۴. شروع ماه دوم (اگر دوره حداقل ۳۰ روزه باشد)
  if (totalDays >= 30) {
    push(30, 'شروع ماه دوم', 'calendar');
  }

  // ۵. جلسات گزارش و تحلیل و بررسی
  const safeAnalysis = Math.max(0, analysisSessions);
  if (safeAnalysis === 1) {
    push(Math.max(0, totalDays - 1), 'گزارش دوره‌ای', 'report');
    push(Math.max(0, totalDays - 1), 'یادآوری جلسه تحلیل', 'report');
    push(totalDays, 'جلسه تحلیل و بررسی', 'report');
  } else if (safeAnalysis === 2) {
    // جلسه تحلیل اول: بلافاصله بعد از انتشار نصف محتواها
    const midIndex = Math.ceil(safeContent / 2);
    const midRatio = safeContent === 1 ? 0 : (midIndex - 1) / (safeContent - 1);
    const midPubDay = Math.round(publishStart + midRatio * span);
    const midAnalysisDay = Math.min(totalDays - 2, midPubDay + 1);

    push(Math.max(0, midAnalysisDay - 1), 'گزارش دوره‌ای اول (میان‌دوره)', 'report');
    push(Math.max(0, midAnalysisDay - 1), 'یادآوری جلسه تحلیل اول', 'report');
    push(midAnalysisDay, 'جلسه تحلیل و بررسی اول (نصف محتواها)', 'report');

    // جلسه تحلیل دوم: بعد از آخرین انتشار
    push(Math.max(0, totalDays - 1), 'گزارش دوره‌ای نهایی', 'report');
    push(Math.max(0, totalDays - 1), 'یادآوری جلسه تحلیل نهایی', 'report');
    push(totalDays, 'جلسه تحلیل و بررسی نهایی', 'report');
  } else {
    for (let a = 1; a <= safeAnalysis; a++) {
      const suffix = ` ${toFaNum(a)}`;
      const analysisDay = Math.round((a * totalDays) / safeAnalysis);
      push(Math.max(0, analysisDay - 1), `گزارش دوره‌ای${suffix}`, 'report');
      push(Math.max(0, analysisDay - 1), `یادآوری جلسه تحلیل${suffix}`, 'report');
      push(analysisDay, `جلسه تحلیل و بررسی${suffix}`, 'report');
    }
  }

  return tasks.sort((a, b) => a.dayOffset - b.dayOffset);
}
