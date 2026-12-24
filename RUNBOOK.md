# 讀經樂 Runbook

本 runbook 適用於 canonical upstream `emting/readingbible`。操作遠端 Cloudflare 資源前，先確認自己位於此 repo、目標 Worker 為 `readingbible`，且不是 fork。

## 環境邊界

| 環境 | 目前狀態 | 資料存放 | 使用時機 |
| --- | --- | --- | --- |
| local | 已內建 | `scripts/local-server.ts` 的記憶體 SQLite / 測試 seed | 本機開發與驗收 |
| CI | 已內建 | Node SQLite in-memory；無遠端資源 | PR 最小工程基線 |
| PR preview | `wrangler.toml` 有必填的空白 `previews = { }` | 刻意不綁定 D1；API 以 `D1_NOT_BOUND` 離線模式回應 | Cloudflare Workers Builds branch preview，避免寫入正式資料 |
| staging | **尚未在 `wrangler.toml` 定義** | 不適用 | 需要時另開專用 PR 新增獨立 Worker 與獨立 D1 |
| production | `wrangler.toml` top-level Worker `readingbible` | `bible-joy-a131-db` D1 | 正式服務 |

目前沒有可安全使用的 `--env staging` 設定；不要在未補齊獨立 staging Worker、D1 與 secret 前自行假設 staging 存在。staging 絕不可共用 production D1 或 `AUTH_JWT_SECRET`。PR preview 也不是 staging；若要讓 preview 測試登入/API，需另建 preview-safe D1 並透過 Cloudflare Preview secret 機制設定獨立 `AUTH_JWT_SECRET`。

## 本機開發與快速驗證

```bash
bun install --frozen-lockfile
bun run dev
```

整合模式（正式 build、同一套 Hono API、記憶體 SQLite）：

```bash
bun run build
bun x tsx scripts/local-server.ts
```

離開前至少執行：

```bash
bun run check
```

此指令不部署，只執行 typecheck、測試、D1 驗證、前端 build 與 Worker dry-run。

## 首次建立或重建 D1

`wrangler.toml` 已綁定 production D1：`binding = "DB"`、`database_name = "bible-joy-a131-db"`。若資料庫已存在，不要重建或覆蓋；先與維護者確認資料保留需求。

只有首次 provisioning 或獲授權重建空環境時才執行：

```bash
bunx wrangler d1 create bible-joy-a131-db
```

`d1 create` 會輸出新的 `database_id`。先把 `wrangler.toml` 的 `[[d1_databases]].database_id` 更新為該值，並用 `bun run validate:worker` 確認 Worker binding 指向目標資料庫，再執行：

```bash
bunx wrangler d1 execute bible-joy-a131-db --remote --file=./db/schema.sql
bunx wrangler d1 execute bible-joy-a131-db --remote --file=./db/seed_a131.sql
```

若只是初始化既有 production 資料庫，不要變更 `database_id`；先確認目前 binding 就是要初始化的資料庫。

注意事項：

- `schema.sql` 建立 baseline tables/views/indexes；`seed_a131.sql` 是 A131 試行種子資料，使用 `INSERT OR IGNORE`，可重複執行。
- 若未來 schema 需要演進，應新增經 review 的增量 migration/執行步驟，不要直接覆寫 production 資料。
- 操作遠端 D1 前先用 `bun run verify:d1` 在本地驗證 SQL 與隱私約束。
- 不要把真实使用者資料放入 seed；seed 只能使用虛構試行資料。

## Deploy production

部署前：

1. 確認 branch 已 review 且 CI 通過。
2. 確認 diff 沒有 secret、真实個資或非預期 D1 變更。
3. 在本機通過 `bun run check`。
4. 確認 Cloudflare 身分與帳號權限（不要在 shell 輸出或檔案中露出 token）。

部署：

```bash
bun run build
bunx wrangler deploy
```

部署後至少檢查：

```bash
curl -fsS https://<production-host>/api/health
```

並以瀏覽器開啟首頁，確認靜態資產、PWA 與 API 都能載入。若 Worker 或 D1 binding 異常，API 會回傳明確錯誤；不要以降級隱私檢查或關閉驗證方式「修復」。

## AUTH_JWT_SECRET 管理

`AUTH_JWT_SECRET` 是 HMAC-SHA256 session JWT 簽章密鑰，只能用 Cloudflare secret 管理：

```bash
bunx wrangler secret put AUTH_JWT_SECRET --name readingbible
```

規則：

- 使用足够長的高熵隨機字串；程式只要求至少 16 字元，但正式環境應使用更長的隨機 secret。
- 不要把值寫進 git、PR、CI log、terminal 分享訊息或 `.env.example`。
- 不要用命令列參數直接帶入 secret；使用 `wrangler secret put` 的互動輸入或 Cloudflare Dashboard。
- staging 與 production 必須使用不同 secret；目前 staging 未定義，不得借用 production secret。
- 更換 secret 會使既有簽章 session 失效，使用者需重新登入；rotate 需另行取得使用者/維護者批准，並選低影響時段執行。
- 若 secret 疑似外洩，先回報並獲准後再 rotate；history rewrite 或外部服務金鑰處理不屬於一般部署 PR。

`ALLOWED_ORIGIN` 只在確有跨來源前端時設定為單一明確 origin；同源部署不需要設定，且不得使用萬用字元放寬 API CORS。

## Staging 補建原則

若需要 staging，另開專用 PR，不與功能修改混合。最低要求：

1. 在 `wrangler.toml` 新增 `[env.staging]`、獨立 Worker 名稱與獨立 D1 binding。
2. 初始化 staging D1 的 schema/seed，不可寫入 production D1。
3. 為 staging 設定獨立 `AUTH_JWT_SECRET`。
4. CI 仍只跑 dry-run；實際 staging deploy 由獲授權維護者執行。
5. README/runbook 更新環境矩陣與部署命令。

## 驗收流程

### 自動化基線（每次 PR）

```bash
bun run typecheck
bun run test
bun run verify:d1
bun run build
bun run validate:worker
```

或一次執行：

```bash
bun run check
```

### 瀏覽器離線與效能驗收（重大 UI/PWA/API 變更）

先啟動整合伺服器：

```bash
bun run build
bun x tsx scripts/local-server.ts
```

另開 terminal，指定本機 Chrome/Chromium 後執行：

```bash
CHROMIUM=/path/to/chrome bun run verify:offline
```

此腳本驗證 Fast 4G 冷載入、離線打卡與恢復連線同步、console error、觸控熱區與 200 併發 API 請求。`SLOW=1` 可改用慢速 4G 條件。

### Production release 驗收

- `/api/health` 回傳 `ok: true`。
- 首頁、今日讀經、小隊/同行頁可載入且無 console error。
- 未登入、組員、小隊長、小組長權限符合預期。
- 私人筆記與個人進度不得出現在帶領者陪伴中心。
- 離線勾選後恢復連線可同步；不可出現重複計數。
- 若本次涉及 D1 schema/seed，先在 staging 或授權空環境演練，並保留可回復步驟。
