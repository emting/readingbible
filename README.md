# 讀經樂｜一起走完全本聖經

`emting/readingbible` 是讀經樂的 canonical upstream。產品目標是支持 A131「新瓶裝新酒」119 天全本聖經共讀與 14 天陪讀：不比較快慢、不追蹤上線時間，並以固定小隊、智慧補讀、離線可用與隱私隔離降低參與壓力。

## 產品與技術範圍

- 前端：React、Vite、Tailwind CSS，提供 PWA / 離線閱讀與同步體驗。
- 後端：Cloudflare Workers + Static Assets，Hono API 位於 `workers/`。
- 資料：Cloudflare D1（SQLite），schema 與 A131 試行種子資料位於 `db/`。
- 隱私紅線：`reading_logs` 與 `private_notes` 不得流入帶領者陪伴中心；不得新增 `last_login_at`、`last_active_at`、`last_seen_at` 等上線追蹤欄位。

詳細部署、secret、staging/production 與驗收流程見 [RUNBOOK.md](./RUNBOOK.md)。

## 本機開發

需求：Bun 1.5+、Node.js 24+；只有部署或操作遠端 D1 時才需要 Cloudflare 權限。

```bash
bun install --frozen-lockfile
bun run dev
```

Vite dev server 預設在 `http://localhost:3000`。若要驗收「正式 build + Hono API + 記憶體 SQLite」整合行為：

```bash
bun run build
bun x tsx scripts/local-server.ts
```

整合驗收伺服器在 `http://127.0.0.1:8787`，使用測試用 JWT secret 與記憶體資料庫，不會連接正式 D1。

## 驗證指令

| 指令 | 用途 |
| --- | --- |
| `bun run typecheck` | TypeScript typecheck（等同現有 `bun run lint`） |
| `bun run test` | Vitest worker/API/隱私邊界測試 |
| `bun run verify:d1` | 以 Node SQLite 驗證 schema、seed、索引與隱私約束 |
| `bun run build` | 產生 `dist/` 前端靜態資產 |
| `bun run validate:worker` | `wrangler deploy --dry-run`，驗證 Worker 打包與 binding 設定 |
| `bun run check` | 依序執行 typecheck、測試、D1 驗證、build 與 Worker dry-run |

`scripts/verify-offline.mjs` 是人工驗收用的瀏覽器端到端腳本；執行方式與前置條件見 [RUNBOOK.md](./RUNBOOK.md#驗收流程)。它需要本機 Chromium/Chrome，因為效能量測與離線行為需要在真實瀏覽器觀察，不列入最小 CI。

## CI

GitHub Actions 於 pull request 與 `main` push 執行最小工程基線：typecheck、Vitest、D1 schema/privacy verification、production build、Wrangler deploy dry-run。CI 不部署、不操作遠端 D1，也不接觸任何 Cloudflare secret。

## 貢獻原則

- PR 應小而專注；不要混合同一 PR 中的功能、部署設定與大重構。
- 任何涉及隱私、權限或資料庫結構的變更，必須同時更新或補強對應測試。
- 不要提交真实 secret/token/password；`.env.example` 只能保留佔位值。
- `ludy2099201/readingbible` 是 contribution fork，不是 canonical，也不應作為 production deploy 來源。
