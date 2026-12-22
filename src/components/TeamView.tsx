import { useEffect, useState } from 'react';
import { HeartHandshake, MessageCircle, Send } from 'lucide-react';
import {
  SHARE_TYPE_META,
  type BibleJoyStore,
  type ShareType,
  type ShareVisibility,
} from '../hooks/useBibleJoyStore';

interface TeamViewProps {
  store: BibleJoyStore;
  initialScriptureRef?: string;
  onClearInitialRef?: () => void;
}

const SHARE_TYPES: ShareType[] = [
  'insight',
  'question',
  'life_response',
  'companion',
  'prayer',
  'gratitude',
];

function GroupMilestone() {
  const [message, setMessage] = useState('');
  useEffect(() => {
    const token = window.sessionStorage.getItem('bible-joy:token');
    if (!token || !navigator.onLine) return;
    fetch('/api/team/milestones', { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setMessage(data?.message ?? ''))
      .catch(() => {});
  }, []);
  return message ? (
    <p role="status" className="mb-4 rounded-2xl bg-[#e9f0e5] p-4 text-[#12483a]">
      {message}
    </p>
  ) : null;
}

export function TeamView({
  store,
  initialScriptureRef = '',
  onClearInitialRef,
}: TeamViewProps) {
  const {
    profile,
    teamShares,
    submitShareOrNote,
    withdrawTeamShare,
    toggleShareReaction,
    addShareReply,
    removeShareReply,
    myActiveCareRequest,
    submitCareRequest,
    withdrawCareRequest,
  } = store;

  const [shareType, setShareType] = useState<ShareType>('insight');
  const [visibility, setVisibility] = useState<ShareVisibility>('private');
  const [scriptureRef, setScriptureRef] = useState<string>(initialScriptureRef);
  const [draft, setDraft] = useState<string>('');
  const [filterType, setFilterType] = useState<ShareType | 'all'>('all');
  const [openReplyId, setOpenReplyId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // 主動請帶領者陪讀表單
  const [showCareForm, setShowCareForm] = useState(false);
  const [careWindow, setCareWindow] = useState('平日晚上 20:00–21:30');
  const [careNote, setCareNote] = useState('');

  useEffect(() => {
    if (initialScriptureRef) {
      setScriptureRef(initialScriptureRef);
      onClearInitialRef?.();
    }
  }, [initialScriptureRef, onClearInitialRef]);

  const filteredShares =
    filterType === 'all'
      ? teamShares
      : teamShares.filter((s) => s.share_type === filterType);

  async function handleSubmitShare(e: React.FormEvent) {
    e.preventDefault();
    const ok = await submitShareOrNote({
      share_type: shareType,
      visibility,
      scripture_ref: scriptureRef,
      content: draft,
    });
    if (ok) {
      setDraft('');
      setScriptureRef('');
      setShareType('insight');
      // 送出後安全自動恢復為預設「僅自己可見」
      setVisibility('private');
    }
  }

  function handleSubmitReply(e: React.FormEvent, shareId: string) {
    e.preventDefault();
    const text = replyDrafts[shareId] || '';
    if (addShareReply(shareId, text)) {
      setReplyDrafts((prev) => ({ ...prev, [shareId]: '' }));
      setOpenReplyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <GroupMilestone />
      <div className="space-y-1.5">
        <p className="text-sm font-bold text-[#9a472e]">
          {profile.groupCode} {profile.groupName} · {profile.teamName}
        </p>
        <h1 className="font-serif-tc text-3xl font-bold text-[#133e37]">
          小隊同行
        </h1>
        <p className="text-base text-[#536b62]">
          還沒讀完也能參與。這裡不顯示任何人的閱讀進度或排名，只留給彼此真實的亮光、疑問與陪伴。
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.75fr)_minmax(300px,1fr)] gap-6 items-start">
        <div className="space-y-6">
          {/* 留下一句話（支援 6 種互動類型 + 預設僅自己可見的嚴格分流） */}
          <section className="bg-white border border-[#d9e1d9] rounded-2xl p-6 sm:p-7 space-y-4">
            <div>
              <h2 className="font-serif-tc text-xl font-bold text-[#133e37]">
                留下一句話
              </h2>
              <p className="text-sm text-[#536b62] mt-1">
                預設存成私人筆記，僅您本人可見；若想與小隊同行，請於下方明確選擇分享對象。
              </p>
            </div>

            <form onSubmit={handleSubmitShare} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs font-semibold text-[#536b62]">
                  互動類型
                  <select
                    aria-label="分享類型"
                    value={shareType}
                    onChange={(e) => setShareType(e.target.value as ShareType)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#cfd8cf] bg-white text-sm font-medium text-[#133e37]"
                  >
                    {SHARE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {SHARE_TYPE_META[t].label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1 text-xs font-semibold text-[#536b62]">
                  經文出處（選填）
                  <input
                    type="text"
                    maxLength={100}
                    value={scriptureRef}
                    onChange={(e) => setScriptureRef(e.target.value)}
                    placeholder="例如：出埃及記 16 章"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#cfd8cf] bg-white text-sm text-[#133e37] placeholder:text-[#86978f]"
                  />
                </label>
              </div>

              <label className="block space-y-1 text-xs font-semibold text-[#536b62]">
                想記下或分享的一句話
                <textarea
                  required
                  rows={4}
                  maxLength={visibility === 'private' ? 1000 : 500}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="今天有一句話讓我停了下來……"
                  className="w-full p-3.5 rounded-xl border border-[#cfd8cf] bg-white text-base text-[#133e37] placeholder:text-[#86978f] resize-y"
                />
              </label>

              {visibility !== 'private' && (
                <div className="bg-[#faf4e8] rounded-xl px-4 py-3 text-sm text-[#7a4a1a] leading-relaxed">
                  {visibility === 'team'
                    ? `「${profile.teamName}」成員將看到您的暱稱與內容。`
                    : `${profile.groupCode} 全小組將看到您的暱稱與內容。`}
                  請省略第三人的真實姓名與私事；
                  {shareType === 'prayer'
                    ? '小隊代禱串將於 7 日後自動下架，'
                    : ''}
                  這裡絕不會公開您的個人讀經進度。
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <select
                  aria-label="可見範圍"
                  value={visibility}
                  onChange={(e) =>
                    setVisibility(e.target.value as ShareVisibility)
                  }
                  className="min-h-[46px] px-3.5 py-2 rounded-xl border border-[#cfd8cf] bg-white text-sm font-semibold text-[#133e37]"
                >
                  <option value="private">僅自己可見（存入私人筆記）</option>
                  <option value="team">
                    分享給本小隊（{profile.teamName}）
                  </option>
                  <option value="group">
                    分享給全小組（{profile.groupCode}）
                  </option>
                </select>

                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-[#1f604e] text-white text-sm font-semibold hover:bg-[#12483a] transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {visibility === 'private'
                    ? '存成私人筆記'
                    : visibility === 'group'
                      ? '分享至全小組'
                      : '分享給本小隊'}
                </button>
              </div>
            </form>
          </section>

          {/* 小隊留言串（依 6 種互動類型篩選） */}
          <section className="bg-white border border-[#d9e1d9] rounded-2xl p-6 sm:p-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="font-serif-tc text-xl font-bold text-[#133e37]">
                小隊留言
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFilterType('all')}
                  className={`min-h-[40px] px-3 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    filterType === 'all'
                      ? 'bg-[#1f604e] text-white'
                      : 'bg-[#eff3ee] text-[#536b62] hover:text-[#133e37]'
                  }`}
                >
                  全部
                </button>
                {SHARE_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setFilterType(t)}
                    className={`min-h-[40px] px-3 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      filterType === t
                        ? 'bg-[#1f604e] text-white'
                        : 'bg-[#eff3ee] text-[#536b62] hover:text-[#133e37]'
                    }`}
                  >
                    {SHARE_TYPE_META[t].label}
                  </button>
                ))}
              </div>
            </div>

            {filteredShares.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#536b62]">
                這個分類目前還沒有留言，歡迎寫下第一句分享。
              </p>
            ) : (
              <div className="divide-y divide-[#e2e9e2]">
                {filteredShares.map((share, idx) => {
                  const reactionKind =
                    share.share_type === 'prayer'
                      ? 'pray'
                      : share.share_type === 'companion'
                        ? 'accompany'
                        : 'read';
                  const reacted =
                    reactionKind === 'pray'
                      ? share.reacted_pray
                      : reactionKind === 'accompany'
                        ? share.reacted_accompany
                        : share.reacted_read;
                  const reactionText =
                    SHARE_TYPE_META[share.share_type].reactionLabel;

                  return (
                    <article
                      key={share.share_id}
                      className="py-5 first:pt-1 last:pb-1 space-y-3"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          aria-hidden="true"
                          className={`w-10 h-10 rounded-full grid place-items-center text-base font-bold shrink-0 ${
                            idx % 2 === 0
                              ? 'bg-[#e7f0e7] text-[#1f604e]'
                              : 'bg-[#f4dfc5] text-[#834022]'
                          }`}
                        >
                          {share.author_display_name[0]}
                        </span>
                        <div className="min-w-0">
                          <p className="text-base font-semibold text-[#133e37]">
                            {share.author_display_name}{' '}
                            <span className="text-sm font-normal text-[#536b62]">
                              · {SHARE_TYPE_META[share.share_type].label}
                              {share.visibility === 'group' ? ' · 全小組' : ''}
                            </span>
                          </p>
                          {share.scripture_ref && (
                            <p className="text-xs text-[#536b62]">
                              {share.scripture_ref}
                            </p>
                          )}
                        </div>
                      </div>

                      <p className="text-base text-[#133e37] leading-relaxed whitespace-pre-wrap">
                        {share.content}
                      </p>

                      {share.share_type === 'prayer' && (
                        <p className="text-xs text-[#7a4a1a]">
                          小隊代禱串將於 7 日後自動移除，保護彼此隱私。
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2.5 pt-1">
                        {share.is_author ? (
                          <button
                            type="button"
                            onClick={() => withdrawTeamShare(share.share_id)}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#cfd8cf] text-sm font-medium text-[#9a472e] hover:border-[#9a472e] cursor-pointer"
                          >
                            收回分享
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              aria-pressed={reacted}
                              onClick={() =>
                                toggleShareReaction(
                                  share.share_id,
                                  reactionKind
                                )
                              }
                              className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                                reacted
                                  ? 'bg-[#1f604e] border-[#1f604e] text-white'
                                  : 'bg-white border-[#cfd8cf] text-[#133e37] hover:border-[#1f604e]'
                              }`}
                            >
                              {reacted ? `已回應 · ${reactionText}` : reactionText}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setOpenReplyId((curr) =>
                                  curr === share.share_id
                                    ? null
                                    : share.share_id
                                )
                              }
                              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-[#cfd8cf] bg-white text-sm font-medium text-[#133e37] hover:border-[#1f604e] cursor-pointer"
                            >
                              <MessageCircle
                                className="w-4 h-4 shrink-0"
                                aria-hidden="true"
                              />
                              {openReplyId === share.share_id
                                ? '收合'
                                : '回覆一句'}
                            </button>
                          </>
                        )}
                      </div>

                      {/* 簡短回覆串 */}
                      {share.replies.length > 0 && (
                        <div className="space-y-2 pl-4 pt-1">
                          {share.replies.map((rep) => (
                            <div
                              key={rep.reply_id}
                              className="bg-[#f6f9f5] rounded-xl px-4 py-2.5 text-sm text-[#133e37] flex items-start justify-between gap-3"
                            >
                              <p className="leading-relaxed">
                                <strong className="font-semibold text-[#1f604e] mr-2">
                                  {rep.author_display_name}
                                </strong>
                                {rep.content}
                              </p>
                              {rep.is_me && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    removeShareReply(
                                      share.share_id,
                                      rep.reply_id
                                    )
                                  }
                                  className="text-xs text-[#9a472e] hover:underline shrink-0 min-h-[32px] px-1 cursor-pointer"
                                >
                                  收回
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {openReplyId === share.share_id && (
                        <form
                          onSubmit={(e) => handleSubmitReply(e, share.share_id)}
                          className="space-y-2.5 pt-2"
                        >
                          <textarea
                            required
                            rows={2}
                            maxLength={300}
                            aria-label="給小隊的簡短回覆"
                            value={replyDrafts[share.share_id] || ''}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({
                                ...prev,
                                [share.share_id]: e.target.value,
                              }))
                            }
                            placeholder="先說說你聽見了什麼，給對方一句溫暖回應……"
                            className="w-full p-3 rounded-xl border border-[#cfd8cf] bg-white text-sm text-[#133e37]"
                          />
                          <button
                            type="submit"
                            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1f604e] text-white text-sm font-semibold hover:bg-[#12483a] cursor-pointer"
                          >
                            送出簡短回應
                          </button>
                        </form>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* 右側欄：主動請帶領者陪讀（完全不附帶個人進度或筆記） */}
        <aside className="space-y-5">
          <div className="bg-[#e9f0e5] rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#133e37]">
              <HeartHandshake className="w-5 h-5 text-[#1f604e]" aria-hidden="true" />
              <h2 className="font-serif-tc text-xl font-bold">
                請帶領者陪讀
              </h2>
            </div>
            <p className="text-sm text-[#3f5950] leading-relaxed">
              只讓當期具名小組長（守望組長／備援：巴拿巴）知道您希望有人聯絡陪伴，無須交代原因，系統也絕不會附帶您的閱讀進度或私人筆記。
            </p>

            {myActiveCareRequest ? (
              <div className="bg-white/90 rounded-xl p-4 space-y-3 text-sm text-[#133e37]">
                <p className="font-semibold text-[#1f604e]">
                  狀態：
                  {myActiveCareRequest.status === 'accepted'
                    ? '帶領者已接手，將依約定時段聯絡您'
                    : '已送出，等待帶領者接手'}
                </p>
                <p className="text-xs text-[#536b62]">
                  方便聯絡時段：{myActiveCareRequest.preferred_contact_window}
                </p>
                <button
                  type="button"
                  onClick={withdrawCareRequest}
                  className="w-full min-h-[44px] rounded-xl border border-[#cfd8cf] bg-white text-sm font-semibold text-[#9a472e] hover:border-[#9a472e] cursor-pointer"
                >
                  撤回陪讀請求
                </button>
              </div>
            ) : showCareForm ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitCareRequest(careWindow, careNote);
                  setShowCareForm(false);
                  setCareNote('');
                }}
                className="space-y-3"
              >
                <label className="block space-y-1 text-xs font-semibold text-[#3f5950]">
                  方便聯絡時段
                  <input
                    type="text"
                    value={careWindow}
                    onChange={(e) => setCareWindow(e.target.value)}
                    placeholder="例如：平日晚上 20:00–21:30"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#c5d4c6] bg-white text-sm text-[#133e37]"
                  />
                </label>
                <label className="block space-y-1 text-xs font-semibold text-[#3f5950]">
                  想說的話（選填，可留白）
                  <textarea
                    rows={2}
                    maxLength={200}
                    value={careNote}
                    onChange={(e) => setCareNote(e.target.value)}
                    placeholder="例如：這週想一起用聽的讀一段經文"
                    className="w-full p-3 rounded-xl border border-[#c5d4c6] bg-white text-sm text-[#133e37]"
                  />
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="flex-1 min-h-[44px] rounded-xl bg-[#1f604e] text-white text-sm font-semibold hover:bg-[#12483a] cursor-pointer"
                  >
                    送出聯絡意願
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCareForm(false)}
                    className="min-h-[44px] px-3 rounded-xl border border-[#c5d4c6] bg-white text-sm text-[#536b62] cursor-pointer"
                  >
                    取消
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setShowCareForm(true)}
                className="w-full min-h-[46px] rounded-xl bg-white border border-[#c5d4c6] text-sm font-semibold text-[#133e37] hover:border-[#1f604e] cursor-pointer"
              >
                希望帶領者聯絡陪讀
              </button>
            )}
          </div>

          <div className="bg-white border border-[#d9e1d9] rounded-2xl p-6 space-y-2.5 text-sm text-[#536b62]">
            <h3 className="font-serif-tc text-base font-bold text-[#133e37]">
              小隊同行默契
            </h3>
            <p>1. 看見有人分享，先說你聽見了什麼，不急著給標準答案。</p>
            <p>2. 這裡不比較快慢，也不會自動催讀。</p>
            <p>3. 轉述別人的分享或代禱前，請先取得當事人同意。</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
