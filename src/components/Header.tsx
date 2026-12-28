import React from 'react';
import {
  Download,
  FolderPlus,
  Home,
  Search,
  Settings,
  Upload,
} from 'lucide-react';

interface HeaderProps {
  onNewProject: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onOpenSettings: () => void;
  onGoHome: () => void;
  onOpenSearch?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onNewProject,
  onExportJson,
  onImportJson,
  onOpenSettings,
  onGoHome,
  onOpenSearch,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-slate-900/95 backdrop-blur-md border-b border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={onGoHome}
            title="بازگشت به صفحه اصلی"
            className="flex items-center gap-3 text-right group"
          >
            <div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center p-2 group-hover:border-blue-500 transition-colors">
              <img
                src="./im-logo.png"
                alt="InstaMaster"
                className="w-full h-full object-contain brightness-0 invert"
              />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-white tracking-tight leading-tight">
                مسترپلن
              </h1>
              <p className="text-[11px] font-medium text-slate-400">
                مدیریت پروژه‌ها
              </p>
            </div>
          </button>

          <button
            onClick={onGoHome}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl transition-colors"
          >
            <Home className="w-3.5 h-3.5 text-slate-400" />
            <span>صفحه اصلی</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {onOpenSearch && (
            <button
              onClick={onOpenSearch}
              title="جستجو (Ctrl+K)"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl transition-colors"
            >
              <Search className="w-4 h-4 text-slate-400" />
              <span>جستجو</span>
            </button>
          )}

          <button
            onClick={onOpenSettings}
            title="تنظیمات سیستم"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl transition-colors"
          >
            <Settings className="w-4 h-4 text-slate-400" />
            <span className="hidden md:inline">تنظیمات</span>
          </button>

          <button
            onClick={onExportJson}
            title="دانلود بکاپ JSON"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl transition-colors"
          >
            <Download className="w-4 h-4 text-slate-400" />
            <span className="hidden lg:inline">بکاپ</span>
          </button>

          <label
            title="بازیابی از فایل JSON"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4 text-slate-400" />
            <span className="hidden lg:inline">بازیابی</span>
            <input
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportJson(f);
                e.target.value = '';
              }}
            />
          </label>

          <button
            onClick={onNewProject}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 rounded-xl transition-colors shadow-sm"
          >
            <FolderPlus className="w-4 h-4" strokeWidth={2.5} />
            <span>پروژه جدید</span>
          </button>
        </div>
      </div>
    </header>
  );
};
