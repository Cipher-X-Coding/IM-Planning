import React, { useRef, useState } from 'react';
import { toBlob, toPng } from 'html-to-image';
import { Download, Loader2, Send, X } from 'lucide-react';
import { Project } from '../types';
import {
  addDays,
  formatJalaliMonthDay,
  formatJalaliSlash,
  getPersianWeekday,
  toFaNum,
} from '../utils/date';
import { loadBotToken, loadCalendarCaption } from '../utils/storage';
import { isSlideContent } from '../utils/packageGenerator';

interface ContentCalendarModalProps {
  project: Project;
  onClose: () => void;
}

const ORDINALS = ['اول', 'دوم', 'سوم', 'چهارم', 'پنجم', 'ششم', 'هفتم', 'هشتم'];

export const ContentCalendarModal: React.FC<ContentCalendarModalProps> = ({
  project,
  onClose,
}) => {
  const posterRef = useRef<HTMLDivElement>(null);
  const [shootHour, setShootHour] = useState('10');
  const [downloading, setDownloading] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const shootDates = project.tasks
    .filter(
      (t) =>
        t.category === 'shoot' &&
        t.title.includes('جلسه ضبط') &&
        !t.title.includes('یادآوری') &&
        !t.title.includes('فیدبک') &&
        !t.title.includes('هماهنگی') &&
        !t.title.includes('آماده')
    )
    .sort((a, b) => a.dayOffset - b.dayOffset)
    .map((t) => {
      const iso = addDays(project.startDate, t.dayOffset);
      return {
        date: formatJalaliSlash(iso),
        weekday: getPersianWeekday(iso),
      };
    });

  const publishItems = project.tasks
    .filter((t) => t.category === 'publish')
    .sort((a, b) => a.dayOffset - b.dayOffset)
    .map((t, idx) => {
      const iso = addDays(project.startDate, t.dayOffset);
      const num = idx + 1;
      const isSlide =
        t.title.includes('اسلایدی') ||
        (!t.title.includes('ریل') && isSlideContent(num, project.reelsPerSlide ?? 3));
      return {
        num,
        label: isSlide ? 'محتوای اسلایدی' : 'محتوای ریل',
        date: formatJalaliMonthDay(iso),
      };
    });

  const analysisDates = project.tasks
    .filter(
      (t) =>
        t.category === 'report' &&
        t.title.includes('تحلیل') &&
        !t.title.includes('یادآوری')
    )
    .sort((a, b) => a.dayOffset - b.dayOffset)
    .map((t) => {
      const iso = addDays(project.startDate, t.dayOffset);
      return {
        date: formatJalaliSlash(iso),
        weekday: getPersianWeekday(iso),
      };
    });

  const reportDates = project.tasks
    .filter((t) => t.category === 'report' && t.title.includes('گزارش'))
    .sort((a, b) => a.dayOffset - b.dayOffset)
    .map((t) => formatJalaliSlash(addDays(project.startDate, t.dayOffset)));

  const handleDownload = async () => {
    if (!posterRef.current) return;
    setDownloading(true);
    try {
      const dataUrl = await toPng(posterRef.current, {
        cacheBust: true,
        pixelRatio: 3,
      });
      const link = document.createElement('a');
      link.download = `تقویم-محتوایی-${project.name.replace(/\s+/g, '-')}-ماه-${project.monthNumber || 1}.png`;
      link.href = dataUrl;
      link.click();
    } catch {
      setNotice({ type: 'error', text: 'خطا در تولید تصویر. لطفاً دوباره تلاش کنید.' });
    } finally {
      setDownloading(false);
    }
  };

  const handleSendTelegram = async () => {
    const token = loadBotToken().trim();
    const chatId = (project.telegramGroupId || '').trim();
    if (!token) {
      setNotice({
        type: 'error',
        text: 'ابتدا توکن ربات تلگرام را از بخش تنظیمات سیستم وارد کنید.',
      });
      return;
    }
    if (!chatId) {
      setNotice({
        type: 'error',
        text: 'ابتدا آیدی گروه تلگرام را در تنظیمات این پروژه وارد کنید.',
      });
      return;
    }
    if (!posterRef.current) return;

    setSending(true);
    try {
      const blob = await toBlob(posterRef.current, {
        cacheBust: true,
        pixelRatio: 3,
      });
      if (!blob) throw new Error('تولید تصویر ناموفق بود');

      const mention = (project.telegramMention || '').trim();
      const template = loadCalendarCaption();
      const caption = template
        .replace(/\{name\}/g, project.name)
        .replace(/\{month\}/g, String(project.monthNumber || 1))
        .replace(/\{package\}/g, project.packageName || '')
        .replace(/\{mention\}/g, mention)
        .trim();

      const form = new FormData();
      form.append('chat_id', chatId);
      if (project.telegramTopicId && project.telegramTopicId.trim()) {
        form.append('message_thread_id', project.telegramTopicId.trim());
      }
      form.append('caption', caption);
      form.append(
        'photo',
        blob,
        `calendar-${project.monthNumber || 1}.png`
      );

      const res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
        method: 'POST',
        body: form,
      });
      const json = await res.json();
      if (!json.ok) {
        throw new Error(json.description || 'خطای تلگرام');
      }
      setNotice({ type: 'success', text: 'تقویم محتوایی با موفقیت در گروه تلگرام ارسال شد!' });
    } catch (err) {
      setNotice({
        type: 'error',
        text: `ارسال به تلگرام ناموفق بود: ${err instanceof Error ? err.message : 'خطای نامشخص'}`,
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/50 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-slate-900/95 backdrop-blur-2xl rounded-3xl shadow-2xl border border-white/15 w-full max-w-[920px] max-h-[95vh] flex flex-col overflow-hidden animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Toolbar */}
        <div className="px-5 py-3.5 border-b border-white/10 bg-slate-950/60 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-extrabold text-white">
              تقویم محتوایی {project.name} (ماه {project.monthNumber || 1})
            </h3>
            <div className="flex items-center gap-1.5 text-xs text-slate-300">
              <span>ساعت ضبط:</span>
              <input
                type="text"
                value={shootHour}
                onChange={(e) => setShootHour(e.target.value)}
                className="w-12 px-2 py-1 text-center font-bold border rounded-lg"
                dir="ltr"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleSendTelegram}
              disabled={sending}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-sm transition-colors"
            >
              {sending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>ارسال به تلگرام</span>
            </button>
            <button
              onClick={handleDownload}
              disabled={downloading}
              className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-sm transition-colors"
            >
              {downloading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>دانلود تصویر PNG</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Inline Notice Banner (replaces browser alert) */}
        {notice && (
          <div
            className={`mx-5 mt-3 px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 animate-fade-in ${
              notice.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
            }`}
          >
            <span>{notice.text}</span>
            <button
              onClick={() => setNotice(null)}
              className="p-0.5 rounded hover:bg-white/10 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Scrollable Poster Preview */}
        <div className="flex-1 overflow-auto p-4 sm:p-6 bg-slate-950/80 flex justify-center items-start">
          <div
            ref={posterRef}
            dir="rtl"
            className="relative w-[794px] shrink-0 overflow-hidden select-none text-slate-900 flex flex-col min-h-fit"
            style={{
              width: '794px',
              backgroundImage: 'url(./calendar-bg.jpg)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              backgroundRepeat: 'no-repeat',
              padding: '42px 44px 42px 0px',
              fontFamily: 'Ravi, Vazirmatn, system-ui, sans-serif',
            }}
          >

            {/* Top subtle watermark */}
            <div
              className="pointer-events-none absolute top-1.5 left-3 right-3 flex justify-between items-center text-[11px] font-extrabold tracking-[0.06em] text-slate-500/35 uppercase overflow-hidden whitespace-nowrap"
              dir="ltr"
            >
              {Array.from({ length: 7 }).map((_, i) => (
                <span key={`top-wm-${i}`} className="px-1.5">
                  INSTAMASTER
                </span>
              ))}
            </div>

            {/* Right edge vertical watermark (bulletproof for html-to-image) */}
            <div
              className="pointer-events-none absolute top-8 right-0 bottom-2 w-7 flex items-center justify-center overflow-hidden"
              dir="ltr"
            >
              <div
                className="flex items-center justify-between gap-6 whitespace-nowrap text-[11px] font-extrabold tracking-[0.06em] text-slate-500/35 uppercase"
                style={{ transform: 'rotate(90deg)', transformOrigin: 'center center' }}
              >
                {Array.from({ length: 8 }).map((_, i) => (
                  <span key={`right-wm-${i}`}>INSTAMASTER</span>
                ))}
              </div>
            </div>

            {/* Header Row */}
            <div className="relative z-10 flex items-start justify-between mb-6 pl-8">
              <div>
                <h1 className="text-[44px] font-black leading-tight text-slate-950">
                  تقویم محتوایی
                </h1>
                <p className="text-[22px] font-semibold text-slate-700 mt-0.5">
                  {project.name}
                </p>
              </div>

              {/* Instamaster Logo */}
              <div className="flex items-center gap-3 pt-2" dir="ltr">
                <img
                  src="./im-logo.png"
                  alt="InstaMaster"
                  className="h-11 w-auto object-contain"
                />
                <span className="w-px h-9 bg-slate-400/45 shrink-0" />
                <div className="text-right leading-none" dir="rtl">
                  <div className="text-[11px] font-semibold text-slate-500 mb-1.5">
                    مجموعه دیجیتال مارکتینگ
                  </div>
                  <div className="text-[22px] font-black text-slate-900 tracking-tight">
                    اینستامستر
                  </div>
                </div>
              </div>
            </div>

            {/* Main Grid */}
            <div className="relative z-10 grid grid-cols-12 gap-5 items-start">
              {/* Right Column (7 cols): Shoot Dates + Publish Dates */}
              <div className="col-span-7 flex flex-col gap-5">
                {/* تاریخ های ضبط */}
                <div
                  className="rounded-[26px] p-5 border border-white/80"
                  style={{
                    background:
                      'linear-gradient(135deg, rgba(255,255,255,0.88) 0%, rgba(255,245,242,0.75) 100%)',
                    boxShadow: '0 10px 30px -12px rgba(15, 23, 42, 0.12)',
                  }}
                >
                  <h2 className="text-[30px] font-black text-slate-950 text-center mb-4">
                    تاریخ های ضبط
                  </h2>
                  <div className="space-y-3">
                    {shootDates.map((s, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 text-[18px] font-semibold text-slate-800 px-1"
                      >
                        <span className="truncate">
                          جلسه {ORDINALS[idx] || idx + 1} ضبط - {s.weekday}
                        </span>
                        <span
                          className="font-semibold text-slate-950 shrink-0 tabular-nums"
                          style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}
                          dir="ltr"
                        >
                          {s.date}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* تاریخ های انتشار */}
                <div
                  className="rounded-[28px] p-5 border border-white/90"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(255,255,255,0.92) 0%, rgba(226,238,247,0.78) 100%)',
                    boxShadow: '0 12px 32px -12px rgba(15, 23, 42, 0.12)',
                  }}
                >
                  <h2 className="text-[30px] font-black text-slate-950 text-center mb-4">
                    تاریخ های انتشار
                  </h2>
                  <div className="grid grid-cols-2 gap-x-2.5 gap-y-2">
                    {publishItems.map((item, idx) => {
                      const isSlide = item.label.includes('اسلایدی');
                      const showShootDivider =
                        shootDates.length >= 2 &&
                        idx === Math.ceil(publishItems.length / 2);
                      return (
                        <React.Fragment key={item.num}>
                          {showShootDivider && (
                            <div className="col-span-2 flex items-center gap-2 py-0.5 my-0.5">
                              <span className="flex-1 h-px bg-slate-300/80" />
                              <span className="text-[11px] font-bold text-slate-500 px-2 whitespace-nowrap">
                                محتواهای ضبط دوم
                              </span>
                              <span className="flex-1 h-px bg-slate-300/80" />
                            </div>
                          )}
                          <div
                            className={`rounded-full px-3 py-1.5 flex items-center gap-2 border min-w-0 overflow-hidden ${
                              isSlide
                                ? 'bg-sky-50/95 border-sky-200/90'
                                : 'bg-white/95 border-white'
                            }`}
                            style={{
                              boxShadow: '0 4px 14px -4px rgba(15, 23, 42, 0.08)',
                            }}
                          >
                            <span
                              className={`text-[30px] font-medium w-9 flex items-center justify-center leading-none shrink-0 tabular-nums border-l border-slate-200/80 pl-1.5 -translate-y-[2px] ${
                                isSlide ? 'text-sky-700' : 'text-slate-950'
                              }`}
                              style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}
                            >
                              {item.num}
                            </span>
                            <div className="leading-none min-w-0 flex-1 text-left">
                              <div
                                className={`text-[14px] font-bold truncate ${
                                  isSlide ? 'text-sky-900' : 'text-slate-900'
                                }`}
                              >
                                {item.label}
                              </div>
                              <div
                                className="text-[13px] font-medium text-slate-600 mt-1 whitespace-nowrap tabular-nums"
                                style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}
                                dir="ltr"
                              >
                                {item.date}
                              </div>
                            </div>
                          </div>
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Left Column (5 cols): Shoot Hour + Analysis + Reports */}
              <div className="col-span-5 flex flex-col gap-5">
                {/* ساعت شروع جلسات ضبط */}
                <div className="flex flex-col items-center">
                  <h3 className="text-[22px] font-black text-slate-950 mb-2.5">
                    ساعت شروع جلسات ضبط
                  </h3>
                  <div
                    className="w-full rounded-r-[28px] rounded-l-none py-6 border border-l-0 border-white/90 flex items-center justify-center"
                    style={{
                      background: 'rgba(255,255,255,0.9)',
                      boxShadow: '0 10px 30px -12px rgba(15, 23, 42, 0.12)',
                    }}
                  >
                    <span
                      className="text-[92px] font-bold text-slate-950 leading-none tracking-tight tabular-nums"
                      style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}
                    >
                      {shootHour || '10'}
                    </span>
                  </div>
                </div>

                {/* تاریخ های جلسات تحلیل */}
                <div className="flex flex-col items-center pt-1">
                  <h3 className="text-[22px] font-black text-slate-950 mb-2.5">
                    تاریخ های جلسات تحلیل
                  </h3>
                  <div className="w-full space-y-3">
                    {analysisDates.map((a, idx) => (
                      <div
                        key={idx}
                        className="w-full rounded-r-[22px] rounded-l-none px-5 py-3.5 border border-l-0 border-white/90 flex items-center justify-between"
                        style={{
                          background: 'rgba(255,255,255,0.88)',
                          boxShadow: '0 8px 24px -12px rgba(15, 23, 42, 0.1)',
                        }}
                      >
                        <span className="text-[19px] font-bold text-slate-900">
                          جلسه {ORDINALS[idx] || idx + 1}
                        </span>
                        <div className="text-left leading-snug">
                          <div className="text-[17px] font-semibold text-slate-800">
                            {a.weekday}
                          </div>
                          <div
                            className="text-[17px] font-semibold text-slate-950 tabular-nums"
                            style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}
                            dir="ltr"
                          >
                            {a.date}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* تاریخ های گزارش دهی */}
                <div className="flex flex-col items-center pt-1">
                  <h3 className="text-[22px] font-black text-slate-950 mb-2.5">
                    تاریخ های گزارش دهی
                  </h3>
                  <div className="w-full space-y-2.5">
                    {reportDates.map((d, idx) => (
                      <div
                        key={idx}
                        className="w-full rounded-r-full rounded-l-none px-5 py-2.5 border border-l-0 border-white/90 flex items-center justify-between"
                        style={{
                          background: 'rgba(255,255,255,0.88)',
                          boxShadow: '0 6px 20px -12px rgba(15, 23, 42, 0.1)',
                        }}
                      >
                        <span className="text-[18px] font-bold text-slate-900">
                          گزارش {ORDINALS[idx] || idx + 1}
                        </span>
                        <span
                          className="text-[17px] font-semibold text-slate-950 tabular-nums"
                          style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}
                          dir="ltr"
                        >
                          {d}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Subtle Footer Metadata */}
            <div className="relative z-10 mt-5 pl-8 flex items-center justify-between text-[12px] font-semibold text-slate-600/80 border-t border-slate-400/20 pt-3">
              <span>{project.packageName ? `پکیج ${project.packageName}` : 'تقویم اجرایی'}</span>
              <span className="tabular-nums">
                {project.monthNumber ? `ماه ${project.monthNumber} همکاری` : ''}
                {project.monthNumber && publishItems.length > 0 ? ' • ' : ''}
                {publishItems.length > 0 ? `${publishItems.length} محتوا` : ''}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
