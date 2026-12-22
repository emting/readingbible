import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  Headphones,
  MessageSquarePlus,
  RefreshCw,
} from 'lucide-react';
import {
  readingPlan,
  type BibleJoyStore,
  type ReadMode,
} from '../hooks/useBibleJoyStore';
import { buildScriptureLinks } from '../utils/bibleLinks';
import { formatChapterIdsRange } from '../utils/verifyDataset';
import { HeroLandscapeArt } from './HeroLandscapeArt';

interface TodayReadingViewProps {
  store: BibleJoyStore;
  activeDayNumber: number;
  onSelectDay: (dayNumber: number) => void;
  onComposeWithRef: (scriptureRef: string) => void;
  onGoJourney: () => void;
}

const READ_MODE_OPTIONS: Array<{ value: ReadMode; label: string }> = [
  { value: 'read', label: '螢幕閱讀' },
  { value: 'audio', label: '有聲聆聽' },
  { value: 'paper', label: '紙本聖經' },
];

export function TodayReadingView({
  store,
  activeDayNumber,
  onSelectDay,
  onComposeWithRef,
  onGoJourney,
}: TodayReadingViewProps) {
  const {
    completedSet,
    chapterLookup,
    bibleProvider,
    progressStats,
    readMode,
    setReadMode,
    toggleChapters,
    isOnline,
    pendingQueueCount,
    isSyncing,
    retrySyncNow,
  } = store;

  const clampedDay = Math.min(119, Math.max(1, activeDayNumber));
  const dayPlan = readingPlan.days[clampedDay - 1];
  const weekPlan = readingPlan.weeks[dayPlan.week_number - 1];
  const todayNum = progressStats.todayNumber;

  const unreadIds = dayPlan.chapter_ids.filter((id) => !completedSet.has(id));
  const doneCount = dayPlan.chapter_ids.length - unreadIds.length;
  const startChapterId = unreadIds[0] ?? dayPlan.chapter_ids[0];
  const startChapter = chapterLookup.get(startChapterId)!;

  const links = buildScriptureLinks(
    startChapter.book_code,
    startChapter.book_name,
    startChapter.chapter_number,
    bibleProvider
  );

  const dayContextLabel =
    clampedDay === todayNum
      ? '今日共讀'
      : clampedDay < todayNum
        ? '回來續讀'
        : '提前閱讀';

  const renderSegment = (
    title: string,
    ids: number[],
    completeButtonText: string
  ) => {
    const todoInHalf = ids.filter((id) => !completedSet.has(id));
    const firstBookId = chapterLookup.get(ids[0])?.book_id;
    const isCrossBookHalf = ids.some(
      (id) => chapterLookup.get(id)?.book_id !== firstBookId
    );

    return (
      <div className="border-t border-[#d9e1d9] pt-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-bold text-[#9a472e] mr-2">
              {title}（{ids.length} 章）
            </span>
            <strong className="text-base text-[#133e37]">
              {formatChapterIdsRange(ids, chapterLookup)}
            </strong>
          </div>
          {todoInHalf.length > 0 ? (
            <button
              type="button"
              onClick={() => toggleChapters(todoInHalf, 'check')}
              className="min-h-[44px] px-3 text-sm font-semibold text-[#1f604e] hover:underline cursor-pointer whitespace-nowrap"
            >
              {completeButtonText}
            </button>
          ) : (
            <span className="text-sm font-medium text-[#1f604e]">已完成</span>
          )}
        </div>

        {/* 跨代友善逐章勾選按鈕：觸控區至少 48px，跨卷顯示完整書名，已完成必帶 ✓ */}
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
          {ids.map((cid) => {
            const ch = chapterLookup.get(cid)!;
            const isChecked = completedSet.has(cid);
            const fullLabel = `${ch.book_name} ${ch.chapter_number} ${ch.unit}`;

            return (
              <button
                key={cid}
                type="button"
                aria-label={`${fullLabel}，${isChecked ? '已讀完，再點一次取消勾選' : '尚未勾選，點擊記為已讀'}`}
                aria-pressed={isChecked}
                onClick={() =>
                  toggleChapters([cid], isChecked ? 'uncheck' : 'check')
                }
                className={`relative min-h-[54px] px-2.5 py-2 rounded-xl border font-serif-tc transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#bb6b3f] active:scale-[0.98] ${
                  isChecked
                    ? 'bg-[#1f604e] border-[#1f604e] text-white'
                    : 'bg-white border-[#cfd8cf] text-[#133e37] hover:border-[#1f604e] hover:bg-[#f0f6ee]'
                }`}
              >
                {isChecked && (
                  <Check
                    className="w-4 h-4 absolute left-2 top-2 shrink-0"
                    aria-hidden="true"
                  />
                )}
                {isCrossBookHalf && (
                  <span
                    className={`text-xs font-sans leading-tight text-center ${
                      isChecked ? 'text-[#e3f1e8]' : 'text-[#536b62]'
                    }`}
                  >
                    {ch.book_name}
                  </span>
                )}
                <span className="font-mono-num text-lg font-bold leading-none">
                  {ch.chapter_number}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* 當日經文 Hero */}
      <section className="relative isolate overflow-hidden bg-[#f4eddb] rounded-2xl px-6 py-7 pb-36 md:px-9 md:py-8 md:pb-8 min-h-[245px] flex items-center">
        <HeroLandscapeArt />
        <div className="relative z-10 max-w-xl space-y-3">
          <p className="text-sm font-bold text-[#9a472e]">
            {dayContextLabel} · 第 {clampedDay} 天 · 第 {dayPlan.week_number}{' '}
            週 {weekPlan.week_theme}
          </p>
          <h1 className="font-serif-tc text-2xl sm:text-4xl font-bold text-[#133e37] leading-tight text-balance">
            {dayPlan.display_range}
          </h1>
          <p className="text-base text-[#355249] leading-relaxed">
            {dayPlan.observation_prompt}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <a
              href={links.readUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2.5 rounded-xl bg-[#1f604e] text-white font-semibold text-base hover:bg-[#12483a] transition-colors"
            >
              <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
              {unreadIds.length > 0 ? '閱讀經文' : '重讀經文'}
            </a>
            <a
              href={links.audioUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2.5 rounded-xl bg-[#fffefa] text-[#133e37] border border-[#ccd5c5] font-semibold text-base hover:border-[#1f604e] hover:bg-[#f0f6ee] transition-colors"
            >
              <Headphones className="w-4 h-4 shrink-0" aria-hidden="true" />
              聆聽聖經
            </a>
          </div>
        </div>
      </section>

      {/* 離線與樂觀佇列狀態條（僅在離線或有待同步項目時柔和顯示） */}
      {(!isOnline || pendingQueueCount > 0) && (
        <div className="bg-[#faf4e8] border border-[#e3d2b0] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-[#7a4a1a]">
          <div className="flex items-center gap-2">
            <CloudOff className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {!isOnline
                ? `目前已離線：您的勾選紀錄已暫存於本機（待同步 ${pendingQueueCount} 筆），恢復連線後會自動同步。`
                : `正在背景同步 ${pendingQueueCount} 筆離線暫存紀錄至雲端…`}
            </span>
          </div>
          {isOnline && (
            <button
              type="button"
              onClick={() => void retrySyncNow()}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg bg-white border border-[#d6c29d] font-semibold text-xs text-[#133e37] hover:border-[#1f604e] cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              立即同步
            </button>
          )}
        </div>
      )}

      {/* 主要互動區 + 側邊快速導航 */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.75fr)_minmax(300px,1fr)] gap-6 items-start">
        <div className="bg-white border border-[#d9e1d9] rounded-2xl p-6 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-serif-tc text-2xl font-bold text-[#133e37]">
              {unreadIds.length > 0 ? '記下讀到的地方' : '這一段都讀完了'}
            </h2>
            <span className="font-mono-num text-base font-bold text-[#1f604e]">
              {doneCount} / {dayPlan.chapter_ids.length} 章
            </span>
          </div>

          <p className="text-sm text-[#536b62]">
            {unreadIds.length > 0
              ? `外部經文將從「${startChapter.book_name} ${startChapter.chapter_number} ${startChapter.unit}」開始，讀完或聽完再點下方章節即可。點已勾章節可取消。`
              : '本日每一章都已記下；若不小心誤勾，直接點一下對應章節即可取消。'}
          </p>

          {/* 登記方式選擇（紙本、螢幕、音訊等值） */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[#536b62]">
              本次讀經方式（皆等值計入）：
            </span>
            <div
              role="radiogroup"
              aria-label="本次讀經方式"
              className="inline-flex items-center p-1 bg-[#eff3ee] rounded-xl"
            >
              {READ_MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={readMode === opt.value}
                  onClick={() => setReadMode(opt.value)}
                  className={`min-h-[38px] px-3 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    readMode === opt.value
                      ? 'bg-white text-[#133e37] shadow-xs'
                      : 'text-[#536b62] hover:text-[#133e37]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {dayPlan.pace_note && (
            <div className="bg-[#faf4e8] rounded-xl px-4 py-3.5 text-sm text-[#7a4a1a] leading-relaxed">
              <strong className="font-semibold">篇幅彈性提醒：</strong>
              {dayPlan.pace_note}
            </div>
          )}

          {/* 早段與晚段雙段切分 */}
          {renderSegment('早段', dayPlan.morning_chapters, '早段已讀完')}
          {renderSegment('晚段', dayPlan.evening_chapters, '晚段已讀完')}

          {/* 底部動作列 */}
          <div className="border-t border-[#d9e1d9] pt-5 flex flex-wrap items-center justify-between gap-3">
            {unreadIds.length > 0 ? (
              <button
                type="button"
                onClick={() => toggleChapters(unreadIds, 'check')}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#1f604e] text-white font-semibold text-sm hover:bg-[#12483a] transition-colors cursor-pointer"
              >
                已讀完這 {dayPlan.chapter_ids.length} 章
              </button>
            ) : progressStats.isFinisher ? (
              <span className="font-serif-tc text-base font-bold text-[#1f604e]">
                全本 1,189 章已圓滿讀完！
              </span>
            ) : clampedDay === 119 && progressStats.firstMissedDay !== null ? (
              <button
                type="button"
                onClick={() => onSelectDay(progressStats.firstMissedDay!)}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#1f604e] text-white font-semibold text-sm hover:bg-[#12483a] transition-colors cursor-pointer"
              >
                前往最後尚未補齊的第 {progressStats.firstMissedDay} 天
              </button>
            ) : (
              <span className="text-sm text-[#536b62]">
                今天可以安心停在這裡。
              </span>
            )}

            <button
              type="button"
              onClick={() => onComposeWithRef(dayPlan.display_range)}
              className="inline-flex items-center gap-2 min-h-[46px] px-4 py-2 rounded-xl text-sm font-semibold text-[#1f604e] hover:bg-[#eef5ee] transition-colors cursor-pointer"
            >
              <MessageSquarePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
              記下或分享一句
            </button>
          </div>

          {/* 上一日／回到今日／下一日 */}
          <div className="border-t border-[#e8eee8] pt-4 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={clampedDay <= 1}
              onClick={() => onSelectDay(clampedDay - 1)}
              className="inline-flex items-center gap-1 min-h-[44px] px-3 rounded-xl border border-[#d9e1d9] text-sm font-medium text-[#133e37] hover:border-[#1f604e] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              第 {Math.max(1, clampedDay - 1)} 天
            </button>

            {clampedDay !== todayNum && (
              <button
                type="button"
                onClick={() => onSelectDay(todayNum)}
                className="min-h-[44px] px-3 text-sm font-semibold text-[#9a472e] hover:underline cursor-pointer"
              >
                回今日共讀（第 {todayNum} 天）
              </button>
            )}

            <button
              type="button"
              disabled={clampedDay >= 119}
              onClick={() => onSelectDay(clampedDay + 1)}
              className="inline-flex items-center gap-1 min-h-[44px] px-3 rounded-xl border border-[#d9e1d9] text-sm font-medium text-[#133e37] hover:border-[#1f604e] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              第 {Math.min(119, clampedDay + 1)} 天
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 右側：僅自己可見的進度摘要與本週聚會引導 */}
        <aside className="space-y-5">
          <div className="bg-[#e9f0e5] rounded-2xl p-6 space-y-3">
            <div className="flex items-baseline justify-between">
              <h3 className="font-serif-tc text-lg font-bold text-[#133e37]">
                我的全本累積
              </h3>
              <span className="text-xs text-[#536b62]">僅自己可見</span>
            </div>
            <p className="font-mono-num text-2xl font-bold text-[#133e37]">
              {progressStats.totalCompleted.toLocaleString('en-US')} ／ 1,189 章
            </p>
            <div className="h-2 bg-[#d5e3d6] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#36755d] rounded-full transition-all duration-200"
                style={{ width: `${progressStats.completionPercent}%` }}
              />
            </div>
            <div className="flex justify-between text-xs text-[#536b62] font-mono-num">
              <span>已完成 {progressStats.completionPercent}%</span>
              <span>
                {progressStats.missedCount > 0
                  ? `過去尚有 ${progressStats.missedCount} 章`
                  : '無過去缺口'}
              </span>
            </div>
            {progressStats.firstMissedDay !== null &&
              progressStats.firstMissedDay !== clampedDay && (
                <button
                  type="button"
                  onClick={() => onSelectDay(progressStats.firstMissedDay!)}
                  className="w-full min-h-[44px] mt-1 rounded-xl bg-white text-[#133e37] border border-[#c9d6c9] text-sm font-semibold hover:border-[#1f604e] cursor-pointer"
                >
                  接續最早未讀（第 {progressStats.firstMissedDay} 天）
                </button>
              )}
            {progressStats.missedCount > 0 && (
              <div className="grid gap-2">
                <button
                  type="button"
                  className="rounded-xl border border-[#1f604e] bg-white px-4 py-3 font-semibold text-[#12483a]"
                  onClick={() => {
                    if (window.confirm('確定把先前的章節全部標記為讀過嗎？')) {
                      toggleChapters(progressStats.missedChapterIds, 'check');
                    }
                  }}
                >
                  我都讀過了，一次補勾
                </button>
                <button
                  type="button"
                  className="rounded-xl border border-[#1f604e] bg-white px-4 py-3 font-semibold text-[#12483a]"
                  onClick={() => {
                    const daysLeft = Math.max(1, 133 - progressStats.todayNumber + 1);
                    store.setPreferredExtraChapters(
                      Math.min(10, Math.ceil(progressStats.missedCount / daysLeft))
                    );
                  }}
                >
                  平均分到剩下的日子
                </button>
              </div>
            )}
          </div>

          <div className="bg-white border border-[#d9e1d9] rounded-2xl p-6 space-y-3">
            <p className="text-xs font-bold text-[#9a472e]">
              第 {weekPlan.week_number} 週聚會分享主題
            </p>
            <h3 className="font-serif-tc text-lg font-bold text-[#133e37]">
              {weekPlan.week_theme}
            </h3>
            <p className="text-sm text-[#3f5950] leading-relaxed">
              {weekPlan.weekly_topic}
            </p>
            <button
              type="button"
              onClick={onGoJourney}
              className="min-h-[44px] px-1 text-sm font-semibold text-[#1f604e] hover:underline cursor-pointer"
            >
              展開全本 17 週總覽
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
