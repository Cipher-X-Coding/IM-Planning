/**
 * جستجوی پیشرفته و هوشمند با پشتیبانی از:
 * - نرمال‌سازی حروف فارسی/عربی (ی/ي، ک/ك، آ/ا، ه/ة، حذف نیم‌فاصله و اعراب)
 * - تبدیل اعداد فارسی و عربی به انگلیسی
 * - تطبیق چندکلمه‌ای (ترتیب کلمات مهم نیست)
 * - تطبیق فازی (تحمل غلط املایی و جاافتادگی حروف)
 */

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function normalizeSearchText(input: string): string {
  if (!input) return '';
  let s = input
    .toLowerCase()
    .replace(/[\u200c\u200d\u064b-\u065f\u0670]/g, ' ') // نیم‌فاصله و اعراب
    .replace(/[ي]/g, 'ی')
    .replace(/[ك]/g, 'ک')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[ة]/g, 'ه')
    .replace(/[ؤ]/g, 'و')
    .replace(/[ئ]/g, 'ی');

  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const pIdx = PERSIAN_DIGITS.indexOf(ch);
    if (pIdx !== -1) {
      out += String(pIdx);
      continue;
    }
    const aIdx = ARABIC_DIGITS.indexOf(ch);
    if (aIdx !== -1) {
      out += String(aIdx);
      continue;
    }
    out += ch;
  }

  return out.replace(/\s+/g, ' ').trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

function isSubsequence(needle: string, haystack: string): boolean {
  let i = 0;
  for (let j = 0; j < haystack.length && i < needle.length; j++) {
    if (needle[i] === haystack[j]) i++;
  }
  return i === needle.length;
}

/**
 * امتیاز تطبیق یک توکن با متن هدف (۰ = عدم تطبیق، هرچه بیشتر = تطبیق دقیق‌تر)
 */
function scoreToken(token: string, targetNorm: string, targetCompact: string, words: string[]): number {
  if (!token) return 0;

  // ۱. تطبیق دقیق در متن
  if (targetNorm.includes(token)) {
    const startsWord = words.some((w) => w.startsWith(token));
    return startsWord ? 100 : 80;
  }

  // ۲. تطبیق بدون فاصله (مثلاً "بانکویلا" با "بانک ویلا")
  if (targetCompact.includes(token)) {
    return 75;
  }

  // ۳. تطبیق زیررشته‌ای (مثلاً "ضبط" یا "بکول")
  if (token.length >= 2 && isSubsequence(token, targetCompact)) {
    return 45;
  }

  // ۴. تحمل غلط املایی روی کلمات هدف
  if (token.length >= 3) {
    const maxDist = token.length >= 6 ? 2 : 1;
    let bestDist = Infinity;
    for (const w of words) {
      if (Math.abs(w.length - token.length) > maxDist) continue;
      const d = levenshtein(token, w);
      if (d < bestDist) bestDist = d;
    }
    if (bestDist <= maxDist) {
      return bestDist === 1 ? 55 : 35;
    }
  }

  return 0;
}

/**
 * امتیاز کلی تطبیق کوئری با مجموعه فیلدهای متنی یک آیتم.
 * خروجی > 0 یعنی آیتم با تمام کلمات جستجو (حتی با غلط املایی یا ترتیب متفاوت) همخوانی دارد.
 */
export function fuzzyMatchScore(query: string, fields: Array<string | undefined | null>): number {
  const qNorm = normalizeSearchText(query);
  if (!qNorm) return 1;

  const tokens = qNorm.split(' ').filter(Boolean);
  if (tokens.length === 0) return 1;

  const combinedNorm = normalizeSearchText(fields.filter(Boolean).join(' '));
  if (!combinedNorm) return 0;

  const combinedCompact = combinedNorm.replace(/\s+/g, '');
  const words = combinedNorm.split(' ').filter(Boolean);

  let totalScore = 0;
  for (const token of tokens) {
    const s = scoreToken(token, combinedNorm, combinedCompact, words);
    if (s === 0) return 0;
    totalScore += s;
  }

  return totalScore;
}
