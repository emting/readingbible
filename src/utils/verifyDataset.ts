import type {
  BibleBooksMetaDataset,
  ChapterDescriptor,
  ReadingPlanDataset,
} from '../types/readingPlan';

export interface IntegrityReport {
  isValid: boolean;
  totalBooks: number;
  oldTestamentChapters: number;
  newTestamentChapters: number;
  totalUniqueChapters: number;
  duplicateCount: number;
  missingCount: number;
  splitMismatchCount: number;
  optimizedDaysCount: number;
  crossBookDaysCount: number;
  firstChapterLabel: string;
  otLastChapterLabel: string;
  ntFirstChapterLabel: string;
  lastChapterLabel: string;
}

export function buildChapterLookup(
  meta: BibleBooksMetaDataset
): Map<number, ChapterDescriptor> {
  const map = new Map<number, ChapterDescriptor>();
  for (const book of meta.books) {
    for (let offset = 0; offset < book.chapter_count; offset++) {
      const chapterId = book.start_chapter_id + offset;
      map.set(chapterId, {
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
  return map;
}

export function formatChapterIdsRange(
  chapterIds: number[],
  lookup: Map<number, ChapterDescriptor>
): string {
  const runs: Array<{
    book_id: number;
    book_name: string;
    unit: string;
    start: number;
    end: number;
  }> = [];

  for (const cid of chapterIds) {
    const ch = lookup.get(cid);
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

export function isCrossBookDay(
  chapterIds: number[],
  lookup: Map<number, ChapterDescriptor>
): boolean {
  if (chapterIds.length === 0) return false;
  const firstBook = lookup.get(chapterIds[0])?.book_id;
  return chapterIds.some((id) => lookup.get(id)?.book_id !== firstBook);
}

export function verifyDatasetIntegrity(
  meta: BibleBooksMetaDataset,
  plan: ReadingPlanDataset,
  lookup: Map<number, ChapterDescriptor>
): IntegrityReport {
  const seen = new Set<number>();
  let duplicateCount = 0;
  let splitMismatchCount = 0;
  let optimizedDaysCount = 0;
  let crossBookDaysCount = 0;

  for (const day of plan.days) {
    if (day.pace_note !== null) optimizedDaysCount++;
    if (isCrossBookDay(day.chapter_ids, lookup)) crossBookDaysCount++;

    const merged = [...day.morning_chapters, ...day.evening_chapters];
    const splitValid =
      merged.length === day.chapter_ids.length &&
      merged.every((id, idx) => id === day.chapter_ids[idx]);
    if (!splitValid) splitMismatchCount++;

    for (const cid of day.chapter_ids) {
      if (seen.has(cid)) {
        duplicateCount++;
      } else {
        seen.add(cid);
      }
    }
  }

  let missingCount = 0;
  for (let id = 1; id <= 1189; id++) {
    if (!seen.has(id)) missingCount++;
  }

  const otChapters = meta.books
    .filter((b) => b.testament === 'OT')
    .reduce((acc, b) => acc + b.chapter_count, 0);
  const ntChapters = meta.books
    .filter((b) => b.testament === 'NT')
    .reduce((acc, b) => acc + b.chapter_count, 0);

  const labelOf = (id: number) => {
    const ch = lookup.get(id);
    return ch ? `${ch.book_name} ${ch.chapter_number} ${ch.unit}` : `#${id}`;
  };

  const isValid =
    meta.books.length === 66 &&
    otChapters === 929 &&
    ntChapters === 260 &&
    seen.size === 1189 &&
    duplicateCount === 0 &&
    missingCount === 0 &&
    splitMismatchCount === 0 &&
    plan.weeks.length === 17 &&
    plan.days.length === 119;

  return {
    isValid,
    totalBooks: meta.books.length,
    oldTestamentChapters: otChapters,
    newTestamentChapters: ntChapters,
    totalUniqueChapters: seen.size,
    duplicateCount,
    missingCount,
    splitMismatchCount,
    optimizedDaysCount,
    crossBookDaysCount,
    firstChapterLabel: labelOf(1),
    otLastChapterLabel: labelOf(929),
    ntFirstChapterLabel: labelOf(930),
    lastChapterLabel: labelOf(1189),
  };
}
