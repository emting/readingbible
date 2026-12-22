import {
  ArrowRight,
  BookOpen,
  FileDown,
  Headphones,
  RotateCcw,
} from 'lucide-react';
import {
  readingPlan,
  SHARE_TYPE_META,
  type BibleJoyStore,
} from '../hooks/useBibleJoyStore';
import {
  buildScriptureLinks,
  getReadingSchedulePdfUrl,
} from '../utils/bibleLinks';
import { HeroLandscapeArt } from './HeroLandscapeArt';

interface HomeViewProps {
  store: BibleJoyStore;
  onGoToday: (dayNumber?: number) => void;
  onGoJourney: () => void;
  onGoTeam: () => void;
  onGoMyReflection: () => void;
}

export function HomeView({
  store,
  onGoToday,
  onGoJourney,
  onGoTeam,
  onGoMyReflection,
}: HomeViewProps) {
  const {
    profile,
    progressStats,
    completedSet,
    chapterLookup,
    bibleProvider,
    teamShares,
  } = store;

  const todayNumber = Math.min(119, Math.max(1, progressStats.todayNumber));
  const todayPlan = readingPlan.days[todayNumber - 1];
  const todayWeek = readingPlan.weeks[todayPlan.week_number - 1];

  const todayDoneCount = todayPlan.chapter_ids.filter((id) =>
    completedSet.has(id)
  ).length;
  const firstUnreadInToday =
    todayPlan.chapter_ids.find((id) => !completedSet.has(id)) ??
    todayPlan.chapter_ids[0];
  const firstTodayChapter = chapterLookup.get(firstUnreadInToday)!;
  const todayLinks = buildScriptureLinks(
    firstTodayChapter.book_code,
    firstTodayChapter.book_name,
    firstTodayChapter.chapter_number,
    bibleProvider
  );

  const firstCatchUpChapter = progressStats.suggestedChapters[0] ?? null;
  const catchUpLinks = firstCatchUpChapter
    ? buildScriptureLinks(
        firstCatchUpChapter.book_code,
        firstCatchUpChapter.book_name,
        firstCatchUpChapter.chapter_number,
        bibleProvider
      )
    : null;

  const pdfInfo = getReadingSchedulePdfUrl();
  const latestShares = teamShares.slice(0, 2);

  return (
    <div className="space-y-6">
      {/* 溫暖首屏 Hero：比照原型意象，清楚呈現雙軌共讀入口 */}
      <section className="relative isolate overflow-hidden bg-[#f4eddb] rounded-2xl px-6 py-7 pb-36 md:px-9 md:py-9 md:pb-9 min-h-[260px] flex items-center">
        <HeroLandscapeArt />
        <div className="relative z-10 max-w-xl space-y-3">
          <p className="text-sm font-bold text-[#9a472e]">
            {profile.groupCode} {profile.groupName} · 第 {todayNumber} 天 ·{' '}
            {todayWeek.week_theme}
          </p>
          <h1 className="font-serif-tc text-2xl sm:text-4xl font-bold text-[#133e37] leading-tight text-balance">
            {profile.displayName}，平安！一起慢慢走過聖經
          </h1>
          <p className="text-base text-[#355249] leading-relaxed">
            今天先跟小隊讀同一段；若是前幾天忙錄停了下來，先前漏讀的章節系統都替您妥善留著，隨時輕鬆接上。
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onGoToday(todayNumber)}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2.5 rounded-xl bg-[#1f604e] text-white font-semibold text-base hover:bg-[#12483a] transition-colors cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#bb6b3f]"
            >
              今天跟大家讀
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
            {progressStats.firstMissedDay !== null && (
              <button
                type="button"
                onClick={() => onGoToday(progressStats.firstMissedDay!)}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2.5 rounded-xl bg-[#fffefa] text-[#133e37] border border-[#ccd5c5] font-semibold text-base hover:border-[#1f604e] hover:bg-[#f0f6ee] transition-colors cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#bb6b3f]"
              >
                <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                接續我的進度
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 雙軌共讀主區塊 + 個人旅程側欄 */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.75fr)_minmax(310px,1fr)] gap-6 items-start">
        <div className="space-y-5">
          {/* 軌道一：今天跟大家讀（同步共同進度） */}
          <article className="bg-white border border-[#d9e1d9] rounded-2xl p-6 sm:p-7 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-sm font-bold text-[#9a472e]">
                軌道一 · 今天跟大家讀（第 {todayNumber} 天）
              </span>
              <span className="font-mono-num text-sm font-semibold text-[#1f604e]">
                已完成 {todayDoneCount} / {todayPlan.chapter_ids.length} 章
              </span>
            </div>

            <div className="space-y-1.5">
              <h2 className="font-serif-tc text-2xl font-bold text-[#133e37]">
                {todayPlan.display_range}
              </h2>
              <p className="text-base text-[#3f5950]">
                {todayPlan.observation_prompt}
              </p>
            </div>

            {todayPlan.pace_note && (
              <div className="bg-[#faf4e8] rounded-xl px-4 py-3 text-sm text-[#7a4a1a]">
                篇幅貼心提醒：{todayPlan.pace_note}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onGoToday(todayNumber)}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#1f604e] text-white font-semibold text-sm hover:bg-[#12483a] transition-colors cursor-pointer"
              >
                進入逐章勾選
              </button>
              <a
                href={todayLinks.readUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#fffefa] border border-[#d0d7c7] text-[#133e37] font-semibold text-sm hover:border-[#1f604e] hover:bg-[#f0f6ee] transition-colors"
              >
                <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                閱讀經文
              </a>
              <a
                href={todayLinks.audioUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#fffefa] border border-[#d0d7c7] text-[#133e37] font-semibold text-sm hover:border-[#1f604e] hover:bg-[#f0f6ee] transition-colors"
              >
                <Headphones className="w-4 h-4 shrink-0" aria-hidden="true" />
                聆聽聖經
              </a>
            </div>
          </article>

          {/* 軌道二：接續我的進度（智慧補讀，預設每次額外推播 2 章） */}
          <article className="bg-white border border-[#d9e1d9] rounded-2xl p-6 sm:p-7 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-sm font-bold text-[#1f604e]">
                軌道二 · 接續我的進度（智慧補讀 · 僅自己可見）
              </span>
              {progressStats.missedCount > 0 && (
                <span className="font-mono-num text-sm text-[#536b62]">
                  留待續讀 {progressStats.missedCount} 章
                </span>
              )}
            </div>

            {progressStats.missedCount === 0 ? (
              <div className="space-y-2">
                <h2 className="font-serif-tc text-xl font-bold text-[#133e37]">
                  先前進度都已經走完了
                </h2>
                <p className="text-base text-[#536b62]">
                  沒有先前遺漏的章節，今天安心跟著小隊一起讀這一段即可。
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <h2 className="font-serif-tc text-xl font-bold text-[#133e37]">
                    建議今天順手接續：{progressStats.suggestedRange}
                  </h2>
                  <p className="text-base text-[#536b62]">
                    {progressStats.estimatedCatchupDays !== null
                      ? `您先前留有 ${progressStats.missedCount} 章尚未勾選。若每次額外多讀 ${store.preferredExtraChapters} 章，約 ${progressStats.estimatedCatchupDays} 個補讀日就能輕鬆補齊。`
                      : `您目前設定先跟今天進度，先前留下的 ${progressStats.missedCount} 章會一直為您保留，有空再回來接。`}
                  </p>
                </div>

                {/* 直接一鍵勾選今日建議補讀的 2 章 */}
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      store.toggleChapters(progressStats.suggestedIds, 'check')
                    }
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#1f604e] text-white font-semibold text-sm hover:bg-[#12483a] transition-colors cursor-pointer"
                  >
                    已補讀這 {progressStats.suggestedIds.length} 章
                  </button>
                  {catchUpLinks && (
                    <>
                      <a
                        href={catchUpLinks.readUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#fffefa] border border-[#d0d7c7] text-[#133e37] font-semibold text-sm hover:border-[#1f604e] hover:bg-[#f0f6ee] transition-colors"
                      >
                        <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                        開啟補讀經文
                      </a>
                      <a
                        href={catchUpLinks.audioUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#fffefa] border border-[#d0d7c7] text-[#133e37] font-semibold text-sm hover:border-[#1f604e] hover:bg-[#f0f6ee] transition-colors"
                      >
                        <Headphones className="w-4 h-4 shrink-0" aria-hidden="true" />
                        聽這段補讀
                      </a>
                    </>
                  )}
                  {progressStats.firstMissedDay !== null && (
                    <button
                      type="button"
                      onClick={() => onGoToday(progressStats.firstMissedDay!)}
                      className="min-h-[44px] px-2 text-sm font-semibold text-[#1f604e] hover:underline cursor-pointer"
                    >
                      前往第 {progressStats.firstMissedDay} 天頁面
                    </button>
                  )}
                </div>
              </div>
            )}
          </article>

          {/* 離線可印版《17 週雙段共讀表.pdf》Cloudflare R2 下載入口 */}
          <article className="bg-[#faf4e8] border border-[#e6dcc8] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#9a472e]">
                紙本讀經同好必備 · {pdfInfo.sourceLabel}
              </p>
              <h3 className="font-serif-tc text-lg font-bold text-[#133e37]">
                下載《17 週雙段共讀表.pdf》
              </h3>
              <p className="text-sm text-[#536b62]">
                適合列印夾在紙本聖經中，讀完或聽完一段就打勾，與手機進度隨時對照。
              </p>
            </div>
            <a
              href={pdfInfo.url}
              target="_blank"
              rel="noreferrer"
              download="讀經樂_17週雙段共讀表.pdf"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-white border border-[#d0d7c7] text-[#133e37] font-semibold text-sm hover:border-[#1f604e] hover:bg-[#f0f6ee] transition-colors whitespace-nowrap shrink-0"
            >
              <FileDown className="w-4 h-4 shrink-0" aria-hidden="true" />
              下載共讀表 PDF
            </a>
          </article>
        </div>

        {/* 右側欄：僅自己可見的旅程進度 + 小隊溫暖動態預覽（絕無排名與他人進度） */}
        <aside className="space-y-5">
          <div className="bg-[#e9f0e5] rounded-2xl p-6 space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-serif-tc text-xl font-bold text-[#133e37]">
                我的旅程
              </h2>
              <span className="text-xs text-[#536b62]">僅自己可見</span>
            </div>

            <div>
              <p className="text-base text-[#133e37]">
                <span className="font-mono-num text-3xl font-bold text-[#133e37]">
                  {progressStats.totalCompleted.toLocaleString('en-US')}
                </span>{' '}
                ／ 1,189 章
              </p>
              <div
                className="h-2.5 bg-[#d5e3d6] rounded-full mt-3 overflow-hidden"
                role="progressbar"
                aria-valuenow={progressStats.totalCompleted}
                aria-valuemin={0}
                aria-valuemax={1189}
                aria-label="全本聖經閱讀進度"
              >
                <div
                  className="h-full bg-[#36755d] rounded-full transition-all duration-200"
                  style={{ width: `${progressStats.completionPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-[#536b62] mt-2 font-mono-num">
                <span>已讀 {progressStats.completionPercent}%</span>
                <span>尚有 {progressStats.remainingChapters} 章</span>
              </div>
            </div>

            <div className="border-t border-[#d4e0d5] pt-3 flex items-center justify-between text-xs text-[#536b62] font-mono-num">
              <span>舊約 {progressStats.otCompleted} / 929</span>
              <span>新約 {progressStats.ntCompleted} / 260</span>
            </div>

            {progressStats.isFinisher ? (
              <div className="border-t border-[#d4e0d5] pt-4 space-y-2.5">
                <h3 className="font-serif-tc text-lg font-bold text-[#133e37]">
                  全本 1,189 章都讀完了！
                </h3>
                <p className="text-sm text-[#3f5950]">
                  選一段想重讀的經文，記下一位曾陪你走過這段路的人。
                </p>
                <button
                  type="button"
                  onClick={onGoMyReflection}
                  className="w-full min-h-[44px] rounded-xl bg-[#1f604e] text-white text-sm font-semibold hover:bg-[#12483a] transition-colors cursor-pointer"
                >
                  寫下私人完賽回顧
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onGoJourney}
                className="w-full min-h-[44px] rounded-xl bg-white/80 border border-[#cfdcd0] text-[#1f604e] text-sm font-semibold hover:bg-white transition-colors cursor-pointer"
              >
                查看完整 17 週讀經表
              </button>
            )}
          </div>

          {/* 同行小隊近況（零進度、零排名） */}
          <div className="bg-white border border-[#d9e1d9] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif-tc text-xl font-bold text-[#133e37]">
                同行小隊
              </h2>
              <button
                type="button"
                onClick={onGoTeam}
                className="min-h-[44px] px-2 text-sm font-semibold text-[#1f604e] hover:underline cursor-pointer"
              >
                看全部
              </button>
            </div>
            <div className="divide-y divide-[#e8eee8]">
              {latestShares.map((share, idx) => (
                <article key={share.share_id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                  <div className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className={`w-9 h-9 rounded-full grid place-items-center text-sm font-bold shrink-0 ${
                        idx % 2 === 0
                          ? 'bg-[#e7f0e7] text-[#1f604e]'
                          : 'bg-[#f4dfc5] text-[#834022]'
                      }`}
                    >
                      {share.author_display_name[0]}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#133e37]">
                        {share.author_display_name} ·{' '}
                        <span className="font-normal text-[#536b62]">
                          {SHARE_TYPE_META[share.share_type].label}
                        </span>
                      </p>
                      {share.scripture_ref && (
                        <p className="text-xs text-[#536b62]">
                          {share.scripture_ref}
                        </p>
                      )}
                    </div>
                  </div>
                  <p className="text-sm text-[#133e37] leading-relaxed line-clamp-2">
                    {share.content}
                  </p>
                </article>
              ))}
            </div>
            <button
              type="button"
              onClick={onGoTeam}
              className="w-full min-h-[44px] rounded-xl bg-[#f8f8f3] border border-[#d9e1d9] text-sm font-semibold text-[#1f604e] hover:border-[#1f604e] transition-colors cursor-pointer"
            >
              到小隊回應或留下一句
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
