export type Testament = 'OT' | 'NT';

export interface BibleBookMeta {
  book_id: number;
  book_name: string;
  book_code: string;
  testament: Testament;
  chapter_count: number;
  start_chapter_id: number;
  end_chapter_id: number;
  unit: '章' | '篇';
}

export interface BibleBooksMetaDataset {
  version: string;
  canon: string;
  total_books: number;
  total_chapters: number;
  old_testament_chapters: number;
  new_testament_chapters: number;
  books: BibleBookMeta[];
}

export interface ReadingPlanWeek {
  week_number: number;
  week_theme: string;
  weekly_topic: string;
  day_start: number;
  day_end: number;
  display_range: string;
}

export interface ReadingPlanDay {
  day_number: number;
  week_number: number;
  chapter_ids: number[];
  display_range: string;
  morning_chapters: number[];
  evening_chapters: number[];
  observation_prompt: string;
  pace_note: string | null;
}

export interface ReadingPlanDataset {
  plan_id: string;
  version: string;
  title: string;
  cohort_trial: string;
  total_days: number;
  companion_days: number;
  total_weeks: number;
  total_chapters: number;
  weeks: ReadingPlanWeek[];
  days: ReadingPlanDay[];
}

export interface ChapterDescriptor {
  chapter_id: number;
  book_id: number;
  book_name: string;
  book_code: string;
  testament: Testament;
  chapter_number: number;
  unit: '章' | '篇';
}
