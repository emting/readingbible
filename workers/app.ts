import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { authMiddleware, requireLeaderMiddleware } from './auth';
import {
  buildWeeklyLeaderGuide,
  computeCampaignDayNumber,
  computeSmartCatchUp,
  describeChapter,
  determineCampaignPhase,
  getDayPlan,
  getTaipeiDateString,
  getWeekPlan,
  OLD_TESTAMENT_MAX_CHAPTER_ID,
  TOTAL_BIBLE_CHAPTERS,
} from './planHelpers';
import type {
  ActiveMembership,
  HonoAppEnv,
  ReadMode,
  ShareType,
  ShareVisibility,
} from './types';

// ============================================================================
// 讀經樂｜一起走完全本聖經 — Cloudflare Pages Functions / Workers Hono API
//
// 【絕對遵守之紅線】
// 1. 所有 SQL 查詢全面參數化（? binding），杜絕 SQL 注入。
// 2. 所有 /api/me/* 與 /api/team/* 路由皆從已驗證 JWT 取得 user_id，
//    完全忽略任何 query/body/header 偽造之 user_id。
// 3. /api/leader/companion-center 經 requireLeaderMiddleware 守門，
//    且在 SQL 層級只查詢 v_leader_care_feed 與 groups，
//    物理杜絕接觸 reading_logs（個人進度／漏讀章數）與 private_notes（私人筆記）。
// 4. 所有個人與小組 API 回應均附加 Cache-Control: no-store。
// ============================================================================

const VALID_SHARE_TYPES = new Set<ShareType>([
  'insight',
  'question',
  'life_response',
  'companion',
  'prayer',
  'gratitude',
]);

const VALID_VISIBILITIES = new Set<ShareVisibility>([
  'private',
  'team',
  'group',
]);

const VALID_READ_MODES = new Set<ReadMode>(['read', 'audio', 'paper']);

function getNowDate(testNowIso?: string): Date {
  if (testNowIso) {
    const parsed = new Date(testNowIso);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return new Date();
}

function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

async function getActiveMembership(
  db: HonoAppEnv['Bindings']['DB'],
  userId: string
): Promise<ActiveMembership | null> {
  return db
    .prepare(
      `SELECT
         tm.membership_id,
         g.group_id,
         g.group_code,
         g.group_name,
         g.cohort_label,
         g.start_date,
         g.total_days,
         g.companion_days,
         g.timezone,
         t.team_id,
         t.team_name,
         tm.joined_at
       FROM team_memberships AS tm
       INNER JOIN groups AS g ON g.group_id = tm.group_id
       INNER JOIN teams  AS t ON t.team_id = tm.team_id
       WHERE tm.user_id = ? AND tm.status = 'active'
       ORDER BY tm.joined_at DESC
       LIMIT 1`
    )
    .bind(userId)
    .first<ActiveMembership>();
}

export function createApp() {
  const app = new Hono<HonoAppEnv>();

  // 嚴格 CORS：同源請求自動放行，跨來源僅允許設定之明確來源（拒絕萬用字元搭配憑證）
  app.use('/api/*', async (c, next) => {
    const requestOrigin = c.req.header('Origin');
    const selfOrigin = new URL(c.req.url).origin;
    const allowedOrigin = c.env.ALLOWED_ORIGIN;
    const corsHandler = cors({
      origin: (origin) => {
        if (!origin) return '';
        if (origin === selfOrigin) return origin;
        if (allowedOrigin && origin === allowedOrigin) return origin;
        return '';
      },
      allowMethods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Authorization', 'Content-Type'],
      maxAge: 600,
    });
    if (!requestOrigin) {
      await next();
      return;
    }
    return corsHandler(c, next);
  });

  // 若尚未於 Cloudflare 綁定 D1（DB），除健康檢查外回傳友善 503 訊息而非崩潰
  app.use('/api/*', async (c, next) => {
    const pathname = new URL(c.req.url).pathname;
    if (pathname !== '/api/health' && !c.env?.DB) {
      return c.json(
        {
          error: 'D1_NOT_BOUND',
          message:
            '尚未綁定 Cloudflare D1 資料庫（binding: DB）。前端已自動以本機離線模式運作。',
        },
        503
      );
    }
    await next();
  });

  // 安全快取標頭：保護個人進度、私人筆記與小隊分享不被代理快取
  app.use('/api/*', async (c, next) => {
    await next();
    c.header('Cache-Control', 'no-store');
    c.header('X-Content-Type-Options', 'nosniff');
  });

  // 公開健康檢查（不含任何個資或系統敏感資訊）
  app.get('/api/health', (c) => {
    return c.json({ ok: true, service: 'bible-joy-api' });
  });

  // 以下所有業務 API 均強制經過 Bearer JWT 身分驗證
  app.use('/api/me/*', authMiddleware);
  app.use('/api/team/*', authMiddleware);
  app.use('/api/care/*', authMiddleware);
  app.use('/api/leader/*', authMiddleware, requireLeaderMiddleware);

  // ==========================================================================
  // 1. GET /api/me/today — 首頁與全本旅程雙軌資料（僅回傳登入本人資料）
  // ==========================================================================
  app.get('/api/me/today', async (c) => {
    const user = c.get('user');
    const membership = await getActiveMembership(c.env.DB, user.user_id);

    if (!membership) {
      return c.json(
        { error: '您目前尚未加入任何共讀小隊，請先透過邀請連結入隊。' },
        404
      );
    }

    const now = getNowDate(c.env.TEST_NOW_ISO);
    const taipeiToday = getTaipeiDateString(now);
    const currentDayNumber = computeCampaignDayNumber(
      membership.start_date,
      taipeiToday
    );
    const campaignPhase = determineCampaignPhase(
      currentDayNumber,
      membership.total_days,
      membership.companion_days
    );

    // 僅查詢登入者本人之 reading_logs（命中 PRIMARY KEY (user_id, chapter_id) WITHOUT ROWID）
    const logsResult = await c.env.DB.prepare(
      `SELECT chapter_id, read_mode, completed_at
       FROM reading_logs
       WHERE user_id = ?
       ORDER BY chapter_id ASC`
    )
      .bind(user.user_id)
      .all<{ chapter_id: number; read_mode: ReadMode; completed_at: string }>();

    const completedSet = new Set<number>();
    let otCompleted = 0;
    let ntCompleted = 0;

    for (const row of logsResult.results) {
      completedSet.add(row.chapter_id);
      if (row.chapter_id <= OLD_TESTAMENT_MAX_CHAPTER_ID) {
        otCompleted++;
      } else {
        ntCompleted++;
      }
    }

    const totalCompleted = completedSet.size;
    const isFinisher = totalCompleted === TOTAL_BIBLE_CHAPTERS;
    // 百分比向下截到小數一位，避免 1,188 章誤顯示 100%
    const completionPercent =
      Math.floor((totalCompleted * 1000) / TOTAL_BIBLE_CHAPTERS) / 10;

    // 軌道一：今天跟大家讀（同步共同進度）
    let todaySharedReading: {
      day_number: number;
      week_number: number;
      week_theme: string;
      weekly_topic: string;
      display_range: string;
      observation_prompt: string;
      pace_note: string | null;
      completed_count: number;
      total_count: number;
      is_today_completed: boolean;
      morning_chapters: Array<ReturnType<typeof describeChapter> & { is_completed: boolean }>;
      evening_chapters: Array<ReturnType<typeof describeChapter> & { is_completed: boolean }>;
    } | null = null;

    if (campaignPhase === 'reading_period') {
      const dayPlan = getDayPlan(currentDayNumber)!;
      const weekPlan = getWeekPlan(dayPlan.week_number)!;
      const mapSegment = (ids: number[]) =>
        ids.map((cid) => ({
          ...describeChapter(cid)!,
          is_completed: completedSet.has(cid),
        }));

      const morning = mapSegment(dayPlan.morning_chapters);
      const evening = mapSegment(dayPlan.evening_chapters);
      const completedInToday = dayPlan.chapter_ids.filter((id) =>
        completedSet.has(id)
      ).length;

      todaySharedReading = {
        day_number: dayPlan.day_number,
        week_number: dayPlan.week_number,
        week_theme: weekPlan.week_theme,
        weekly_topic: weekPlan.weekly_topic,
        display_range: dayPlan.display_range,
        observation_prompt: dayPlan.observation_prompt,
        pace_note: dayPlan.pace_note,
        completed_count: completedInToday,
        total_count: dayPlan.chapter_ids.length,
        is_today_completed: completedInToday === dayPlan.chapter_ids.length,
        morning_chapters: morning,
        evening_chapters: evening,
      };
    }

    // 軌道二：接續我的進度（智慧補讀演算法，預設每次動態切出 2 章）
    const smartCatchUp = computeSmartCatchUp(
      currentDayNumber,
      completedSet,
      user.preferred_extra_chapters
    );

    const phaseMessage =
      campaignPhase === 'pre_start'
        ? `本期共讀將於 ${membership.start_date} 正式展開，您可以先瀏覽全本旅程。`
        : campaignPhase === 'companion_period'
          ? '目前進入 14 天陪讀期，沒有額外指定章節，您可以從尚未讀完的地方從容接續。'
          : campaignPhase === 'post_campaign'
            ? '本期共讀活動已圓滿告一段落，您的個人旅程仍會持續保留，隨時歡迎回來接續閱讀。'
            : '今天先跟大家讀同一段，若有中斷的地方也別擔心，系統都替您留著。';

    return c.json({
      viewer: {
        user_id: user.user_id,
        display_name: user.display_name,
        role: user.role,
        group_code: membership.group_code,
        group_name: membership.group_name,
        team_name: membership.team_name,
      },
      calendar: {
        taipei_today: taipeiToday,
        start_date: membership.start_date,
        current_day_number: currentDayNumber,
        campaign_phase: campaignPhase,
        phase_message: phaseMessage,
      },
      progress: {
        total_completed_chapters: totalCompleted,
        total_bible_chapters: TOTAL_BIBLE_CHAPTERS,
        old_testament_completed: otCompleted,
        new_testament_completed: ntCompleted,
        remaining_chapters: TOTAL_BIBLE_CHAPTERS - totalCompleted,
        completion_percent: completionPercent,
        is_finisher: isFinisher,
      },
      today_shared_reading: todaySharedReading,
      smart_catch_up: smartCatchUp,
    });
  });

  // ==========================================================================
  // 2. POST /api/me/chapters/toggle — 逐章勾選 / 分段完成 / 取消勾選
  //    使用 Cloudflare D1 batch() 確保批次交易一致性；
  //    INSERT OR IGNORE 確保冪等不重複，DELETE 確保低於 1,189 章立即撤回完賽狀態
  // ==========================================================================
  app.post('/api/me/chapters/toggle', async (c) => {
    const user = c.get('user');

    let body: Record<string, unknown>;
    try {
      body = (await c.req.json()) as Record<string, unknown>;
    } catch {
      return c.json({ error: '請求格式錯誤，請提供有效的 JSON 內容。' }, 400);
    }

    const action = body.action;
    if (action !== 'check' && action !== 'uncheck') {
      return c.json(
        { error: 'action 欄位必須明確指定為 "check" 或 "uncheck"。' },
        400
      );
    }

    const rawChapters = body.chapter_ids;
    const chapterArray = Array.isArray(rawChapters)
      ? rawChapters
      : typeof rawChapters === 'number'
        ? [rawChapters]
        : null;

    if (!chapterArray || chapterArray.length === 0 || chapterArray.length > 50) {
      return c.json(
        { error: 'chapter_ids 必須為 1 至 50 筆有效章號（1–1189）。' },
        400
      );
    }

    const uniqueChapterIds: number[] = [];
    const dedupeSet = new Set<number>();
    for (const item of chapterArray) {
      if (
        typeof item !== 'number' ||
        !Number.isInteger(item) ||
        item < 1 ||
        item > TOTAL_BIBLE_CHAPTERS
      ) {
        return c.json(
          { error: `無效的章節編號：${String(item)}（僅接受 1 至 1189 的整數）。` },
          400
        );
      }
      if (!dedupeSet.has(item)) {
        dedupeSet.add(item);
        uniqueChapterIds.push(item);
      }
    }

    const readMode: ReadMode =
      typeof body.read_mode === 'string' &&
      VALID_READ_MODES.has(body.read_mode as ReadMode)
        ? (body.read_mode as ReadMode)
        : 'read';

    const nowIso = getNowDate(c.env.TEST_NOW_ISO).toISOString();

    const statements = uniqueChapterIds.map((chapterId) =>
      action === 'check'
        ? c.env.DB.prepare(
            `INSERT OR IGNORE INTO reading_logs (user_id, chapter_id, read_mode, completed_at)
             VALUES (?, ?, ?, ?)`
          ).bind(user.user_id, chapterId, readMode, nowIso)
        : c.env.DB.prepare(
            `DELETE FROM reading_logs
             WHERE user_id = ? AND chapter_id = ?`
          ).bind(user.user_id, chapterId)
    );

    // 透過 D1 batch() 以單一原子交易提交所有勾選／取消操作
    await c.env.DB.batch(statements);

    // 即時自 reading_logs 計算最新總章數與完賽判定（單一真實來源）
    const summary = await c.env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM reading_logs WHERE user_id = ?`
    )
      .bind(user.user_id)
      .first<{ cnt: number }>();

    const totalCompleted = Number(summary?.cnt ?? 0);
    const isFinisher = totalCompleted === TOTAL_BIBLE_CHAPTERS;
    const completionPercent =
      Math.floor((totalCompleted * 1000) / TOTAL_BIBLE_CHAPTERS) / 10;

    return c.json({
      action,
      read_mode: action === 'check' ? readMode : null,
      processed_chapter_ids: uniqueChapterIds,
      total_completed_chapters: totalCompleted,
      remaining_chapters: TOTAL_BIBLE_CHAPTERS - totalCompleted,
      completion_percent: completionPercent,
      is_finisher: isFinisher,
      message: isFinisher
        ? '已完整讀過全本 1,189 章聖經！'
        : action === 'check'
          ? `已記下 ${uniqueChapterIds.length} 章閱讀紀錄。`
          : `已取消 ${uniqueChapterIds.length} 章勾選。`,
    });
  });

  // ==========================================================================
  // 2b. GET /api/me/notes — 查詢本人私人筆記（嚴格僅限本人）
  // ==========================================================================
  app.get('/api/me/notes', async (c) => {
    const user = c.get('user');
    const result = await c.env.DB.prepare(
      `SELECT note_id, chapter_id, day_number, scripture_ref, note_type, content, created_at, updated_at
       FROM private_notes
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 100`
    )
      .bind(user.user_id)
      .all();

    return c.json({
      notes: result.results,
    });
  });

  // 小組整體共讀里程碑：只回傳全組加總（向下取整百章），不含任何個人欄位。
  // 少於 5 人時不顯示數字，避免從加總反推個人進度。
  app.get('/api/team/milestones', async (c) => {
    const user = c.get('user');
    const membership = await getActiveMembership(c.env.DB, user.user_id);
    if (!membership) {
      return c.json({ error: '您目前尚未加入任何共讀小隊。' }, 404);
    }
    const row = await c.env.DB.prepare(
      `SELECT COUNT(DISTINCT tm.user_id) AS members, COUNT(rl.chapter_id) AS chapters
       FROM team_memberships AS tm
       LEFT JOIN reading_logs AS rl ON rl.user_id = tm.user_id
       WHERE tm.group_id = ? AND tm.status = 'active'`
    )
      .bind(membership.group_id)
      .first<{ members: number; chapters: number }>();

    const enough = Number(row?.members ?? 0) >= 5;
    const rounded = enough ? Math.floor(Number(row?.chapters ?? 0) / 100) * 100 : 0;
    return c.json({
      group_name: membership.group_name,
      chapters_read_together: rounded > 0 ? rounded : null,
      message:
        rounded > 0
          ? `全組一起讀過超過 ${rounded} 章了，謝謝每一位同行者。`
          : '我們正一起出發，每一章都值得感恩。',
    });
  });

  // ==========================================================================
  // 3. GET /api/team/feed — 小隊同行互動牆
  //    - 嚴格依登入者目前有效小隊過濾（且只顯示 joined_at 之後的公開貼文）
  //    - 絕對不暴露任何 private_notes、visibility = 'private' 或個人已讀章數
  // ==========================================================================
  app.get('/api/team/feed', async (c) => {
    const user = c.get('user');
    const membership = await getActiveMembership(c.env.DB, user.user_id);

    if (!membership) {
      return c.json({ error: '您目前尚未加入任何共讀小隊。' }, 404);
    }

    const nowIso = getNowDate(c.env.TEST_NOW_ISO).toISOString();
    const limitParam = Number(c.req.query('limit') ?? 30);
    const limit = Number.isInteger(limitParam)
      ? Math.min(50, Math.max(1, limitParam))
      : 30;

    const sharesRes = await c.env.DB.prepare(
      `SELECT
         ts.share_id,
         ts.group_id,
         ts.team_id,
         t.team_name,
         ts.author_user_id,
         u.display_name AS author_display_name,
         ts.share_type,
         ts.visibility,
         ts.chapter_id,
         ts.day_number,
         ts.scripture_ref,
         ts.content,
         ts.replies_closed,
         ts.companion_matched,
         ts.expires_at,
         ts.created_at
       FROM team_shares AS ts
       INNER JOIN users AS u ON u.user_id = ts.author_user_id
       INNER JOIN teams AS t ON t.team_id = ts.team_id
       WHERE ts.deleted_at IS NULL
         AND (ts.expires_at IS NULL OR ts.expires_at > ?)
         AND ts.created_at >= ?
         AND (
           (ts.team_id = ? AND ts.visibility = 'team')
           OR (ts.group_id = ? AND ts.visibility = 'group')
         )
       ORDER BY ts.created_at DESC
       LIMIT ?`
    )
      .bind(
        nowIso,
        membership.joined_at,
        membership.team_id,
        membership.group_id,
        limit
      )
      .all<{
        share_id: string;
        group_id: string;
        team_id: string;
        team_name: string;
        author_user_id: string;
        author_display_name: string;
        share_type: ShareType;
        visibility: ShareVisibility;
        chapter_id: number | null;
        day_number: number | null;
        scripture_ref: string | null;
        content: string;
        replies_closed: number;
        companion_matched: number;
        expires_at: string | null;
        created_at: string;
      }>();

    const shareIds = sharesRes.results.map((s) => s.share_id);
    const repliesByShare = new Map<
      string,
      Array<{
        reply_id: string;
        author_user_id: string;
        author_display_name: string;
        content: string;
        created_at: string;
      }>
    >();
    const reactionsByShare = new Map<
      string,
      Array<{ reaction_type: string; count: number; reacted_by_me: boolean }>
    >();

    if (shareIds.length > 0) {
      const placeholders = shareIds.map(() => '?').join(', ');

      const repliesRes = await c.env.DB.prepare(
        `SELECT
           sr.reply_id,
           sr.share_id,
           sr.author_user_id,
           u.display_name AS author_display_name,
           sr.content,
           sr.created_at
         FROM share_replies AS sr
         INNER JOIN users AS u ON u.user_id = sr.author_user_id
         WHERE sr.deleted_at IS NULL
           AND sr.share_id IN (${placeholders})
         ORDER BY sr.created_at ASC`
      )
        .bind(...shareIds)
        .all<{
          reply_id: string;
          share_id: string;
          author_user_id: string;
          author_display_name: string;
          content: string;
          created_at: string;
        }>();

      for (const rep of repliesRes.results) {
        const list = repliesByShare.get(rep.share_id) ?? [];
        list.push({
          reply_id: rep.reply_id,
          author_user_id: rep.author_user_id,
          author_display_name: rep.author_display_name,
          content: rep.content,
          created_at: rep.created_at,
        });
        repliesByShare.set(rep.share_id, list);
      }

      const reactionsRes = await c.env.DB.prepare(
        `SELECT
           share_id,
           reaction_type,
           COUNT(*) AS cnt,
           MAX(CASE WHEN user_id = ? THEN 1 ELSE 0 END) AS reacted_by_me
         FROM share_reactions
         WHERE share_id IN (${placeholders})
         GROUP BY share_id, reaction_type`
      )
        .bind(user.user_id, ...shareIds)
        .all<{
          share_id: string;
          reaction_type: string;
          cnt: number;
          reacted_by_me: number;
        }>();

      for (const rx of reactionsRes.results) {
        const list = reactionsByShare.get(rx.share_id) ?? [];
        list.push({
          reaction_type: rx.reaction_type,
          count: Number(rx.cnt),
          reacted_by_me: rx.reacted_by_me === 1,
        });
        reactionsByShare.set(rx.share_id, list);
      }
    }

    return c.json({
      team: {
        group_id: membership.group_id,
        group_code: membership.group_code,
        group_name: membership.group_name,
        team_id: membership.team_id,
        team_name: membership.team_name,
      },
      shares: sharesRes.results.map((share) => ({
        ...share,
        is_author: share.author_user_id === user.user_id,
        replies: repliesByShare.get(share.share_id) ?? [],
        reactions: reactionsByShare.get(share.share_id) ?? [],
      })),
    });
  });

  // ==========================================================================
  // 4. POST /api/team/shares — 分享或記下私人筆記（嚴格物理分流）
  //    - visibility = 'private' -> 僅寫入 private_notes（絕不寫入 team_shares）
  //    - visibility = 'team' | 'group' -> 寫入 team_shares（代禱預設 7 日到期）
  // ==========================================================================
  app.post('/api/team/shares', async (c) => {
    const user = c.get('user');

    let body: Record<string, unknown>;
    try {
      body = (await c.req.json()) as Record<string, unknown>;
    } catch {
      return c.json({ error: '請求格式錯誤，請提供有效的 JSON 內容。' }, 400);
    }

    const shareType = body.share_type as ShareType;
    if (!VALID_SHARE_TYPES.has(shareType)) {
      return c.json(
        {
          error:
            'share_type 無效，僅接受 insight / question / life_response / companion / prayer / gratitude。',
        },
        400
      );
    }

    const visibility = body.visibility as ShareVisibility;
    if (!VALID_VISIBILITIES.has(visibility)) {
      return c.json(
        { error: 'visibility 必須明確選擇 private、team 或 group。' },
        400
      );
    }

    const rawContent = typeof body.content === 'string' ? body.content.trim() : '';
    const maxLen = visibility === 'private' ? 1000 : 500;
    if (rawContent.length === 0 || rawContent.length > maxLen) {
      return c.json(
        { error: `內容不可空白，且長度上限為 ${maxLen} 字。` },
        400
      );
    }

    let chapterId: number | null = null;
    if (body.chapter_id !== undefined && body.chapter_id !== null) {
      if (
        typeof body.chapter_id !== 'number' ||
        !Number.isInteger(body.chapter_id) ||
        body.chapter_id < 1 ||
        body.chapter_id > TOTAL_BIBLE_CHAPTERS
      ) {
        return c.json({ error: 'chapter_id 必須介於 1 至 1189 之間。' }, 400);
      }
      chapterId = body.chapter_id;
    }

    let dayNumber: number | null = null;
    if (body.day_number !== undefined && body.day_number !== null) {
      if (
        typeof body.day_number !== 'number' ||
        !Number.isInteger(body.day_number) ||
        body.day_number < 1 ||
        body.day_number > 119
      ) {
        return c.json({ error: 'day_number 必須介於 1 至 119 之間。' }, 400);
      }
      dayNumber = body.day_number;
    }

    const scriptureRef =
      typeof body.scripture_ref === 'string' && body.scripture_ref.trim().length > 0
        ? body.scripture_ref.trim().slice(0, 100)
        : chapterId
          ? describeChapter(chapterId)?.label ?? null
          : null;

    const now = getNowDate(c.env.TEST_NOW_ISO);
    const nowIso = now.toISOString();

    // 分流 A：僅自己可見 -> 實體寫入 private_notes（無 team_id、無公開欄位）
    if (visibility === 'private') {
      const noteId = generateId('note');
      await c.env.DB.prepare(
        `INSERT INTO private_notes (
           note_id, user_id, chapter_id, day_number, scripture_ref,
           note_type, content, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          noteId,
          user.user_id,
          chapterId,
          dayNumber,
          scriptureRef,
          shareType,
          rawContent,
          nowIso,
          nowIso
        )
        .run();

      return c.json(
        {
          destination: 'private_notes',
          visibility: 'private',
          note: {
            note_id: noteId,
            chapter_id: chapterId,
            day_number: dayNumber,
            scripture_ref: scriptureRef,
            note_type: shareType,
            content: rawContent,
            created_at: nowIso,
          },
          message: '已安全存為私人筆記，僅您本人可見。',
        },
        201
      );
    }

    // 分流 B：明確選擇分享給本小隊（team）或整個小組（group）-> 寫入 team_shares
    const membership = await getActiveMembership(c.env.DB, user.user_id);
    if (!membership) {
      return c.json(
        { error: '您目前尚未加入小隊，無法發布小隊公開分享。' },
        403
      );
    }

    const shareId = generateId('shr');
    const needsLeaderAttention = body.needs_leader_attention === true ? 1 : 0;
    // 依規格書：代禱串預設 7 日後自動到期移除
    const expiresAt =
      shareType === 'prayer'
        ? new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString()
        : null;

    await c.env.DB.prepare(
      `INSERT INTO team_shares (
         share_id, group_id, team_id, author_user_id, share_type, visibility,
         chapter_id, day_number, scripture_ref, content,
         replies_closed, companion_matched, needs_leader_attention,
         expires_at, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?)`
    )
      .bind(
        shareId,
        membership.group_id,
        membership.team_id,
        user.user_id,
        shareType,
        visibility,
        chapterId,
        dayNumber,
        scriptureRef,
        rawContent,
        needsLeaderAttention,
        expiresAt,
        nowIso,
        nowIso
      )
      .run();

    return c.json(
      {
        destination: 'team_shares',
        visibility,
        share: {
          share_id: shareId,
          group_id: membership.group_id,
          team_id: membership.team_id,
          share_type: shareType,
          visibility,
          chapter_id: chapterId,
          day_number: dayNumber,
          scripture_ref: scriptureRef,
          content: rawContent,
          expires_at: expiresAt,
          created_at: nowIso,
        },
        message:
          visibility === 'group'
            ? '已分享至整個小組。'
            : `已分享至「${membership.team_name}」。`,
      },
      201
    );
  });

  // ==========================================================================
  // 4b. POST /api/team/shares/:shareId/replies — 簡短溫暖回應
  // ==========================================================================
  app.post('/api/team/shares/:shareId/replies', async (c) => {
    const user = c.get('user');
    const shareId = c.req.param('shareId');
    const membership = await getActiveMembership(c.env.DB, user.user_id);

    if (!membership) {
      return c.json({ error: '您目前尚未加入任何共讀小隊。' }, 403);
    }

    let body: Record<string, unknown>;
    try {
      body = (await c.req.json()) as Record<string, unknown>;
    } catch {
      return c.json({ error: '請求格式錯誤。' }, 400);
    }

    const content = typeof body.content === 'string' ? body.content.trim() : '';
    if (content.length === 0 || content.length > 300) {
      return c.json({ error: '回覆不可空白，且上限為 300 字。' }, 400);
    }

    const nowIso = getNowDate(c.env.TEST_NOW_ISO).toISOString();

    const targetShare = await c.env.DB.prepare(
      `SELECT share_id, group_id, team_id, visibility, replies_closed, expires_at
       FROM team_shares
       WHERE share_id = ? AND deleted_at IS NULL`
    )
      .bind(shareId)
      .first<{
        share_id: string;
        group_id: string;
        team_id: string;
        visibility: ShareVisibility;
        replies_closed: number;
        expires_at: string | null;
      }>();

    if (!targetShare) {
      return c.json({ error: '找不到這則分享，可能已被作者收回。' }, 404);
    }
    if (targetShare.expires_at && targetShare.expires_at <= nowIso) {
      return c.json({ error: '這則分享已超過顯示期間。' }, 410);
    }
    if (targetShare.replies_closed === 1) {
      return c.json({ error: '作者已關閉這則分享的回覆功能。' }, 403);
    }

    const canAccess =
      (targetShare.visibility === 'team' &&
        targetShare.team_id === membership.team_id) ||
      (targetShare.visibility === 'group' &&
        targetShare.group_id === membership.group_id);

    if (!canAccess) {
      return c.json({ error: '您沒有權限回覆這則分享。' }, 403);
    }

    const replyId = generateId('rep');
    await c.env.DB.prepare(
      `INSERT INTO share_replies (reply_id, share_id, author_user_id, content, created_at)
       VALUES (?, ?, ?, ?, ?)`
    )
      .bind(replyId, shareId, user.user_id, content, nowIso)
      .run();

    return c.json(
      {
        reply: {
          reply_id: replyId,
          share_id: shareId,
          author_user_id: user.user_id,
          author_display_name: user.display_name,
          content,
          created_at: nowIso,
        },
      },
      201
    );
  });

  // ==========================================================================
  // 4c. POST /api/care/requests — 組員主動提出陪讀聯絡請求（不附帶章數與筆記）
  // ==========================================================================
  app.post('/api/care/requests', async (c) => {
    const user = c.get('user');
    const membership = await getActiveMembership(c.env.DB, user.user_id);
    if (!membership) {
      return c.json({ error: '您目前尚未加入任何共讀小隊。' }, 403);
    }

    let body: Record<string, unknown> = {};
    try {
      body = (await c.req.json()) as Record<string, unknown>;
    } catch {
      body = {};
    }

    const preferredWindow =
      typeof body.preferred_contact_window === 'string'
        ? body.preferred_contact_window.trim().slice(0, 60) || null
        : null;
    const note =
      typeof body.note_from_requester === 'string'
        ? body.note_from_requester.trim().slice(0, 200) || null
        : null;

    const teamInfo = await c.env.DB.prepare(
      `SELECT leader_user_id, backup_leader_user_id FROM teams WHERE team_id = ?`
    )
      .bind(membership.team_id)
      .first<{
        leader_user_id: string | null;
        backup_leader_user_id: string | null;
      }>();

    const existingOpen = await c.env.DB.prepare(
      `SELECT request_id FROM care_requests
       WHERE group_id = ? AND requester_user_id = ? AND status IN ('pending', 'accepted')`
    )
      .bind(membership.group_id, user.user_id)
      .first<{ request_id: string }>();

    if (existingOpen) {
      return c.json(
        { error: '您已有一筆進行中的陪讀請求，帶領者將儘快與您聯絡。' },
        409
      );
    }

    const requestId = generateId('care');
    const nowIso = getNowDate(c.env.TEST_NOW_ISO).toISOString();

    await c.env.DB.prepare(
      `INSERT INTO care_requests (
         request_id, group_id, team_id, requester_user_id,
         assigned_leader_id, backup_leader_id, status,
         preferred_contact_window, note_from_requester, requested_at
       ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`
    )
      .bind(
        requestId,
        membership.group_id,
        membership.team_id,
        user.user_id,
        teamInfo?.leader_user_id ?? null,
        teamInfo?.backup_leader_user_id ?? null,
        preferredWindow,
        note,
        nowIso
      )
      .run();

    return c.json(
      {
        request_id: requestId,
        status: 'pending',
        message: '已送出陪讀聯絡意願，僅通知帶領者，不會附帶您的閱讀進度或筆記。',
      },
      201
    );
  });

  // ==========================================================================
  // 5. GET /api/leader/companion-center — 帶領者陪伴中心（嚴格牧養隱私邊界）
  //    - 權限守門員：requireLeaderMiddleware（僅限 role = 'leader'）
  //    - SQL 層級絕不查詢、不 JOIN reading_logs 與 private_notes
  //    - 僅查詢 v_leader_care_feed 與每週靜態帶領素材
  //    - 嚴格拒絕或忽略任何試圖指定特定組員 user_id 探查進度之查詢參數
  // ==========================================================================
  app.get('/api/leader/companion-center', async (c) => {
    const leader = c.get('user');

    // 防禦性阻擋：若有人嘗試傳入 user_id / target_user_id / member_id 探查個別組員，明確拒絕或記錄阻斷
    if (
      c.req.query('user_id') ||
      c.req.query('target_user_id') ||
      c.req.query('member_id')
    ) {
      return c.json(
        {
          error:
            '帶領者陪伴中心不提供指定查詢個別組員進度或私人資料，僅顯示組員主動公開與求助之陪伴清單。',
        },
        403
      );
    }

    const membership = await getActiveMembership(c.env.DB, leader.user_id);
    if (!membership) {
      return c.json({ error: '找不到您所屬的帶領小組。' }, 404);
    }

    const now = getNowDate(c.env.TEST_NOW_ISO);
    const taipeiToday = getTaipeiDateString(now);
    const currentDayNumber = computeCampaignDayNumber(
      membership.start_date,
      taipeiToday
    );
    const currentWeekNumber = Math.min(
      17,
      Math.max(1, Math.ceil(Math.max(1, currentDayNumber) / 7))
    );

    const requestedWeekParam = c.req.query('week');
    const targetWeekNumber =
      requestedWeekParam && /^\d+$/.test(requestedWeekParam)
        ? Math.min(17, Math.max(1, Number(requestedWeekParam)))
        : currentWeekNumber;

    // 僅查詢物理隔離視圖 v_leader_care_feed（完全無 reading_logs、無 private_notes）
    const careFeedRes = await c.env.DB.prepare(
      `SELECT
         care_category,
         item_id,
         team_id,
         team_name,
         member_display_name,
         item_status,
         share_type,
         scripture_ref,
         summary_text,
         contact_window,
         other_reply_count,
         created_at
       FROM v_leader_care_feed
       WHERE group_id = ?
       ORDER BY created_at DESC`
    )
      .bind(membership.group_id)
      .all<{
        care_category: 'care_request' | 'companion_seek' | 'unanswered_share';
        item_id: string;
        team_id: string;
        team_name: string;
        member_display_name: string;
        item_status: string;
        share_type: string;
        scripture_ref: string | null;
        summary_text: string;
        contact_window: string | null;
        other_reply_count: number;
        created_at: string;
      }>();

    const careRequests = careFeedRes.results.filter(
      (row) => row.care_category === 'care_request'
    );
    const companionAndPrayerNeeds = careFeedRes.results.filter(
      (row) => row.care_category === 'companion_seek'
    );
    const unansweredPublicShares = careFeedRes.results.filter(
      (row) => row.care_category === 'unanswered_share'
    );

    return c.json({
      group: {
        group_id: membership.group_id,
        group_code: membership.group_code,
        group_name: membership.group_name,
        cohort_label: membership.cohort_label,
        taipei_today: taipeiToday,
        current_day_number: currentDayNumber,
        current_week_number: currentWeekNumber,
      },
      privacy_boundary_notice:
        '本頁面僅彙整組員主動提出的陪讀請求與小隊公開留言，不含任何組員個人已讀章數、漏讀數、上線時間或私人筆記。',
      care_requests: careRequests,
      companion_and_prayer_needs: companionAndPrayerNeeds,
      unanswered_public_shares: unansweredPublicShares,
      weekly_guide: buildWeeklyLeaderGuide(targetWeekNumber),
    });
  });

  return app;
}

export const app = createApp();
export default app;
