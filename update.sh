#!/usr/bin/env bash
set -e
echo "========================================"
echo "  به‌روزرسانی مسترپلن (MasterPlan)"
echo "========================================"
echo ""
git pull origin main
echo ""
echo "در حال بررسی و به‌روزرسانی پکیج‌ها..."
npm install
echo ""
echo "[موفق] برنامه با موفقیت به‌روزرسانی شد! در حال اجرای مسترپلن..."
echo ""
npm run dev
