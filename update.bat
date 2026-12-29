@echo off
chcp 65001 >nul
echo ========================================
echo   به‌روزرسانی مسترپلن (MasterPlan)
echo ========================================
echo.
git pull origin main
if %errorlevel% neq 0 (
  echo.
  echo [خطا] دریافت به‌روزرسانی انجام نشد.
  pause
  exit /b 1
)
echo.
echo در حال بررسی و به‌روزرسانی پکیج‌ها...
call npm install
echo.
echo [موفق] برنامه با موفقیت به‌روزرسانی شد! در حال اجرای مسترپلن...
echo.
call npm run dev
pause
