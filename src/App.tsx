import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import rawBooksMeta from './data/bible_books_meta.json';
import rawReadingPlan from './data/reading_plan_119.json';
import type {
  BibleBooksMetaDataset,
  ReadingPlanDataset,
  ReadingPlanDay,
} from './types/readingPlan';
import {
  buildChapterLookup,
  formatChapterIdsRange,
  isCrossBookDay,
  verifyDatasetIntegrity,
} from './utils/verifyDataset';
import D1DatabaseView from './components/D1DatabaseView';
import WorkersApiView from './components/WorkersApiView';

type ActiveTab = 'days' | 'weeks' | 'books' | 'd1' | 'api' | 'json';
type DayFilter = 'all' | 'optimized' | 'crossbook';
type TestamentFilter = 'ALL' | 'OT' | 'NT';
type JsonViewMode = 'plan_full' | 'plan_1_60' | 'plan_61_119' | 'books_meta';

const booksMeta = rawBooksMeta as BibleBooksMetaDataset;
const readingPlan = rawReadingPlan as ReadingPlanDataset;

function triggerJsonDownload(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2) + '\n'], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('api');
  const [selectedWeek, setSelectedWeek] = useState<number>(0);
  const [dayFilter, setDayFilter] = useState<DayFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedDayNumber, setSelectedDayNumber] = useState<number>(60);
  const [testamentFilter, setTestamentFilter] = useState<TestamentFilter>('ALL');
  const [bookSearch, setBookSearch] = useState<string>('');
  const [jsonViewMode, setJsonViewMode] = useState<JsonViewMode>('plan_full');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const chapterLookup = useMemo(() => buildChapterLookup(booksMeta), []);
  const integrity = useMemo(
    () => verifyDatasetIntegrity(booksMeta, readingPlan, chapterLookup),
    [chapterLookup]
  );

  const filteredDays = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return readingPlan.days.filter((day) => {
      if (selectedWeek !== 0 && day.week_number !== selectedWeek) return false;
      if (dayFilter === 'optimized' && day.pace_note === null) return false;
      if (dayFilter === 'crossbook' && !isCrossBookDay(day.chapter_ids, chapterLookup)) {
        return false;
      }
      if (!q) return true;
      const numMatch =
        String(day.day_number) === q ||
        `day ${day.day_number}` === q ||
        `第${day.day_number}天` === q ||
        day.chapter_ids.some((id) => String(id) === q);
      if (numMatch) return true;
      return (
        day.display_range.toLowerCase().includes(q) ||
        day.observation_prompt.toLowerCase().includes(q) ||
        (day.pace_note && day.pace_note.toLowerCase().includes(q))
      );
    });
  }, [selectedWeek, dayFilter, searchQuery, chapterLookup]);

  const selectedDay: ReadingPlanDay = useMemo(() => {
    return (
      readingPlan.days.find((d) => d.day_number === selectedDayNumber) ??
      readingPlan.days[0]
    );
  }, [selectedDayNumber]);

  const selectedDayWeek = useMemo(() => {
    return readingPlan.weeks[selectedDay.week_number - 1];
  }, [selectedDay]);

  const filteredBooks = useMemo(() => {
    const q = bookSearch.trim().toLowerCase();
    return booksMeta.books.filter((book) => {
      if (testamentFilter !== 'ALL' && book.testament !== testamentFilter) {
        return false;
      }
      if (!q) return true;
      return (
        book.book_name.toLowerCase().includes(q) ||
        book.book_code.toLowerCase().includes(q) ||
        String(book.book_id) === q
      );
    });
  }, [testamentFilter, bookSearch]);

  const activeJsonPayload = useMemo(() => {
    if (jsonViewMode === 'books_meta') return booksMeta;
    if (jsonViewMode === 'plan_1_60') {
      return {
        ...readingPlan,
        slice_note: '第 1 至 60 天完整子集（完整版共 119 天）',
        days: readingPlan.days.slice(0, 60),
      };
    }
    if (jsonViewMode === 'plan_61_119') {
      return {
        ...readingPlan,
        slice_note: '第 61 至 119 天完整子集（完整版共 119 天）',
        days: readingPlan.days.slice(60, 119),
      };
    }
    return readingPlan;
  }, [jsonViewMode]);

  const activeJsonText = useMemo(
    () => JSON.stringify(activeJsonPayload, null, 2),
    [activeJsonPayload]
  );

  async function handleCopy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 2000);
    } catch {
      setCopiedKey(null);
    }
  }

  function handleJumpToWeek(weekNumber: number) {
    setSelectedWeek(weekNumber);
    setDayFilter('all');
    setSearchQuery('');
    const firstDay = (weekNumber - 1) * 7 + 1;
    setSelectedDayNumber(firstDay);
    setActiveTab('days');
  }

  return (
    <div className="min-h-screen bg-[#F6F6F2] text-[#172621]">
      {/* Top Bar Contract: exactly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-20 bg-[#F6F6F2]/95 backdrop-blur-xs border-b border-[#DFE2DA]">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('days')}
            className="font-serif-tc text-lg font-bold tracking-wide text-[#133B31] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1B5747]"
          >
            讀經樂資料集
          </button>

          <nav
            aria-label="主要瀏覽分頁"
            className="flex items-center gap-6 overflow-x-auto"
          >
            {(
              [
                ['days', '每日共讀'],
                ['weeks', '每週主題'],
                ['books', '書卷索引'],
                ['d1', 'D1 資料庫'],
                ['api', 'Workers API'],
              ] as const
            ).map(([key, label]) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  aria-current={active ? 'page' : undefined}
                  className={`py-2 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B5747] ${
                    active
                      ? 'border-[#1B5747] text-[#133B31]'
                      : 'border-transparent text-[#576962] hover:text-[#172621]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() =>
                triggerJsonDownload('reading_plan_119.json', readingPlan)
              }
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1B5747] rounded-lg hover:bg-[#134236] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B5747]"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              下載完整 JSON
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto px-6 py-8 space-y-8">
        {/* Title & Verification Summary */}
        <section className="space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-medium text-[#6C5840]">
                A131 新瓶裝新酒 · 119 天全本共讀＋14 天陪讀靜態資料集
              </p>
              <h1 className="font-serif-tc text-2xl sm:text-3xl font-bold text-[#133B31] text-balance">
                新教聖經 66 卷與 119 天雙段共讀表
              </h1>
              <p className="text-sm text-[#4F615A] leading-relaxed">
                完整提取 119 則每日觀察引導與 17 週分享主題，嚴格對應 chapter_id 1 至 1,189 章（創世記第 1 章起、啟示錄第 22 章止），並針對長章節與短詩篇群完成早晚切分最佳化。
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() =>
                  triggerJsonDownload('bible_books_meta.json', booksMeta)
                }
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#172621] bg-white border border-[#D4D9CF] rounded-lg hover:border-[#1B5747] hover:text-[#133B31] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                下載 66 卷索引
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('json')}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#172621] bg-white border border-[#D4D9CF] rounded-lg hover:border-[#1B5747] hover:text-[#133B31] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                檢視原始 JSON
              </button>
            </div>
          </div>

          {/* Flat Single-Elevation Integrity KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#DFE2DA] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#EAECE6]">
            <div className="p-5 space-y-1">
              <p className="text-xs text-[#5A6B64]">正典總章數驗證</p>
              <p className="font-mono-num text-2xl font-semibold text-[#133B31]">
                {integrity.totalUniqueChapters.toLocaleString('en-US')} / 1,189
              </p>
              <p className="text-xs text-[#5A6B64]">
                舊約 {integrity.oldTestamentChapters} 章 · 新約{' '}
                {integrity.newTestamentChapters} 章
              </p>
            </div>

            <div className="p-5 space-y-1">
              <p className="text-xs text-[#5A6B64]">天數與排程分配</p>
              <p className="font-mono-num text-2xl font-semibold text-[#133B31]">
                119 天 · 17 週
              </p>
              <p className="text-xs text-[#5A6B64]">
                前 118 天各 10 章 · 末日 9 章
              </p>
            </div>

            <div className="p-5 space-y-1">
              <p className="text-xs text-[#5A6B64]">早晚篇幅彈性最佳化</p>
              <p className="font-mono-num text-2xl font-semibold text-[#133B31]">
                {integrity.optimizedDaysCount} 天
              </p>
              <p className="text-xs text-[#5A6B64]">
                含詩篇 119 篇、民數記 7 章、列王紀上 8 章
              </p>
            </div>

            <div className="p-5 space-y-1">
              <p className="text-xs text-[#5A6B64]">資料完整度檢核</p>
              <p className="font-mono-num text-2xl font-semibold text-[#166534]">
                {integrity.isValid ? '全部通過' : '待修正'}
              </p>
              <p className="text-xs text-[#5A6B64]">
                重複 {integrity.duplicateCount} · 缺漏 {integrity.missingCount}{' '}
                · 切分誤差 {integrity.splitMismatchCount}
              </p>
            </div>
          </div>

          {/* Checkpoint verification strip */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5A6B64]">
            <span>關鍵銜接驗算：</span>
            <span className="font-mono-num text-[#172621]">
              #1 {integrity.firstChapterLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num text-[#172621]">
              #929 {integrity.otLastChapterLabel} → #930{' '}
              {integrity.ntFirstChapterLabel}（第 93 天）
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num text-[#172621]">
              #1189 {integrity.lastChapterLabel}（第 119 天）
            </span>
          </div>
        </section>

        {/* TAB 1: 119 DAYS TABLE + INSPECTOR */}
        {activeTab === 'days' && (
          <section className="space-y-4">
            {/* Filter & Search Toolbar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <div
                  role="tablist"
                  aria-label="篩選每日共讀狀態"
                  className="inline-flex items-center p-1 bg-[#EAECE6] rounded-lg"
                >
                  {(
                    [
                      ['all', '全部 119 天'],
                      ['optimized', `彈性切分（${integrity.optimizedDaysCount}）`],
                      ['crossbook', `跨卷日（${integrity.crossBookDaysCount}）`],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      role="tab"
                      aria-selected={dayFilter === val}
                      onClick={() => setDayFilter(val)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        dayFilter === val
                          ? 'bg-white text-[#133B31] shadow-xs'
                          : 'text-[#556760] hover:text-[#172621]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-[#556760]">
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                  <select
                    aria-label="依週次篩選"
                    value={selectedWeek}
                    onChange={(e) => setSelectedWeek(Number(e.target.value))}
                    className="h-9 px-3 text-xs font-medium text-[#172621] bg-white border border-[#D4D9CF] rounded-lg focus-visible:outline-2 focus-visible:outline-[#1B5747]"
                  >
                    <option value={0}>全部 17 週</option>
                    {readingPlan.weeks.map((w) => (
                      <option key={w.week_number} value={w.week_number}>
                        第 {w.week_number} 週 · {w.week_theme}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="relative w-full md:w-72">
                <Search
                  className="w-4 h-4 text-[#6B7D76] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜尋書卷、天數、chapter_id 或觀察引導…"
                  aria-label="搜尋每日共讀資料"
                  className="w-full h-9 pl-9 pr-8 text-xs bg-white border border-[#D4D9CF] rounded-lg text-[#172621] placeholder:text-[#7F8E88] focus-visible:outline-2 focus-visible:outline-[#1B5747]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="清除搜尋"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7D76] hover:text-[#172621] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Split Workspace: Table (Left) + Detail Inspector (Right) */}
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(340px,1fr)] gap-6 items-start">
              {/* Data Grid */}
              <div className="bg-white border border-[#DFE2DA] rounded-xl overflow-hidden">
                <div className="overflow-x-auto max-h-[680px] overflow-y-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 z-10 bg-[#F9FAF7] border-b border-[#DFE2DA] text-xs font-medium text-[#5A6B64]">
                      <tr>
                        <th className="py-3 pl-4 pr-2 w-16 whitespace-nowrap">
                          天數
                        </th>
                        <th className="py-3 px-2 w-14 whitespace-nowrap">
                          週次
                        </th>
                        <th className="py-3 px-3 whitespace-nowrap">
                          當日經文範圍與觀察引導
                        </th>
                        <th className="py-3 px-3 w-24 text-right whitespace-nowrap">
                          早 / 晚切分
                        </th>
                        <th className="py-3 pl-2 pr-4 w-28 text-right whitespace-nowrap">
                          chapter_id
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFF1EB] text-sm">
                      {filteredDays.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="py-14 px-6 text-center text-sm text-[#5A6B64]"
                          >
                            <p className="mb-3">沒有符合條件的共讀日資料。</p>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedWeek(0);
                                setDayFilter('all');
                                setSearchQuery('');
                              }}
                              className="px-3.5 py-1.5 text-xs font-medium text-[#133B31] bg-[#EDF3EE] rounded-md hover:bg-[#DFEBE1] cursor-pointer"
                            >
                              重設所有篩選條件
                            </button>
                          </td>
                        </tr>
                      ) : (
                        filteredDays.map((day) => {
                          const isSelected =
                            day.day_number === selectedDay.day_number;
                          const isCustomSplit =
                            day.morning_chapters.length !== 5;
                          const firstId = day.chapter_ids[0];
                          const lastId =
                            day.chapter_ids[day.chapter_ids.length - 1];

                          return (
                            <tr
                              key={day.day_number}
                              onClick={() =>
                                setSelectedDayNumber(day.day_number)
                              }
                              className={`cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-[#EEF5F0]'
                                  : 'hover:bg-[#FAFBF8]'
                              }`}
                            >
                              <td className="py-3 pl-4 pr-2 align-top font-mono-num text-xs font-semibold text-[#133B31] whitespace-nowrap">
                                Day {String(day.day_number).padStart(3, '0')}
                              </td>
                              <td className="py-3 px-2 align-top font-mono-num text-xs text-[#5A6B64] whitespace-nowrap">
                                W{String(day.week_number).padStart(2, '0')}
                              </td>
                              <td className="py-3 px-3 align-top">
                                <div className="font-medium text-[#172621] leading-snug">
                                  {day.display_range}
                                </div>
                                <p className="text-xs text-[#5A6B64] mt-0.5 line-clamp-1">
                                  {day.observation_prompt}
                                </p>
                                {day.pace_note && (
                                  <p className="text-xs text-[#925818] mt-1">
                                    篇幅提示：{day.pace_note}
                                  </p>
                                )}
                              </td>
                              <td className="py-3 px-3 align-top text-right font-mono-num text-xs whitespace-nowrap">
                                <span
                                  className={
                                    isCustomSplit
                                      ? 'font-semibold text-[#925818]'
                                      : 'text-[#4F615A]'
                                  }
                                >
                                  早 {day.morning_chapters.length} / 晚{' '}
                                  {day.evening_chapters.length}
                                </span>
                              </td>
                              <td className="py-3 pl-2 pr-4 align-top text-right font-mono-num text-xs text-[#5A6B64] whitespace-nowrap">
                                {firstId}–{lastId}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="px-4 py-2.5 bg-[#F9FAF7] border-t border-[#DFE2DA] flex items-center justify-between text-xs text-[#5A6B64]">
                  <span className="font-mono-num">
                    顯示 {filteredDays.length} / {readingPlan.days.length} 天
                  </span>
                  <span>點選任一列以檢視早晚細部切分與 JSON</span>
                </div>
              </div>

              {/* Right Detail Inspector */}
              <aside className="bg-white border border-[#DFE2DA] rounded-xl p-6 space-y-5 lg:sticky lg:top-20">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#5A6B64]">
                    <span className="font-mono-num">
                      第 {selectedDay.day_number} 天 · 第{' '}
                      {selectedDay.week_number} 週 ·{' '}
                      {selectedDayWeek.week_theme}
                    </span>
                    <span className="font-mono-num">
                      共 {selectedDay.chapter_ids.length} 章
                    </span>
                  </div>
                  <h2 className="font-serif-tc text-xl font-bold text-[#133B31]">
                    {selectedDay.display_range}
                  </h2>
                </div>

                <div className="border-t border-[#EAECE6] pt-4 space-y-2">
                  <p className="text-xs font-medium text-[#5A6B64]">
                    每日觀察引導
                  </p>
                  <p className="text-sm text-[#172621] leading-relaxed">
                    {selectedDay.observation_prompt}
                  </p>
                </div>

                <div className="border-t border-[#EAECE6] pt-4 space-y-2">
                  <p className="text-xs font-medium text-[#5A6B64]">
                    本週分享主題（第 {selectedDayWeek.week_number} 週）
                  </p>
                  <p className="text-sm text-[#172621] leading-relaxed">
                    {selectedDayWeek.weekly_topic}
                  </p>
                </div>

                {/* Morning / Evening Split Breakdown */}
                <div className="border-t border-[#EAECE6] pt-4 space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#133B31]">
                        早段（{selectedDay.morning_chapters.length} 章）
                      </span>
                      <span className="text-[#4F615A]">
                        {formatChapterIdsRange(
                          selectedDay.morning_chapters,
                          chapterLookup
                        )}
                      </span>
                    </div>
                    <div className="font-mono-num text-xs text-[#5A6B64] bg-[#F6F7F4] px-3 py-2 rounded-lg">
                      [{selectedDay.morning_chapters.join(', ')}]
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#133B31]">
                        晚段（{selectedDay.evening_chapters.length} 章）
                      </span>
                      <span className="text-[#4F615A]">
                        {formatChapterIdsRange(
                          selectedDay.evening_chapters,
                          chapterLookup
                        )}
                      </span>
                    </div>
                    <div className="font-mono-num text-xs text-[#5A6B64] bg-[#F6F7F4] px-3 py-2 rounded-lg">
                      [{selectedDay.evening_chapters.join(', ')}]
                    </div>
                  </div>

                  {selectedDay.pace_note && (
                    <div className="bg-[#FBF6EC] border border-[#EADBC2] rounded-lg px-3.5 py-3 text-xs text-[#7D4B16] leading-relaxed">
                      <span className="font-semibold">篇幅彈性提醒：</span>
                      {selectedDay.pace_note}
                    </div>
                  )}
                </div>

                {/* Single-day JSON Copy */}
                <div className="border-t border-[#EAECE6] pt-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#5A6B64]">
                      單日 JSON 物件
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          `day-${selectedDay.day_number}`,
                          JSON.stringify(selectedDay, null, 2)
                        )
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1B5747] hover:text-[#133B31] cursor-pointer"
                    >
                      {copiedKey === `day-${selectedDay.day_number}` ? (
                        <>
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          已複製
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          複製此日 JSON
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="font-mono-num text-[11px] leading-relaxed bg-[#14221E] text-[#E4EDE9] p-3.5 rounded-lg overflow-x-auto max-h-56">
                    {JSON.stringify(selectedDay, null, 2)}
                  </pre>
                </div>
              </aside>
            </div>
          </section>
        )}

        {/* TAB 2: 17 WEEKS */}
        {activeTab === 'weeks' && (
          <section className="bg-white border border-[#DFE2DA] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#F9FAF7] border-b border-[#DFE2DA] text-xs font-medium text-[#5A6B64]">
                  <tr>
                    <th className="py-3.5 pl-5 pr-3 w-20 whitespace-nowrap">
                      週次
                    </th>
                    <th className="py-3.5 px-3 w-24 whitespace-nowrap">
                      共讀日
                    </th>
                    <th className="py-3.5 px-3 w-44 whitespace-nowrap">
                      本週主題
                    </th>
                    <th className="py-3.5 px-3 w-56 whitespace-nowrap">
                      經文跨度
                    </th>
                    <th className="py-3.5 px-3 whitespace-nowrap">
                      每週分享主題（weekly_topic）
                    </th>
                    <th className="py-3.5 pl-3 pr-5 w-28 text-right whitespace-nowrap">
                      檢視每日
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFF1EB] text-sm">
                  {readingPlan.weeks.map((week) => (
                    <tr key={week.week_number} className="hover:bg-[#FAFBF8]">
                      <td className="py-3.5 pl-5 pr-3 font-mono-num text-xs font-semibold text-[#133B31] whitespace-nowrap">
                        第 {String(week.week_number).padStart(2, '0')} 週
                      </td>
                      <td className="py-3.5 px-3 font-mono-num text-xs text-[#5A6B64] whitespace-nowrap">
                        Day {week.day_start}–{week.day_end}
                      </td>
                      <td className="py-3.5 px-3 font-medium text-[#172621] whitespace-nowrap">
                        {week.week_theme}
                      </td>
                      <td className="py-3.5 px-3 text-xs text-[#4F615A] whitespace-nowrap">
                        {week.display_range}
                      </td>
                      <td className="py-3.5 px-3 text-sm text-[#172621]">
                        {week.weekly_topic}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleJumpToWeek(week.week_number)}
                          className="text-xs font-medium text-[#1B5747] hover:underline cursor-pointer"
                        >
                          查看 7 天
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 3: 66 BOOKS META */}
        {activeTab === 'books' && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="篩選舊約與新約"
                className="inline-flex items-center p-1 bg-[#EAECE6] rounded-lg"
              >
                {(
                  [
                    ['ALL', '全本 66 卷（1,189 章）'],
                    ['OT', '舊約 39 卷（929 章）'],
                    ['NT', '新約 27 卷（260 章）'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    role="tab"
                    aria-selected={testamentFilter === val}
                    onClick={() => setTestamentFilter(val)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      testamentFilter === val
                        ? 'bg-white text-[#133B31] shadow-xs'
                        : 'text-[#556760] hover:text-[#172621]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search
                  className="w-4 h-4 text-[#6B7D76] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={bookSearch}
                  onChange={(e) => setBookSearch(e.target.value)}
                  placeholder="搜尋書卷名稱或代碼（如 GEN）…"
                  aria-label="搜尋書卷"
                  className="w-full h-9 pl-9 pr-8 text-xs bg-white border border-[#D4D9CF] rounded-lg text-[#172621] placeholder:text-[#7F8E88] focus-visible:outline-2 focus-visible:outline-[#1B5747]"
                />
                {bookSearch && (
                  <button
                    type="button"
                    aria-label="清除書卷搜尋"
                    onClick={() => setBookSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7D76] hover:text-[#172621] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="bg-white border border-[#DFE2DA] rounded-xl overflow-hidden">
              <div className="overflow-x-auto max-h-[650px] overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-[#F9FAF7] border-b border-[#DFE2DA] text-xs font-medium text-[#5A6B64]">
                    <tr>
                      <th className="py-3 pl-5 pr-3 w-20 whitespace-nowrap">
                        序號
                      </th>
                      <th className="py-3 px-3 whitespace-nowrap">書卷名稱</th>
                      <th className="py-3 px-3 w-24 whitespace-nowrap">代碼</th>
                      <th className="py-3 px-3 w-24 whitespace-nowrap">約別</th>
                      <th className="py-3 px-3 w-24 text-right whitespace-nowrap">
                        章數
                      </th>
                      <th className="py-3 px-3 w-36 text-right whitespace-nowrap">
                        起始 chapter_id
                      </th>
                      <th className="py-3 pl-3 pr-5 w-36 text-right whitespace-nowrap">
                        結束 chapter_id
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFF1EB] text-sm">
                    {filteredBooks.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="py-12 px-6 text-center text-sm text-[#5A6B64]"
                        >
                          找不到符合「{bookSearch}」的書卷。
                        </td>
                      </tr>
                    ) : (
                      filteredBooks.map((book) => (
                        <tr key={book.book_id} className="hover:bg-[#FAFBF8]">
                          <td className="py-2.5 pl-5 pr-3 font-mono-num text-xs text-[#5A6B64]">
                            {String(book.book_id).padStart(2, '0')}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-[#172621]">
                            {book.book_name}
                          </td>
                          <td className="py-2.5 px-3 font-mono-num text-xs text-[#4F615A]">
                            {book.book_code}
                          </td>
                          <td className="py-2.5 px-3 text-xs text-[#5A6B64]">
                            {book.testament === 'OT' ? '舊約' : '新約'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num text-xs font-medium text-[#133B31]">
                            {book.chapter_count} {book.unit}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num text-xs text-[#4F615A]">
                            {book.start_chapter_id}
                          </td>
                          <td className="py-2.5 pl-3 pr-5 text-right font-mono-num text-xs text-[#4F615A]">
                            {book.end_chapter_id}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* TAB 4: CLOUDFLARE D1 DATABASE SCHEMA & SEED */}
        {activeTab === 'd1' && <D1DatabaseView />}

        {/* TAB 5: CLOUDFLARE WORKERS / HONO API & VITEST PRIVACY GUARD */}
        {activeTab === 'api' && <WorkersApiView />}

        {/* TAB 6: RAW JSON VIEWER & DOWNLOAD */}
        {activeTab === 'json' && (
          <section className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="選擇檢視的 JSON 檔案"
                className="inline-flex flex-wrap items-center p-1 bg-[#EAECE6] rounded-lg"
              >
                {(
                  [
                    ['plan_full', 'reading_plan_119.json（完整 1–119 天）'],
                    ['books_meta', 'bible_books_meta.json（66 卷映射）'],
                    ['plan_1_60', '第 1–60 天'],
                    ['plan_61_119', '第 61–119 天'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    role="tab"
                    aria-selected={jsonViewMode === mode}
                    onClick={() => setJsonViewMode(mode)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      jsonViewMode === mode
                        ? 'bg-white text-[#133B31] shadow-xs'
                        : 'text-[#556760] hover:text-[#172621]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy(jsonViewMode, activeJsonText)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#172621] bg-white border border-[#D4D9CF] rounded-lg hover:border-[#1B5747] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedKey === jsonViewMode ? (
                    <>
                      <Check
                        className="w-3.5 h-3.5 text-[#166534]"
                        aria-hidden="true"
                      />
                      已複製至剪貼簿
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      複製目前 JSON
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerJsonDownload(
                      jsonViewMode === 'books_meta'
                        ? 'bible_books_meta.json'
                        : jsonViewMode === 'plan_1_60'
                          ? 'reading_plan_day_1_60.json'
                          : jsonViewMode === 'plan_61_119'
                            ? 'reading_plan_day_61_119.json'
                            : 'reading_plan_119.json',
                      activeJsonPayload
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1B5747] rounded-lg hover:bg-[#134236] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  下載此檔案
                </button>
              </div>
            </div>

            <div className="bg-[#14221E] border border-[#243933] rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#243933] flex items-center justify-between text-xs text-[#9BB0A8] font-mono-num">
                <span>
                  {jsonViewMode === 'books_meta'
                    ? 'src/data/bible_books_meta.json'
                    : 'src/data/reading_plan_119.json'}
                </span>
                <span>
                  {activeJsonText.split('\n').length.toLocaleString('en-US')} 行
                  · {(new Blob([activeJsonText]).size / 1024).toFixed(1)} KB
                </span>
              </div>
              <pre className="font-mono-num text-xs leading-relaxed text-[#E4EDE9] p-5 overflow-auto max-h-[680px]">
                {activeJsonText}
              </pre>
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-[#DFE2DA] mt-10">
        <div className="max-w-[1200px] mx-auto px-6 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#5A6B64]">
          <span>
            讀經樂｜一起走完全本聖經 · A131 新瓶裝新酒 · 靜態資料集版本 v
            {readingPlan.version}
          </span>
          <span>
            檔案位置：src/data/*.json · db/*.sql · workers/*.ts · wrangler.toml
          </span>
        </div>
      </footer>
    </div>
  );
}
