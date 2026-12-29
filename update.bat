@echo off
chcp 65001 >nul
echo ========================================
echo   به‌روزرسانی مسترپلن (MasterPlan)
echo ========================================
echo.

rem اگر تغییر ذخیره‌نشده‌ای باشد، موقتاً stash می‌شود و بعد برگردانده می‌شود
git status --porcelain | findstr /r "." >nul
if %errorlevel%==0 (
  echo تغییرات ذخیره‌نشده پیدا شد، موقتاً ذخیره (stash) می‌شود...
  git stash push --include-untracked -m "masterplan-update"
  set STASHED=1
) else (
  set STASHED=0
)

git fetch origin main --prune
if %errorlevel% neq 0 (
  echo.
  echo [خطا] اتصال به گیت‌هاب برقرار نشد. اگر خطای احراز هویت دیدید، یک بار در CMD دستور git pull را اجرا کنید تا نام کاربری/توکن وارد شود.
  if "%STASHED%"=="1" git stash pop
  pause
  exit /b 1
)

rem --no-ff و pull.rebase=false از خطای رایج «Need to specify how to reconcile divergent branches» جلوگیری می‌کند
git -c pull.rebase=false merge --no-edit --no-ff FETCH_HEAD
if %errorlevel% neq 0 (
  echo.
  echo [خطا] ادغام نسخه جدید انجام نشد. فایل‌های درگیر را بررسی کنید.
  if "%STASHED%"=="1" git stash pop
  pause
  exit /b 1
)

if "%STASHED%"=="1" git stash pop

echo.
echo در حال بررسی و به‌روزرسانی پکیج‌ها...
call npm install
if %errorlevel% neq 0 (
  echo.
  echo [خطا] نصب پکیج‌ها ناموفق بود.
  pause
  exit /b 1
)

echo.
echo [موفق] برنامه با موفقیت به‌روزرسانی شد! در حال اجرای مسترپلن...
echo.
call npm run dev
pause
