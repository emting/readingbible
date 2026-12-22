-- ============================================================================
-- 讀經樂｜一起走完全本聖經
-- A131「新瓶裝新酒」試行小組初期種子資料 seed_a131.sql
--
-- 【適用環境】Cloudflare D1 本機開發 / 試行環境初始化（wrangler d1 execute）
-- 【安全與隱私原則】
-- 1. 全部採用虛構試行暱稱與外部受管登入佔位識別（auth_subject），不含真實個資或明文密碼。
-- 2. 全數採用 INSERT OR IGNORE，可安全重複執行且具冪等性。
-- 3. 涵蓋規格書核心驗證情境：
--    - 兩個 5 人固定小隊（符合 4–6 人原則）與一筆換隊歷史紀錄（transferred -> active）
--    - 雙軌進度與中斷後歸隊（小禾：漏讀創世記 41–50 與出埃及記 1–10，第 7 天直接跟讀出埃及記 11–15）
--    - 私人筆記隔離驗證（含專屬識別字樣，確認絕不出現在 v_leader_care_feed）
--    - 小隊互動牆 6 種完整類型、私人草稿隔離、已回覆與未回覆分享、以及組員主動陪讀請求
-- ============================================================================

PRAGMA foreign_keys = ON;

-- ----------------------------------------------------------------------------
-- 1. 建立 A131「新瓶裝新酒」試行小組（119 天共讀 + 14 天陪讀期）
-- ----------------------------------------------------------------------------
INSERT OR IGNORE INTO groups (
  group_id, group_code, group_name, cohort_label,
  plan_id, start_date, total_days, companion_days, timezone, status
) VALUES (
  'grp_a131_2026s1',
  'A131',
  '新瓶裝新酒',
  '2026 春季試行第一期',
  'a131_bible_119_v1',
  '2026-04-06',
  119,
  14,
  'Asia/Taipei',
  'active'
);

-- ----------------------------------------------------------------------------
-- 2. 建立試行帳號（10 位成人：2 位小組長、2 位小隊長、6 位組員）
--    注意：無任何 last_login_at / last_active_at 欄位
-- ----------------------------------------------------------------------------
INSERT OR IGNORE INTO users (
  user_id, auth_subject, display_name, role, preferred_extra_chapters, reminder_enabled, consent_version
) VALUES
  -- 第一小隊（活水小隊）成員
  ('usr_a131_leader_01',  'oidc|a131-trial-leader-01',  '守望組長', 'leader',  2, 0, 'v1.0'),
  ('usr_a131_captain_01', 'oidc|a131-trial-captain-01', '約書亞',   'captain', 2, 0, 'v1.0'),
  ('usr_a131_member_01',  'oidc|a131-trial-member-01',  '以恩',     'member',  2, 0, 'v1.0'),
  ('usr_a131_member_02',  'oidc|a131-trial-member-02',  '小禾',     'member',  2, 0, 'v1.0'),
  ('usr_a131_member_03',  'oidc|a131-trial-member-03',  '恩慈',     'member',  3, 0, 'v1.0'),
  -- 第二小隊（芥菜種小隊）成員
  ('usr_a131_leader_02',  'oidc|a131-trial-leader-02',  '巴拿巴',   'leader',  2, 0, 'v1.0'),
  ('usr_a131_captain_02', 'oidc|a131-trial-captain-02', '以斯帖',   'captain', 2, 0, 'v1.0'),
  ('usr_a131_member_04',  'oidc|a131-trial-member-04',  '提摩太',   'member',  2, 0, 'v1.0'),
  ('usr_a131_member_05',  'oidc|a131-trial-member-05',  '米利暗',   'member',  1, 0, 'v1.0'),
  ('usr_a131_member_06',  'oidc|a131-trial-member-06',  '路得',     'member',  2, 0, 'v1.0');

-- ----------------------------------------------------------------------------
-- 3. 建立兩個固定小隊（每隊上限 6 人，目前各 5 人，互設具名值班與備援帶領者）
-- ----------------------------------------------------------------------------
INSERT OR IGNORE INTO teams (
  team_id, group_id, team_name, max_members,
  captain_user_id, leader_user_id, backup_leader_user_id, status
) VALUES
  (
    'team_a131_01',
    'grp_a131_2026s1',
    '活水小隊',
    6,
    'usr_a131_captain_01',
    'usr_a131_leader_01',
    'usr_a131_leader_02',
    'active'
  ),
  (
    'team_a131_02',
    'grp_a131_2026s1',
    '芥菜種小隊',
    6,
    'usr_a131_captain_02',
    'usr_a131_leader_02',
    'usr_a131_leader_01',
    'active'
  );

-- ----------------------------------------------------------------------------
-- 4. 建立小隊成員關聯（含 1 筆示範換隊歷史：路得自活水小隊轉至芥菜種小隊）
-- ----------------------------------------------------------------------------
INSERT OR IGNORE INTO team_memberships (
  membership_id, group_id, team_id, user_id, status, joined_at, left_at, transfer_note
) VALUES
  -- 活水小隊（5 位有效成員）
  ('mem_a131_01', 'grp_a131_2026s1', 'team_a131_01', 'usr_a131_leader_01',  'active', '2026-04-05T12:00:00.000Z', NULL, NULL),
  ('mem_a131_02', 'grp_a131_2026s1', 'team_a131_01', 'usr_a131_captain_01', 'active', '2026-04-05T12:05:00.000Z', NULL, NULL),
  ('mem_a131_03', 'grp_a131_2026s1', 'team_a131_01', 'usr_a131_member_01',  'active', '2026-04-05T12:10:00.000Z', NULL, NULL),
  ('mem_a131_04', 'grp_a131_2026s1', 'team_a131_01', 'usr_a131_member_02',  'active', '2026-04-05T12:15:00.000Z', NULL, NULL),
  ('mem_a131_05', 'grp_a131_2026s1', 'team_a131_01', 'usr_a131_member_03',  'active', '2026-04-05T12:20:00.000Z', NULL, NULL),
  -- 路得之換隊歷史（舊隊紀錄標記 transferred 並填入 left_at，再於新隊建立 active）
  ('mem_a131_06_prev', 'grp_a131_2026s1', 'team_a131_01', 'usr_a131_member_06', 'transferred', '2026-04-05T12:25:00.000Z', '2026-04-08T01:00:00.000Z', '依作息時間私下申請調整至晚間時段小隊'),
  -- 芥菜種小隊（5 位有效成員）
  ('mem_a131_07', 'grp_a131_2026s1', 'team_a131_02', 'usr_a131_leader_02',  'active', '2026-04-05T12:00:00.000Z', NULL, NULL),
  ('mem_a131_08', 'grp_a131_2026s1', 'team_a131_02', 'usr_a131_captain_02', 'active', '2026-04-05T12:05:00.000Z', NULL, NULL),
  ('mem_a131_09', 'grp_a131_2026s1', 'team_a131_02', 'usr_a131_member_04',  'active', '2026-04-05T12:10:00.000Z', NULL, NULL),
  ('mem_a131_10', 'grp_a131_2026s1', 'team_a131_02', 'usr_a131_member_05',  'active', '2026-04-05T12:15:00.000Z', NULL, NULL),
  ('mem_a131_11', 'grp_a131_2026s1', 'team_a131_02', 'usr_a131_member_06',  'active', '2026-04-08T01:00:00.000Z', NULL, NULL);

-- ----------------------------------------------------------------------------
-- 5. 逐章閱讀紀錄（reading_logs）— 模擬第 7 天（出埃及記 11–20 章）之真實情境
--    使用 SQLite 遞迴 CTE 搭配 INSERT OR IGNORE 批次產生不重複章節紀錄
-- ----------------------------------------------------------------------------

-- 情境 A：以恩（穩定跟讀第 1–6 天，共 60 章：創世記 1–50、出埃及記 1–10）
WITH RECURSIVE seq(n) AS (
  SELECT 1
  UNION ALL
  SELECT n + 1 FROM seq WHERE n < 60
)
INSERT OR IGNORE INTO reading_logs (user_id, chapter_id, read_mode, completed_at)
SELECT 'usr_a131_member_01', n, 'read', '2026-04-11T13:30:00.000Z'
FROM seq;

-- 情境 B：小禾（中斷後歸隊範例：讀完第 1–4 天 [1..40]，第 5–6 天 [41..60] 出差漏讀，
--         第 7 天先跟大家讀出埃及記 11–15 [61..65]，共 45 章，過去缺口精準為 20 章）
WITH RECURSIVE seq_early(n) AS (
  SELECT 1
  UNION ALL
  SELECT n + 1 FROM seq_early WHERE n < 40
)
INSERT OR IGNORE INTO reading_logs (user_id, chapter_id, read_mode, completed_at)
SELECT 'usr_a131_member_02', n, 'read', '2026-04-09T14:00:00.000Z'
FROM seq_early;

INSERT OR IGNORE INTO reading_logs (user_id, chapter_id, read_mode, completed_at) VALUES
  ('usr_a131_member_02', 61, 'audio', '2026-04-12T00:30:00.000Z'),
  ('usr_a131_member_02', 62, 'audio', '2026-04-12T00:35:00.000Z'),
  ('usr_a131_member_02', 63, 'audio', '2026-04-12T00:40:00.000Z'),
  ('usr_a131_member_02', 64, 'audio', '2026-04-12T00:45:00.000Z'),
  ('usr_a131_member_02', 65, 'audio', '2026-04-12T00:50:00.000Z');

-- 情境 C：提摩太（示範紙本聖經 + 有聲聖經混合登記，第 1–2 天共 20 章）
WITH RECURSIVE seq_paper(n) AS (
  SELECT 1
  UNION ALL
  SELECT n + 1 FROM seq_paper WHERE n < 20
)
INSERT OR IGNORE INTO reading_logs (user_id, chapter_id, read_mode, completed_at)
SELECT
  'usr_a131_member_04',
  n,
  CASE WHEN n <= 10 THEN 'paper' ELSE 'audio' END,
  '2026-04-07T13:00:00.000Z'
FROM seq_paper;

-- ----------------------------------------------------------------------------
-- 6. 私人筆記（private_notes）— 僅本人可見，物理與小隊及帶領者完全隔離
-- ----------------------------------------------------------------------------
INSERT OR IGNORE INTO private_notes (
  note_id, user_id, chapter_id, day_number, scripture_ref, note_type, content, created_at
) VALUES
  (
    'note_a131_01',
    'usr_a131_member_02',
    64,
    7,
    '出埃及記 14 章',
    'life_response',
    '【私人筆記隔離測試】最近工作變動讓我常對明天焦慮，讀到過紅海時提醒自己先安靜站住看神的作為。',
    '2026-04-12T01:05:00.000Z'
  ),
  (
    'note_a131_02',
    'usr_a131_member_01',
    3,
    1,
    '創世記 3 章',
    'prayer',
    '【私人代禱不公開】求神幫助我在家裡的對話少一點防衛，多一點誠實傾聽。',
    '2026-04-06T14:20:00.000Z'
  );

-- ----------------------------------------------------------------------------
-- 7. 小隊互動牆（team_shares）— 完整示範 6 種互動類型 + 1 則 private 不外露貼文
-- ----------------------------------------------------------------------------
INSERT OR IGNORE INTO team_shares (
  share_id, group_id, team_id, author_user_id, share_type, visibility,
  chapter_id, day_number, scripture_ref, content,
  replies_closed, companion_matched, needs_leader_attention, expires_at, created_at
) VALUES
  -- (1) 今日亮光（已有同行者回覆，不會出現在「未回覆待關注」清單）
  (
    'shr_a131_01',
    'grp_a131_2026s1',
    'team_a131_01',
    'usr_a131_member_01',
    'insight',
    'team',
    1,
    1,
    '創世記 1 章',
    '我一直想快點讀完，卻在「神看著是好的」停了一下。今天想試著也看見身邊的好。',
    0, 0, 0, NULL,
    '2026-04-06T12:30:00.000Z'
  ),
  -- (2) 想找人陪讀（公開且尚未配對 -> 進入 v_leader_care_feed）
  (
    'shr_a131_02',
    'grp_a131_2026s1',
    'team_a131_01',
    'usr_a131_member_02',
    'companion',
    'team',
    61,
    7,
    '出埃及記 11–15 章',
    '這兩天出差剛回來，今天下班想先用聽的跟大家讀出埃及記，有人願意各自聽一段、晚上再留一句話嗎？',
    0, 0, 0, NULL,
    '2026-04-12T02:15:00.000Z'
  ),
  -- (3) 我還不明白（尚未收到其他同行者回覆 -> 進入 v_leader_care_feed）
  (
    'shr_a131_03',
    'grp_a131_2026s1',
    'team_a131_01',
    'usr_a131_member_03',
    'question',
    'team',
    54,
    6,
    '出埃及記 4 章',
    '讀到神使法老的心剛硬時有點卡住，不知道聚會時能不能一起討論這段的上下文？',
    0, 0, 1, NULL,
    '2026-04-11T15:00:00.000Z'
  ),
  -- (4) 請為我禱告（公開代禱串，設定 7 日後自動到期 -> 進入 v_leader_care_feed）
  (
    'shr_a131_04',
    'grp_a131_2026s1',
    'team_a131_02',
    'usr_a131_member_05',
    'prayer',
    'team',
    66,
    7,
    '出埃及記 16 章',
    '最近家裡有些行程變動，心裡很容易為明天煩躁，請大家為我能有平靜安穩的心禱告。',
    0, 0, 0, '2099-12-31T23:59:59.000Z',
    '2026-04-12T03:00:00.000Z'
  ),
  -- (5) 生活回應（公開分享，已有回覆）
  (
    'shr_a131_05',
    'grp_a131_2026s1',
    'team_a131_02',
    'usr_a131_member_04',
    'life_response',
    'team',
    12,
    2,
    '創世記 12 章',
    '跟著亞伯蘭走過的地名，想到自己今年也準備轉換新環境，決定每天出門前先唸一段經文再出發。',
    0, 0, 0, NULL,
    '2026-04-07T14:10:00.000Z'
  ),
  -- (6) 感謝同行者（公開至整個小組 group）
  (
    'shr_a131_06',
    'grp_a131_2026s1',
    'team_a131_02',
    'usr_a131_member_06',
    'gratitude',
    'group',
    50,
    5,
    '創世記 50 章',
    '謝謝小隊長這週調整時間陪我順完創世記最後幾章，有人同行真的比較不會想放棄！',
    0, 0, 0, NULL,
    '2026-04-10T13:45:00.000Z'
  ),
  -- (7) 僅自己可見草稿（visibility = 'private' -> 物理不進入 v_leader_care_feed）
  (
    'shr_a131_07_private',
    'grp_a131_2026s1',
    'team_a131_01',
    'usr_a131_member_01',
    'prayer',
    'private',
    22,
    3,
    '創世記 22 章',
    '【僅本人暫存測試】這則尚未公開，不應出現在小隊牆或帶領者陪伴中心。',
    0, 0, 0, NULL,
    '2026-04-08T15:00:00.000Z'
  );

-- ----------------------------------------------------------------------------
-- 8. 互動簡短回應（share_replies）與輕量同行標記（share_reactions）
-- ----------------------------------------------------------------------------
INSERT OR IGNORE INTO share_replies (
  reply_id, share_id, author_user_id, content, created_at
) VALUES
  (
    'rep_a131_01',
    'shr_a131_01',
    'usr_a131_captain_01',
    '我也常常讀太快！謝謝你提醒我停下來看見日常裡的美好。',
    '2026-04-06T13:15:00.000Z'
  ),
  (
    'rep_a131_02',
    'shr_a131_05',
    'usr_a131_captain_02',
    '為你即將展開的新環境祝福，這段路我們一起慢慢走。',
    '2026-04-07T14:40:00.000Z'
  ),
  (
    'rep_a131_03',
    'shr_a131_06',
    'usr_a131_leader_02',
    '看見彼此扶持真的很暖心，歡迎來到芥菜種小隊！',
    '2026-04-10T14:05:00.000Z'
  );

INSERT OR IGNORE INTO share_reactions (share_id, user_id, reaction_type, created_at) VALUES
  ('shr_a131_01', 'usr_a131_captain_01', 'read_it',        '2026-04-06T13:14:00.000Z'),
  ('shr_a131_01', 'usr_a131_member_02',  'read_it',        '2026-04-06T14:00:00.000Z'),
  ('shr_a131_02', 'usr_a131_captain_01', 'will_accompany', '2026-04-12T02:40:00.000Z'),
  ('shr_a131_04', 'usr_a131_leader_02',  'will_pray',      '2026-04-12T03:15:00.000Z');

-- ----------------------------------------------------------------------------
-- 9. 主動陪讀聯絡請求（care_requests）
--    組員主動送出聯絡意願，僅暴露聯絡需求與方便時段，不附帶任何進度章數
-- ----------------------------------------------------------------------------
INSERT OR IGNORE INTO care_requests (
  request_id, group_id, team_id, requester_user_id,
  assigned_leader_id, backup_leader_id, status,
  preferred_contact_window, note_from_requester, requested_at
) VALUES
  (
    'care_a131_01',
    'grp_a131_2026s1',
    'team_a131_01',
    'usr_a131_member_02',
    'usr_a131_leader_01',
    'usr_a131_leader_02',
    'pending',
    '平日晚上 20:30–21:30',
    '想請組長這週陪我一起用有聲聖經聽一小段，聊一下最近的心境。',
    '2026-04-12T02:30:00.000Z'
  );
