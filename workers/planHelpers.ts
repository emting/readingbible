import rawBooksMeta from '../src/data/bible_books_meta.json';
import rawReadingPlan from '../src/data/reading_plan_119.json';
import type {
  BibleBooksMetaDataset,
  ChapterDescriptor,
  ReadingPlanDataset,
  ReadingPlanDay,
  ReadingPlanWeek,
} from '../src/types/readingPlan';

// ============================================================================
// 讀經樂排程運算與智慧補讀演算法（純函式模組，零資料庫副作用）
// ============================================================================

export const TOTAL_BIBLE_CHAPTERS = 1189;
export const OLD_TESTAMENT_MAX_CHAPTER_ID = 929;
export const DEFAULT_CATCH_UP_CHAPTERS = 2;

const booksMeta = rawBooksMeta as BibleBooksMetaDataset;
const readingPlan = rawReadingPlan as ReadingPlanDataset;

const chapterMap = new Map<number, ChapterDescriptor>();
for (const book of booksMeta.books) {
  for (let offset = 0; offset < book.chapter_count; offset++) {
    const chapterId = book.start_chapter_id + offset;
    chapterMap.set(chapterId, {
      chapter_id: chapterId,
      book_id: book.book_id,
      book_name: book.book_name,
      book_code: book.book_code,
      testament: book.testament,
      chapter_number: offset + 1,
      unit: book.unit,
    });
  }
}

export type CampaignPhase =
  | 'pre_start'
  | 'reading_period'
  | 'companion_period'
  | 'post_campaign';

export interface ChapterItem {
  chapter_id: number;
  book_name: string;
  book_code: string;
  chapter_number: number;
  unit: '章' | '篇';
  label: string;
  bible_url: string;
  audio_url: string;
}

/**
 * 取得指定時間點在台北時區（UTC+8，無日光節約）的日曆日期 YYYY-MM-DD
 */
export function getTaipeiDateString(now: Date): string {
  const taipeiMs = now.getTime() + 8 * 60 * 60 * 1000;
  const d = new Date(taipeiMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * 計算兩個 YYYY-MM-DD 日期之間的天數差，並以起讀日為第 1 天
 */
export function computeCampaignDayNumber(
  startDateStr: string,
  taipeiTodayStr: string
): number {
  const startUtc = Date.parse(`${startDateStr}T00:00:00Z`);
  const todayUtc = Date.parse(`${taipeiTodayStr}T00:00:00Z`);
  if (Number.isNaN(startUtc) || Number.isNaN(todayUtc)) {
    return 1;
  }
  const diffDays = Math.floor((todayUtc - startUtc) / (24 * 60 * 60 * 1000));
  return diffDays + 1;
}

/**
 * 判定活動階段：
 * - day < 1                  -> pre_start（開讀前預覽）
 * - 1 <= day <= 119          -> reading_period（119 天共讀期）
 * - 120 <= day <= 119 + 14   -> companion_period（14 天陪讀期）
 * - day > 119 + 14           -> post_campaign（活動結束後持續累積）
 */
export function determineCampaignPhase(
  dayNumber: number,
  totalDays = 119,
  companionDays = 14
): CampaignPhase {
  if (dayNumber < 1) return 'pre_start';
  if (dayNumber <= totalDays) return 'reading_period';
  if (dayNumber <= totalDays + companionDays) return 'companion_period';
  return 'post_campaign';
}

export function getDayPlan(dayNumber: number): ReadingPlanDay | null {
  if (dayNumber < 1 || dayNumber > readingPlan.days.length) return null;
  return readingPlan.days[dayNumber - 1];
}

export function getWeekPlan(weekNumber: number): ReadingPlanWeek | null {
  if (weekNumber < 1 || weekNumber > readingPlan.weeks.length) return null;
  return readingPlan.weeks[weekNumber - 1];
}

export function describeChapter(chapterId: number): ChapterItem | null {
  const meta = chapterMap.get(chapterId);
  if (!meta) return null;
  const codeRef = `${meta.book_code}.${meta.chapter_number}`;
  return {
    chapter_id: meta.chapter_id,
    book_name: meta.book_name,
    book_code: meta.book_code,
    chapter_number: meta.chapter_number,
    unit: meta.unit,
    label: `${meta.book_name} ${meta.chapter_number} ${meta.unit}`,
    bible_url: `https://www.bible.com/zh-TW/bible/46/${codeRef}.CUNP-%E7%A5%9E`,
    audio_url: `https://www.bible.com/zh-TW/audio-bible/46/${codeRef}.CUNP-%E7%A5%9E`,
  };
}

export function formatRangeFromChapterIds(chapterIds: number[]): string {
  const runs: Array<{
    book_id: number;
    book_name: string;
    unit: string;
    start: number;
    end: number;
  }> = [];

  for (const cid of chapterIds) {
    const ch = chapterMap.get(cid);
    if (!ch) continue;
    const prev = runs[runs.length - 1];
    if (prev && prev.book_id === ch.book_id && prev.end === ch.chapter_number - 1) {
      prev.end = ch.chapter_number;
    } else {
      runs.push({
        book_id: ch.book_id,
        book_name: ch.book_name,
        unit: ch.unit,
        start: ch.chapter_number,
        end: ch.chapter_number,
      });
    }
  }

  return runs
    .map((r) =>
      r.start === r.end
        ? `${r.book_name} ${r.start} ${r.unit}`
        : `${r.book_name} ${r.start}–${r.end} ${r.unit}`
    )
    .join('、');
}

/**
 * 智慧補讀演算法（接續我的進度）：
 * - 找出所有「< 第 N 天」且尚未存在於 completedSet 的 chapter_id（嚴格依 1..1189 順序）
 * - 活動共讀期（1..119 天）：檢查範圍為第 1 至 (N - 1) 天排定章節，即 chapter_id 1 .. (N - 1) * 10
 * - 陪讀期與活動結束後（N >= 120）：檢查全本 1..1189 尚未讀完的章節
 * - 依順序動態切出 batchSize 章（預設 2 章）作為今日補讀建議
 */
export function computeSmartCatchUp(
  dayNumber: number,
  completedSet: ReadonlySet<number>,
  preferredExtraChapters: number
) {
  const pastUpperBound =
    dayNumber <= 1
      ? 0
      : dayNumber <= 119
        ? (dayNumber - 1) * 10
        : TOTAL_BIBLE_CHAPTERS;

  const missedChapterIds: number[] = [];
  for (let cid = 1; cid <= pastUpperBound; cid++) {
    if (!completedSet.has(cid)) {
      missedChapterIds.push(cid);
    }
  }

  // 預設每次額外推播 2 章；若組員個人偏好設為 0 則仍提供 2 章參考或清楚標示「先跟今天，之後再接」
  const effectiveBatchSize =
    preferredExtraChapters > 0 ? preferredExtraChapters : DEFAULT_CATCH_UP_CHAPTERS;
  const suggestedIds = missedChapterIds.slice(0, effectiveBatchSize);
  const suggestedChapters = suggestedIds
    .map((id) => describeChapter(id))
    .filter((item): item is ChapterItem => item !== null);

  const estimatedDays =
    missedChapterIds.length === 0
      ? 0
      : preferredExtraChapters === 0
        ? null
        : Math.ceil(missedChapterIds.length / preferredExtraChapters);

  return {
    missed_total_count: missedChapterIds.length,
    missed_chapter_ids: missedChapterIds,
    preferred_extra_chapters: preferredExtraChapters,
    suggested_batch_size: suggestedChapters.length,
    suggested_chapter_ids: suggestedIds,
    suggested_display_range:
      suggestedIds.length > 0 ? formatRangeFromChapterIds(suggestedIds) : null,
    suggested_chapters: suggestedChapters,
    estimated_catchup_days: estimatedDays,
    gentle_message:
      missedChapterIds.length === 0
        ? '目前沒有先前未讀的章節，安心照著今天的節奏前行即可。'
        : preferredExtraChapters === 0
          ? '先跟大家讀今天的經文，之前停下的地方都替你留著，有空再慢慢接。'
          : `今天先跟大家讀當日經文，若有餘裕可接續 ${formatRangeFromChapterIds(suggestedIds)}（每次加讀 ${preferredExtraChapters} 章，約 ${estimatedDays} 個補讀日可補齊先前缺口）。`,
  };
}

/**
 * 產生小組長本週可直接貼進 LINE 群組的每週邀請與帶領素材
 */
export function buildWeeklyLeaderGuide(weekNumber: number) {
  const clampedWeek = Math.min(17, Math.max(1, weekNumber));
  const week = getWeekPlan(clampedWeek)!;
  const weekDays = readingPlan.days.slice(week.day_start - 1, week.day_end);

  return {
    week_number: week.week_number,
    week_theme: week.week_theme,
    weekly_topic: week.weekly_topic,
    day_start: week.day_start,
    day_end: week.day_end,
    display_range: week.display_range,
    line_invitation_copy: `讀經樂第 ${week.week_number} 週（${week.week_theme}），本週從${week.display_range}。每天可分早晚兩段讀或聽；若中間停了，今天就先跟大家讀同一段，之前的進度網頁會替你留著。本週聚會邀請大家：${week.weekly_topic}也可以只來聽。`,
    meeting_rhythm_15min: [
      '安靜翻看本週經文（2 分鐘）',
      '自願分享一句亮光或疑問（5 分鐘）',
      '一起重讀一小段上下文（5 分鐘）',
      '彼此回應與安靜代禱（3 分鐘）',
    ],
    daily_prompts: weekDays.map((d) => ({
      day_number: d.day_number,
      display_range: d.display_range,
      observation_prompt: d.observation_prompt,
      pace_note: d.pace_note,
    })),
  };
}
