import { useState } from 'react';
import {
  Check,
  Copy,
  FileDown,
  Lock,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  PILOT_PROFILES,
  readingPlan,
  SHARE_TYPE_META,
  type BibleJoyStore,
  type FontScale,
  type PilotProfileId,
} from '../hooks/useBibleJoyStore';
import {
  BIBLE_PROVIDERS,
  getReadingSchedulePdfUrl,
  type BibleProviderId,
} from '../utils/bibleLinks';
import { PWAInstallButton } from './PWAInstallButton';

interface MyAndLeaderViewProps {
  store: BibleJoyStore;
  initialSubTab?: 'notes' | 'settings' | 'leader';
  onGoJourney: () => void;
}

const FONT_SCALE_OPTIONS: Array<{ value: FontScale; label: string; sample: string }> = [
  { value: 'standard', label: '標準（16px）', sample: '日常適中' },
  { value: 'comfortable', label: '舒適（18px）', sample: '輕鬆好讀' },
  { value: 'large', label: '大字（20px）', sample: '長輩友善' },
  { value: 'xlarge', label: '特大字（24px）', sample: '看得更清楚' },
];

export function MyAndLeaderView({
  store,
  initialSubTab = 'notes',
  onGoJourney,
}: MyAndLeaderViewProps) {
  const {
    profile,
    profileId,
    switchProfile,
    resetCurrentScenario,
    privateNotes,
    removePrivateNote,
    progressStats,
    reflection,
    setReflection,
    fontScale,
    setFontScale,
    bibleProvider,
    setBibleProvider,
    preferredExtraChapters,
    setPreferredExtraChapters,
    leaderCareFeed,
    acceptCareRequestAsLeader,
    showToast,
  } = store;

  const isLeader = profile.role === 'leader';
  const [subTab, setSubTab] = useState<'notes' | 'settings' | 'leader'>(
    initialSubTab === 'leader' && !isLeader ? 'notes' : initialSubTab
  );
  const [guideWeek, setGuideWeek] = useState<number>(
    Math.min(17, Math.max(1, Math.ceil(progressStats.todayNumber / 7)))
  );
  const [copiedLine, setCopiedLine] = useState(false);

  const effectiveTab = subTab === 'leader' && !isLeader ? 'notes' : subTab;
  const weekPlan = readingPlan.weeks[guideWeek - 1];
  const lineInvitationCopy = `讀經樂第 ${weekPlan.week_number} 週（${weekPlan.week_theme}），本週從${weekPlan.display_range}。每天可分早晚兩段讀或聽；若中間停了，今天就先跟大家讀同一段，先前的部分網頁會替你留著。本週聚會邀請大家：${weekPlan.weekly_topic}也可以只來聽。`;

  const pdfInfo = getReadingSchedulePdfUrl();

  async function handleCopyLineCopy() {
    try {
      await navigator.clipboard.writeText(lineInvitationCopy);
      setCopiedLine(true);
      showToast('已複製本週 LINE 邀請文案');
      window.setTimeout(() => setCopiedLine(false), 2000);
    } catch {
      showToast('請長按上方文字手動複製');
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <p className="text-sm font-bold text-[#9a472e]">
          {profile.displayName} · {profile.groupCode} {profile.groupName} ·{' '}
          {profile.teamName}
          {isLeader ? ' · 小組長' : ''}
        </p>
        <h1 className="font-serif-tc text-3xl font-bold text-[#133e37]">
          {effectiveTab === 'leader' ? '帶領者陪伴中心' : '我的收藏與設定'}
        </h1>
        <p className="text-base text-[#536b62]">
          {effectiveTab === 'leader'
            ? '全本進度留給個人。這裡只呈現組員主動提出的陪讀請求與公開分享，讓陪伴回到人本身。'
            : '您的私人筆記、完賽回顧與閱讀偏好都只留給自己。'}
        </p>
      </div>

      {/* 子分頁切換（帶領者陪伴中心僅對 role === 'leader' 顯示） */}
      <div
        role="tablist"
        aria-label="我的與帶領功能切換"
        className="inline-flex flex-wrap items-center p-1 bg-[#e8eee7] rounded-xl"
      >
        <button
          type="button"
          role="tab"
          aria-selected={effectiveTab === 'notes'}
          onClick={() => setSubTab('notes')}
          className={`min-h-[44px] px-4 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
            effectiveTab === 'notes'
              ? 'bg-white text-[#133e37] shadow-xs'
              : 'text-[#536b62] hover:text-[#133e37]'
          }`}
        >
          我的私人筆記（{privateNotes.length}）
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={effectiveTab === 'settings'}
          onClick={() => setSubTab('settings')}
          className={`min-h-[44px] px-4 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
            effectiveTab === 'settings'
              ? 'bg-white text-[#133e37] shadow-xs'
              : 'text-[#536b62] hover:text-[#133e37]'
          }`}
        >
          閱讀偏好與跨代設定
        </button>
        {isLeader && (
          <button
            type="button"
            role="tab"
            aria-selected={effectiveTab === 'leader'}
            onClick={() => setSubTab('leader')}
            className={`min-h-[44px] px-4 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              effectiveTab === 'leader'
                ? 'bg-[#1f604e] text-white shadow-xs'
                : 'text-[#1f604e] hover:text-[#133e37]'
            }`}
          >
            帶領者陪伴中心
          </button>
        )}
      </div>

      {/* 子頁 1：我的私人筆記 + 1,189 章私人完賽回顧 */}
      {effectiveTab === 'notes' && (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.65fr)_minmax(300px,1fr)] gap-6 items-start">
          <section className="bg-white border border-[#d9e1d9] rounded-2xl p-6 sm:p-7 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#1f604e]" aria-hidden="true" />
                <h2 className="font-serif-tc text-xl font-bold text-[#133e37]">
                  我的私人筆記
                </h2>
              </div>
              <span className="text-xs text-[#536b62]">
                僅自己可見 · 小組長與隊友無法查閱
              </span>
            </div>

            {privateNotes.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#536b62]">
                目前還沒有私人筆記。可在「小隊同行」頁選「僅自己可見」安心記下任何心得或禱告。
              </p>
            ) : (
              <div className="divide-y divide-[#e4eae4]">
                {privateNotes.map((note) => (
                  <article
                    key={note.note_id}
                    className="py-4 first:pt-1 last:pb-1 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-[#536b62]">
                      <span>
                        {SHARE_TYPE_META[note.note_type].label}
                        {note.scripture_ref ? ` · ${note.scripture_ref}` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => removePrivateNote(note.note_id)}
                        className="inline-flex items-center gap-1 min-h-[36px] px-2 text-[#9a472e] hover:underline cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        移除
                      </button>
                    </div>
                    <p className="text-base text-[#133e37] leading-relaxed whitespace-pre-wrap">
                      {note.content}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* 私人完賽回顧（走完 1,189 章開啟完整填寫，未完賽前亦可預覽） */}
          <aside className="bg-[#faf4e8] border border-[#e6dcc8] rounded-2xl p-6 space-y-4">
            <div className="space-y-1">
              <p className="text-xs font-bold text-[#9a472e]">
                讀完全本以後，想帶走的事
              </p>
              <h2 className="font-serif-tc text-xl font-bold text-[#133e37]">
                私人完賽回顧
              </h2>
              <p className="text-sm text-[#536b62]">
                {progressStats.isFinisher
                  ? '您已完整讀過 1,189 章聖經！這份回顧僅自己保存，不會自動公開。'
                  : `目前已完成 ${progressStats.totalCompleted} / 1,189 章（尚有 ${progressStats.remainingChapters} 章）。走完全本後將完整開啟，感恩聚會不設完賽門檻，歡迎一起參加！`}
              </p>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1 text-xs font-semibold text-[#536b62]">
                我還想回去重讀的一段經文
                <input
                  type="text"
                  disabled={!progressStats.isFinisher}
                  value={reflection.revisitVerse}
                  onChange={(e) =>
                    setReflection({ ...reflection, revisitVerse: e.target.value })
                  }
                  placeholder={
                    progressStats.isFinisher
                      ? '例如：詩篇 23 篇、羅馬書 8 章'
                      : '讀完 1,189 章後開啟填寫'
                  }
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#dfd2bc] bg-white text-sm text-[#133e37] disabled:bg-[#f2ece0] disabled:text-[#86928c]"
                />
              </label>

              <label className="block space-y-1 text-xs font-semibold text-[#536b62]">
                我想感謝的一位同行者
                <input
                  type="text"
                  disabled={!progressStats.isFinisher}
                  value={reflection.gratefulPerson}
                  onChange={(e) =>
                    setReflection({
                      ...reflection,
                      gratefulPerson: e.target.value,
                    })
                  }
                  placeholder={
                    progressStats.isFinisher
                      ? '寫下曾陪伴或鼓勵您的人'
                      : '讀完 1,189 章後開啟填寫'
                  }
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#dfd2bc] bg-white text-sm text-[#133e37] disabled:bg-[#f2ece0] disabled:text-[#86928c]"
                />
              </label>

              <label className="block space-y-1 text-xs font-semibold text-[#536b62]">
                我願意付諸行動的一件事
                <textarea
                  rows={2}
                  disabled={!progressStats.isFinisher}
                  value={reflection.actionCommitment}
                  onChange={(e) =>
                    setReflection({
                      ...reflection,
                      actionCommitment: e.target.value,
                    })
                  }
                  placeholder={
                    progressStats.isFinisher
                      ? '把一段經文帶進日常的小行動'
                      : '讀完 1,189 章後開啟填寫'
                  }
                  className="w-full p-3 rounded-xl border border-[#dfd2bc] bg-white text-sm text-[#133e37] disabled:bg-[#f2ece0] disabled:text-[#86928c]"
                />
              </label>
            </div>
          </aside>
        </div>
      )}

      {/* 子頁 2：跨代友善閱讀偏好、外部經文來源與 A131 試行情境切換 */}
      {effectiveTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <section className="bg-white border border-[#d9e1d9] rounded-2xl p-6 sm:p-7 space-y-6">
            <div className="space-y-2">
              <h2 className="font-serif-tc text-xl font-bold text-[#133e37]">
                跨代友善字級調整
              </h2>
              <p className="text-sm text-[#536b62]">
                為青年至長輩打造舒適閱讀體驗，點擊後立即調整全站字體大小。
              </p>
              <div className="grid grid-cols-3 gap-2.5 pt-1">
                {FONT_SCALE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={fontScale === opt.value}
                    onClick={() => setFontScale(opt.value)}
                    className={`min-h-[58px] p-3 rounded-xl border text-center transition-colors cursor-pointer ${
                      fontScale === opt.value
                        ? 'bg-[#1f604e] border-[#1f604e] text-white'
                        : 'bg-white border-[#cfd8cf] text-[#133e37] hover:border-[#1f604e]'
                    }`}
                  >
                    <span className="block text-sm font-semibold">
                      {opt.label}
                    </span>
                    <span
                      className={`block text-xs mt-0.5 ${
                        fontScale === opt.value
                          ? 'text-[#dcece2]'
                          : 'text-[#536b62]'
                      }`}
                    >
                      {opt.sample}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[#e4eae4] pt-5 space-y-2">
              <h3 className="font-serif-tc text-lg font-bold text-[#133e37]">
                智慧補讀每日建議章數
              </h3>
              <p className="text-sm text-[#536b62]">
                中斷後歸隊時，除了今天跟大家讀的經文，系統預設額外為您切出 2 章補讀；您可隨時調整或暫停補讀試算。
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {[0, 1, 2, 3, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={preferredExtraChapters === n}
                    onClick={() => setPreferredExtraChapters(n)}
                    className={`min-h-[44px] px-4 rounded-xl border text-sm font-semibold cursor-pointer ${
                      preferredExtraChapters === n
                        ? 'bg-[#1f604e] border-[#1f604e] text-white'
                        : 'bg-white border-[#cfd8cf] text-[#133e37] hover:border-[#1f604e]'
                    }`}
                  >
                    {n === 0 ? '先跟今天（0 章）' : `每次 ${n} 章`}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[#e4eae4] pt-5 space-y-2.5">
              <h3 className="font-serif-tc text-lg font-bold text-[#133e37]">
                外部聖經與有聲連結來源
              </h3>
              <p className="text-sm text-[#536b62]">
                選擇您最習慣的和合本線上平台，點擊「閱讀經文」時自動帶入對應章節。
              </p>
              <div className="space-y-2">
                {(Object.keys(BIBLE_PROVIDERS) as BibleProviderId[]).map(
                  (pid) => {
                    const p = BIBLE_PROVIDERS[pid];
                    return (
                      <label
                        key={pid}
                        className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                          bibleProvider === pid
                            ? 'bg-[#eef5ee] border-[#1f604e]'
                            : 'bg-white border-[#dce3dc] hover:border-[#1f604e]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="bible-provider"
                          checked={bibleProvider === pid}
                          onChange={() => setBibleProvider(pid)}
                          className="mt-1 w-5 h-5 accent-[#1f604e]"
                        />
                        <div className="space-y-0.5">
                          <span className="block text-sm font-semibold text-[#133e37]">
                            {p.label}
                          </span>
                          <span className="block text-xs text-[#536b62]">
                            {p.description}
                          </span>
                        </div>
                      </label>
                    );
                  }
                )}
              </div>
            </div>
          </section>

          <section className="space-y-5">
            {/* A131 試行體驗身分切換（方便同工與開發者驗收不同情境與權限隔離） */}
            <div className="bg-white border border-[#d9e1d9] rounded-2xl p-6 sm:p-7 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-serif-tc text-xl font-bold text-[#133e37]">
                  A131 試行情境與角色體驗
                </h2>
                <button
                  type="button"
                  onClick={resetCurrentScenario}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 text-xs font-semibold text-[#1f604e] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  重設目前進度
                </button>
              </div>
              <p className="text-sm text-[#536b62]">
                切換體驗帳號即可實地檢驗「中斷後歸隊補讀」、「1,188/1,189 章完賽與取消撤回」以及「小組長陪伴中心隱私隔離」。
              </p>

              <div className="space-y-2.5">
                {(Object.keys(PILOT_PROFILES) as PilotProfileId[]).map((pid) => {
                  const item = PILOT_PROFILES[pid];
                  const active = profileId === pid;
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => switchProfile(pid)}
                      className={`w-full min-h-[58px] p-4 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                        active
                          ? 'bg-[#e9f0e5] border-[#1f604e]'
                          : 'bg-[#fcfcf9] border-[#dce3dc] hover:border-[#1f604e]'
                      }`}
                    >
                      <div>
                        <p className="text-base font-bold text-[#133e37]">
                          {item.displayName}{' '}
                          <span className="text-xs font-normal text-[#536b62]">
                            · {item.role === 'leader' ? '小組長' : '組員'}
                          </span>
                        </p>
                        <p className="text-xs text-[#536b62] mt-0.5">
                          {item.scenarioLabel}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-[#1f604e] whitespace-nowrap">
                        {active ? '目前使用中' : '切換'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* PWA 加入主畫面與 R2 共讀表下載 */}
            <div className="bg-[#faf4e8] border border-[#e6dcc8] rounded-2xl p-6 space-y-4">
              <h3 className="font-serif-tc text-lg font-bold text-[#133e37]">
                手機桌面化與紙本共讀表
              </h3>
              <p className="text-sm text-[#536b62]">
                將「讀經樂」加到 iPhone / Android 手機主畫面，無需下載安裝檔即可全螢幕離線開啟；亦不推播任何催讀通知。
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <PWAInstallButton />
                <a
                  href={pdfInfo.url}
                  target="_blank"
                  rel="noreferrer"
                  download="讀經樂_17週雙段共讀表.pdf"
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#d0d7c7] text-sm font-semibold text-[#133e37] hover:border-[#1f604e]"
                >
                  <FileDown className="w-4 h-4 shrink-0" aria-hidden="true" />
                  下載共讀表 PDF
                </a>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* 子頁 3：帶領者陪伴中心（嚴格僅限 role === 'leader'，零組員進度與零私人筆記） */}
      {effectiveTab === 'leader' && isLeader && leaderCareFeed && (
        <div className="space-y-6">
          <div className="bg-[#e9f0e5] rounded-2xl px-5 py-4 flex items-start gap-3 text-sm text-[#133e37]">
            <ShieldCheck
              className="w-5 h-5 text-[#1f604e] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p className="leading-relaxed">
              <strong>牧養隱私邊界已鎖定：</strong>
              本陪伴中心對應後端 <code className="font-mono-num">v_leader_care_feed</code>，僅彙整組員主動提出的陪讀請求、公開的陪讀與代禱需要，以及尚無回覆的小隊留言；絕不顯示任何組員的已讀章數、漏讀天數、最後上線時間或私人筆記。
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.65fr)_minmax(310px,1fr)] gap-6 items-start">
            <div className="space-y-6">
              {/* 1. 主動陪讀請求 */}
              <section className="bg-white border border-[#d9e1d9] rounded-2xl p-6 space-y-4">
                <div className="flex items-baseline justify-between">
                  <h2 className="font-serif-tc text-xl font-bold text-[#133e37]">
                    主動提出的陪讀請求
                  </h2>
                  <span className="font-mono-num text-sm text-[#536b62]">
                    {leaderCareFeed.openCareRequests.length} 筆
                  </span>
                </div>

                {leaderCareFeed.openCareRequests.length === 0 ? (
                  <p className="text-sm text-[#536b62]">
                    目前沒有待處理的陪讀聯絡請求。
                  </p>
                ) : (
                  <div className="divide-y divide-[#e4eae4]">
                    {leaderCareFeed.openCareRequests.map((req) => (
                      <div
                        key={req.request_id}
                        className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <p className="text-base font-bold text-[#133e37]">
                            {req.member_display_name} ·{' '}
                            <span className="text-sm font-normal text-[#536b62]">
                              {req.team_name}
                            </span>
                          </p>
                          <p className="text-sm text-[#3f5950]">
                            {req.note_from_requester}
                          </p>
                          <p className="text-xs text-[#9a472e]">
                            方便聯絡時段：{req.preferred_contact_window}
                          </p>
                        </div>
                        {req.status === 'accepted' ? (
                          <span className="text-sm font-semibold text-[#1f604e] whitespace-nowrap">
                            ✓ 已由帶領者接手
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              acceptCareRequestAsLeader(req.request_id)
                            }
                            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1f604e] text-white text-sm font-semibold hover:bg-[#12483a] cursor-pointer whitespace-nowrap shrink-0"
                          >
                            我來接手聯絡
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* 2. 公開陪讀與代禱 + 尚無回覆的小隊分享 */}
              <section className="bg-white border border-[#d9e1d9] rounded-2xl p-6 space-y-4">
                <div className="flex items-baseline justify-between">
                  <h2 className="font-serif-tc text-xl font-bold text-[#133e37]">
                    需要回應的公開分享（陪讀、代禱與零回覆）
                  </h2>
                  <span className="font-mono-num text-sm text-[#536b62]">
                    {leaderCareFeed.companionAndPrayer.length +
                      leaderCareFeed.unansweredShares.length}{' '}
                    則
                  </span>
                </div>

                {[
                  ...leaderCareFeed.companionAndPrayer,
                  ...leaderCareFeed.unansweredShares,
                ].length === 0 ? (
                  <p className="text-sm text-[#536b62]">
                    本週所有公開留言皆已獲得溫暖回應。
                  </p>
                ) : (
                  <div className="divide-y divide-[#e4eae4]">
                    {[
                      ...leaderCareFeed.companionAndPrayer,
                      ...leaderCareFeed.unansweredShares,
                    ].map((item) => (
                      <article
                        key={item.share_id}
                        className="py-4 first:pt-1 last:pb-1 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#536b62]">
                          <span>
                            <strong className="text-sm text-[#133e37] mr-1.5">
                              {item.author_display_name}
                            </strong>
                            {SHARE_TYPE_META[item.share_type].label}
                            {item.scripture_ref
                              ? ` · ${item.scripture_ref}`
                              : ''}
                          </span>
                          <span className="text-[#9a472e]">
                            {item.replies.length === 0
                              ? '尚無同行者回覆'
                              : `已有 ${item.replies.length} 則回應`}
                          </span>
                        </div>
                        <p className="text-sm text-[#133e37] leading-relaxed">
                          {item.content}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </section>

              {/* 3. 牧養常見情境應對參考（來自原原型） */}
              <section className="bg-white border border-[#d9e1d9] rounded-2xl p-6 space-y-2">
                <h2 className="font-serif-tc text-xl font-bold text-[#133e37] mb-2">
                  牧養常見情境應對參考
                </h2>
                <details
                  open
                  className="border-t border-[#e4eae4] py-3 text-sm text-[#3f5950]"
                >
                  <summary className="font-bold text-[#133e37] cursor-pointer py-1">
                    有人說「落後太多，我不想繼續了」
                  </summary>
                  <p className="mt-2 leading-relaxed">
                    「謝謝你願意說。今天我們可以只聽一章。之前讀過的都還在，其他的慢慢接。你若願意，我這週可以陪你一起聽。」
                  </p>
                </details>
                <details className="border-t border-[#e4eae4] py-3 text-sm text-[#3f5950]">
                  <summary className="font-bold text-[#133e37] cursor-pointer py-1">
                    讀不懂律法、家譜或異象
                  </summary>
                  <p className="mt-2 leading-relaxed">
                    「先找一個重複的字、一個名字，或記一處想再查的經文。這週我也有一段沒讀懂，我們一起留到聚會再看。」
                  </p>
                </details>
                <details className="border-t border-[#e4eae4] py-3 text-sm text-[#3f5950]">
                  <summary className="font-bold text-[#133e37] cursor-pointer py-1">
                    有人分享代禱需要
                  </summary>
                  <p className="mt-2 leading-relaxed">
                    只回應對方願意說的部分。需要轉達前先取得同意。避免在共讀群裡追問細節或代替本人作見證。
                  </p>
                </details>
                <details className="border-t border-[#e4eae4] py-3 text-sm text-[#3f5950]">
                  <summary className="font-bold text-[#133e37] cursor-pointer py-1">
                    共讀結束還有人沒讀完
                  </summary>
                  <p className="mt-2 leading-relaxed">
                    全員一起聚會，分享一段經文與一件感謝。另留兩週供自願陪讀，之後仍可繼續個人旅程。沒有公開完賽名冊。
                  </p>
                </details>
              </section>
            </div>

            {/* 右側：每週聚會帶領素材與 LINE 週初邀請文案 */}
            <aside className="space-y-5">
              <div className="bg-white border border-[#d9e1d9] rounded-2xl p-6 space-y-4">
                <h2 className="font-serif-tc text-xl font-bold text-[#133e37]">
                  每週聚會帶領素材
                </h2>
                <label className="block space-y-1 text-xs font-semibold text-[#536b62]">
                  選擇週次
                  <select
                    aria-label="選擇帶領週次"
                    value={guideWeek}
                    onChange={(e) => setGuideWeek(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#cfd8cf] bg-white text-sm font-semibold text-[#133e37]"
                  >
                    {readingPlan.weeks.map((w) => (
                      <option key={w.week_number} value={w.week_number}>
                        第 {w.week_number} 週 · {w.week_theme}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="bg-[#faf4e8] rounded-xl p-4 space-y-2.5 text-sm text-[#133e37]">
                  <p className="font-bold text-[#9a472e]">
                    可貼進教會 LINE 群組的週初邀請
                  </p>
                  <p className="leading-relaxed">{lineInvitationCopy}</p>
                </div>

                <div className="flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={handleCopyLineCopy}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#1f604e] text-white text-sm font-semibold hover:bg-[#12483a] cursor-pointer"
                  >
                    {copiedLine ? (
                      <>
                        <Check className="w-4 h-4" aria-hidden="true" />
                        已複製邀請文案
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" aria-hidden="true" />
                        複製本週 LINE 文案
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onGoJourney}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-[#cfd8cf] bg-white text-sm font-semibold text-[#1f604e] hover:border-[#1f604e] cursor-pointer"
                  >
                    檢視本週每日經文表
                  </button>
                </div>
              </div>

              <div className="bg-[#e9f0e5] rounded-2xl p-6 space-y-2.5 text-sm text-[#133e37]">
                <h3 className="font-serif-tc text-base font-bold">
                  每週聚會 15 分鐘建議節奏
                </h3>
                <p>1. 安靜翻看本週經文（2 分鐘）</p>
                <p>2. 自願分享一句亮光或疑問（5 分鐘）</p>
                <p>3. 一起重讀一小段上下文（5 分鐘）</p>
                <p>4. 彼此回應與安靜代禱（3 分鐘）</p>
              </div>
            </aside>
          </div>
        </div>
      )}
    </div>
  );
}
