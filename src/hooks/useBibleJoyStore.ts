import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import rawBooksMeta from '../data/bible_books_meta.json';
import rawReadingPlan from '../data/reading_plan_119.json';
import type {
  BibleBooksMetaDataset,
  ChapterDescriptor,
  ReadingPlanDataset,
} from '../types/readingPlan';
import type { BibleProviderId } from '../utils/bibleLinks';
import { buildChapterLookup, formatChapterIdsRange } from '../utils/verifyDataset';
import { useOnlineStatus } from './useOnlineStatus';

export type FontScale = 'standard' | 'comfortable' | 'large' | 'xlarge';
export type ReadMode = 'read' | 'audio' | 'paper';
export type UserRole = 'member' | 'captain' | 'leader';
export type ShareType =
  | 'insight'
  | 'question'
  | 'life_response'
  | 'companion'
  | 'prayer'
  | 'gratitude';
export type ShareVisibility = 'private' | 'team' | 'group';

export type PilotProfileId = 'xiaohe' | 'leader' | 'finisher';

export interface PilotProfile {
  id: PilotProfileId;
  userId: string;
  displayName: string;
  role: UserRole;
  teamName: string;
  groupCode: string;
  groupName: string;
  simulatedToday: number; // 1..119（或 125 陪讀期）
  scenarioLabel: string;
}

export const PILOT_PROFILES: Record<PilotProfileId, PilotProfile> = {
  xiaohe: {
    id: 'xiaohe',
    userId: 'usr_a131_member_02',
    displayName: '小禾',
    role: 'member',
    teamName: '活水小隊',
    groupCode: 'A131',
    groupName: '新瓶裝新酒',
    simulatedToday: 7,
    scenarioLabel: '第 7 天 · 中斷後歸隊（漏讀 20 章）',
  },
  leader: {
    id: 'leader',
    userId: 'usr_a131_leader_01',
    displayName: '守望組長',
    role: 'leader',
    teamName: '活水小隊',
    groupCode: 'A131',
    groupName: '新瓶裝新酒',
    simulatedToday: 7,
    scenarioLabel: '小組長視角 · 開啟陪伴中心',
  },
  finisher: {
    id: 'finisher',
    userId: 'usr_a131_member_01',
    displayName: '以恩',
    role: 'member',
    teamName: '活水小隊',
    groupCode: 'A131',
    groupName: '新瓶裝新酒',
    simulatedToday: 119,
    scenarioLabel: '第 119 天 · 完賽前獨漏啟示錄 13 章',
  },
};

const TOKEN_KEY = 'bible-joy:token';

function tokenSubject(token: string | null): string | null {
  try {
    const b64 = token!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(b64)).sub ?? null;
  } catch {
    return null;
  }
}

export interface PendingChapterMutation {
  id: string;
  owner?: string | null;
  action: 'check' | 'uncheck';
  chapter_ids: number[];
  read_mode: ReadMode;
  queuedAt: string;
  retries: number;
}

export interface TeamShareReply {
  reply_id: string;
  author_display_name: string;
  is_me: boolean;
  content: string;
  created_at: string;
}

export interface TeamShareItem {
  share_id: string;
  team_name: string;
  author_display_name: string;
  is_author: boolean;
  share_type: ShareType;
  visibility: 'team' | 'group';
  scripture_ref: string;
  content: string;
  created_at: string;
  expires_at: string | null;
  reacted_read: boolean;
  reacted_pray: boolean;
  reacted_accompany: boolean;
  replies: TeamShareReply[];
}

export interface PrivateNoteItem {
  note_id: string;
  note_type: ShareType;
  scripture_ref: string;
  content: string;
  created_at: string;
}

export interface CareRequestItem {
  request_id: string;
  team_name: string;
  member_display_name: string;
  status: 'pending' | 'accepted' | 'withdrawn';
  preferred_contact_window: string;
  note_from_requester: string;
  requested_at: string;
}

export interface FinisherReflection {
  revisitVerse: string;
  gratefulPerson: string;
  actionCommitment: string;
}

export const SHARE_TYPE_META: Record<
  ShareType,
  { label: string; reactionLabel: string }
> = {
  insight: { label: '今日亮光', reactionLabel: '我讀到了' },
  question: { label: '我還不明白', reactionLabel: '我讀到了' },
  life_response: { label: '生活回應', reactionLabel: '我讀到了' },
  companion: { label: '想找人陪讀', reactionLabel: '我願意陪讀' },
  prayer: { label: '請為我禱告', reactionLabel: '我願意為你禱告' },
  gratitude: { label: '感謝同行者', reactionLabel: '我讀到了' },
};

const STORAGE_PREFIX = 'bible_joy_a131_v1_';
const QUEUE_STORAGE_KEY = `${STORAGE_PREFIX}sync_queue`;
const PREFS_STORAGE_KEY = `${STORAGE_PREFIX}prefs`;

export const booksMeta = rawBooksMeta as BibleBooksMetaDataset;
export const readingPlan = rawReadingPlan as ReadingPlanDataset;

function buildInitialCompletedChapters(profileId: PilotProfileId): number[] {
  if (profileId === 'xiaohe') {
    // 第 1–4 天（1..40）完成，第 5–6 天（41..60）出差漏讀，第 7 天先聽了出埃及記 11–15（61..65）
    const out: number[] = [];
    for (let i = 1; i <= 40; i++) out.push(i);
    for (let i = 61; i <= 65; i++) out.push(i);
    return out;
  }
  if (profileId === 'finisher') {
    // 1..1179 完成（獨漏啟示錄 13 章 = chapter_id 1180），共 1,179 章，讀完第 119 天（1181..1189）仍為 1,188 章
    const out: number[] = [];
    for (let i = 1; i <= 1189; i++) {
      if (i !== 1180) out.push(i);
    }
    return out;
  }
  // 守望組長：第 1–6 天已完成（1..60）
  const out: number[] = [];
  for (let i = 1; i <= 60; i++) out.push(i);
  return out;
}

const INITIAL_SHARES: TeamShareItem[] = [
  {
    share_id: 'shr_a131_02',
    team_name: '活水小隊',
    author_display_name: '小禾',
    is_author: false,
    share_type: 'companion',
    visibility: 'team',
    scripture_ref: '出埃及記 11–15 章',
    content:
      '這兩天出差剛回來，今天下班想先用聽的跟大家讀出埃及記。有人願意各自聽一段，晚上再留一句話嗎？',
    created_at: '2026-04-12T10:15:00+08:00',
    expires_at: null,
    reacted_read: false,
    reacted_pray: false,
    reacted_accompany: false,
    replies: [],
  },
  {
    share_id: 'shr_a131_03',
    team_name: '活水小隊',
    author_display_name: '恩慈',
    is_author: false,
    share_type: 'question',
    visibility: 'team',
    scripture_ref: '出埃及記 4 章',
    content:
      '讀到神使法老的心剛硬時有點卡住，不知道這週聚會能不能一起放回上下文再讀一次？',
    created_at: '2026-04-11T21:30:00+08:00',
    expires_at: null,
    reacted_read: false,
    reacted_pray: false,
    reacted_accompany: false,
    replies: [],
  },
  {
    share_id: 'shr_a131_04',
    team_name: '活水小隊',
    author_display_name: '米利暗',
    is_author: false,
    share_type: 'prayer',
    visibility: 'team',
    scripture_ref: '出埃及記 16 章',
    content:
      '最近家裡有些行程變動，心裡很容易為明天煩躁，請大家為我能有平靜安穩的心禱告。',
    created_at: '2026-04-12T08:40:00+08:00',
    expires_at: '2026-04-19T08:40:00+08:00',
    reacted_read: false,
    reacted_pray: false,
    reacted_accompany: false,
    replies: [],
  },
  {
    share_id: 'shr_a131_01',
    team_name: '活水小隊',
    author_display_name: '以恩',
    is_author: false,
    share_type: 'insight',
    visibility: 'team',
    scripture_ref: '創世記 1 章',
    content:
      '我一直想快點讀完，卻在「神看著是好的」停了一下。今天想試著也看見身邊的好。',
    created_at: '2026-04-06T20:30:00+08:00',
    expires_at: null,
    reacted_read: true,
    reacted_pray: false,
    reacted_accompany: false,
    replies: [
      {
        reply_id: 'rep_a131_01',
        author_display_name: '約書亞',
        is_me: false,
        content: '我也常常讀太快！謝謝你提醒我停下來看見日常裡的美好。',
        created_at: '2026-04-06T21:15:00+08:00',
      },
    ],
  },
];

const INITIAL_CARE_REQUESTS: CareRequestItem[] = [
  {
    request_id: 'care_a131_01',
    team_name: '活水小隊',
    member_display_name: '小禾',
    status: 'pending',
    preferred_contact_window: '平日晚上 20:30–21:30',
    note_from_requester: '想請組長這週陪我一起用有聲聖經聽一小段，聊一下最近的心境。',
    requested_at: '2026-04-12T10:30:00+08:00',
  },
];

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function useBibleJoyStore() {
  const isOnline = useOnlineStatus();
  const chapterLookup = useMemo(() => buildChapterLookup(booksMeta), []);

  // 使用者偏好（跨代字級、外部聖經來源、智慧補讀章數、起讀日試算）
  const savedPrefs = useMemo(
    () =>
      safeReadJson<{
        profileId: PilotProfileId;
        fontScale: FontScale;
        bibleProvider: BibleProviderId;
        preferredExtraChapters: number;
        readMode: ReadMode;
        cohortStartDate: string;
      }>(PREFS_STORAGE_KEY, {
        profileId: 'xiaohe',
        fontScale: 'standard',
        bibleProvider: 'youversion_cunp',
        preferredExtraChapters: 2,
        readMode: 'read',
        cohortStartDate: '2026-04-06',
      }),
    []
  );

  const [profileId, setProfileId] = useState<PilotProfileId>(savedPrefs.profileId);
  const [fontScale, setFontScale] = useState<FontScale>(savedPrefs.fontScale);
  const [bibleProvider, setBibleProvider] = useState<BibleProviderId>(
    savedPrefs.bibleProvider
  );
  const [preferredExtraChapters, setPreferredExtraChapters] = useState<number>(
    savedPrefs.preferredExtraChapters
  );
  const [readMode, setReadMode] = useState<ReadMode>(savedPrefs.readMode);
  const [cohortStartDate, setCohortStartDate] = useState<string>(
    savedPrefs.cohortStartDate
  );

  // 登入 Bearer Token 僅保留於記憶體（Cloudflare Pages 部署登入後注入），絕不寫入 localStorage
  const authTokenRef = useRef<string | null>(
    typeof window === 'undefined' ? null : window.sessionStorage.getItem(TOKEN_KEY)
  );
  const flushingRef = useRef(false);

  const profile = PILOT_PROFILES[profileId];

  // 本人已讀章節集合（以 profileId 區隔，持久化於 localStorage 支援捷運離線閱讀）
  const [completedIds, setCompletedIds] = useState<number[]>(() =>
    safeReadJson<number[]>(
      `${STORAGE_PREFIX}done_${savedPrefs.profileId}`,
      buildInitialCompletedChapters(savedPrefs.profileId)
    )
  );

  // 離線待同步佇列（Optimistic UI）
  const [pendingQueue, setPendingQueue] = useState<PendingChapterMutation[]>(() =>
    safeReadJson<PendingChapterMutation[]>(QUEUE_STORAGE_KEY, [])
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [apiMode, setApiMode] = useState<'cloud' | 'local_offline'>('local_offline');

  // 小隊公開貼文、本人私人筆記、主動陪讀請求、私人完賽回顧
  const [teamShares, setTeamShares] = useState<TeamShareItem[]>(() =>
    safeReadJson<TeamShareItem[]>(`${STORAGE_PREFIX}shares`, INITIAL_SHARES)
  );
  const [privateNotes, setPrivateNotes] = useState<PrivateNoteItem[]>(() =>
    safeReadJson<PrivateNoteItem[]>(`${STORAGE_PREFIX}notes_${savedPrefs.profileId}`, [
      {
        note_id: 'note_local_01',
        note_type: 'life_response',
        scripture_ref: '出埃及記 14 章',
        content:
          '最近工作節奏很快，讀到「不要懼怕，只管站住」時提醒自己先安靜下來禱告。',
        created_at: '2026-04-12T09:05:00+08:00',
      },
    ])
  );
  const [careRequests, setCareRequests] = useState<CareRequestItem[]>(() =>
    safeReadJson<CareRequestItem[]>(`${STORAGE_PREFIX}care`, INITIAL_CARE_REQUESTS)
  );
  const [reflection, setReflection] = useState<FinisherReflection>(() =>
    safeReadJson<FinisherReflection>(`${STORAGE_PREFIX}reflection_${savedPrefs.profileId}`, {
      revisitVerse: '',
      gratefulPerson: '',
      actionCommitment: '',
    })
  );

  // 輕量提示吐司（aria-live polite）
  const [toast, setToast] = useState<string>('');
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast('');
    }, 3200);
  }, []);

  // 同步字級設定到 <html>
  useEffect(() => {
    document.documentElement.dataset.fontScale = fontScale;
  }, [fontScale]);

  // 持久化使用者偏好
  useEffect(() => {
    try {
      window.localStorage.setItem(
        PREFS_STORAGE_KEY,
        JSON.stringify({
          profileId,
          fontScale,
          bibleProvider,
          preferredExtraChapters,
          readMode,
          cohortStartDate,
        })
      );
    } catch {
      // ignore quota errors
    }
  }, [
    profileId,
    fontScale,
    bibleProvider,
    preferredExtraChapters,
    readMode,
    cohortStartDate,
  ]);

  // 切換示範角色時，獨立載入該角色的本機進度與私人筆記（絕不混用）
  const switchProfile = useCallback(
    (nextId: PilotProfileId) => {
      setProfileId(nextId);
      const nextDone = safeReadJson<number[]>(
        `${STORAGE_PREFIX}done_${nextId}`,
        buildInitialCompletedChapters(nextId)
      );
      setCompletedIds(nextDone);
      const nextNotes = safeReadJson<PrivateNoteItem[]>(
        `${STORAGE_PREFIX}notes_${nextId}`,
        nextId === 'leader'
          ? []
          : [
              {
                note_id: `note_${nextId}_init`,
                note_type: 'insight',
                scripture_ref: '創世記 1 章',
                content: '這是只留給自己的私人筆記，小隊與小組長都看不到。',
                created_at: '2026-04-06T21:00:00+08:00',
              },
            ]
      );
      setPrivateNotes(nextNotes);
      setReflection(
        safeReadJson<FinisherReflection>(`${STORAGE_PREFIX}reflection_${nextId}`, {
          revisitVerse: '',
          gratefulPerson: '',
          actionCommitment: '',
        })
      );
      showToast(`已切換為「${PILOT_PROFILES[nextId].displayName}」體驗視角`);
    },
    [showToast]
  );

  // 持久化本人章節集合、待同步佇列、小隊貼文、私人筆記與陪讀請求
  useEffect(() => {
    try {
      window.localStorage.setItem(
        `${STORAGE_PREFIX}done_${profileId}`,
        JSON.stringify(completedIds)
      );
    } catch {
      // ignore
    }
  }, [completedIds, profileId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(pendingQueue));
    } catch {
      // ignore
    }
  }, [pendingQueue]);

  useEffect(() => {
    try {
      window.localStorage.setItem(`${STORAGE_PREFIX}shares`, JSON.stringify(teamShares));
    } catch {
      // ignore
    }
  }, [teamShares]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        `${STORAGE_PREFIX}notes_${profileId}`,
        JSON.stringify(privateNotes)
      );
    } catch {
      // ignore
    }
  }, [privateNotes, profileId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(`${STORAGE_PREFIX}care`, JSON.stringify(careRequests));
    } catch {
      // ignore
    }
  }, [careRequests]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        `${STORAGE_PREFIX}reflection_${profileId}`,
        JSON.stringify(reflection)
      );
    } catch {
      // ignore
    }
  }, [reflection, profileId]);

  // 嘗試背景同步待送出的章節勾選佇列至 Cloudflare Pages Functions POST /api/me/chapters/toggle
  const flushSyncQueue = useCallback(async () => {
    const token = authTokenRef.current;
    // 尚未登入時保留佇列、不送出，避免紀錄遺失
    if (!navigator.onLine || !token || flushingRef.current) return;
    const owner = tokenSubject(token);
    const mine = safeReadJson<PendingChapterMutation[]>(QUEUE_STORAGE_KEY, []).filter(
      (item) => item.owner === owner
    );
    if (mine.length === 0) return;

    flushingRef.current = true;
    setIsSyncing(true);
    const done = new Set<string>();

    for (const item of mine) {
      try {
        const response = await fetch('/api/me/chapters/toggle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            action: item.action,
            chapter_ids: item.chapter_ids,
            read_mode: item.read_mode,
          }),
        });
        const isJson = (response.headers.get('content-type') || '').includes('application/json');
        if (response.ok && isJson) {
          setApiMode('cloud');
          done.add(item.id);
        } else if (response.status === 400) {
          done.add(item.id); // 格式錯誤重送也不會成功
        } else {
          setApiMode('local_offline');
          break; // 依序重送，避免勾選與取消順序顛倒
        }
      } catch {
        break;
      }
    }

    // 只移除已送出的項目，同步期間新增的勾選仍保留
    setPendingQueue((prev) => prev.filter((item) => !done.has(item.id)));
    flushingRef.current = false;
    setIsSyncing(false);
  }, []);

  // 網路恢復連線時立即自動重試同步，並設有背景重試計時器
  useEffect(() => {
    if (isOnline && pendingQueue.length > 0) {
      void flushSyncQueue();
    }
  }, [isOnline, pendingQueue.length, flushSyncQueue]);

  useEffect(() => {
    if (pendingQueue.length === 0) return;
    const timer = window.setInterval(() => {
      if (navigator.onLine) {
        void flushSyncQueue();
      }
    }, 15000);
    return () => window.clearInterval(timer);
  }, [pendingQueue.length, flushSyncQueue]);

  // 啟動時探測 Cloudflare API 是否可用（/api/health）
  useEffect(() => {
    if (!navigator.onLine) return;
    fetch('/api/health')
      .then((res) => {
        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.includes('application/json')) {
          setApiMode('cloud');
        }
      })
      .catch(() => {
        setApiMode('local_offline');
      });
  }, []);

  const completedSet = useMemo(() => new Set<number>(completedIds), [completedIds]);

  // 樂觀更新（Optimistic UI）勾選／取消勾選章節，並寫入離線同步佇列
  const toggleChapters = useCallback(
    (chapterIds: number[], action: 'check' | 'uncheck') => {
      const validIds = Array.from(
        new Set(chapterIds.filter((id) => Number.isInteger(id) && id >= 1 && id <= 1189))
      );
      if (validIds.length === 0) return;

      let nextCount = 0;
      let delta = 0;
      setCompletedIds((prev) => {
        const nextSet = new Set(prev);
        for (const id of validIds) {
          if (action === 'check') nextSet.add(id);
          else nextSet.delete(id);
        }
        delta = Math.abs(nextSet.size - prev.length);
        nextCount = nextSet.size;
        return Array.from(nextSet).sort((a, b) => a - b);
      });

      // API 每次最多 50 章，大量補勾時分批排入佇列
      const owner = tokenSubject(authTokenRef.current);
      const mutations: PendingChapterMutation[] = [];
      for (let i = 0; i < validIds.length; i += 50) {
        mutations.push({
          id: `mut_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          owner,
          action,
          chapter_ids: validIds.slice(i, i + 50),
          read_mode: readMode,
          queuedAt: new Date().toISOString(),
          retries: 0,
        });
      }
      setPendingQueue((prev) => [...prev, ...mutations]);

      if (nextCount === 1189) {
        showToast('恭喜走完全本 1,189 章聖經！可至「我的」寫下私人感恩回顧');
      } else if (action === 'check') {
        showToast(
          delta > 0
            ? `已記下 ${delta} 章${!navigator.onLine ? '（離線暫存，連線後自動同步）' : ''}`
            : '這幾章已經記錄過了'
        );
      } else {
        showToast(
          delta > 0
            ? `已取消 ${delta} 章勾選${!navigator.onLine ? '（離線暫存）' : ''}`
            : '已完成更新'
        );
      }
    },
    [readMode, showToast]
  );

  // 計算雙軌進度與智慧補讀（完全對應後端 workers/planHelpers.ts 演算法）
  const progressStats = useMemo(() => {
    const totalCompleted = completedSet.size;
    let otCompleted = 0;
    let ntCompleted = 0;
    for (const id of completedSet) {
      if (id <= 929) otCompleted++;
      else ntCompleted++;
    }
    const remainingChapters = 1189 - totalCompleted;
    const completionPercent = Math.floor((totalCompleted * 1000) / 1189) / 10;
    const isFinisher = totalCompleted === 1189;

    const todayNumber = profile.simulatedToday;
    const pastUpperBound =
      todayNumber <= 1 ? 0 : todayNumber <= 119 ? (todayNumber - 1) * 10 : 1189;

    const missedChapterIds: number[] = [];
    for (let cid = 1; cid <= pastUpperBound; cid++) {
      if (!completedSet.has(cid)) missedChapterIds.push(cid);
    }

    const batchSize = preferredExtraChapters > 0 ? preferredExtraChapters : 2;
    const suggestedIds = missedChapterIds.slice(0, batchSize);
    const suggestedChapters = suggestedIds
      .map((id) => chapterLookup.get(id))
      .filter((ch): ch is ChapterDescriptor => Boolean(ch));

    const firstMissedDay =
      missedChapterIds.length > 0
        ? Math.floor((missedChapterIds[0] - 1) / 10) + 1
        : null;

    const estimatedCatchupDays =
      missedChapterIds.length === 0
        ? 0
        : preferredExtraChapters === 0
          ? null
          : Math.ceil(missedChapterIds.length / preferredExtraChapters);

    return {
      totalCompleted,
      otCompleted,
      ntCompleted,
      remainingChapters,
      completionPercent,
      isFinisher,
      todayNumber,
      missedChapterIds,
      missedCount: missedChapterIds.length,
      suggestedIds,
      suggestedChapters,
      suggestedRange:
        suggestedIds.length > 0
          ? formatChapterIdsRange(suggestedIds, chapterLookup)
          : null,
      firstMissedDay,
      estimatedCatchupDays,
    };
  }, [completedSet, profile.simulatedToday, preferredExtraChapters, chapterLookup]);

  // 分享或存為私人筆記（嚴格分流，同步呼叫 POST /api/team/shares）
  const submitShareOrNote = useCallback(
    async (payload: {
      share_type: ShareType;
      visibility: ShareVisibility;
      scripture_ref: string;
      content: string;
    }) => {
      const trimmed = payload.content.trim();
      if (!trimmed) {
        showToast('請先輸入想留下的文字');
        return false;
      }

      const nowIso = new Date().toISOString();

      // 若為正式 Cloudflare API 環境則同步寫入後端
      if (apiMode === 'cloud' && navigator.onLine && authTokenRef.current) {
        try {
          const res = await fetch('/api/team/shares', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authTokenRef.current}`,
            },
            body: JSON.stringify(payload),
          });
          if (!res.ok) {
            showToast('送出未完成，內容已保留於編輯欄，請稍後再試');
            return false;
          }
        } catch {
          showToast('目前網路不穩定，分享與代禱需連線後送出，內容已為您保留');
          return false;
        }
      }

      if (payload.visibility === 'private') {
        const newNote: PrivateNoteItem = {
          note_id: `note_${Date.now()}`,
          note_type: payload.share_type,
          scripture_ref: payload.scripture_ref.trim(),
          content: trimmed,
          created_at: nowIso,
        };
        setPrivateNotes((prev) => [newNote, ...prev]);
        showToast('已安全存為私人筆記，僅您自己可見');
        return true;
      }

      const expiresAt =
        payload.share_type === 'prayer'
          ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
          : null;

      const newShare: TeamShareItem = {
        share_id: `shr_${Date.now()}`,
        team_name: profile.teamName,
        author_display_name: profile.displayName,
        is_author: true,
        share_type: payload.share_type,
        visibility: payload.visibility,
        scripture_ref: payload.scripture_ref.trim(),
        content: trimmed,
        created_at: nowIso,
        expires_at: expiresAt,
        reacted_read: false,
        reacted_pray: false,
        reacted_accompany: false,
        replies: [],
      };
      setTeamShares((prev) => [newShare, ...prev]);
      showToast(
        payload.visibility === 'group'
          ? '已分享至 A131 全小組'
          : `已分享至「${profile.teamName}」`
      );
      return true;
    },
    [apiMode, profile.displayName, profile.teamName, showToast]
  );

  const removePrivateNote = useCallback(
    (noteId: string) => {
      setPrivateNotes((prev) => prev.filter((n) => n.note_id !== noteId));
      showToast('已移除此則私人筆記');
    },
    [showToast]
  );

  const withdrawTeamShare = useCallback(
    (shareId: string) => {
      setTeamShares((prev) => prev.filter((s) => s.share_id !== shareId));
      showToast('已收回此則分享與其回覆');
    },
    [showToast]
  );

  const toggleShareReaction = useCallback(
    (shareId: string, kind: 'read' | 'pray' | 'accompany') => {
      setTeamShares((prev) =>
        prev.map((s) => {
          if (s.share_id !== shareId) return s;
          if (kind === 'pray') return { ...s, reacted_pray: !s.reacted_pray };
          if (kind === 'accompany') {
            return { ...s, reacted_accompany: !s.reacted_accompany };
          }
          return { ...s, reacted_read: !s.reacted_read };
        })
      );
    },
    []
  );

  const addShareReply = useCallback(
    (shareId: string, content: string) => {
      const trimmed = content.trim();
      if (!trimmed) return false;
      setTeamShares((prev) =>
        prev.map((s) => {
          if (s.share_id !== shareId) return s;
          return {
            ...s,
            replies: [
              ...s.replies,
              {
                reply_id: `rep_${Date.now()}`,
                author_display_name: profile.displayName,
                is_me: true,
                content: trimmed,
                created_at: new Date().toISOString(),
              },
            ],
          };
        })
      );
      showToast('已送出溫暖回應');
      return true;
    },
    [profile.displayName, showToast]
  );

  const removeShareReply = useCallback((shareId: string, replyId: string) => {
    setTeamShares((prev) =>
      prev.map((s) =>
        s.share_id === shareId
          ? { ...s, replies: s.replies.filter((r) => r.reply_id !== replyId) }
          : s
      )
    );
  }, []);

  // 主動提出或撤回「請帶領者陪讀」聯絡請求（不附帶章數與私人筆記）
  const myActiveCareRequest = useMemo(
    () =>
      careRequests.find(
        (c) =>
          c.member_display_name === profile.displayName &&
          (c.status === 'pending' || c.status === 'accepted')
      ) ?? null,
    [careRequests, profile.displayName]
  );

  const submitCareRequest = useCallback(
    (preferredWindow: string, note: string) => {
      if (myActiveCareRequest) {
        showToast('您已有一筆進行中的陪讀請求');
        return;
      }
      const next: CareRequestItem = {
        request_id: `care_${Date.now()}`,
        team_name: profile.teamName,
        member_display_name: profile.displayName,
        status: 'pending',
        preferred_contact_window:
          preferredWindow.trim() || '平日晚上 20:00–21:30',
        note_from_requester:
          note.trim() || '希望能有人聯絡陪我讀一段經文（不附帶進度）。',
        requested_at: new Date().toISOString(),
      };
      setCareRequests((prev) => [next, ...prev]);
      showToast('已送出陪讀聯絡請求，不會附帶您的閱讀進度或筆記');
    },
    [myActiveCareRequest, profile.displayName, profile.teamName, showToast]
  );

  const withdrawCareRequest = useCallback(() => {
    if (!myActiveCareRequest) return;
    setCareRequests((prev) =>
      prev.map((c) =>
        c.request_id === myActiveCareRequest.request_id
          ? { ...c, status: 'withdrawn' }
          : c
      )
    );
    showToast('已撤回陪讀請求');
  }, [myActiveCareRequest, showToast]);

  const acceptCareRequestAsLeader = useCallback(
    (requestId: string) => {
      if (profile.role !== 'leader') return;
      setCareRequests((prev) =>
        prev.map((c) =>
          c.request_id === requestId ? { ...c, status: 'accepted' } : c
        )
      );
      showToast('已標記為「已接手」，請依約定時段溫暖聯絡組員');
    },
    [profile.role, showToast]
  );

  // 帶領者陪伴中心資料（嚴格遵守隱私紅線：僅來源於 careRequests 與公開 teamShares）
  const leaderCareFeed = useMemo(() => {
    if (profile.role !== 'leader') return null;
    const openCareRequests = careRequests.filter(
      (c) => c.status === 'pending' || c.status === 'accepted'
    );
    const companionAndPrayer = teamShares.filter(
      (s) => s.share_type === 'companion' || s.share_type === 'prayer'
    );
    const unansweredShares = teamShares.filter(
      (s) =>
        s.share_type !== 'companion' &&
        s.share_type !== 'prayer' &&
        s.replies.length === 0
    );
    return {
      openCareRequests,
      companionAndPrayer,
      unansweredShares,
    };
  }, [profile.role, careRequests, teamShares]);

  const resetCurrentScenario = useCallback(() => {
    const fresh = buildInitialCompletedChapters(profileId);
    setCompletedIds(fresh);
    setPendingQueue([]);
    showToast(`已重設「${profile.displayName}」的示範情境`);
  }, [profileId, profile.displayName, showToast]);

  return {
    isOnline,
    apiMode,
    isSyncing,
    pendingQueueCount: pendingQueue.length,
    retrySyncNow: flushSyncQueue,
    profile,
    profileId,
    switchProfile,
    resetCurrentScenario,
    fontScale,
    setFontScale,
    bibleProvider,
    setBibleProvider,
    preferredExtraChapters,
    setPreferredExtraChapters,
    readMode,
    setReadMode,
    cohortStartDate,
    setCohortStartDate,
    chapterLookup,
    completedSet,
    progressStats,
    toggleChapters,
    teamShares,
    privateNotes,
    submitShareOrNote,
    removePrivateNote,
    withdrawTeamShare,
    toggleShareReaction,
    addShareReply,
    removeShareReply,
    myActiveCareRequest,
    submitCareRequest,
    withdrawCareRequest,
    acceptCareRequestAsLeader,
    leaderCareFeed,
    reflection,
    setReflection,
    toast,
    showToast,
  };
}

export type BibleJoyStore = ReturnType<typeof useBibleJoyStore>;
