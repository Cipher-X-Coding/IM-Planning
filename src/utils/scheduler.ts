import { Project, ProjectTask } from '../types';
import { addDays, getPersianWeekday } from './date';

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
 * قوانین زمان‌بندی هوشمند:
 * - جلسه ضبط و جلسه تحلیل نباید روی روز جمعه بیفتند.
 * - حداکثر ۱ جلسه ضبط در هر روز (در کل پروژه‌ها).
 * - حداکثر ۲ جلسه تحلیل در هر روز (در کل پروژه‌ها).
 * - در صورت تداخل: اول ۱ روز عقب (-1)، اگر نشد ۱ روز جلو (+1).
 */
export function resolveScheduleConflicts(
  project: Project,
  existingProjects: Project[],
  avoidHolidaysFn?: (iso: string) => boolean
): { project: Project; adjustedCount: number } {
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
  let adjustedCount = 0;

  const updatedTasks = project.tasks.map((t) => {
    const isShoot = isMainShootTask(t);
    const isAnalysis = isMainAnalysisTask(t);
    if (!isShoot && !isAnalysis) return t;

    const currentIso = addDays(project.startDate, t.dayOffset);
    const canPlace = (iso: string) => {
      if (isFriday(iso)) return false;
      if (avoidHolidaysFn && avoidHolidaysFn(iso)) return false;
      if (isShoot) return (shootCount.get(iso) || 0) < 1;
      return (analysisCount.get(iso) || 0) < 2;
    };

    let chosenOffset = t.dayOffset;
    if (!canPlace(currentIso)) {
      const prevOffset = Math.max(0, t.dayOffset - 1);
      const prevIso = addDays(project.startDate, prevOffset);
      const nextOffset = t.dayOffset + 1;
      const nextIso = addDays(project.startDate, nextOffset);

      if (canPlace(prevIso)) {
        chosenOffset = prevOffset;
        adjustedCount++;
      } else if (canPlace(nextIso)) {
        chosenOffset = nextOffset;
        adjustedCount++;
      }
    }

    const finalIso = addDays(project.startDate, chosenOffset);
    if (isShoot) {
      shootCount.set(finalIso, (shootCount.get(finalIso) || 0) + 1);
    } else {
      analysisCount.set(finalIso, (analysisCount.get(finalIso) || 0) + 1);
    }

    return chosenOffset === t.dayOffset ? t : { ...t, dayOffset: chosenOffset };
  });

  return {
    project: adjustedCount > 0 ? { ...project, tasks: updatedTasks } : project,
    adjustedCount,
  };
}
