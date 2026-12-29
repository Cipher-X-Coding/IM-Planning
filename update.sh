#!/usr/bin/env bash
set -e
echo "========================================"
echo "  به‌روزرسانی مسترپلن (MasterPlan)"
echo "========================================"
echo ""

# اگر تغییر ذخیره‌نشده‌ای وجود دارد، موقتاً کنار گذاشته و بعد برگردانده می‌شود
DIRTY=$(git status --porcelain)
if [ -n "$DIRTY" ]; then
  echo "تغییرات ذخیره‌نشده پیدا شد، موقتاً ذخیره (stash) می‌شود..."
  git stash push --include-untracked -m "masterplan-update" >/dev/null
  trap 'git stash pop >/dev/null 2>&1 || true' EXIT
fi

git fetch origin main --prune
# --no-ff و pull.rebase=false از خطای رایج «Need to specify how to reconcile divergent branches» جلوگیری می‌کند
git -c pull.rebase=false merge --no-edit --no-ff origin/main

echo ""
echo "در حال بررسی و به‌روزرسانی پکیج‌ها..."
npm install

if [ -n "$DIRTY" ]; then
  git stash pop || echo "[هشدار] تغییرات محلی در stash باقی ماند؛ با «git stash pop» بازگردانید."
  trap - EXIT
fi

echo ""
echo "[موفق] برنامه با موفقیت به‌روزرسانی شد! در حال اجرای مسترپلن..."
echo ""
npm run dev
