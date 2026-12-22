-- ============================================================================
-- 讀經樂｜一起走完全本聖經（A131「新瓶裝新酒」試行小組）
-- Cloudflare D1 (SQLite) 完整資料庫建表語法 schema.sql
--
-- 【核心設計與牧養隱私紅線】
-- 1. 全本新教聖經 66 卷共 1,189 章（chapter_id: 1..1189，舊約 1..929，新約 930..1189）。
-- 2. reading_logs 以 (user_id, chapter_id) 作為複合主鍵並啟用 WITHOUT ROWID 聚簇儲存，
--    搭配 CHECK (chapter_id BETWEEN 1 AND 1189) 與 INSERT OR IGNORE，確保冪等不重複計數。
-- 3. 完賽判定以 reading_logs 即時 COUNT(*) = 1189 為唯一真實來源；漏 1 章即為 1,188 章，
--    取消勾選任一章即透過 DELETE 自動撤回完賽狀態，絕不出現快取不同步。
-- 4. 嚴禁任何資料表出現 last_login_at、last_active_at、last_seen_at 等追蹤上線時間欄位。
-- 5. private_notes 物理移除 team_id 與 visibility 欄位，從結構杜絕誤公開至小隊。
-- 6. v_leader_care_feed 專供「帶領者陪伴中心」查詢，物理零接觸 reading_logs 與 private_notes。
-- 7. 針對 Cloudflare D1 按掃描列數（Rows Read）計費特性，設計覆蓋與複合索引降低查詢成本。
-- ============================================================================

PRAGMA foreign_keys = ON;

-- ----------------------------------------------------------------------------
-- 1. 小組與期別設定（groups）
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS groups (
  group_id         TEXT    PRIMARY KEY,
  group_code       TEXT    NOT NULL UNIQUE,             -- 例如 'A131'
  group_name       TEXT    NOT NULL,                    -- 例如 '新瓶裝新酒'
  cohort_label     TEXT    NOT NULL,                    -- 例如 '2026 春季試行第一期'
  plan_id          TEXT    NOT NULL DEFAULT 'a131_bible_119_v1',
  start_date       TEXT    NOT NULL,                    -- YYYY-MM-DD（台北時區第 1 天）
  total_days       INTEGER NOT NULL DEFAULT 119 CHECK (total_days = 119),
  companion_days   INTEGER NOT NULL DEFAULT 14  CHECK (companion_days >= 0),
  timezone         TEXT    NOT NULL DEFAULT 'Asia/Taipei',
  status           TEXT    NOT NULL DEFAULT 'active'
                   CHECK (status IN ('draft', 'active', 'companion_period', 'archived')),
  created_at       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ----------------------------------------------------------------------------
-- 2. 使用者與角色（users）
--    角色：member（組員）、captain（小隊長）、leader（小組長）
--    【隱私紅線】絕不設置 last_login_at、last_active_at 或任何上線時間追蹤欄位
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  user_id                  TEXT    PRIMARY KEY,
  auth_subject             TEXT    NOT NULL UNIQUE,     -- 外部受管登入識別（OIDC / Magic Link / Passkey）
  display_name             TEXT    NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 30),
  role                     TEXT    NOT NULL DEFAULT 'member'
                           CHECK (role IN ('member', 'captain', 'leader')),
  preferred_extra_chapters INTEGER NOT NULL DEFAULT 2
                           CHECK (preferred_extra_chapters BETWEEN 0 AND 10), -- 智慧補讀每日預設加讀章數
  reminder_enabled         INTEGER NOT NULL DEFAULT 0
                           CHECK (reminder_enabled IN (0, 1)),                -- 預設關閉通知，零催讀壓力
  consent_version          TEXT    NOT NULL DEFAULT 'v1.0',
  is_active                INTEGER NOT NULL DEFAULT 1
                           CHECK (is_active IN (0, 1)),
  created_at               TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at               TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ----------------------------------------------------------------------------
-- 3. 固定小隊（teams）
--    每隊 4–6 人，一期固定，並指定具名值班小組長與備援同工
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS teams (
  team_id                TEXT    PRIMARY KEY,
  group_id               TEXT    NOT NULL REFERENCES groups(group_id) ON DELETE CASCADE,
  team_name              TEXT    NOT NULL CHECK (length(trim(team_name)) BETWEEN 1 AND 40),
  max_members            INTEGER NOT NULL DEFAULT 6 CHECK (max_members BETWEEN 4 AND 6),
  captain_user_id        TEXT    REFERENCES users(user_id) ON DELETE SET NULL,
  leader_user_id         TEXT    REFERENCES users(user_id) ON DELETE SET NULL,
  backup_leader_user_id  TEXT    REFERENCES users(user_id) ON DELETE SET NULL,
  status                 TEXT    NOT NULL DEFAULT 'active'
                         CHECK (status IN ('active', 'archived')),
  created_at             TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at             TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (group_id, team_name)
);

-- ----------------------------------------------------------------------------
-- 4. 小隊成員與換隊歷史（team_memberships）
--    保留完整換隊時間區間（joined_at / left_at）：
--    - 每位組員在同一小組內同時最多僅有一個 status = 'active' 的有效小隊
--    - 換隊時將舊紀錄更新為 transferred 並填入 left_at，再新增新小隊 active 紀錄
--    - 個人 reading_logs 與 private_notes 獨立於小隊之外，換隊完全不受影響
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS team_memberships (
  membership_id   TEXT PRIMARY KEY,
  group_id        TEXT NOT NULL REFERENCES groups(group_id) ON DELETE CASCADE,
  team_id         TEXT NOT NULL REFERENCES teams(team_id) ON DELETE CASCADE,
  user_id         TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  status          TEXT NOT NULL DEFAULT 'active'
                  CHECK (status IN ('active', 'transferred', 'left')),
  joined_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  left_at         TEXT,
  transfer_note   TEXT,                                -- 僅供行政紀錄換隊備註（不含敏感牧養內容）
  CHECK (
    (status = 'active' AND left_at IS NULL)
    OR (status IN ('transferred', 'left') AND left_at IS NOT NULL)
  )
);

-- ----------------------------------------------------------------------------
-- 5. 一次性入隊邀請憑證（invitations）
--    僅保存雜湊摘要（token_hash），絕不存明文邀請碼
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS invitations (
  invitation_id   TEXT    PRIMARY KEY,
  group_id        TEXT    NOT NULL REFERENCES groups(group_id) ON DELETE CASCADE,
  team_id         TEXT    NOT NULL REFERENCES teams(team_id) ON DELETE CASCADE,
  token_hash      TEXT    NOT NULL UNIQUE,
  created_by      TEXT    NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  max_uses        INTEGER NOT NULL DEFAULT 1 CHECK (max_uses BETWEEN 1 AND 6),
  used_count      INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0 AND used_count <= max_uses),
  expires_at      TEXT    NOT NULL,
  revoked_at      TEXT,
  created_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ----------------------------------------------------------------------------
-- 6. 逐章閱讀紀錄（reading_logs）
--    【冪等與完賽核心表】
--    - 複合主鍵 (user_id, chapter_id) + WITHOUT ROWID 聚簇儲存
--    - CHECK (chapter_id BETWEEN 1 AND 1189) 確保僅接受有效新教聖經章號
--    - 勾選時使用 INSERT OR IGNORE，重複點擊絕不重複計算
--    - 取消勾選時直接 DELETE，完賽狀態（COUNT(*) = 1189）即時自動撤回
--    - 【權限紅線】小組長 API 路由嚴禁對此表執行 SELECT 或 JOIN
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reading_logs (
  user_id       TEXT    NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  chapter_id    INTEGER NOT NULL CHECK (chapter_id BETWEEN 1 AND 1189),
  read_mode     TEXT    NOT NULL DEFAULT 'read'
                CHECK (read_mode IN ('read', 'audio', 'paper')), -- 螢幕、音訊、紙本等值
  completed_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, chapter_id)
) WITHOUT ROWID;

-- ----------------------------------------------------------------------------
-- 7. 私人完賽回顧（reading_milestones）
--    僅本人讀寫，供走完 1,189 章後撰寫個人感恩回顧；不取代 reading_logs 作為完賽真值
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reading_milestones (
  user_id            TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  group_id           TEXT NOT NULL REFERENCES groups(group_id) ON DELETE CASCADE,
  revisit_verse_ref  TEXT,                             -- 想重讀的一段經文
  grateful_person    TEXT,                             -- 想感謝的一位同行者
  action_commitment  TEXT,                             -- 願意付諸行動的一件事
  updated_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, group_id)
) WITHOUT ROWID;

-- ----------------------------------------------------------------------------
-- 8. 私人筆記（private_notes）
--    【物理隱私隔離】
--    - 刻意不設 team_id 與 visibility 欄位，從資料庫結構阻絕任何跨隊查詢
--    - 若組員決定分享至小隊，前端須經預覽確認後另行寫入 team_shares
--    - 【權限紅線】小組長 API 路由嚴禁對此表執行 SELECT 或 JOIN
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS private_notes (
  note_id        TEXT    PRIMARY KEY,
  user_id        TEXT    NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  chapter_id     INTEGER CHECK (chapter_id IS NULL OR chapter_id BETWEEN 1 AND 1189),
  day_number     INTEGER CHECK (day_number IS NULL OR day_number BETWEEN 1 AND 119),
  scripture_ref  TEXT,                                 -- 例如 '創世記 1 章'
  note_type      TEXT    NOT NULL DEFAULT 'insight'
                 CHECK (note_type IN (
                   'insight',        -- 今日亮光
                   'question',       -- 我還不明白
                   'life_response',  -- 生活回應
                   'companion',      -- 想找人陪讀
                   'prayer',         -- 請為我禱告
                   'gratitude'       -- 感謝同行者
                 )),
  content        TEXT    NOT NULL CHECK (length(trim(content)) > 0 AND length(content) <= 1000),
  created_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ----------------------------------------------------------------------------
-- 9. 小隊互動牆（team_shares）
--    支援 6 種牧養互動類型與公開範圍設定：
--    - insight（今日亮光）、question（我還不明白）、life_response（生活回應）
--    - companion（想找人陪讀）、prayer（請為我禱告）、gratitude（感謝同行者）
--    公開範圍 visibility：
--    - private：僅作者本人暫存/收回可見（絕不進入小隊牆與帶領者視圖）
--    - team：分享給本固定小隊（預設）
--    - group：分享給整個小組（例如 A131 全組感恩見證）
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS team_shares (
  share_id                 TEXT    PRIMARY KEY,
  group_id                 TEXT    NOT NULL REFERENCES groups(group_id) ON DELETE CASCADE,
  team_id                  TEXT    NOT NULL REFERENCES teams(team_id) ON DELETE CASCADE,
  author_user_id           TEXT    NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  share_type               TEXT    NOT NULL
                           CHECK (share_type IN (
                             'insight',        -- 今日亮光
                             'question',       -- 我還不明白
                             'life_response',  -- 生活回應
                             'companion',      -- 想找人陪讀
                             'prayer',         -- 請為我禱告
                             'gratitude'       -- 感謝同行者
                           )),
  visibility               TEXT    NOT NULL DEFAULT 'team'
                           CHECK (visibility IN ('private', 'team', 'group')),
  chapter_id               INTEGER CHECK (chapter_id IS NULL OR chapter_id BETWEEN 1 AND 1189),
  day_number               INTEGER CHECK (day_number IS NULL OR day_number BETWEEN 1 AND 119),
  scripture_ref            TEXT,                       -- 例如 '出埃及記 16 章'
  content                  TEXT    NOT NULL CHECK (length(trim(content)) > 0 AND length(content) <= 500),
  replies_closed           INTEGER NOT NULL DEFAULT 0 CHECK (replies_closed IN (0, 1)),
  companion_matched        INTEGER NOT NULL DEFAULT 0 CHECK (companion_matched IN (0, 1)),
  needs_leader_attention   INTEGER NOT NULL DEFAULT 0 CHECK (needs_leader_attention IN (0, 1)),
  expires_at               TEXT,                       -- 代禱貼文依規格預設 7 日後自動下架
  deleted_at               TEXT,                       -- 作者收回貼文時標記，同步隱藏該串回覆
  created_at               TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at               TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ----------------------------------------------------------------------------
-- 10. 互動簡短回應（share_replies）
--     回覆自動承接原貼文（team_shares）的可見範圍，不另設獨立公開設定
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS share_replies (
  reply_id        TEXT PRIMARY KEY,
  share_id        TEXT NOT NULL REFERENCES team_shares(share_id) ON DELETE CASCADE,
  author_user_id  TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  content         TEXT NOT NULL CHECK (length(trim(content)) > 0 AND length(content) <= 300),
  deleted_at      TEXT,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ----------------------------------------------------------------------------
-- 11. 輕量同行回應標記（share_reactions）
--     每人每則每種回應唯一（複合主鍵 + WITHOUT ROWID），不設積分或按讚排行
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS share_reactions (
  share_id       TEXT NOT NULL REFERENCES team_shares(share_id) ON DELETE CASCADE,
  user_id        TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  reaction_type  TEXT NOT NULL
                 CHECK (reaction_type IN (
                   'read_it',         -- 我讀到了
                   'will_pray',       -- 我願意為你禱告
                   'will_accompany'   -- 我願意陪讀
                 )),
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (share_id, user_id, reaction_type)
) WITHOUT ROWID;

-- ----------------------------------------------------------------------------
-- 12. 主動陪讀聯絡請求（care_requests）
--     僅紀錄組員主動提出的「希望帶領者聯絡」意願與處理狀態；
--     絕不自動附帶個人已讀章數、漏讀天數或私人筆記，亦不保存晤談內容。
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS care_requests (
  request_id                TEXT PRIMARY KEY,
  group_id                  TEXT NOT NULL REFERENCES groups(group_id) ON DELETE CASCADE,
  team_id                   TEXT NOT NULL REFERENCES teams(team_id) ON DELETE CASCADE,
  requester_user_id         TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  assigned_leader_id        TEXT REFERENCES users(user_id) ON DELETE SET NULL,
  backup_leader_id          TEXT REFERENCES users(user_id) ON DELETE SET NULL,
  status                    TEXT NOT NULL DEFAULT 'pending'
                            CHECK (status IN ('pending', 'accepted', 'contacted', 'closed', 'withdrawn')),
  preferred_contact_window  TEXT,                      -- 例如 '平日晚上 20:00–21:30'
  note_from_requester       TEXT CHECK (note_from_requester IS NULL OR length(note_from_requester) <= 200),
  requested_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  accepted_at               TEXT,
  contacted_at              TEXT,
  closed_at                 TEXT,
  withdrawn_at              TEXT
);

-- ============================================================================
-- Cloudflare D1（SQLite）讀取列數（Rows Read）最佳化索引
-- 說明：D1 計費與效能直接取決於每次查詢掃描的列數，以下複合與覆蓋索引
--       確保高頻查詢（個人總章數、小隊動態牆、帶領者陪伴視圖、換隊權限檢查）
--       直接走索引範圍掃描或覆蓋掃描，避免全表掃描（SCAN TABLE）。
-- ============================================================================

-- [1] 小隊成員：單一小組內每人同時最多一個有效小隊（支援無痛換隊並保留歷史）
CREATE UNIQUE INDEX IF NOT EXISTS idx_team_memberships_one_active_per_group
  ON team_memberships (group_id, user_id)
  WHERE status = 'active';

-- [2] 小隊成員：快速取得特定小隊目前 4–6 位成員名單與加入時間（供換隊後過濾動態起點）
CREATE INDEX IF NOT EXISTS idx_team_memberships_team_active
  ON team_memberships (team_id, status, user_id, joined_at);

-- [3] 小隊成員：依使用者反查其所屬有效小隊（每次 API 授權檢查必走）
CREATE INDEX IF NOT EXISTS idx_team_memberships_user_active
  ON team_memberships (user_id, status, group_id, team_id);

-- [4] 逐章閱讀紀錄：
--     reading_logs 已採 PRIMARY KEY (user_id, chapter_id) WITHOUT ROWID，
--     執行 SELECT COUNT(*) FROM reading_logs WHERE user_id = ? 與
--     SELECT chapter_id FROM reading_logs WHERE user_id = ? AND chapter_id < ?
--     皆直接命中主鍵聚簇索引前綴（0 次回表，最多掃描 1,189 列）。
--     補建 (user_id, completed_at DESC) 僅供本人檢視最近補登時間軸。
CREATE INDEX IF NOT EXISTS idx_reading_logs_user_completed_at
  ON reading_logs (user_id, completed_at DESC);

-- [5] 私人筆記：本人依建立時間倒序檢視（覆蓋條件 user_id）
CREATE INDEX IF NOT EXISTS idx_private_notes_user_created
  ON private_notes (user_id, created_at DESC);

-- [6] 小隊互動牆：高頻撈取特定小隊有效貼文（過濾 deleted_at IS NULL 與公開範圍）
CREATE INDEX IF NOT EXISTS idx_team_shares_team_feed
  ON team_shares (team_id, visibility, created_at DESC)
  WHERE deleted_at IS NULL;

-- [7] 小隊互動牆：專供帶領者陪伴中心依小組篩選公開貼文與特定互動類型
CREATE INDEX IF NOT EXISTS idx_team_shares_group_care
  ON team_shares (group_id, visibility, share_type, created_at DESC)
  WHERE deleted_at IS NULL;

-- [8] 小隊互動牆：本人檢視自己發過的貼文或定期清理已到期代禱串
CREATE INDEX IF NOT EXISTS idx_team_shares_author_created
  ON team_shares (author_user_id, created_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_team_shares_expires_at
  ON team_shares (expires_at)
  WHERE expires_at IS NOT NULL AND deleted_at IS NULL;

-- [9] 互動簡短回應：覆蓋索引（Covering Index）同時服務「單串回覆清單」與「非作者回覆計數」
CREATE INDEX IF NOT EXISTS idx_share_replies_share_active
  ON share_replies (share_id, author_user_id, created_at ASC)
  WHERE deleted_at IS NULL;

-- [10] 主動陪讀聯絡請求：每人在同一小組同時最多一筆待接手/已接手請求
CREATE UNIQUE INDEX IF NOT EXISTS idx_care_requests_one_open_per_user
  ON care_requests (group_id, requester_user_id)
  WHERE status IN ('pending', 'accepted');

-- [11] 主動陪讀聯絡請求：帶領者陪伴中心依小組與狀態查詢（覆蓋排序）
CREATE INDEX IF NOT EXISTS idx_care_requests_group_open
  ON care_requests (group_id, status, requested_at DESC)
  WHERE status IN ('pending', 'accepted');

-- ============================================================================
-- 隱私物理隔離 SQL Views
-- ============================================================================

-- ----------------------------------------------------------------------------
-- View A：v_leader_care_feed（專供「帶領者陪伴中心」查詢）
-- 【牧養隱私物理防呆】
--   1. 本視圖完全不查詢、不 JOIN reading_logs 與 private_notes。
--   2. 僅聚合三類「組員主動公開或主動求助」之陪伴事項：
--      - care_request     ：組員主動提出的陪讀／聯絡請求（pending / accepted）
--      - companion_seek   ：公開的「想找人陪讀」或「請為我禱告」需要關注留言
--      - unanswered_share ：公開且未關閉回覆、但尚無其他同行者回應（或主動標記需關注）之分享
--   3. 自動排除 visibility = 'private'、作者已收回（deleted_at IS NOT NULL）與已過期貼文。
-- ----------------------------------------------------------------------------
CREATE VIEW IF NOT EXISTS v_leader_care_feed AS
-- 區塊 1：組員主動提出的陪讀聯絡請求（不含任何章數與個人筆記）
SELECT
  'care_request'                              AS care_category,
  cr.request_id                               AS item_id,
  cr.group_id                                 AS group_id,
  cr.team_id                                  AS team_id,
  t.team_name                                 AS team_name,
  cr.requester_user_id                        AS member_user_id,
  u.display_name                              AS member_display_name,
  cr.status                                   AS item_status,
  'care_request'                              AS share_type,
  NULL                                        AS scripture_ref,
  COALESCE(
    cr.note_from_requester,
    '組員主動提出陪讀聯絡請求（無須說明進度）'
  )                                           AS summary_text,
  cr.preferred_contact_window                 AS contact_window,
  cr.assigned_leader_id                       AS assigned_leader_id,
  cr.backup_leader_id                         AS backup_leader_id,
  0                                           AS other_reply_count,
  cr.requested_at                             AS created_at
FROM care_requests AS cr
INNER JOIN users AS u ON u.user_id = cr.requester_user_id
INNER JOIN teams AS t ON t.team_id = cr.team_id
WHERE cr.status IN ('pending', 'accepted')

UNION ALL

-- 區塊 2：公開分享中之「想找人陪讀 / 請為我禱告 / 尚未被其他同行者回覆 / 標記需關注」留言
SELECT
  CASE
    WHEN ts.share_type IN ('companion', 'prayer') THEN 'companion_seek'
    ELSE 'unanswered_share'
  END                                         AS care_category,
  ts.share_id                                 AS item_id,
  ts.group_id                                 AS group_id,
  ts.team_id                                  AS team_id,
  t.team_name                                 AS team_name,
  ts.author_user_id                           AS member_user_id,
  u.display_name                              AS member_display_name,
  CASE
    WHEN ts.share_type = 'companion' AND ts.companion_matched = 1 THEN 'matched'
    ELSE 'open'
  END                                         AS item_status,
  ts.share_type                               AS share_type,
  ts.scripture_ref                            AS scripture_ref,
  ts.content                                  AS summary_text,
  NULL                                        AS contact_window,
  t.leader_user_id                            AS assigned_leader_id,
  t.backup_leader_user_id                     AS backup_leader_id,
  (
    SELECT COUNT(*)
    FROM share_replies AS sr
    WHERE sr.share_id = ts.share_id
      AND sr.deleted_at IS NULL
      AND sr.author_user_id != ts.author_user_id
  )                                           AS other_reply_count,
  ts.created_at                               AS created_at
FROM team_shares AS ts
INNER JOIN users AS u ON u.user_id = ts.author_user_id
INNER JOIN teams AS t ON t.team_id = ts.team_id
WHERE ts.deleted_at IS NULL
  AND ts.visibility IN ('team', 'group')
  AND (ts.expires_at IS NULL OR ts.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  AND (
    (ts.share_type = 'companion' AND ts.companion_matched = 0)
    OR ts.share_type = 'prayer'
    OR ts.needs_leader_attention = 1
    OR (
      ts.replies_closed = 0
      AND NOT EXISTS (
        SELECT 1
        FROM share_replies AS sr
        WHERE sr.share_id = ts.share_id
          AND sr.deleted_at IS NULL
          AND sr.author_user_id != ts.author_user_id
      )
    )
  );

-- ----------------------------------------------------------------------------
-- View B：v_user_reading_summary（僅供本人 API 查詢個人完賽與進度統計）
-- 【使用限制】僅允許於已驗證身分之 GET /api/me/progress 路由搭配 WHERE user_id = ? 使用；
--             嚴禁暴露於任何小組長、小隊長或小隊動態 API。
-- ----------------------------------------------------------------------------
CREATE VIEW IF NOT EXISTS v_user_reading_summary AS
SELECT
  u.user_id                                                    AS user_id,
  COUNT(rl.chapter_id)                                         AS completed_chapters,
  SUM(CASE WHEN rl.chapter_id BETWEEN 1 AND 929 THEN 1 ELSE 0 END)
                                                               AS ot_completed_chapters,
  SUM(CASE WHEN rl.chapter_id BETWEEN 930 AND 1189 THEN 1 ELSE 0 END)
                                                               AS nt_completed_chapters,
  1189 - COUNT(rl.chapter_id)                                  AS remaining_chapters,
  CASE WHEN COUNT(rl.chapter_id) = 1189 THEN 1 ELSE 0 END      AS is_completed
FROM users AS u
LEFT JOIN reading_logs AS rl ON rl.user_id = u.user_id
GROUP BY u.user_id;
