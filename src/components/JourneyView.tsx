import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, FileDown } from 'lucide-react';
import {
  booksMeta,
  readingPlan,
  type BibleJoyStore,
} from '../hooks/useBibleJoyStore';
import { getReadingSchedulePdfUrl } from '../utils/bibleLinks';

interface JourneyViewProps {
  store: BibleJoyStore;
  onOpenDay: (dayNumber: number) => void;
}

type JourneyMode = 'weeks' | 'books';

function addDaysIso(startDate: string, offsetDays: number): string {
  if (!startDate) return '';
  const ts = Date.parse(`${startDate}T00:00:00Z`);
  if (Number.isNaN(ts)) return '';
  const d = new Date(ts + offsetDays * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export function JourneyView({ store, onOpenDay }: JourneyViewProps) {
  const {
    completedSet,
    progressStats,
    cohortStartDate,
    setCohortStartDate,
  } = store;

  const currentWeek = Math.min(
    17,
    Math.max(1, Math.ceil(progressStats.todayNumber / 7))
  );
  const [selectedWeek, setSelectedWeek] = useState<number>(currentWeek);
  const [onlyIncomplete, setOnlyIncomplete] = useState<boolean>(false);
  const [journeyMode, setJourneyMode] = useState<JourneyMode>('weeks');

  const weekInfo = readingPlan.weeks[selectedWeek - 1];
  const weekDays = useMemo(() => {
    const start = (selectedWeek - 1) * 7;
    const slice = readingPlan.days.slice(start, start + 7);
    if (!onlyIncomplete) return slice;
    return slice.filter((d) => d.chapter_ids.some((id) => !completedSet.has(id)));
  }, [selectedWeek, onlyIncomplete, completedSet]);

  const pdfInfo = getReadingSchedulePdfUrl();

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <p className="text-sm font-bold text-[#9a472e]">
          創世記至啟示錄 · 66 卷 1,189 章 · 17 週共讀＋2 週陪讀
        </p>
        <h1 className="font-serif-tc text-3xl font-bold text-[#133e37]">
          全本旅程
        </h1>
        <p className="text-base text-[#536b62]">
          選擇週次或書卷查看經文。任何一天都可以補登或取消，未讀的章節會一直替您保留。
        </p>
      </div>

      {/* 檢視切換：17 週共讀表 / 66 卷聖經總覽 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="全本旅程檢視方式"
          className="inline-flex items-center p-1 bg-[#e8eee7] rounded-xl"
        >
          <button
            type="button"
            role="tab"
            aria-selected={journeyMode === 'weeks'}
            onClick={() => setJourneyMode('weeks')}
            className={`min-h-[44px] px-4 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              journeyMode === 'weeks'
                ? 'bg-white text-[#133e37] shadow-xs'
                : 'text-[#536b62] hover:text-[#133e37]'
            }`}
          >
            按 17 週檢視
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={journeyMode === 'books'}
            onClick={() => setJourneyMode('books')}
            className={`min-h-[44px] px-4 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              journeyMode === 'books'
                ? 'bg-white text-[#133e37] shadow-xs'
                : 'text-[#536b62] hover:text-[#133e37]'
            }`}
          >
            按 66 卷檢視
          </button>
        </div>

        {journeyMode === 'weeks' && (
          <label className="inline-flex items-center gap-2 min-h-[44px] px-3 text-sm text-[#133e37] cursor-pointer">
            <input
              type="checkbox"
              checked={onlyIncomplete}
              onChange={(e) => setOnlyIncomplete(e.target.checked)}
              className="w-5 h-5 accent-[#1f604e] rounded cursor-pointer"
            />
            只看尚未讀完的日期
          </label>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.75fr)_minmax(300px,1fr)] gap-6 items-start">
        {journeyMode === 'weeks' ? (
          <div className="bg-white border border-[#d9e1d9] rounded-2xl p-5 sm:p-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm font-medium text-[#133e37]">
                前往
                <select
                  aria-label="選擇週次"
                  value={selectedWeek}
                  onChange={(e) => setSelectedWeek(Number(e.target.value))}
                  className="min-h-[44px] px-3 py-2 rounded-xl border border-[#cfd8cf] bg-white text-sm font-semibold text-[#133e37] focus-visible:outline-3 focus-visible:outline-[#bb6b3f]"
                >
                  {readingPlan.weeks.map((w) => (
                    <option key={w.week_number} value={w.week_number}>
                      第 {w.week_number} 週 · {w.week_theme}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={() => setSelectedWeek(currentWeek)}
                className="min-h-[44px] px-3 text-sm font-semibold text-[#1f604e] hover:underline cursor-pointer"
              >
                回本週（第 {currentWeek} 週）
              </button>
            </div>

            <p className="text-sm text-[#536b62]">
              本週分享主題：{weekInfo.weekly_topic}
            </p>

            <div className="divide-y divide-[#e4eae4] border-t border-[#e4eae4]">
              {weekDays.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#536b62]">
                  這一週的 7 天經文都已經讀完了！
                </div>
              ) : (
                weekDays.map((day) => {
                  const doneInDay = day.chapter_ids.filter((id) =>
                    completedSet.has(id)
                  ).length;
                  const allDone = doneInDay === day.chapter_ids.length;
                  const isToday = day.day_number === progressStats.todayNumber;
                  const dateLabel = addDaysIso(
                    cohortStartDate,
                    day.day_number - 1
                  )
                    .slice(5)
                    .replace('-', '/');

                  return (
                    <button
                      key={day.day_number}
                      type="button"
                      onClick={() => onOpenDay(day.day_number)}
                      className="w-full min-h-[60px] py-3.5 px-2 grid grid-cols-[78px_1fr_auto] items-center gap-3 text-left hover:bg-[#f5f9f4] transition-colors cursor-pointer rounded-lg"
                    >
                      <div className="text-xs leading-snug">
                        <span
                          className={
                            isToday
                              ? 'font-bold text-[#9a472e]'
                              : 'font-medium text-[#536b62]'
                          }
                        >
                          {isToday ? '今天' : `第 ${day.day_number} 天`}
                        </span>
                        {dateLabel && (
                          <span className="block font-mono-num text-[#71857d] mt-0.5">
                            {dateLabel}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0">
                        <p className="text-base font-medium text-[#133e37]">
                          {day.display_range}
                        </p>
                        <p className="text-xs text-[#536b62] mt-0.5">
                          早 {day.morning_chapters.length} / 晚{' '}
                          {day.evening_chapters.length} 章
                          {day.pace_note ? ' · 含長章節彈性切分' : ''}
                        </p>
                      </div>

                      <span
                        className={`font-mono-num text-sm font-semibold whitespace-nowrap ${
                          allDone ? 'text-[#1f604e]' : 'text-[#536b62]'
                        }`}
                      >
                        {allDone
                          ? '✓ 已讀完'
                          : `${doneInDay} / ${day.chapter_ids.length}`}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="border-t border-[#e4eae4] pt-4 flex items-center justify-between">
              <button
                type="button"
                disabled={selectedWeek <= 1}
                onClick={() => setSelectedWeek((w) => Math.max(1, w - 1))}
                className="inline-flex items-center gap-1 min-h-[44px] px-4 rounded-xl border border-[#cfd8cf] text-sm font-semibold text-[#133e37] hover:border-[#1f604e] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                上一週
              </button>
              <button
                type="button"
                disabled={selectedWeek >= 17}
                onClick={() => setSelectedWeek((w) => Math.min(17, w + 1))}
                className="inline-flex items-center gap-1 min-h-[44px] px-4 rounded-xl border border-[#cfd8cf] text-sm font-semibold text-[#133e37] hover:border-[#1f604e] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                下一週
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : (
          /* 66 卷聖經總覽（依舊約 39 卷、新約 27 卷分區，點擊跳轉該卷起讀日） */
          <div className="bg-white border border-[#d9e1d9] rounded-2xl p-5 sm:p-7 space-y-6">
            {(['OT', 'NT'] as const).map((testament) => {
              const list = booksMeta.books.filter(
                (b) => b.testament === testament
              );
              return (
                <div key={testament} className="space-y-3">
                  <h2 className="font-serif-tc text-xl font-bold text-[#133e37]">
                    {testament === 'OT'
                      ? '舊約聖經（39 卷 · 929 章）'
                      : '新約聖經（27 卷 · 260 章）'}
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {list.map((book) => {
                      let readInBook = 0;
                      for (
                        let cid = book.start_chapter_id;
                        cid <= book.end_chapter_id;
                        cid++
                      ) {
                        if (completedSet.has(cid)) readInBook++;
                      }
                      const finished = readInBook === book.chapter_count;
                      const startDay =
                        Math.floor((book.start_chapter_id - 1) / 10) + 1;

                      return (
                        <button
                          key={book.book_id}
                          type="button"
                          onClick={() => onOpenDay(startDay)}
                          className={`min-h-[56px] p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                            finished
                              ? 'bg-[#e9f0e5] border-[#9ec0a8] text-[#133e37]'
                              : 'bg-[#fcfcf9] border-[#dfe5df] text-[#133e37] hover:border-[#1f604e]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-semibold text-sm truncate">
                              {book.book_name}
                            </span>
                            {finished && (
                              <span className="text-xs font-bold text-[#1f604e]">
                                ✓
                              </span>
                            )}
                          </div>
                          <p className="font-mono-num text-xs text-[#536b62] mt-1">
                            {readInBook} / {book.chapter_count} {book.unit} · 第{' '}
                            {startDay} 天起
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* 右側欄：進度摘要 + 起讀日試排 + R2 PDF 下載 */}
        <aside className="space-y-5">
          <div className="bg-[#e9f0e5] rounded-2xl p-6 space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="font-serif-tc text-xl font-bold text-[#133e37]">
                我的旅程
              </h2>
              <span className="text-xs text-[#536b62]">僅自己可見</span>
            </div>
            <p className="font-mono-num text-2xl font-bold text-[#133e37]">
              {progressStats.totalCompleted.toLocaleString('en-US')} ／ 1,189 章
            </p>
            <div className="h-2.5 bg-[#d5e3d6] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#36755d] rounded-full"
                style={{ width: `${progressStats.completionPercent}%` }}
              />
            </div>
            <div className="flex justify-between text-xs text-[#536b62] font-mono-num">
              <span>已讀 {progressStats.completionPercent}%</span>
              <span>尚有 {progressStats.remainingChapters} 章</span>
            </div>
          </div>

          <div className="bg-white border border-[#d9e1d9] rounded-2xl p-6 space-y-3">
            <h3 className="font-serif-tc text-lg font-bold text-[#133e37]">
              試排小組起讀日
            </h3>
            <p className="text-sm text-[#536b62]">
              調整起讀日可預覽各週對應日期與 14 天陪讀結束日，不會影響您的已讀紀錄。
            </p>
            <label className="block space-y-1.5 text-sm font-medium text-[#133e37]">
              起讀日（第 1 天）
              <input
                type="date"
                value={cohortStartDate}
                onChange={(e) => setCohortStartDate(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#cfd8cf] bg-white font-mono-num text-sm text-[#133e37]"
              />
            </label>
            {cohortStartDate && (
              <div className="bg-[#f8f8f3] rounded-xl p-3.5 text-sm text-[#133e37] font-mono-num space-y-1">
                <p>第 119 天共讀結束：{addDaysIso(cohortStartDate, 118)}</p>
                <p>第 133 天陪讀結束：{addDaysIso(cohortStartDate, 132)}</p>
              </div>
            )}
          </div>

          <div className="bg-[#faf4e8] border border-[#e6dcc8] rounded-2xl p-5 space-y-3">
            <h3 className="font-serif-tc text-base font-bold text-[#133e37]">
              列印紙本共讀表
            </h3>
            <p className="text-sm text-[#536b62]">
              完整 6 頁 A4 排版，含早晚雙段核對格與完賽感恩回顧欄。
            </p>
            <a
              href={pdfInfo.url}
              target="_blank"
              rel="noreferrer"
              download="讀經樂_17週雙段共讀表.pdf"
              className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#d0d7c7] text-sm font-semibold text-[#133e37] hover:border-[#1f604e]"
            >
              <FileDown className="w-4 h-4 shrink-0" aria-hidden="true" />
              下載《17 週雙段共讀表.pdf》
            </a>
          </div>
        </aside>
      </div>
    </div>
  );
}
