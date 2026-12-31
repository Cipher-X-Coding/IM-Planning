import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  Check,
  Clapperboard,
  Download,
  FileDown,
  FileText,
  FolderKanban,
  Image as ImageIcon,
  LineChart,
  Play,
  Plus,
  Rocket,
  Search,
  Settings,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { PackageTemplate, Project, TaskCategory } from './types';
import { createProjectFromPackage } from './data/defaultPackages';
import {
  loadBotToken,
  loadCalendarCaption,
  loadDefaultAssignees,
  loadPackages,
  loadProjects,
  saveBotToken,
  saveCalendarCaption,
  saveDefaultAssignees,
  savePackages,
  saveProjects,
} from './utils/storage';
import { CATEGORY_LIST, CATEGORIES } from './data/categories';
import { addDays, formatJalaliMonthDay, formatJalaliSlash, getPersianWeekday, toFaNum } from './utils/date';
import { planAutoShifts, PlannedShift, resolveScheduleConflicts } from './utils/scheduler';
import { applyShift, ShiftSelection, SHIFT_RULE_LABELS, ShiftTraceEntry } from './utils/shiftEngine';
import { findProjectHolidayConflicts, getHolidayName, HolidayConflict, syncOnlineHolidays } from './data/iranHolidays';
import { Header } from './components/Header';
import { ExcelExportView } from './components/ExcelExportView';
import { MizitoMonthModal } from './components/MizitoMonthModal';
import { MizitoImportWizard } from './components/MizitoImportWizard';
import {
  buildMizitoRows,
  loadImportHistory,
  loadMizitoHost,
  loadMizitoToken,
  MIZITO_HOSTS,
  probeMizitoConnection,
  projectImportKey,
  saveMizitoHost,
  saveMizitoToken,
  testMizitoConnection,
  type MizitoProbeReport,
} from './utils/mizito';
import { NewProjectModal } from './components/NewProjectModal';
import { ContentCalendarModal } from './components/ContentCalendarModal';
import { ToastContainer, ToastItem } from './components/Toast';
import { CommandPalette } from './components/CommandPalette';

const ASSIGNEE_TASK_TYPES: { key: string; label: string; cat: TaskCategory }[] = [
  { key: 'ارسال تقویم محتوایی', label: 'ارسال تقویم محتوایی', cat: 'calendar' },
  { key: 'سناریونویسی', label: 'سناریونویسی (روز اول / دوم)', cat: 'script' },
  { key: 'طراحی و ارسال فایل سناریو', label: 'طراحی و ارسال فایل سناریو', cat: 'script' },
  { key: 'هماهنگی لوکیشن و تجهیزات', label: 'هماهنگی لوکیشن و تجهیزات', cat: 'shoot' },
  { key: 'یادآوری جلسه ضبط', label: 'یادآوری جلسه ضبط', cat: 'shoot' },
  { key: 'جلسه ضبط', label: 'جلسه ضبط', cat: 'shoot' },
  { key: 'فیدبک جلسه ضبط', label: 'فیدبک جلسه ضبط', cat: 'shoot' },
  { key: 'ارسال رافکات', label: 'ارسال رافکات برای ادیتور', cat: 'edit' },
  { key: 'ادیت محتوای', label: 'ادیت محتوا (ریل / اسلایدی)', cat: 'edit' },
  { key: 'ارسال ادیت', label: 'ارسال ادیت', cat: 'edit' },
  { key: 'طراحی کاور', label: 'طراحی کاور', cat: 'cover' },
  { key: 'انتشار محتوای', label: 'انتشار محتوا', cat: 'publish' },
  { key: 'تریال محتوای', label: 'تریال محتوا', cat: 'trial' },
  { key: 'گزارش دوره‌ای', label: 'گزارش دوره‌ای', cat: 'report' },
  { key: 'یادآوری جلسه تحلیل', label: 'یادآوری جلسه تحلیل', cat: 'report' },
  { key: 'جلسه تحلیل و بررسی', label: 'جلسه تحلیل و بررسی', cat: 'report' },
];

function resolveAssignee(
  title: string,
  category: TaskCategory,
  defaults: Record<string, string>
): string {
  const matched = Object.keys(defaults).find(
    (k) => (defaults[k] || '').trim() && title.includes(k)
  );
  if (matched) return defaults[matched].trim();
  return (defaults[category] || '').trim();
}

export function App() {
  const [screen, setScreen] = useState<'home' | 'workspace'>('home');
  const [packages, setPackages] = useState<PackageTemplate[]>(() => loadPackages());
  const [projects, setProjects] = useState<Project[]>(() => loadProjects());
  const importHistory = loadImportHistory();

  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [summaryProject, setSummaryProject] = useState<Project | null>(null);
  const [calendarProject, setCalendarProject] = useState<Project | null>(null);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [botTokenInput, setBotTokenInput] = useState(() => loadBotToken());
  const [mizitoTokenInput, setMizitoTokenInput] = useState(() => loadMizitoToken());
  const [mizitoHost, setMizitoHost] = useState(() => loadMizitoHost());
  const [mizitoTesting, setMizitoTesting] = useState(false);
  const [mizitoProbing, setMizitoProbing] = useState(false);
  const [probeReport, setProbeReport] = useState<MizitoProbeReport | null>(null);
  const [calendarCaptionInput, setCalendarCaptionInput] = useState(() => loadCalendarCaption());
  const [deleteConfirmProject, setDeleteConfirmProject] = useState<Project | null>(null);

  /** دانلود اکسل خوانا (عنوان/تاریخ/تگ/مسئول) — فقط همین ماه */
  const downloadReadableExcel = (p: Project) => {
    const sheetData = [...p.tasks]
      .sort((a, b) => a.dayOffset - b.dayOffset)
      .map((t) => {
        const cat = CATEGORIES[t.category];
        return {
          عنوان: `${t.title} - ${p.name}`,
          'تاریخ شمسی': formatJalaliSlash(addDays(p.startDate, t.dayOffset)),
          تگ: cat.shortLabel,
          مسئول: t.assignee || 'تعیین نشده',
        };
      });
    const ws = XLSX.utils.json_to_sheet(sheetData);
    ws['!views'] = [{ rightToLeft: true }];
    ws['!cols'] = [{ wch: 40 }, { wch: 15 }, { wch: 12 }, { wch: 22 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'وظایف');
    XLSX.writeFile(wb, `mizito-${p.name.replace(/\s+/g, '-')}-ماه-${p.monthNumber || 1}.xlsx`);
  };
  const [pendingHolidayCheck, setPendingHolidayCheck] = useState<{
    project: Project;
    conflicts: HolidayConflict[];
    isNextMonth: boolean;
    toastLabel: string;
  } | null>(null);
  const [pendingAutoShift, setPendingAutoShift] = useState<{
    project: Project;
    plan: PlannedShift[];
    toastLabel: string;
    isNextMonth: boolean;
    avoidHolidaysFn?: (iso: string) => boolean;
    exemptions: string[];
  } | null>(null);
  const [shiftReport, setShiftReport] = useState<{
    entries: ShiftTraceEntry[];
    requestedDelta: number;
    movedCount: number;
  } | null>(null);
  const [defaultAssigneesInput, setDefaultAssigneesInput] = useState<Record<string, string>>(
    () => loadDefaultAssignees()
  );

  const [telegramProject, setTelegramProject] = useState<Project | null>(null);
  const [mizitoModalProject, setMizitoModalProject] = useState<Project | null>(null);
  const [mizitoWizardProject, setMizitoWizardProject] = useState<Project | null>(null);
  const [tgGroup, setTgGroup] = useState('');
  const [tgTopic, setTgTopic] = useState('');
  const [tgMention, setTgMention] = useState('');
  const [tgLink, setTgLink] = useState('');
  const [tgLoadingChats, setTgLoadingChats] = useState(false);
  const [tgDiscovered, setTgDiscovered] = useState<
    Array<{ chatId: string; title: string; topicId?: string }>
  >([]);
  const [tgMembers, setTgMembers] = useState<
    Array<{ id: string; name: string; username?: string }>
  >([]);
  const [tgLoadingMembers, setTgLoadingMembers] = useState(false);

  const handleFetchTelegramMembers = async (targetChatId?: string) => {
    const token = loadBotToken().trim();
    const chatId = (targetChatId || tgGroup).trim();
    if (!token) {
      showToast('ابتدا توکن ربات تلگرام را در تنظیمات سیستم وارد کنید.', 'error');
      return;
    }
    if (!chatId) {
      showToast('ابتدا آیدی گروه را وارد یا لینک پیام را پیست کنید.', 'error');
      return;
    }
    setTgLoadingMembers(true);
    try {
      const membersMap = new Map<string, { id: string; name: string; username?: string }>();

      // ۱. دریافت ادمین‌های گروه
      const adminRes = await fetch(
        `https://api.telegram.org/bot${token}/getChatAdministrators?chat_id=${encodeURIComponent(chatId)}`
      );
      const adminData = await adminRes.json();
      if (adminData.ok && Array.isArray(adminData.result)) {
        for (const item of adminData.result) {
          const u = item.user;
          if (!u || u.is_bot) continue;
          const name = [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || String(u.id);
          membersMap.set(String(u.id), {
            id: String(u.id),
            name,
            username: u.username ? `@${u.username}` : undefined,
          });
        }
      }

      // ۲. دریافت اعضای فعال اخیر از getUpdates (همه تاپیک‌های همان گروه)
      const updRes = await fetch(`https://api.telegram.org/bot${token}/getUpdates?limit=100`);
      const updData = await updRes.json();
      const addUser = (u: any) => {
        if (!u || u.is_bot) return;
        const name =
          [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || String(u.id);
        if (!membersMap.has(String(u.id))) {
          membersMap.set(String(u.id), {
            id: String(u.id),
            name,
            username: u.username ? `@${u.username}` : undefined,
          });
        }
      };

      if (updData.ok && Array.isArray(updData.result)) {
        for (const upd of updData.result) {
          const msg = upd.message || upd.edited_message || upd.channel_post;
          if (msg && String(msg.chat?.id) === chatId) {
            addUser(msg.from);
            addUser(msg.reply_to_message?.from);
            if (Array.isArray(msg.new_chat_members)) {
              msg.new_chat_members.forEach(addUser);
            }
          }
          if (upd.callback_query && String(upd.callback_query.message?.chat?.id) === chatId) {
            addUser(upd.callback_query.from);
          }
          if (upd.message_reaction && String(upd.message_reaction.chat?.id) === chatId) {
            addUser(upd.message_reaction.user);
          }
        }
      }

      const list = Array.from(membersMap.values());
      setTgMembers(list);
      if (list.length === 0) {
        const errHint = !adminData.ok && adminData.description ? ` (${adminData.description})` : '';
        showToast(
          `عضوی یافت نشد${errHint}. مطمئن شوید ربات عضو گروه است و اخیراً پیامی در گروه ارسال شده.`,
          'error'
        );
      } else {
        showToast(`${toFaNum(list.length)} عضو/ادمین گروه دریافت شد.`);
      }
    } catch {
      showToast('دریافت اعضای گروه از تلگرام ناموفق بود.', 'error');
    } finally {
      setTgLoadingMembers(false);
    }
  };

  const parseTelegramLink = (raw: string) => {
    setTgLink(raw);
    const match = raw.match(/t\.me\/c\/(\d+)\/(\d+)(?:\/(\d+))?/);
    if (!match) return;
    const chatId = `-100${match[1]}`;
    setTgGroup(chatId);
    if (match[3]) {
      setTgTopic(match[2]);
      showToast(`آیدی گروه (${chatId}) و تاپیک (${match[2]}) استخراج شد.`);
    } else {
      showToast(`آیدی گروه (${chatId}) استخراج شد.`);
    }
    handleFetchTelegramMembers(chatId);
  };

  const handleFetchTelegramChats = async () => {
    const token = loadBotToken().trim();
    if (!token) {
      showToast('ابتدا توکن ربات تلگرام را در تنظیمات سیستم وارد کنید.', 'error');
      return;
    }
    setTgLoadingChats(true);
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates`);
      const data = await res.json();
      if (!data.ok || !Array.isArray(data.result)) {
        throw new Error(data.description || 'پاسخ نامعتبر از تلگرام');
      }
      const seen = new Map<string, { chatId: string; title: string; topicId?: string }>();
      for (const upd of data.result) {
        const msg = upd.message || upd.channel_post || upd.edited_message;
        if (!msg || !msg.chat) continue;
        const chatId = String(msg.chat.id);
        const title = msg.chat.title || msg.chat.username || chatId;
        const topicId = msg.message_thread_id ? String(msg.message_thread_id) : undefined;
        const key = `${chatId}:${topicId || ''}`;
        if (!seen.has(key)) seen.set(key, { chatId, title, topicId });
      }
      const list = Array.from(seen.values());
      setTgDiscovered(list);
      if (list.length === 0) {
        showToast('گروهی یافت نشد. یک پیام جدید در گروه بفرستید و دوباره امتحان کنید.', 'error');
      } else {
        showToast(`${toFaNum(list.length)} گروه/تاپیک از ربات دریافت شد.`);
      }
    } catch {
      showToast('دریافت لیست گروه‌ها از تلگرام ناموفق بود.', 'error');
    } finally {
      setTgLoadingChats(false);
    }
  };

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = (
    message: string,
    type: 'success' | 'error' | 'info' = 'success',
    action?: { label: string; onClick: () => void }
  ) => {
    setToasts((prev) => [...prev, { id: Date.now() + Math.random(), message, type, action }]);
  };

  /** حذف پروژه با امکان بازگردانی تا چند ثانیه */
  const pendingDeleteRef = useRef<{ project: Project; index: number } | null>(null);
  const undoDeleteProject = () => {
    const pending = pendingDeleteRef.current;
    if (!pending) return;
    setProjects((prev) => {
      const next = [...prev];
      next.splice(Math.min(Math.max(pending.index, 0), next.length), 0, pending.project);
      return next;
    });
    pendingDeleteRef.current = null;
    showToast(`پروژه «${pending.project.name}» بازگردانده شد.`);
  };

  /** آخرین ماهِ ساخته‌شده (برای اکشن‌های سریع و ⌘K) */
  const latestProject = projects.reduce<(typeof projects)[number] | null>(
    (acc, p) => (!acc || p.startDate > acc.startDate ? p : acc),
    null
  );
  const openLatestMizito = (target: 'import' | 'download' | 'settings') => {
    if (!latestProject) {
      showToast('هنوز پروژه‌ای وجود ندارد.', 'info');
      return;
    }
    if (target === 'import') setMizitoWizardProject(latestProject);
    else if (target === 'download') downloadReadableExcel(latestProject);
    else setMizitoModalProject(latestProject);
  };

  useEffect(() => {
    document.documentElement.classList.add('dark');
  }, []);

  const [updateStatus, setUpdateStatus] = useState<
    'idle' | 'checking' | 'up-to-date' | 'available' | 'updating' | 'error'
  >('idle');
  const [isDesktopApp, setIsDesktopApp] = useState(false);
  const [behindCount, setBehindCount] = useState(0);
  const [updateInfo, setUpdateInfo] = useState<{
    branch?: string;
    diverged?: boolean;
    dirty?: boolean;
    aheadCount?: number;
    latestCommit?: string;
    currentCommit?: string;
  }>({});
  const [updateLog, setUpdateLog] = useState<{ title: string; lines: string[] } | null>(null);

  const checkSystemUpdate = async (silent = false) => {
    setUpdateStatus('checking');
    try {
      const res = await fetch('/api/system/check-update');
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'خطا');
      setIsDesktopApp(data.desktop === true);
      setBehindCount(data.behindCount || 0);
      setUpdateInfo({
        branch: data.branch,
        diverged: data.diverged,
        dirty: data.dirty,
        aheadCount: data.aheadCount,
        latestCommit: data.latestCommit,
        currentCommit: data.currentCommit,
      });
      if (data.dirty && !silent) {
        showToast('تغییرات ذخیره‌نشده دارید؛ هنگام آپدیت موقتاً کنار گذاشته و برگردانده می‌شود.', 'info');
      }
      if (data.upToDate) {
        setUpdateStatus('up-to-date');
        if (!silent) showToast('سیستم روی آخرین نسخه است.');
      } else {
        setUpdateStatus('available');
        showToast(
          `${toFaNum(data.behindCount)} به‌روزرسانی جدید موجود است. برای دریافت روی دکمه آپدیت کلیک کنید.`,
          'info'
        );
      }
    } catch {
      setUpdateStatus('error');
      if (!silent) showToast('بررسی به‌روزرسانی ناموفق بود.', 'error');
    }
  };

  const applySystemUpdate = async () => {
    setUpdateStatus('updating');
    setUpdateLog(null);
    try {
      const res = await fetch('/api/system/apply-update', { method: 'POST' });
      const data = await res.json();
      const lines: string[] = Array.isArray(data.steps) ? data.steps : [];
      if (!data.ok) {
        setUpdateStatus('error');
        setUpdateLog({
          title: 'آپدیت انجام نشد — جزئیات خطا',
          lines: [
            `شاخه: ${data.branch || updateInfo.branch || 'نامشخص'}`,
            ...(data.error ? String(data.error).split('\n') : []),
            ...lines,
          ],
        });
        showToast(String(data.error || 'خطا').split('\n')[0].slice(0, 120), 'error');
        return;
      }
      setUpdateLog({
        title: 'به‌روزرسانی انجام شد',
        lines: [...lines, `نسخه فعلی: ${data.newCommit || ''}`],
      });
      showToast('به‌روزرسانی انجام شد! در حال بارگذاری مجدد...');
      setTimeout(() => window.location.reload(), 1200);
    } catch (err) {
      setUpdateStatus('error');
      setUpdateLog({
        title: 'ارتباط با سرویس آپدیت برقرار نشد',
        lines: [
          err instanceof Error ? err.message : String(err),
          isDesktopApp
            ? 'نسخهٔ نصب‌شده است؛ برای آپدیت از ریلیز جدید گیت‌هاب استفاده کنید.'
            : 'برنامه باید با «npm run dev» بالا باشد تا دکمه آپدیت کار کند.',
        ],
      });
      showToast('سرویس آپدیت در دسترس نیست (برنامه را با npm run dev اجرا کنید).', 'error');
    }
  };

  useEffect(() => {
    syncOnlineHolidays();
    checkSystemUpdate(true);
  }, []);

  useEffect(() => {
    saveProjects(projects);
  }, [projects]);

  useEffect(() => {
    savePackages(packages);
  }, [packages]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const openSettings = () => {
    setBotTokenInput(loadBotToken());
    setCalendarCaptionInput(loadCalendarCaption());
    setDefaultAssigneesInput(loadDefaultAssignees());
    setSettingsOpen(true);
  };

  const handleCreateProject = (data: {
    name: string;
    client: string;
    packageId: string;
    startDate: string;
    monthNumber: number;
    reelsPerSlide: number;
    color: string;
  }) => {
    const pkg = packages.find((p) => p.id === data.packageId) || packages[0];
    if (!pkg) return;
    const proj = createProjectFromPackage(
      pkg,
      data.name,
      data.client,
      data.startDate,
      data.color,
      data.monthNumber,
      data.reelsPerSlide
    );
    const defaults = loadDefaultAssignees();
    proj.tasks = proj.tasks.map((t) => ({
      ...t,
      assignee: resolveAssignee(t.title, t.category, defaults) || t.assignee,
    }));
    const holidayConflicts = findProjectHolidayConflicts(proj);
    if (holidayConflicts.length > 0) {
      setNewProjectOpen(false);
      setPendingHolidayCheck({
        project: proj,
        conflicts: holidayConflicts,
        isNextMonth: false,
        toastLabel: `پروژه «${proj.name}» ساخته شد.`,
      });
      return;
    }
    setNewProjectOpen(false);
    proceedWithAutoShift(proj, projects, `پروژه «${proj.name}» ساخته شد.`, false);
  };

  /**
   * اگر وظیفه‌هایی باید خودکار جابه‌جا شوند (جمعه/تعطیل/سقف جلسه)، به‌جای اعمال خاموش،
   * تأییدیهٔ استثنا نشان بده؛ وگرنه همان‌جا ادامه بده.
   */
  const proceedWithAutoShift = (
    proj: Project,
    existingProjects: Project[],
    toastLabel: string,
    isNextMonth: boolean,
    avoidHolidaysFn?: (iso: string) => boolean
  ) => {
    const plan = planAutoShifts(proj, existingProjects, avoidHolidaysFn);
    if (plan.length === 0) {
      setProjects((prev) => [...prev, proj]);
      if (!isNextMonth) setScreen('workspace');
      showToast(toastLabel);
      return;
    }
    setPendingAutoShift({
      project: proj,
      plan,
      toastLabel,
      isNextMonth,
      avoidHolidaysFn,
      exemptions: [],
    });
  };

  const toggleAutoShiftExemption = (taskId: string) => {
    setPendingAutoShift((prev) => {
      if (!prev) return prev;
      const has = prev.exemptions.includes(taskId);
      return {
        ...prev,
        exemptions: has
          ? prev.exemptions.filter((id) => id !== taskId)
          : [...prev.exemptions, taskId],
      };
    });
  };

  const confirmAutoShift = (exemptAll: boolean) => {
    const pending = pendingAutoShift;
    if (!pending) return;
    const exemptionIds = exemptAll ? pending.plan.map((p) => p.taskId) : pending.exemptions;
    const pinned = new Set(exemptionIds);
    const { project: scheduledProj, adjustedCount } = resolveScheduleConflicts(
      pending.project,
      projects,
      pending.avoidHolidaysFn,
      pinned
    );
    setProjects((prev) => [...prev, scheduledProj]);
    if (!pending.isNextMonth) setScreen('workspace');
    showToast(
      adjustedCount > 0
        ? `${pending.toastLabel} (${toFaNum(adjustedCount)} وظیفه جابه‌جا شد)`
        : pending.toastLabel
    );
    setPendingAutoShift(null);
  };

  const handleDeleteProject = (projectId: string) => {
    setProjects((prev) => {
      const index = prev.findIndex((p) => p.id === projectId);
      if (index >= 0) pendingDeleteRef.current = { project: prev[index], index };
      return prev.filter((p) => p.id !== projectId);
    });
    showToast('پروژه حذف شد.', 'info', { label: 'بازگردانی', onClick: undoDeleteProject });
  };

  const handleCreateNextMonth = (project: Project) => {
    const nextMonthNum = (project.monthNumber || 1) + 1;
    const exists = projects.some(
      (p) => p.name.trim() === project.name.trim() && (p.monthNumber || 1) === nextMonthNum
    );
    if (exists) {
      showToast(`ماه ${toFaNum(nextMonthNum)} پروژه «${project.name}» قبلاً ساخته شده.`, 'info');
      return;
    }
    const pkg = packages.find((p) => p.id === project.packageId) || packages[0];
    if (!pkg) return;

    const pubOffsets = project.tasks
      .filter((t) => t.category === 'publish')
      .map((t) => t.dayOffset)
      .sort((a, b) => a - b);

    let nextStartDate = addDays(project.startDate, 30);
    if (pubOffsets.length >= 2) {
      const firstPub = pubOffsets[0];
      const lastPub = pubOffsets[pubOffsets.length - 1];
      const interval = Math.max(1, Math.round((lastPub - firstPub) / (pubOffsets.length - 1)));
      nextStartDate = addDays(addDays(addDays(project.startDate, lastPub), interval), -firstPub);
    }

    const nextProj = createProjectFromPackage(
      pkg,
      project.name,
      project.client,
      nextStartDate,
      project.color,
      nextMonthNum,
      project.reelsPerSlide ?? 3
    );
    const defaults = loadDefaultAssignees();
    nextProj.tasks = nextProj.tasks.map((t) => ({
      ...t,
      assignee: resolveAssignee(t.title, t.category, defaults) || t.assignee,
    }));
    const nextHolidayConflicts = findProjectHolidayConflicts(nextProj);
    if (nextHolidayConflicts.length > 0) {
      setPendingHolidayCheck({
        project: nextProj,
        conflicts: nextHolidayConflicts,
        isNextMonth: true,
        toastLabel: `ماه ${toFaNum(nextMonthNum)} پروژه «${project.name}» ساخته شد.`,
      });
      return;
    }
    proceedWithAutoShift(
      nextProj,
      projects,
      `ماه ${toFaNum(nextMonthNum)} پروژه «${project.name}» ساخته شد.`,
      true
    );
  };

  const testMizitoToken = async () => {
    const value = mizitoTokenInput.trim();
    if (!value) {
      showToast('ابتدا توکن را وارد کنید.', 'error');
      return;
    }
    // همیشه اول همان چیزی که در فرم است ذخیره می‌شود تا تست روی همان اجرا شود
    saveMizitoToken(value);
    setMizitoTesting(true);
    try {
      const me = await testMizitoConnection();
      const ws = me?.workspaces?.find((w) => w.active)?.title || me?.workspaces?.[0]?.title;
      showToast(`اتصال به میزیتو برقرار شد${ws ? ` — ${ws}` : '.'}`, 'success');
    } catch (err) {
      showToast(
        err instanceof Error && err.message
          ? `اتصال برقرار نشد: ${err.message}`
          : 'اتصال برقرار نشد؛ توکن را بررسی کنید.',
        'error'
      );
    } finally {
      setMizitoTesting(false);
    }
  };

  const runMizitoProbe = async () => {
    const value = mizitoTokenInput.trim();
    if (!value) {
      showToast('ابتدا توکن را وارد کنید.', 'error');
      return;
    }
    saveMizitoToken(value);
    setMizitoProbing(true);
    setProbeReport(null);
    try {
      const report = await probeMizitoConnection(value);
      setProbeReport(report);
      if (report.workingUrl) {
        const host = report.workingUrl.includes('office.mizito.ir')
          ? 'https://office.mizito.ir'
          : 'https://app.mizito.ir';
        setMizitoHost(host);
        saveMizitoHost(host);
        showToast(`اتصال موفق از طریق ${host.replace('https://', '')}؛ ذخیره شد.`);
      } else {
        showToast('هیچ ترکیبی از سرور/هدر کار نکرد؛ توکن را دوباره بگیرید.', 'error');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تشخیص اتصال ناموفق بود.', 'error');
    } finally {
      setMizitoProbing(false);
    }
  };

  const handleShiftTask = (
    projectId: string,
    taskId: string,
    deltaDays: number,
    moveRelated: boolean
  ) => {
    const outcome = applyShift(projects, [{ projectId, taskId }], deltaDays, {
      includeGroup: moveRelated,
    });
    setProjects(outcome.projects);
    if (outcome.trace.length > 0) {
      setShiftReport({ entries: outcome.trace, requestedDelta: deltaDays, movedCount: outcome.movedCount });
    } else {
      showToast(moveRelated ? 'تاریخ و وظایف مرتبط به‌روزرسانی شد.' : 'تاریخ وظیفه به‌روزرسانی شد.');
    }
  };

  const handleBulkShiftTasks = (selections: ShiftSelection[], deltaDays: number) => {
    const outcome = applyShift(projects, selections, deltaDays, { includeGroup: true });
    setProjects(outcome.projects);
    if (outcome.trace.length > 0) {
      setShiftReport({ entries: outcome.trace, requestedDelta: deltaDays, movedCount: outcome.movedCount });
    } else {
      showToast(`${toFaNum(outcome.movedCount)} وظیفه جابه‌جا شد.`);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify({ packages, projects }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `masterplan-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('فایل بکاپ JSON دانلود شد.');
  };

  const handleImportJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        if (Array.isArray(data.packages) && data.packages.length > 0) setPackages(data.packages);
        if (Array.isArray(data.projects)) setProjects(data.projects);
        showToast('اطلاعات با موفقیت بازیابی شد.');
      } catch {
        showToast('فایل JSON معتبر نیست.', 'error');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-900 text-slate-100">
      {screen === 'home' ? (
        <div className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-12 bg-slate-900">
          <div className="w-full max-w-md bg-slate-800 border border-slate-700 rounded-2xl p-8 shadow-xl space-y-7">
            {/* Brand Header */}
            <div className="flex flex-col items-center text-center gap-3">
              <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-700 flex items-center justify-center p-3">
                <img
                  src="./im-logo.png"
                  alt="InstaMaster"
                  className="w-full h-full object-contain brightness-0 invert"
                />
              </div>
              <div>
                <h1 className="text-3xl font-extrabold text-white tracking-tight">مسترپلن</h1>
                <p className="text-xs font-medium text-slate-400 mt-1">
                  برنامه‌ریزی تولید محتوا، تقویم گرافیکی و خروجی اکسل میزیتو
                </p>
              </div>
            </div>

            {/* Primary Actions */}
            <div className="space-y-3">
              <button
                onClick={() => setNewProjectOpen(true)}
                className="w-full py-3.5 px-5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                <Plus className="w-5 h-5" strokeWidth={2.5} />
                <span>ساخت پروژه جدید</span>
              </button>

              <button
                onClick={() => setScreen('workspace')}
                className="w-full py-3 px-5 rounded-xl bg-slate-900 hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <FolderKanban className="w-4 h-4 text-blue-400" />
                <span>دیدن پروژه‌ها</span>
                <span className="px-2 py-0.5 text-xs rounded-md bg-slate-800 border border-slate-700 text-slate-200 font-bold tabular-nums">
                  {projects.length}
                </span>
              </button>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl bg-slate-900 border border-slate-700/80 px-4 py-3 text-center">
                <div className="text-xl font-bold text-white tabular-nums">{projects.length}</div>
                <div className="text-xs text-slate-400 mt-0.5">پروژه فعال</div>
              </div>
              <div className="rounded-xl bg-slate-900 border border-slate-700/80 px-4 py-3 text-center">
                <div className="text-xl font-bold text-white tabular-nums">
                  {projects.reduce((sum, p) => sum + p.tasks.length, 0)}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">کل وظایف</div>
              </div>
            </div>

            {/* Secondary Dock */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-700/80">
              <button
                onClick={() => setCmdOpen(true)}
                className="flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-slate-200 bg-slate-900 hover:bg-slate-700 border border-slate-700 rounded-xl transition-colors"
              >
                <Search className="w-4 h-4 text-slate-400" />
                <span>جستجو</span>
              </button>
              <button
                onClick={openSettings}
                className="flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-slate-200 bg-slate-900 hover:bg-slate-700 border border-slate-700 rounded-xl transition-colors"
              >
                <Settings className="w-4 h-4 text-slate-400" />
                <span>تنظیمات</span>
              </button>
              <button
                onClick={handleExportJson}
                className="flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-slate-200 bg-slate-900 hover:bg-slate-700 border border-slate-700 rounded-xl transition-colors"
              >
                <Download className="w-4 h-4 text-slate-400" />
                <span>بکاپ</span>
              </button>
              <label className="flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-slate-200 bg-slate-900 hover:bg-slate-700 border border-slate-700 rounded-xl transition-colors cursor-pointer">
                <Upload className="w-4 h-4 text-slate-400" />
                <span>بازیابی</span>
                <input
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImportJson(f);
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                onClick={() =>
                  isDesktopApp
                    ? showToast('نسخهٔ نصب‌شده است؛ با انتشار ریلیز جدید، آپدیت خودکار نصب می‌شود.', 'info')
                    : updateStatus === 'available'
                    ? applySystemUpdate()
                    : checkSystemUpdate(false)
                }
                disabled={updateStatus === 'checking' || updateStatus === 'updating'}
                className={`w-full py-2.5 px-4 rounded-xl border text-xs font-semibold flex items-center justify-between transition-colors disabled:opacity-60 ${
                  updateStatus === 'available'
                    ? 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-200'
                    : updateStatus === 'up-to-date'
                    ? 'bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/30 text-emerald-300'
                    : 'bg-slate-900 hover:bg-slate-700 border-slate-700 text-slate-300'
                }`}
              >
                <span>
                  {updateStatus === 'checking'
                    ? 'در حال بررسی نسخه جدید...'
                    : updateStatus === 'updating'
                    ? 'در حال دریافت و نصب آپدیت...'
                    : updateStatus === 'available'
                    ? `آپدیت سیستم (${toFaNum(behindCount)} تغییر جدید)`
                    : updateStatus === 'up-to-date'
                    ? isDesktopApp
                      ? 'نسخهٔ نصب‌شده (آخرین نسخه)'
                      : 'سیستم به‌روز است (آخرین نسخه)'
                    : 'بررسی به‌روزرسانی سیستم'}
                </span>
                <span className="text-[11px] font-bold">
                  {updateStatus === 'available' ? 'نصب آپدیت' : isDesktopApp ? 'خودکار' : 'بررسی مجدد'}
                </span>
              </button>

              {updateStatus === 'error' && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
                  <span>
                    آپدیت انجام نشد{updateInfo.branch ? ` (شاخه: ${updateInfo.branch})` : ''}
                  </span>
                  <button
                    onClick={() =>
                      setUpdateLog(
                        updateLog || {
                          title: 'جزئیات آپدیت',
                          lines: ['خروجی خطایی ثبت نشده است. دوباره «بررسی مجدد» را بزنید.'],
                        }
                      )
                    }
                    className="font-bold underline underline-offset-2 hover:text-white"
                  >
                    مشاهده جزئیات
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
          <Header
            onGoHome={() => setScreen('home')}
            onNewProject={() => setNewProjectOpen(true)}
            onOpenSearch={() => setCmdOpen(true)}
            onOpenSettings={openSettings}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
          />

          <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-6 pb-24 md:pb-6 space-y-6 bg-slate-900">
            {/* Projects Grid */}
            <section className="bg-slate-900/55 backdrop-blur-2xl border border-white/10 rounded-3xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-indigo-400" />
                  پروژه‌های ثبت‌شده ({toFaNum(projects.length)})
                </h2>
              </div>

              {projects.length === 0 ? (
                <div className="py-12 flex flex-col items-center text-center gap-3">
                  <div className="w-16 h-16 rounded-3xl bg-indigo-500/10 border border-indigo-400/25 flex items-center justify-center">
                    <Clapperboard className="w-8 h-8 text-indigo-300" />
                  </div>
                  <div>
                    <div className="text-sm font-extrabold text-white">هنوز پروژه‌ای نساخته‌اید</div>
                    <div className="text-[11px] text-slate-400 mt-1 max-w-xs leading-relaxed">
                      یک پکیج (مثلاً «تولید محتوای ماهانه») انتخاب کنید؛ وظیفه‌ها، تاریخ‌ها و تعطیلات خودکار چیده می‌شود.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNewProjectOpen(true)}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs font-black text-white bg-gradient-to-l from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500 shadow-lg shadow-indigo-600/30 transition-all active:scale-95"
                  >
                    <Plus className="w-4 h-4" />
                    ساخت اولین پروژه
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
                  {Array.from(
                    projects.reduce((map, p) => {
                      const key = p.name.trim();
                      const list = map.get(key) || [];
                      list.push(p);
                      map.set(key, list);
                      return map;
                    }, new Map<string, Project[]>())
                  ).map(([groupName, groupProjects]) => {
                    const sortedMonths = [...groupProjects].sort(
                      (a, b) => (a.monthNumber || 1) - (b.monthNumber || 1)
                    );
                    const latest = sortedMonths[sortedMonths.length - 1];
                    return (
                      <div
                        key={groupName}
                        className="card-glass rounded-2xl p-4 space-y-3"
                      >
                        {/* Project Header */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-2.5 h-8 rounded-full shrink-0"
                              style={{ backgroundColor: latest.color }}
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-white truncate">
                                {groupName}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate mt-0.5">
                                پکیج {latest.packageName} · {toFaNum(sortedMonths.length)} ماه
                              </div>
                            </div>
                          </div>
                          <button
                            onClick={() => handleCreateNextMonth(latest)}
                            title="ساخت ماه بعدی"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-blue-300 bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 transition-colors shrink-0"
                          >
                            <CalendarPlus className="w-3.5 h-3.5" />
                            <span>ماه بعدی</span>
                          </button>
                        </div>

                        {/* Nested Months List */}
                        <div className="space-y-1.5 pt-2 border-t border-slate-700/80">
                          {sortedMonths.map((p) => (
                            <div
                              key={p.id}
                              onClick={() => setSummaryProject(p)}
                              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-700/80 border border-slate-700/70 hover:border-blue-500/50 cursor-pointer transition-colors"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-xs font-bold text-slate-100 shrink-0">
                                  ماه {toFaNum(p.monthNumber || 1)}
                                </span>
                                <span className="text-[11px] text-slate-400 font-mono truncate" dir="ltr">
                                  {formatJalaliSlash(p.startDate)}
                                </span>
                                {importHistory[projectImportKey(p)] && (
                                  <span
                                    title={`ثبت در میزیتو در تاریخ ${new Date(
                                      importHistory[projectImportKey(p)].split('|')[0]
                                    ).toLocaleDateString('fa-IR')}`}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 shrink-0"
                                  >
                                    ✓ میزیتو
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMizitoWizardProject(p);
                                  }}
                                  title="ایمپورت این ماه به میزیتو (یک دکمه)"
                                  aria-label="ایمپورت این ماه به میزیتو (یک دکمه)" className="p-2 sm:p-1.5 rounded-lg text-indigo-300 bg-indigo-500/10 hover:bg-indigo-500/20 transition-colors"
                                >
                                  <Rocket className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    downloadReadableExcel(p);
                                  }}
                                  title="دانلود اکسل این ماه"
                                  aria-label="دانلود اکسل این ماه" className="p-2 sm:p-1.5 rounded-lg text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 transition-colors"
                                >
                                  <FileDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMizitoModalProject(p);
                                  }}
                                  title="تنظیمات میزیتو این ماه (مسئولین و برچسب‌ها)"
                                  aria-label="تنظیمات میزیتو این ماه (مسئولین و برچسب‌ها)" className="p-2 sm:p-1.5 rounded-lg text-violet-300 bg-violet-500/10 hover:bg-violet-500/20 transition-colors"
                                >
                                  <Users className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setCalendarProject(p);
                                  }}
                                  title="تقویم محتوایی (PNG)"
                                  aria-label="تقویم محتوایی (PNG)" className="p-2 sm:p-1.5 rounded-lg text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 transition-colors"
                                >
                                  <ImageIcon className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setTgGroup(p.telegramGroupId || '');
                                    setTgTopic(p.telegramTopicId || '');
                                    setTgMention(p.telegramMention || '');
                                    setTelegramProject(p);
                                  }}
                                  title="تنظیمات تلگرام"
                                  aria-label="تنظیمات تلگرام" className="p-2 sm:p-1.5 rounded-lg text-sky-400 bg-sky-500/10 hover:bg-sky-500/20 transition-colors"
                                >
                                  <Settings className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDeleteConfirmProject(p);
                                  }}
                                  title="حذف این ماه"
                                  aria-label="حذف این ماه" className="p-2 sm:p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <ExcelExportView projects={projects} onShiftTask={handleShiftTask} onBulkShiftTasks={handleBulkShiftTasks} />
          </main>
        </>
      )}

      {/* نوار اکشن موبایل (فقط موبایل) */}
      <nav
        aria-label="اکشن‌های سریع"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-950/95 backdrop-blur-xl border-t border-white/10 px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-3 gap-2 max-w-md mx-auto">
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            className="flex flex-col items-center gap-0.5 py-1.5 rounded-2xl text-slate-300 hover:text-white active:scale-95 transition-all"
            aria-label="جستجوی هوشمند"
          >
            <Search className="w-5 h-5" />
            <span className="text-[9px] font-bold">جستجو</span>
          </button>
          <button
            type="button"
            onClick={() => setNewProjectOpen(true)}
            className="flex flex-col items-center gap-0.5 py-1.5 rounded-2xl text-white bg-gradient-to-l from-indigo-500 to-violet-600 active:scale-95 transition-all shadow-lg shadow-indigo-600/30"
            aria-label="ساخت پروژه جدید"
          >
            <Plus className="w-5 h-5" />
            <span className="text-[9px] font-bold">پروژه جدید</span>
          </button>
          <button
            type="button"
            onClick={() => openLatestMizito('import')}
            disabled={projects.length === 0}
            className="flex flex-col items-center gap-0.5 py-1.5 rounded-2xl text-indigo-200 bg-indigo-500/15 border border-indigo-400/30 disabled:opacity-40 active:scale-95 transition-all"
            aria-label="ایمپورت آخرین ماه به میزیتو"
          >
            <Rocket className="w-5 h-5" />
            <span className="text-[9px] font-bold">ایمپورت میزیتو</span>
          </button>
        </div>
      </nav>

      {newProjectOpen && (
        <NewProjectModal
          packages={packages}
          onClose={() => setNewProjectOpen(false)}
          onCreate={handleCreateProject}
        />
      )}

      {summaryProject && (() => {
        const p = summaryProject;
        const scriptStartDates = Array.from(
          new Set(
            p.tasks
              .filter(
                (t) =>
                  t.category === 'script' &&
                  (t.title.includes('روز اول') || !t.title.includes('روز دوم')) &&
                  !t.title.includes('طراحی و ارسال')
              )
              .sort((a, b) => a.dayOffset - b.dayOffset)
              .map((t) => formatJalaliSlash(addDays(p.startDate, t.dayOffset)))
          )
        );
        const shootDates = Array.from(
          new Set(
            p.tasks
              .filter((t) => t.category === 'shoot' && t.title.includes('جلسه ضبط'))
              .sort((a, b) => a.dayOffset - b.dayOffset)
              .map((t) => formatJalaliSlash(addDays(p.startDate, t.dayOffset)))
          )
        );
        const pubOffsets = p.tasks
          .filter((t) => t.category === 'publish')
          .map((t) => t.dayOffset)
          .sort((a, b) => a - b);
        const firstPubDate = pubOffsets.length > 0 ? formatJalaliSlash(addDays(p.startDate, pubOffsets[0])) : '—';
        const lastPubDate = pubOffsets.length > 0 ? formatJalaliSlash(addDays(p.startDate, pubOffsets[pubOffsets.length - 1])) : '—';
        const rhythm =
          pubOffsets.length >= 2
            ? Math.max(1, Math.round((pubOffsets[pubOffsets.length - 1] - pubOffsets[0]) / (pubOffsets.length - 1)))
            : null;
        const analysisDates = Array.from(
          new Set(
            p.tasks
              .filter((t) => t.category === 'report' && t.title.includes('تحلیل') && !t.title.includes('یادآوری'))
              .sort((a, b) => a.dayOffset - b.dayOffset)
              .map((t) => formatJalaliSlash(addDays(p.startDate, t.dayOffset)))
          )
        );

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-fade-in"
            onClick={() => setSummaryProject(null)}
          >
            <div
              className="w-full max-w-lg bg-slate-900/95 backdrop-blur-2xl border border-white/15 rounded-3xl shadow-2xl overflow-hidden animate-scale-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: p.color }} />
                  <div>
                    <h3 className="text-base font-extrabold text-white">{p.name}</h3>
                    <p className="text-xs text-slate-400">
                      پکیج {p.packageName} · ماه {toFaNum(p.monthNumber || 1)}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setSummaryProject(null)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5">
                  <div className="flex items-center gap-1.5 text-xs text-sky-400 mb-1">
                    <Calendar className="w-4 h-4" /> شروع پروژه
                  </div>
                  <div className="text-sm font-mono font-bold text-white" dir="ltr">
                    {formatJalaliSlash(p.startDate)}
                  </div>
                </div>
                <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5">
                  <div className="flex items-center gap-1.5 text-xs text-violet-400 mb-1">
                    <FileText className="w-4 h-4" /> شروع سناریونویسی
                  </div>
                  <div className="flex flex-wrap gap-1.5 font-mono text-xs font-bold text-white" dir="ltr">
                    {scriptStartDates.length ? scriptStartDates.map((d) => <span key={d}>{d}</span>) : '—'}
                  </div>
                </div>
                <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5">
                  <div className="flex items-center gap-1.5 text-xs text-rose-400 mb-1">
                    <Clapperboard className="w-4 h-4" /> تاریخ جلسه ضبط
                  </div>
                  <div className="flex flex-wrap gap-1.5 font-mono text-xs font-bold text-white" dir="ltr">
                    {shootDates.length ? shootDates.map((d) => <span key={d}>{d}</span>) : '—'}
                  </div>
                </div>
                <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5">
                  <div className="flex items-center gap-1.5 text-xs text-indigo-400 mb-1">
                    <LineChart className="w-4 h-4" /> تاریخ جلسه تحلیل
                  </div>
                  <div className="flex flex-wrap gap-1.5 font-mono text-xs font-bold text-white" dir="ltr">
                    {analysisDates.length ? analysisDates.map((d) => <span key={d}>{d}</span>) : '—'}
                  </div>
                </div>
                <div className="bg-emerald-500/10 border border-emerald-400/25 rounded-2xl p-3.5 sm:col-span-2">
                  <div className="flex items-center gap-1.5 text-xs text-emerald-400 mb-1">
                    <Play className="w-4 h-4" /> بازه انتشار محتواها
                  </div>
                  <div className="text-sm font-mono font-bold text-white" dir="ltr">
                    {firstPubDate} <span className="font-sans text-emerald-300 font-normal mx-1">تا</span> {lastPubDate}
                  </div>
                  {rhythm && (
                    <div className="text-[11px] text-emerald-300 mt-1">
                      {toFaNum(pubOffsets.length)} محتوا · هر {toFaNum(rhythm)} روز یک‌بار
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-fade-in"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-slate-900/95 backdrop-blur-2xl border border-white/15 rounded-3xl shadow-2xl overflow-hidden animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
              <h3 className="text-base font-extrabold text-white">تنظیمات سیستم</h3>
              <button
                onClick={() => setSettingsOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              <div>
                <h4 className="text-xs font-extrabold text-white mb-1">
                  مسئول‌های پیش‌فرض هر وظیفه
                </h4>
                <p className="text-[11px] text-slate-400 mb-3">
                  برای چند مسئول، نام‌ها را با ویرگول جدا کنید (مثلاً: علی، رضا).
                </p>
                <div className="space-y-2">
                  {ASSIGNEE_TASK_TYPES.map((item) => {
                    const cat = CATEGORY_LIST.find((c) => c.id === item.cat) || CATEGORY_LIST[0];
                    return (
                      <div key={item.key} className="flex items-center gap-2">
                        <span className="shrink-0 w-[58px] inline-flex items-center justify-center gap-1 px-1.5 py-1 rounded-lg text-[10px] font-semibold bg-white/5 border border-white/10 text-slate-300">
                          <span className={`w-1.5 h-1.5 rounded-full ${cat.dot}`} />
                          {cat.shortLabel}
                        </span>
                        <span className="text-xs text-slate-300 w-[165px] shrink-0 truncate">
                          {item.label}
                        </span>
                        <input
                          type="text"
                          value={defaultAssigneesInput[item.key] || ''}
                          onChange={(e) =>
                            setDefaultAssigneesInput((prev) => ({
                              ...prev,
                              [item.key]: e.target.value,
                            }))
                          }
                          placeholder="مثلاً: علی، رضا"
                          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border rounded-lg"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-white/10">
                <label className="block text-xs font-extrabold text-white mb-1.5">
                  توکن ربات تلگرام (BotFather)
                </label>
                <input
                  type="password"
                  value={botTokenInput}
                  onChange={(e) => setBotTokenInput(e.target.value)}
                  placeholder="123456789:ABCdefGHI..."
                  className="w-full px-3 py-2 text-sm font-mono border rounded-xl"
                  dir="ltr"
                />
              </div>

              <div className="pt-4 border-t border-white/10">
                <label className="block text-xs font-extrabold text-white mb-1.5">
                  توکن میزیتو (ایمپورت مستقیم)
                </label>
                <input
                  type="password"
                  value={mizitoTokenInput}
                  onChange={(e) => setMizitoTokenInput(e.target.value)}
                  placeholder="از کنسول مرورگر: copy(localStorage.token)"
                  className="w-full px-3 py-2 text-sm font-mono border rounded-xl"
                  dir="ltr"
                  autoComplete="off"
                  spellCheck={false}
                />
                <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
                  توکن فقط روی همین سیستم (localStorage) ذخیره می‌شود و داخل بکاپ JSON نیست؛ روی سیستم تازه باید دوباره وارد یا <strong className="text-slate-200">«تست اتصال»</strong> کنید. با «پاک کردن توکن»، اپلیکیشن دیگر خودکار وارد بخش ایمپورت نمی‌شود.
                </p>
                {mizitoTokenInput.trim() !== '' &&
                  !/^[A-Za-z0-9._-]{20,}$/.test(mizitoTokenInput.trim()) && (
                    <p className="text-[10px] text-amber-300/90 mt-1">
                      شکل توکن غیرعادی است (کاراکتر نامرئی/گیومه/فاصله؟) — دوباره با دستور{' '}
                      <code dir="ltr" className="font-mono">copy(localStorage.token)</code> بگیرید.
                    </p>
                  )}
                <div className="flex items-center gap-2 mt-2">
                  <button
                    type="button"
                    onClick={testMizitoToken}
                    disabled={mizitoTesting || !mizitoTokenInput.trim()}
                    className="px-3 py-1.5 text-[11px] font-bold text-indigo-200 bg-indigo-500/15 hover:bg-indigo-500/25 disabled:opacity-50 border border-indigo-400/30 rounded-lg transition-colors"
                  >
                    {mizitoTesting ? 'در حال اتصال…' : 'تست اتصال'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMizitoTokenInput('');
                      saveMizitoToken('');
                      showToast('توکن میزیتو از این سیستم پاک شد.', 'info');
                    }}
                    className="px-3 py-1.5 text-[11px] font-bold text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-400/25 rounded-lg transition-colors"
                  >
                    پاک کردن توکن
                  </button>
                </div>
                <div className="mt-3 pt-3 border-t border-white/5">
                  <label className="block text-[11px] font-extrabold text-white mb-1.5">
                    آدرس سرور API میزیتو
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {MIZITO_HOSTS.map((h) => (
                      <label
                        key={h}
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer text-[11px] font-mono transition-colors ${
                          mizitoHost === h
                            ? 'border-indigo-400/50 bg-indigo-500/15 text-indigo-200'
                            : 'border-white/10 bg-white/5 text-slate-300 hover:text-white'
                        }`}
                      >
                        <input
                          type="radio"
                          name="mizito-host"
                          className="accent-indigo-500"
                          checked={mizitoHost === h}
                          onChange={() => {
                            setMizitoHost(h);
                            saveMizitoHost(h);
                          }}
                        />
                        <span dir="ltr">{h.replace('https://', '')}</span>
                      </label>
                    ))}
                    <button
                      type="button"
                      onClick={runMizitoProbe}
                      disabled={mizitoProbing || !mizitoTokenInput.trim()}
                      className="px-3 py-1.5 text-[11px] font-bold text-sky-200 bg-sky-500/15 hover:bg-sky-500/25 disabled:opacity-50 border border-sky-400/30 rounded-lg transition-colors"
                    >
                      {mizitoProbing ? 'در حال تشخیص…' : 'تشخیص خودکار سرور'}
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1.5">
                    اگر سرور انتخابی جواب ندهد، بقیهٔ درخواست‌ها خودکار روی سرور دیگر امتحان می‌شوند.
                  </p>
                  {probeReport && (
                    <div className="mt-2 rounded-xl border border-white/10 bg-black/25 p-2.5 space-y-1">
                      {probeReport.results.map((r, i) => {
                        const isControl = r.label.startsWith('GET ');
                        const ok = r.json && r.status === 200;
                        return (
                        <div key={i} className="flex items-center gap-2 text-[10px]">
                          <span aria-hidden>{ok ? '✅' : r.status === 0 ? '⛔' : isControl ? 'ℹ️' : '❌'}</span>
                          <span className={`${isControl ? 'text-slate-500' : 'text-slate-300'} flex-1 min-w-0 truncate`} title={isControl ? `${r.label} — ردیف کنترل: بدون توکن فرستاده می‌شود؛ نتیجه‌اش هیچ چیزی دربارهٔ اتصال توکن نمی‌گوید و نادیده گرفته می‌شود.` : r.label}>
                            {r.label}
                          </span>
                          <span className="font-mono text-slate-500 shrink-0" dir="ltr">
                            {r.status === 0 ? 'خطای شبکه' : `HTTP ${r.status}${r.json ? ' ·JSON' : ''}`}
                          </span>
                        </div>
                        );
                      })}
                      {probeReport.workingUrl ? (
                        <p className="text-[10px] font-bold text-emerald-300 pt-1">
                          سرور سازگار پیدا شد و ذخیره شد ✅
                        </p>
                      ) : (
                        <p className="text-[10px] font-bold text-amber-300 pt-1">
                          هیچ ترکیبی سازگار نبود؛ توکن را دوباره با دستور «copy(localStorage.token)» از تب لاگین‌شده بگیرید.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-4 border-t border-white/10">
                <label className="block text-xs font-extrabold text-white mb-1.5">
                  قالب کپشن تقویم محتوایی (تلگرام)
                </label>
                <textarea
                  rows={3}
                  value={calendarCaptionInput}
                  onChange={(e) => setCalendarCaptionInput(e.target.value)}
                  placeholder="تقویم محتوایی {name} (ماه {month})..."
                  className="w-full px-3 py-2 text-sm border rounded-xl resize-y"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  متغیرهای مجاز: <span dir="ltr">{'{name}'}</span> (نام پروژه)، <span dir="ltr">{'{month}'}</span> (ماه)، <span dir="ltr">{'{package}'}</span> (پکیج)، <span dir="ltr">{'{mention}'}</span> (منشن)
                </p>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  onClick={() => setSettingsOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 rounded-xl"
                >
                  انصراف
                </button>
                <button
                  onClick={() => {
                    saveBotToken(botTokenInput.trim());
                    saveMizitoToken(mizitoTokenInput.trim());
                    saveCalendarCaption(calendarCaptionInput);
                    saveDefaultAssignees(defaultAssigneesInput);
                    setProjects((prev) =>
                      prev.map((p) => ({
                        ...p,
                        tasks: p.tasks.map((t) => ({
                          ...t,
                          assignee:
                            resolveAssignee(t.title, t.category, defaultAssigneesInput) || t.assignee,
                        })),
                      }))
                    );
                    setSettingsOpen(false);
                    showToast('تنظیمات ذخیره و روی همه پروژه‌ها اعمال شد.');
                  }}
                  className="px-5 py-2 text-xs font-extrabold text-slate-950 bg-white hover:bg-indigo-100 rounded-xl shadow-lg"
                >
                  ذخیره و اعمال
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <MizitoMonthModal
        project={mizitoModalProject}
        onClose={() => setMizitoModalProject(null)}
        onImport={(p) => {
          setMizitoModalProject(null);
          setMizitoWizardProject(p);
        }}
      />

      {mizitoWizardProject && (
        <MizitoImportWizard
          open={true}
          onClose={() => setMizitoWizardProject(null)}
          groups={[
            {
              name: `${mizitoWizardProject.name} — ماه ${toFaNum(mizitoWizardProject.monthNumber || 1)}`,
              key: projectImportKey(mizitoWizardProject),
              rows: buildMizitoRows(mizitoWizardProject),
            },
          ]}
          identity={null}
          mizitoUsers={[]}
          mizitoLabels={[]}
          onConnected={() => {}}
        />
      )}

      {telegramProject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-fade-in"
          onClick={() => setTelegramProject(null)}
        >
          <div
            className="w-full max-w-md bg-slate-900/95 backdrop-blur-2xl border border-white/15 rounded-3xl shadow-2xl overflow-hidden animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
              <h3 className="text-base font-extrabold text-white">
                تنظیمات تلگرام «{telegramProject.name}»
              </h3>
              <button
                onClick={() => setTelegramProject(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              {/* Auto-extract from message link */}
              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-700 space-y-2">
                <label className="block text-xs font-bold text-slate-200">
                  استخراج خودکار از لینک پیام تلگرام
                </label>
                <input
                  value={tgLink}
                  onChange={(e) => parseTelegramLink(e.target.value)}
                  placeholder="https://t.me/c/1234567890/42/105"
                  className="w-full px-3 py-2 text-xs font-mono border rounded-xl"
                  dir="ltr"
                />
                <p className="text-[11px] text-slate-400">
                  در تلگرام روی پیام داخل تاپیک راست‌کلیک کرده و Copy Message Link را بزنید و اینجا پیست کنید.
                </p>
              </div>

              {/* Fetch groups from Bot */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleFetchTelegramChats}
                  disabled={tgLoadingChats}
                  className="w-full py-2 px-3 rounded-xl text-xs font-bold text-sky-300 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 transition-colors disabled:opacity-50"
                >
                  {tgLoadingChats ? 'در حال دریافت از تلگرام...' : 'دریافت لیست گروه‌ها و تاپیک‌ها از ربات'}
                </button>
                {tgDiscovered.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-auto">
                    {tgDiscovered.map((item) => (
                      <button
                        key={`${item.chatId}:${item.topicId || ''}`}
                        type="button"
                        onClick={() => {
                          setTgGroup(item.chatId);
                          if (item.topicId) setTgTopic(item.topicId);
                          showToast(`انتخاب شد: ${item.title}`);
                        }}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-900 hover:bg-blue-600/30 border border-slate-700 hover:border-blue-500/50 text-slate-200 transition-colors"
                      >
                        {item.title}
                        {item.topicId ? ` · تاپیک ${item.topicId}` : ''}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  آیدی گروه (Chat ID)
                </label>
                <input
                  value={tgGroup}
                  onChange={(e) => setTgGroup(e.target.value)}
                  placeholder="-1001234567890"
                  className="w-full px-3 py-2 text-sm font-mono border rounded-xl"
                  dir="ltr"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  آیدی تاپیک (اختیاری)
                </label>
                <input
                  value={tgTopic}
                  onChange={(e) => setTgTopic(e.target.value)}
                  placeholder="42"
                  className="w-full px-3 py-2 text-sm font-mono border rounded-xl"
                  dir="ltr"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-300">
                    تگ / منشن در کپشن (اختیاری)
                  </label>
                  <button
                    type="button"
                    onClick={() => handleFetchTelegramMembers()}
                    disabled={tgLoadingMembers || !tgGroup.trim()}
                    className="text-[11px] font-bold text-sky-400 hover:text-sky-300 disabled:opacity-40"
                  >
                    {tgLoadingMembers ? 'در حال دریافت...' : 'دریافت اعضا/ادمین‌های گروه'}
                  </button>
                </div>
                {tgMembers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-2 max-h-24 overflow-auto">
                    {tgMembers.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          if (!m.username) {
                            showToast(`«${m.name}» یوزرنیم تلگرام ندارد.`, 'info');
                            return;
                          }
                          setTgMention((prev) => {
                            const cur = prev.trim();
                            if (cur.includes(m.username!)) return prev;
                            return cur ? `${cur} ${m.username}` : m.username!;
                          });
                        }}
                        className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-900 hover:bg-blue-600/30 border border-slate-700 hover:border-blue-500/50 text-slate-200 transition-colors"
                      >
                        {m.name} {m.username ? `(${m.username})` : '(بدون @)'}
                      </button>
                    ))}
                  </div>
                )}
                <input
                  value={tgMention}
                  onChange={(e) => setTgMention(e.target.value)}
                  placeholder="@client_id"
                  className="w-full px-3 py-2 text-sm font-mono border rounded-xl"
                  dir="ltr"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  onClick={() => setTelegramProject(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 rounded-xl"
                >
                  انصراف
                </button>
                <button
                  onClick={() => {
                    setProjects((prev) =>
                      prev.map((p) =>
                        p.id !== telegramProject.id
                          ? p
                          : {
                              ...p,
                              telegramGroupId: tgGroup.trim(),
                              telegramTopicId: tgTopic.trim(),
                              telegramMention: tgMention.trim(),
                            }
                      )
                    );
                    setTelegramProject(null);
                    showToast('تنظیمات تلگرام پروژه ذخیره شد.');
                  }}
                  className="px-5 py-2 text-xs font-extrabold text-slate-950 bg-white hover:bg-indigo-100 rounded-xl shadow-lg"
                >
                  ذخیره
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {calendarProject && (
        <ContentCalendarModal
          project={calendarProject}
          onClose={() => setCalendarProject(null)}
        />
      )}

      {pendingHolidayCheck && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setPendingHolidayCheck(null)}
        >
          <div
            className="w-full max-w-md bg-slate-800 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                <h3 className="text-sm font-extrabold text-white">تداخل با تعطیلات رسمی</h3>
              </div>
              <button
                onClick={() => setPendingHolidayCheck(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-300 leading-relaxed">
                جلسات زیر با تعطیلات رسمی تقویم تداخل دارند. آیا می‌خواهید برای جلوگیری از تداخل به‌صورت خودکار جابه‌جا شوند؟
              </p>

              <div className="space-y-2 max-h-52 overflow-auto">
                {pendingHolidayCheck.conflicts.map((c, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-amber-500/30"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{c.task.title}</div>
                      <div className="text-[11px] text-amber-300 mt-0.5 truncate">
                        {c.holidayName}
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-slate-300 shrink-0 tabular-nums" dir="ltr">
                      {c.jalaliMonthDay}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  onClick={() => {
                    const pending = pendingHolidayCheck;
                    setPendingHolidayCheck(null);
                    proceedWithAutoShift(
                      pending.project,
                      projects,
                      pending.toastLabel,
                      pending.isNextMonth
                    );
                  }}
                  className="px-4 py-2 text-xs font-semibold text-slate-200 bg-slate-700 hover:bg-slate-600 rounded-xl transition-colors"
                >
                  ادامه بدون تغییر
                </button>
                <button
                  onClick={() => {
                    const pending = pendingHolidayCheck;
                    setPendingHolidayCheck(null);
                    proceedWithAutoShift(
                      pending.project,
                      projects,
                      pending.toastLabel,
                      pending.isNextMonth,
                      (iso) => Boolean(getHolidayName(iso))
                    );
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 rounded-xl transition-colors shadow-sm"
                >
                  جابه‌جایی خودکار
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {shiftReport && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setShiftReport(null)}
        >
          <div
            className="w-full max-w-md bg-slate-800 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-400" />
                <h3 className="text-sm font-extrabold text-white">گزارش جابه‌جایی</h3>
              </div>
              <button
                onClick={() => setShiftReport(null)}
                aria-label="بستن"
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-300 leading-relaxed">
                درخواست شما:{' '}
                <span className="font-bold text-white" dir="ltr">
                  {shiftReport.requestedDelta >= 0 ? '+' : ''}
                  {shiftReport.requestedDelta} روز
                </span>{' '}
                —{' '}
                <span className="font-bold text-white">{toFaNum(shiftReport.movedCount)} وظیفه</span>{' '}
                جابه‌جا شد. دلیلِ جابه‌جاییِ هر گروه کنارش نوشته شده است:
              </p>

              <div className="space-y-2 max-h-72 overflow-auto">
                {shiftReport.entries.map((e, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-slate-900 border border-white/10"
                  >
                    <span
                      className={`shrink-0 mt-0.5 text-[9px] font-bold px-2 py-1 rounded-full border whitespace-nowrap ${
                        e.rule === 'base'
                          ? 'text-indigo-300 bg-indigo-500/10 border-indigo-500/30'
                          : e.rule === 'friday-guard'
                            ? 'text-amber-300 bg-amber-500/10 border-amber-500/30'
                            : e.rule === 'raf-feasibility'
                              ? 'text-violet-300 bg-violet-500/10 border-violet-500/30'
                              : e.rule === 'publish-cascade' || e.rule === 'trial-cascade'
                                ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30'
                                : 'text-sky-300 bg-sky-500/10 border-sky-500/30'
                      }`}
                    >
                      {SHIFT_RULE_LABELS[e.rule]}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-bold text-white">{e.title}</span>
                      <span className="block text-[9px] text-slate-400 mt-0.5 leading-relaxed">
                        {e.summary}
                      </span>
                      <span dir="ltr" className="block text-[10px] font-mono text-slate-500 mt-1">
                        {formatJalaliSlash(e.fromIso)} ← {formatJalaliSlash(e.toIso)}
                      </span>
                    </span>
                    <span
                      dir="ltr"
                      className={`shrink-0 font-mono text-xs font-bold ${
                        e.delta > 0 ? 'text-emerald-300' : e.delta < 0 ? 'text-rose-300' : 'text-slate-400'
                      }`}
                    >
                      {e.delta > 0 ? `+${e.delta}` : e.delta}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="px-5 py-4 border-t border-slate-700 flex items-center justify-end">
              <button
                onClick={() => setShiftReport(null)}
                className="px-6 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 rounded-xl transition-colors shadow-sm"
              >
                فهمیدم
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingAutoShift && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setPendingAutoShift(null)}
        >
          <div
            className="w-full max-w-md bg-slate-800 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                <h3 className="text-sm font-extrabold text-white">وظیفه‌ها جابه‌جا می‌شوند</h3>
              </div>
              <button
                onClick={() => setPendingAutoShift(null)}
                aria-label="بستن"
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-300 leading-relaxed">
                وظیفه‌های زیر روی روز جمعه افتاده‌اند یا سقف جلسات را رد کرده‌اند و به‌طور خودکار
                جابه‌جا می‌شوند. اگر وظیفه‌ای نباید جابه‌جا شود، تیک «استثنا» را بزنید تا در جای خودش بماند:
              </p>

              <div className="space-y-2 max-h-64 overflow-auto">
                {pendingAutoShift.plan.map((p) => {
                  const exempt = pendingAutoShift.exemptions.includes(p.taskId);
                  return (
                    <button
                      key={p.taskId}
                      type="button"
                      onClick={() => toggleAutoShiftExemption(p.taskId)}
                      aria-pressed={exempt}
                      className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-right transition-colors ${
                        exempt
                          ? 'bg-emerald-500/10 border-emerald-500/40'
                          : 'bg-slate-900 border-amber-500/30 hover:border-amber-500/50'
                      }`}
                    >
                      <span
                        aria-hidden
                        className={`shrink-0 w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                          exempt ? 'bg-emerald-500 border-emerald-500' : 'border-slate-600'
                        }`}
                      >
                        {exempt && <Check className="w-3.5 h-3.5 text-white" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-bold text-white truncate">
                          {p.title}
                        </span>
                        <span
                          className="block text-[10px] text-slate-400 tabular-nums mt-0.5"
                          dir="ltr"
                        >
                          {getPersianWeekday(p.fromIso)} {formatJalaliMonthDay(p.fromIso)} ←{' '}
                          {getPersianWeekday(p.toIso)} {formatJalaliMonthDay(p.toIso)}
                        </span>
                      </span>
                      <span
                        className={`shrink-0 text-[9px] font-bold px-2 py-1 rounded-full border ${
                          p.reason === 'friday'
                            ? 'text-amber-300 bg-amber-500/10 border-amber-500/30'
                            : p.reason === 'holiday'
                              ? 'text-rose-300 bg-rose-500/10 border-rose-500/30'
                              : 'text-sky-300 bg-sky-500/10 border-sky-500/30'
                        }`}
                      >
                        {p.reason === 'friday'
                          ? 'جمعه'
                          : p.reason === 'holiday'
                            ? 'تعطیل رسمی'
                            : 'تداخل جلسه'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {pendingAutoShift.exemptions.length > 0 && (
                <p className="text-[10px] text-emerald-300">
                  {toFaNum(pendingAutoShift.exemptions.length)} وظیفه استثنا شد و جابه‌جا نمی‌شود.
                </p>
              )}
            </div>

            <div className="px-5 py-4 border-t border-slate-700 flex items-center justify-between gap-2">
              <button
                onClick={() => confirmAutoShift(true)}
                className="px-4 py-2 text-xs font-semibold text-slate-200 bg-slate-700 hover:bg-slate-600 rounded-xl transition-colors"
              >
                همه در جایشان بمانند
              </button>
              <button
                onClick={() => confirmAutoShift(false)}
                className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 rounded-xl transition-colors shadow-sm"
              >
                جابه‌جایی ({toFaNum(pendingAutoShift.plan.length - pendingAutoShift.exemptions.length)} وظیفه)
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteConfirmProject && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in"
          onClick={() => setDeleteConfirmProject(null)}
        >
          <div
            className="w-full max-w-sm bg-slate-800 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                <h3 className="text-sm font-extrabold text-white">تأیید حذف</h3>
              </div>
              <button
                onClick={() => setDeleteConfirmProject(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-300 leading-relaxed">
                آیا از حذف <strong className="text-white">ماه {toFaNum(deleteConfirmProject.monthNumber || 1)}</strong> پروژه{' '}
                <strong className="text-white">«{deleteConfirmProject.name}»</strong> مطمئن هستید؟ این عملیات قابل بازگشت نیست.
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  onClick={() => setDeleteConfirmProject(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-200 bg-slate-700 hover:bg-slate-600 rounded-xl"
                >
                  انصراف
                </button>
                <button
                  onClick={() => {
                    handleDeleteProject(deleteConfirmProject.id);
                    showToast(`ماه ${toFaNum(deleteConfirmProject.monthNumber || 1)} پروژه «${deleteConfirmProject.name}» حذف شد.`);
                    setDeleteConfirmProject(null);
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl shadow-sm"
                >
                  بله، حذف شود
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />

      <CommandPalette
        open={cmdOpen}
        projects={projects}
        theme="dark"
        onClose={() => setCmdOpen(false)}
        onNewProject={() => setNewProjectOpen(true)}
        onOpenWorkspace={() => setScreen('workspace')}
        onOpenSettings={openSettings}
        onToggleTheme={() => {}}
        onOpenProjectCalendar={(p) => setCalendarProject(p)}
        onMizitoImportLatest={() => openLatestMizito('import')}
        onMizitoDownloadLatest={() => openLatestMizito('download')}
        onMizitoSettingsLatest={() => openLatestMizito('settings')}
      />
      {updateLog && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fade-in"
          onClick={() => setUpdateLog(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[80vh] overflow-hidden bg-slate-900 border border-white/15 rounded-3xl shadow-2xl flex flex-col animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <h3 className="text-sm font-extrabold text-white">{updateLog.title}</h3>
              <button
                onClick={() => setUpdateLog(null)}
                aria-label="بستن" className="p-2 sm:p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre
              dir="ltr"
              className="flex-1 overflow-auto px-5 py-4 text-[11px] leading-relaxed font-mono text-slate-300 whitespace-pre-wrap break-words"
            >
              {updateLog.lines.join('\n')}
            </pre>
            <div className="px-5 py-3 border-t border-white/10 flex items-center justify-between gap-2">
              <p className="text-[11px] text-slate-400" dir="rtl">
                راه‌حل دستی: در پوشه برنامه دستور <span className="font-mono">git pull --ff-only origin main</span>{' '}
                و سپس <span className="font-mono">npm install</span> را اجرا کنید.
              </p>
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(updateLog.lines.join('\n'));
                  showToast('متن خطا کپی شد.');
                }}
                className="shrink-0 px-3.5 py-2 text-[11px] font-bold text-white bg-white/10 hover:bg-white/20 rounded-xl"
              >
                کپی جزئیات
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
