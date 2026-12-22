import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { signSessionToken } from '../auth';
import type { EnvBindings } from '../types';
import { TestD1Database } from './d1Mock';

// 僅供單元測試環境使用的本地簽章密鑰（絕非正式憑證）
const TEST_JWT_SECRET = 'vitest-ephemeral-signing-key-bible-joy-a131';

// A131 試行種子帳號（見 db/seed_a131.sql）
const LEADER_ID = 'usr_a131_leader_01';   // 守望組長（活水小隊小組長）
const CAPTAIN_ID = 'usr_a131_captain_01'; // 約書亞（活水小隊小隊長）
const MEMBER_XIAOHE_ID = 'usr_a131_member_02'; // 小禾（第 7 天：已讀 45 章、漏 20 章、含私人筆記）
const MEMBER_YIEN_ID = 'usr_a131_member_01';   // 以恩（第 7 天：已讀 60 章、含私人草稿）

// 寫在種子資料中僅屬小禾與以恩的私人內容金絲雀字樣
const PRIVATE_NOTE_CANARY = '私人筆記隔離測試';
const PRIVATE_DRAFT_CANARY = '僅本人暫存測試';

function buildEnv(db: TestD1Database, testNowIso = '2026-04-12T04:00:00.000Z'): EnvBindings {
  // 2026-04-12T04:00:00Z = 台北時間 2026-04-12 12:00（起讀日 2026-04-06 -> 精準第 7 天）
  return {
    DB: db,
    AUTH_JWT_SECRET: TEST_JWT_SECRET,
    APP_TIMEZONE: 'Asia/Taipei',
    ALLOWED_ORIGIN: 'http://localhost:3000',
    TEST_NOW_ISO: testNowIso,
  };
}

async function authHeaders(
  userId: string,
  extra: Record<string, string> = {}
): Promise<Record<string, string>> {
  const token = await signSessionToken(userId, TEST_JWT_SECRET);
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

describe('讀經樂牧養隱私邊界防呆測試（Privacy Guard）', () => {
  let db: TestD1Database;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    db = new TestD1Database();
    app = createApp();
  });

  it('1. 小組長呼叫 /api/leader/companion-center：SQL 層級零接觸 reading_logs 與 private_notes，且回應不含任何漏讀數與私人筆記', async () => {
    db.clearQueryLog();
    const res = await app.request(
      '/api/leader/companion-center',
      { headers: await authHeaders(LEADER_ID) },
      buildEnv(db)
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    const rawJson = JSON.stringify(body);

    // 驗證 SQL 執行紀錄完全沒有查詢或 JOIN reading_logs 或 private_notes
    const touchedForbiddenTable = db.executedSqlLog.some(
      (sql) => /\breading_logs\b/i.test(sql) || /\bprivate_notes\b/i.test(sql)
    );
    expect(touchedForbiddenTable).toBe(false);

    // 驗證回應內容絕不洩漏私人筆記、私人草稿、或進度相關欄位
    expect(rawJson).not.toContain(PRIVATE_NOTE_CANARY);
    expect(rawJson).not.toContain(PRIVATE_DRAFT_CANARY);
    expect(rawJson).not.toContain('missed_total_count');
    expect(rawJson).not.toContain('total_completed_chapters');
    expect(rawJson).not.toContain('last_login_at');
    expect(rawJson).not.toContain('last_active_at');

    // 驗證只回傳合法的主動陪讀請求、公開陪讀／代禱、零回覆分享與每週帶領素材
    expect(Array.isArray(body.care_requests)).toBe(true);
    expect((body.care_requests as unknown[]).length).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(body.unanswered_public_shares)).toBe(true);
    expect(body.weekly_guide).toBeDefined();
  });

  it('2. 小組長嘗試於 /api/leader/companion-center 傳入組員 user_id 探查個人進度時，強制回傳 403 拒絕', async () => {
    for (const query of [
      `?user_id=${MEMBER_XIAOHE_ID}`,
      `?target_user_id=${MEMBER_XIAOHE_ID}`,
      `?member_id=${MEMBER_XIAOHE_ID}`,
    ]) {
      const res = await app.request(
        `/api/leader/companion-center${query}`,
        { headers: await authHeaders(LEADER_ID) },
        buildEnv(db)
      );
      expect(res.status).toBe(403);
    }
  });

  it('3. 小組長嘗試偽造 query/header/body 的 user_id 呼叫 /api/me/*，只能看到自己，絕無法竊取或修改組員漏讀章數與私人筆記', async () => {
    // 3a. 偽造 ?user_id=小禾 與 X-User-Id 呼叫 /api/me/today
    const todayRes = await app.request(
      `/api/me/today?user_id=${MEMBER_XIAOHE_ID}`,
      {
        headers: await authHeaders(LEADER_ID, {
          'X-User-Id': MEMBER_XIAOHE_ID,
        }),
      },
      buildEnv(db)
    );
    expect(todayRes.status).toBe(200);
    const todayData = (await todayRes.json()) as {
      viewer: { user_id: string };
      progress: { total_completed_chapters: number };
    };
    // 必定回傳小組長自己（0 章），而非小禾（45 章）
    expect(todayData.viewer.user_id).toBe(LEADER_ID);
    expect(todayData.progress.total_completed_chapters).toBe(0);

    // 3b. 偽造 ?user_id=小禾 呼叫 /api/me/notes
    const notesRes = await app.request(
      `/api/me/notes?user_id=${MEMBER_XIAOHE_ID}`,
      { headers: await authHeaders(LEADER_ID) },
      buildEnv(db)
    );
    expect(notesRes.status).toBe(200);
    const notesJson = JSON.stringify(await notesRes.json());
    expect(notesJson).not.toContain(PRIVATE_NOTE_CANARY);

    // 3c. 偽造 body.user_id=小禾 呼叫 /api/me/chapters/toggle（不可修改小禾的進度）
    const toggleRes = await app.request(
      '/api/me/chapters/toggle',
      {
        method: 'POST',
        headers: await authHeaders(LEADER_ID),
        body: JSON.stringify({
          user_id: MEMBER_XIAOHE_ID,
          action: 'uncheck',
          chapter_ids: [1, 2, 3],
        }),
      },
      buildEnv(db)
    );
    expect(toggleRes.status).toBe(200);

    // 確認小禾本人的 45 章紀錄絲毫未受影響
    const xiaoheRes = await app.request(
      '/api/me/today',
      { headers: await authHeaders(MEMBER_XIAOHE_ID) },
      buildEnv(db)
    );
    const xiaoheData = (await xiaoheRes.json()) as {
      progress: { total_completed_chapters: number };
    };
    expect(xiaoheData.progress.total_completed_chapters).toBe(45);
  });

  it('4. 小組長呼叫 /api/team/feed 絕看不到組員的私人筆記與 visibility=private 草稿，也無法跨隊窺探', async () => {
    const res = await app.request(
      `/api/team/feed?user_id=${MEMBER_XIAOHE_ID}&team_id=team_a131_02`,
      { headers: await authHeaders(LEADER_ID) },
      buildEnv(db)
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      team: { team_id: string };
      shares: Array<{ share_id: string; visibility: string; team_id: string }>;
    };
    const raw = JSON.stringify(data);

    expect(data.team.team_id).toBe('team_a131_01');
    expect(raw).not.toContain(PRIVATE_NOTE_CANARY);
    expect(raw).not.toContain(PRIVATE_DRAFT_CANARY);
    expect(data.shares.every((s) => s.visibility !== 'private')).toBe(true);
    // 不可看到第二小隊的僅限小隊貼文（shr_a131_04 為 team_a131_02 的 team 代禱）
    expect(data.shares.some((s) => s.share_id === 'shr_a131_04')).toBe(false);
  });

  it('5. 權限守門員：一般組員與小隊長不可存取帶領者陪伴中心（403），未登入回傳 401', async () => {
    const unauthRes = await app.request(
      '/api/leader/companion-center',
      {},
      buildEnv(db)
    );
    expect(unauthRes.status).toBe(401);

    const memberRes = await app.request(
      '/api/leader/companion-center',
      { headers: await authHeaders(MEMBER_XIAOHE_ID) },
      buildEnv(db)
    );
    expect(memberRes.status).toBe(403);

    const captainRes = await app.request(
      '/api/leader/companion-center',
      { headers: await authHeaders(CAPTAIN_ID) },
      buildEnv(db)
    );
    expect(captainRes.status).toBe(403);
  });
});

describe('雙軌進度、智慧補讀、D1 批次勾選與私人分流核心邏輯驗證', () => {
  let db: TestD1Database;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    db = new TestD1Database();
    app = createApp();
  });

  it('6. GET /api/me/today：正確計算第 7 天雙軌進度，智慧補讀動態切出前 2 章，並支援 14 天陪讀期與活動後累積', async () => {
    // 6a. 第 7 天：小禾（已讀 1..40 與 61..65，漏讀 41..60 共 20 章）
    const day7Res = await app.request(
      '/api/me/today',
      { headers: await authHeaders(MEMBER_XIAOHE_ID) },
      buildEnv(db, '2026-04-12T04:00:00.000Z')
    );
    expect(day7Res.status).toBe(200);
    const day7 = (await day7Res.json()) as {
      calendar: { current_day_number: number; campaign_phase: string };
      progress: { total_completed_chapters: number; is_finisher: boolean };
      today_shared_reading: {
        day_number: number;
        display_range: string;
        completed_count: number;
        total_count: number;
      };
      smart_catch_up: {
        missed_total_count: number;
        suggested_chapter_ids: number[];
        suggested_display_range: string;
        estimated_catchup_days: number;
      };
    };

    expect(day7.calendar.current_day_number).toBe(7);
    expect(day7.calendar.campaign_phase).toBe('reading_period');
    expect(day7.progress.total_completed_chapters).toBe(45);
    expect(day7.progress.is_finisher).toBe(false);
    expect(day7.today_shared_reading.day_number).toBe(7);
    expect(day7.today_shared_reading.display_range).toBe('出埃及記 11–20 章');
    expect(day7.today_shared_reading.completed_count).toBe(5);
    expect(day7.today_shared_reading.total_count).toBe(10);
    expect(day7.smart_catch_up.missed_total_count).toBe(20);
    expect(day7.smart_catch_up.suggested_chapter_ids).toEqual([41, 42]);
    expect(day7.smart_catch_up.suggested_display_range).toBe('創世記 41–42 章');
    expect(day7.smart_catch_up.estimated_catchup_days).toBe(10);

    // 6b. 第 125 天（2026-08-08，進入 14 天陪讀期）
    const day125Res = await app.request(
      '/api/me/today',
      { headers: await authHeaders(MEMBER_XIAOHE_ID) },
      buildEnv(db, '2026-08-08T04:00:00.000Z')
    );
    const day125 = (await day125Res.json()) as {
      calendar: { current_day_number: number; campaign_phase: string };
      today_shared_reading: null;
      smart_catch_up: { missed_total_count: number; suggested_chapter_ids: number[] };
    };
    expect(day125.calendar.current_day_number).toBe(125);
    expect(day125.calendar.campaign_phase).toBe('companion_period');
    expect(day125.today_shared_reading).toBeNull();
    expect(day125.smart_catch_up.missed_total_count).toBe(1189 - 45);
    expect(day125.smart_catch_up.suggested_chapter_ids).toEqual([41, 42]);

    // 6c. 第 140 天（2026-08-23，活動結束後仍持續累積）
    const day140Res = await app.request(
      '/api/me/today',
      { headers: await authHeaders(MEMBER_XIAOHE_ID) },
      buildEnv(db, '2026-08-23T04:00:00.000Z')
    );
    const day140 = (await day140Res.json()) as {
      calendar: { current_day_number: number; campaign_phase: string };
    };
    expect(day140.calendar.current_day_number).toBe(140);
    expect(day140.calendar.campaign_phase).toBe('post_campaign');
  });

  it('7. POST /api/me/chapters/toggle：支援 D1 batch 冪等寫入、1,188/1,189 精準完賽與取消勾選即時撤回', async () => {
    // 先把以恩的紀錄補滿至 1,188 章（刻意獨漏啟示錄 13 章 = chapter_id 1180）
    db.rawDb.exec(`
      WITH RECURSIVE seq(n) AS (
        SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 1189
      )
      INSERT OR IGNORE INTO reading_logs (user_id, chapter_id, read_mode)
      SELECT '${MEMBER_YIEN_ID}', n, 'read' FROM seq WHERE n != 1180;
    `);

    // 重複批次勾選已讀的 [1, 2, 3, 4, 5] -> 維持 1,188 且不可完賽
    const dupRes = await app.request(
      '/api/me/chapters/toggle',
      {
        method: 'POST',
        headers: await authHeaders(MEMBER_YIEN_ID),
        body: JSON.stringify({
          action: 'check',
          chapter_ids: [1, 2, 3, 4, 5],
          read_mode: 'audio',
        }),
      },
      buildEnv(db)
    );
    expect(dupRes.status).toBe(200);
    const dupData = (await dupRes.json()) as {
      total_completed_chapters: number;
      completion_percent: number;
      is_finisher: boolean;
    };
    expect(dupData.total_completed_chapters).toBe(1188);
    expect(dupData.completion_percent).toBe(99.9);
    expect(dupData.is_finisher).toBe(false);

    // 補齊最後 1 章（chapter_id 1180）-> 精準完賽 is_finisher = true
    const finishRes = await app.request(
      '/api/me/chapters/toggle',
      {
        method: 'POST',
        headers: await authHeaders(MEMBER_YIEN_ID),
        body: JSON.stringify({
          action: 'check',
          chapter_ids: [1180],
          read_mode: 'paper',
        }),
      },
      buildEnv(db)
    );
    const finishData = (await finishRes.json()) as {
      total_completed_chapters: number;
      completion_percent: number;
      is_finisher: boolean;
    };
    expect(finishData.total_completed_chapters).toBe(1189);
    expect(finishData.completion_percent).toBe(100);
    expect(finishData.is_finisher).toBe(true);

    // 取消勾選第 1180 章 -> 立即撤回完賽狀態
    const uncheckRes = await app.request(
      '/api/me/chapters/toggle',
      {
        method: 'POST',
        headers: await authHeaders(MEMBER_YIEN_ID),
        body: JSON.stringify({
          action: 'uncheck',
          chapter_ids: [1180],
        }),
      },
      buildEnv(db)
    );
    const uncheckData = (await uncheckRes.json()) as {
      total_completed_chapters: number;
      is_finisher: boolean;
    };
    expect(uncheckData.total_completed_chapters).toBe(1188);
    expect(uncheckData.is_finisher).toBe(false);
  });

  it('8. POST /api/team/shares：visibility=private 物理分流至 private_notes，visibility=team 寫入 team_shares', async () => {
    const secretMarker = '這是一則僅限小禾自己看見的深層禱告';

    // 8a. 發布 private -> 寫入 private_notes，不可進 team_shares 或小組長陪伴中心
    const privRes = await app.request(
      '/api/team/shares',
      {
        method: 'POST',
        headers: await authHeaders(MEMBER_XIAOHE_ID),
        body: JSON.stringify({
          share_type: 'prayer',
          visibility: 'private',
          chapter_id: 65,
          day_number: 7,
          content: secretMarker,
        }),
      },
      buildEnv(db)
    );
    expect(privRes.status).toBe(201);
    const privData = (await privRes.json()) as { destination: string };
    expect(privData.destination).toBe('private_notes');

    // 確認小組長在陪伴中心與小隊牆都完全看不到 secretMarker
    const leaderCenter = await app.request(
      '/api/leader/companion-center',
      { headers: await authHeaders(LEADER_ID) },
      buildEnv(db)
    );
    expect(JSON.stringify(await leaderCenter.json())).not.toContain(secretMarker);

    const leaderFeed = await app.request(
      '/api/team/feed',
      { headers: await authHeaders(LEADER_ID) },
      buildEnv(db)
    );
    expect(JSON.stringify(await leaderFeed.json())).not.toContain(secretMarker);

    // 8b. 發布 team 公開代禱 -> 寫入 team_shares 且自動設定 7 日 expires_at
    const pubRes = await app.request(
      '/api/team/shares',
      {
        method: 'POST',
        headers: await authHeaders(MEMBER_XIAOHE_ID),
        body: JSON.stringify({
          share_type: 'prayer',
          visibility: 'team',
          chapter_id: 65,
          day_number: 7,
          content: '請小隊為我本週加班能有好體力禱告。',
        }),
      },
      buildEnv(db)
    );
    expect(pubRes.status).toBe(201);
    const pubData = (await pubRes.json()) as {
      destination: string;
      share: { expires_at: string | null };
    };
    expect(pubData.destination).toBe('team_shares');
    expect(pubData.share.expires_at).not.toBeNull();
  });
});
