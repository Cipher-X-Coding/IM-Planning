import { Project, ProjectTask } from '../types';
import { addDays, getPersianWeekday } from './date';

export type AutoShiftReason = 'friday' | 'holiday' | 'capacity';

export interface PlannedShift {
  taskId: string;
  title: string;
  fromOffset: number;
  toOffset: number;
  fromIso: string;
  toIso: string;
  reason: AutoShiftReason;
}

export function isMainShootTask(t: ProjectTask): boolean {
  return (
    t.category === 'shoot' &&
    t.title.includes('جلسه ضبط') &&
    !t.title.includes('یادآوری') &&
    !t.title.includes('فیدبک') &&
    !t.title.includes('هماهنگی') &&
    !t.title.includes('آماده')
  );
}

export function isMainAnalysisTask(t: ProjectTask): boolean {
  return (
    t.category === 'report' &&
    t.title.includes('تحلیل') &&
    !t.title.includes('یادآوری')
  );
}

/**
 * برنامه‌ریزیِ جابه‌جایی خودکار (بدون اعمال).
 * قوانین زمان‌بندی هوشمند:
 * - جلسه ضبط و جلسه تحلیل نباید روی روز جمعه بیفتند.
 * - حداکثر ۱ جلسه ضبط در هر روز (در کل پروژه‌ها).
 * - حداکثر ۲ جلسه تحلیل در هر روز (در کل پروژه‌ها).
 * - در صورت تداخل: ۱ روز عقب، اگر نشد ۱ روز جلو (تا ۳±).
 *
 * pinnedTaskIds (استثناها) اصلاً جابه‌جا نمی‌شوند؛ همان‌جا «اشغال‌کنندهٔ ظرفیت» حساب می‌شوند.
 */
export function planAutoShifts(
  project: Project,
  existingProjects: Project[],
  avoidHolidaysFn?: (iso: string) => boolean,
  pinnedTaskIds?: Set<string>
): PlannedShift[] {
  const shootCount = new Map<string, number>();
  const analysisCount = new Map<string, number>();

  for (const p of existingProjects) {
    for (const t of p.tasks) {
      const iso = addDays(p.startDate, t.dayOffset);
      if (isMainShootTask(t)) {
        shootCount.set(iso, (shootCount.get(iso) || 0) + 1);
      } else if (isMainAnalysisTask(t)) {
        analysisCount.set(iso, (analysisCount.get(iso) || 0) + 1);
      }
    }
  }

  const isFriday = (iso: string) => getPersianWeekday(iso) === 'جمعه';
  const plan: PlannedShift[] = [];

  for (const t of project.tasks) {
    const isShoot = isMainShootTask(t);
    const isAnalysis = isMainAnalysisTask(t);
    if (!isShoot && !isAnalysis) continue;

    const currentIso = addDays(project.startDate, t.dayOffset);

    // وظیفهٔ استثنا: در جای خودش می‌ماند و ظرفیت را مصرف می‌کند
    if (pinnedTaskIds?.has(t.id)) {
      if (isShoot) {
        shootCount.set(currentIso, (shootCount.get(currentIso) || 0) + 1);
      } else {
        analysisCount.set(currentIso, (analysisCount.get(currentIso) || 0) + 1);
      }
      continue;
    }

    const canPlace = (iso: string) => {
      if (isFriday(iso)) return false;
      if (avoidHolidaysFn && avoidHolidaysFn(iso)) return false;
      if (isShoot) return (shootCount.get(iso) || 0) < 1;
      return (analysisCount.get(iso) || 0) < 2;
    };

    let chosenOffset = t.dayOffset;
    if (!canPlace(currentIso)) {
      const candidateDeltas = [-1, 1, -2, 2, -3, 3];
      for (const delta of candidateDeltas) {
        const candidateOffset = t.dayOffset + delta;
        if (candidateOffset < 0) continue;
        const candidateIso = addDays(project.startDate, candidateOffset);
        if (canPlace(candidateIso)) {
          chosenOffset = candidateOffset;
          break;
        }
      }
    }

    const reason: AutoShiftReason = isFriday(currentIso)
      ? 'friday'
      : avoidHolidaysFn?.(currentIso)
        ? 'holiday'
        : 'capacity';

    const finalIso = addDays(project.startDate, chosenOffset);
    if (isShoot) {
      shootCount.set(finalIso, (shootCount.get(finalIso) || 0) + 1);
    } else {
      analysisCount.set(finalIso, (analysisCount.get(finalIso) || 0) + 1);
    }

    if (chosenOffset !== t.dayOffset) {
      plan.push({
        taskId: t.id,
        title: t.title,
        fromOffset: t.dayOffset,
        toOffset: chosenOffset,
        fromIso: currentIso,
        toIso: finalIso,
        reason,
      });
    }
  }

  return plan;
}

/** اعمال جابه‌جایی برنامه‌ریزی‌شده (به‌جز استثناها) روی پروژه */
export function applyAutoShifts(
  project: Project,
  plan: PlannedShift[],
  pinnedTaskIds?: Set<string>
): { project: Project; adjustedCount: number } {
  const applicable = plan.filter((p) => !pinnedTaskIds?.has(p.taskId));
  if (applicable.length === 0) return { project, adjustedCount: 0 };
  const byId = new Map(applicable.map((p) => [p.taskId, p.toOffset]));
  return {
    project: {
      ...project,
      tasks: project.tasks.map((t) =>
        byId.has(t.id) ? { ...t, dayOffset: byId.get(t.id)! } : t
      ),
    },
    adjustedCount: applicable.length,
  };
}

/**
 * قوانین زمان‌بندی هوشمند (مثل نسخهٔ قبلی + پشتیبانی از استثناها):
 * برنامه را می‌سازد و همان را اعمال می‌کند (با پینِ استثناها در برنامه‌ریزی).
 */
export function resolveScheduleConflicts(
  project: Project,
  existingProjects: Project[],
  avoidHolidaysFn?: (iso: string) => boolean,
  pinnedTaskIds?: Set<string>
): { project: Project; adjustedCount: number } {
  const plan = planAutoShifts(project, existingProjects, avoidHolidaysFn, pinnedTaskIds);
  return applyAutoShifts(project, plan, pinnedTaskIds);
}
