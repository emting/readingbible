import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import appTsRaw from '../../workers/app.ts?raw';
import authTsRaw from '../../workers/auth.ts?raw';
import planHelpersTsRaw from '../../workers/planHelpers.ts?raw';
import wranglerTomlRaw from '../../wrangler.toml?raw';
import pagesEntryRaw from '../../functions/api/[[route]].ts?raw';
import privacyTestRaw from '../../workers/__tests__/privacy_guard.test.ts?raw';
import vitestReport from '../data/vitest_privacy_report.json';

type ApiFileKey =
  | 'app'
  | 'auth'
  | 'helpers'
  | 'wrangler'
  | 'pages'
  | 'test';

interface SourceFileEntry {
  key: ApiFileKey;
  label: string;
  path: string;
  filename: string;
  mime: string;
  content: string;
}

const SOURCE_FILES: SourceFileEntry[] = [
  {
    key: 'app',
    label: 'workers/app.ts',
    path: 'workers/app.ts',
    filename: 'app.ts',
    mime: 'text/typescript;charset=utf-8',
    content: appTsRaw,
  },
  {
    key: 'auth',
    label: 'workers/auth.ts',
    path: 'workers/auth.ts',
    filename: 'auth.ts',
    mime: 'text/typescript;charset=utf-8',
    content: authTsRaw,
  },
  {
    key: 'helpers',
    label: 'workers/planHelpers.ts',
    path: 'workers/planHelpers.ts',
    filename: 'planHelpers.ts',
    mime: 'text/typescript;charset=utf-8',
    content: planHelpersTsRaw,
  },
  {
    key: 'wrangler',
    label: 'wrangler.toml',
    path: 'wrangler.toml',
    filename: 'wrangler.toml',
    mime: 'text/plain;charset=utf-8',
    content: wranglerTomlRaw,
  },
  {
    key: 'pages',
    label: 'Pages 入口',
    path: 'functions/api/[[route]].ts',
    filename: '[[route]].ts',
    mime: 'text/typescript;charset=utf-8',
    content: pagesEntryRaw,
  },
  {
    key: 'test',
    label: 'privacy_guard.test.ts',
    path: 'workers/__tests__/privacy_guard.test.ts',
    filename: 'privacy_guard.test.ts',
    mime: 'text/typescript;charset=utf-8',
    content: privacyTestRaw,
  },
];

const API_ROUTES = [
  {
    method: 'GET',
    path: '/api/me/today',
    auth: 'JWT 本人',
    summary:
      '依台北時區與小組起讀日計算第 N 天（119 共讀 + 14 陪讀 + 活動後累積），回傳今日共讀與智慧補讀（預設切出 2 章）及精準 is_finisher。',
  },
  {
    method: 'POST',
    path: '/api/me/chapters/toggle',
    auth: 'JWT 本人',
    summary:
      '支援單章或最多 50 章批次勾選（INSERT OR IGNORE）與取消（DELETE），以 D1 batch() 原子提交並即時重算 1,189 章完賽狀態。',
  },
  {
    method: 'GET',
    path: '/api/team/feed',
    auth: 'JWT 有效隊員',
    summary:
      '依登入者有效小隊與 joined_at 過濾動態牆，附帶簡短回覆與同行標記；絕不暴露私人筆記或跨隊內容。',
  },
  {
    method: 'POST',
    path: '/api/team/shares',
    auth: 'JWT 本人／隊員',
    summary:
      '嚴格物理分流：visibility = private 僅寫入 private_notes；team / group 才寫入 team_shares（代禱自動設 7 日到期）。',
  },
  {
    method: 'GET',
    path: '/api/leader/companion-center',
    auth: 'JWT + 小組長守門',
    summary:
      '僅查詢 v_leader_care_feed 與每週靜態帶領素材；拒絕任何指定組員 user_id 探查（403），SQL 零接觸 reading_logs 與 private_notes。',
  },
];

function triggerTextDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function WorkersApiView() {
  const [selectedFileKey, setSelectedFileKey] = useState<ApiFileKey>('app');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const activeFile =
    SOURCE_FILES.find((f) => f.key === selectedFileKey) ?? SOURCE_FILES[0];

  const assertions = vitestReport.testResults?.[0]?.assertionResults ?? [];

  async function handleCopy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 2000);
    } catch {
      setCopiedKey(null);
    }
  }

  return (
    <section className="space-y-6">
      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#DFE2DA] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#EAECE6]">
        <div className="p-4 space-y-1">
          <p className="text-xs text-[#5A6B64]">後端框架與部署架構</p>
          <p className="font-mono-num text-xl font-semibold text-[#133B31]">
            Hono · D1
          </p>
          <p className="text-xs text-[#5A6B64]">
            支援 Pages Functions 與 Workers 入口
          </p>
        </div>

        <div className="p-4 space-y-1">
          <p className="text-xs text-[#5A6B64]">核心業務端點</p>
          <p className="font-mono-num text-xl font-semibold text-[#133B31]">
            8 支路由
          </p>
          <p className="text-xs text-[#5A6B64]">
            全面參數化 SQL · D1 batch() 交易
          </p>
        </div>

        <div className="p-4 space-y-1">
          <p className="text-xs text-[#5A6B64]">Vitest 隱私與邏輯測試</p>
          <p className="font-mono-num text-xl font-semibold text-[#166534]">
            {vitestReport.numPassedTests} / {vitestReport.numTotalTests} 通過
          </p>
          <p className="text-xs text-[#5A6B64]">
            實機 SQLite D1 驗證零洩漏
          </p>
        </div>

        <div className="p-4 space-y-1">
          <p className="text-xs text-[#5A6B64]">身分與角色守門員</p>
          <p className="font-mono-num text-xl font-semibold text-[#133B31]">
            HS256 JWT
          </p>
          <p className="text-xs text-[#5A6B64]">
            零 last_login_at 寫入 · 嚴拒偽造 user_id
          </p>
        </div>
      </div>

      {/* API Routes Overview Table */}
      <div className="bg-white border border-[#DFE2DA] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#DFE2DA] bg-[#F9FAF7]">
          <h2 className="text-sm font-semibold text-[#133B31]">
            Cloudflare Pages Functions / Workers API 路由規格
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-[#FAFBF8] border-b border-[#EAECE6] text-xs font-medium text-[#5A6B64]">
              <tr>
                <th className="py-2.5 pl-5 pr-3 w-20 whitespace-nowrap">方法</th>
                <th className="py-2.5 px-3 w-64 whitespace-nowrap">路徑</th>
                <th className="py-2.5 px-3 w-36 whitespace-nowrap">權限守門</th>
                <th className="py-2.5 pl-3 pr-5 whitespace-nowrap">
                  核心商業邏輯與隱私邊界
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF1EB] text-xs">
              {API_ROUTES.map((route) => (
                <tr key={route.path} className="hover:bg-[#FAFBF8]">
                  <td className="py-3 pl-5 pr-3 font-mono-num font-semibold text-[#133B31] whitespace-nowrap">
                    {route.method}
                  </td>
                  <td className="py-3 px-3 font-mono-num text-[#172621] whitespace-nowrap">
                    {route.path}
                  </td>
                  <td className="py-3 px-3 text-[#6C5840] font-medium whitespace-nowrap">
                    {route.auth}
                  </td>
                  <td className="py-3 pl-3 pr-5 text-[#4F615A] leading-relaxed">
                    {route.summary}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Vitest Real Execution Report */}
      <div className="bg-white border border-[#DFE2DA] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#DFE2DA] bg-[#F9FAF7] flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <h2 className="text-sm font-semibold text-[#133B31]">
            Vitest 隱私邊界自動化測試實跑結果（privacy_guard.test.ts）
          </h2>
          <span className="font-mono-num text-xs text-[#166534]">
            npx vitest run · {vitestReport.numPassedTests}/
            {vitestReport.numTotalTests} PASSED
          </span>
        </div>
        <div className="divide-y divide-[#EFF1EB]">
          {assertions.map((item) => (
            <div
              key={item.fullName}
              className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div className="space-y-0.5">
                <p className="font-medium text-[#172621]">{item.title}</p>
                <p className="text-[#5A6B64]">
                  {item.ancestorTitles.join(' / ')}
                </p>
              </div>
              <div className="flex items-center gap-3 font-mono-num whitespace-nowrap shrink-0">
                <span className="text-[#5A6B64]">
                  {Math.round(item.duration)} ms
                </span>
                <span className="font-semibold text-[#166534]">通過</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Source Code Inspector + Copy / Download */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="選擇檢視後端原始碼檔案"
            className="inline-flex flex-wrap items-center p-1 bg-[#EAECE6] rounded-lg"
          >
            {SOURCE_FILES.map((file) => (
              <button
                key={file.key}
                type="button"
                role="tab"
                aria-selected={selectedFileKey === file.key}
                onClick={() => setSelectedFileKey(file.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedFileKey === file.key
                    ? 'bg-white text-[#133B31] shadow-xs'
                    : 'text-[#556760] hover:text-[#172621]'
                }`}
              >
                {file.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleCopy(activeFile.key, activeFile.content)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#172621] bg-white border border-[#D4D9CF] rounded-lg hover:border-[#1B5747] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedKey === activeFile.key ? (
                <>
                  <Check
                    className="w-3.5 h-3.5 text-[#166534]"
                    aria-hidden="true"
                  />
                  已複製
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  複製此檔案
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() =>
                triggerTextDownload(
                  activeFile.filename,
                  activeFile.content,
                  activeFile.mime
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1B5747] rounded-lg hover:bg-[#134236] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              下載 {activeFile.filename}
            </button>
          </div>
        </div>

        <div className="bg-[#14221E] border border-[#243933] rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#243933] flex items-center justify-between text-xs text-[#9BB0A8] font-mono-num">
            <span>{activeFile.path}</span>
            <span>
              {activeFile.content.split('\n').length.toLocaleString('en-US')} 行
            </span>
          </div>
          <pre className="font-mono-num text-xs leading-relaxed text-[#E4EDE9] p-5 overflow-auto max-h-[680px]">
            {activeFile.content}
          </pre>
        </div>
      </div>
    </section>
  );
}
