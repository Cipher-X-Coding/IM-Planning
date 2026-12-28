export type TaskCategory =
  | 'calendar'   // تقویم و برنامه‌ریزی
  | 'script'     // سناریونویسی
  | 'shoot'      // هماهنگی و جلسه ضبط
  | 'edit'       // رافکات و ادیت
  | 'cover'      // طراحی کاور
  | 'publish'    // انتشار محتوا
  | 'trial'      // تریال / ریلز
  | 'report';    // گزارش و جلسه تحلیل

export interface CategoryMeta {
  id: TaskCategory;
  label: string;
  shortLabel: string;
  bg: string;
  text: string;
  border: string;
  dot: string;
}

export interface TemplateTask {
  id: string;
  dayOffset: number;
  title: string;
  category: TaskCategory;
  contentIndex?: number; // 1..N برای ساخت کد محتوا مثلاً 0701
}

export interface PackageTemplate {
  id: string;
  name: string;
  description: string;
  totalDays: number;
  contentCount: number;
  shootSessions: number;
  analysisSessions: number;
  color: string;
  tasks: TemplateTask[];
}

export interface ProjectTask {
  id: string;
  dayOffset: number;
  title: string;
  category: TaskCategory;
  done: boolean;
  assignee?: string;
  notes?: string;
}

export interface Project {
  id: string;
  name: string;
  client: string;
  packageId: string;
  packageName: string;
  startDate: string; // ISO YYYY-MM-DD
  monthNumber: number; // ماه همکاری (مثلاً 7 -> کد محتوا 0701, 0702, ...)
  reelsPerSlide?: number; // بعد از چند ریل یک اسلایدی برود (پیش‌فرض 3)
  color: string;
  tasks: ProjectTask[];
  telegramGroupId?: string;
  telegramTopicId?: string;
  telegramMention?: string;
}

export type ViewMode = 'timeline' | 'calendar' | 'list' | 'packages' | 'export';
