import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import schemaSqlRaw from '../../db/schema.sql?raw';
import seedSqlRaw from '../../db/seed_a131.sql?raw';
import verificationReport from '../data/d1_verification_report.json';

type SqlSubTab = 'schema' | 'seed' | 'verify';

function downloadSqlFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'application/sql;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

const CARE_CATEGORY_LABEL: Record<string, string> = {
  care_request: '主動陪讀請求',
  companion_seek: '公開陪讀／代禱',
  unanswered_share: '尚無回覆待關注',
};

const SHARE_TYPE_LABEL: Record<string, string> = {
  care_request: '請求帶領者聯絡',
  insight: '今日亮光',
  question: '我還不明白',
  life_response: '生活回應',
  companion: '想找人陪讀',
  prayer: '請為我禱告',
  gratitude: '感謝同行者',
};

export default function D1DatabaseView() {
  const [subTab, setSubTab] = useState<SqlSubTab>('schema');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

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

  const activeSql = subTab === 'seed' ? seedSqlRaw : schemaSqlRaw;
  const activeFilename = subTab === 'seed' ? 'seed_a131.sql' : 'schema.sql';

  return (
    <section className="space-y-6">
      {/* Sub-navigation + Download Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Cloudflare D1 資料庫檢視切換"
          className="inline-flex flex-wrap items-center p-1 bg-[#EAECE6] rounded-lg"
        >
          {(
            [
              ['schema', 'schema.sql（建表、視圖與索引）'],
              ['seed', 'seed_a131.sql（A131 試行種子資料）'],
              ['verify', 'SQLite 實機驗證與查詢計畫'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={subTab === key}
              onClick={() => setSubTab(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === key
                  ? 'bg-white text-[#133B31] shadow-xs'
                  : 'text-[#556760] hover:text-[#172621]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => downloadSqlFile('schema.sql', schemaSqlRaw)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#172621] bg-white border border-[#D4D9CF] rounded-lg hover:border-[#1B5747] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            下載 schema.sql
          </button>
          <button
            type="button"
            onClick={() => downloadSqlFile('seed_a131.sql', seedSqlRaw)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1B5747] rounded-lg hover:bg-[#134236] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            下載 seed_a131.sql
          </button>
        </div>
      </div>

      {/* Compact Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#DFE2DA] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#EAECE6]">
        <div className="p-4 space-y-1">
          <p className="text-xs text-[#5A6B64]">D1 資料表與視圖</p>
          <p className="font-mono-num text-xl font-semibold text-[#133B31]">
            {verificationReport.table_count} 表 ·{' '}
            {verificationReport.view_names.length} 視圖
          </p>
          <p className="text-xs text-[#5A6B64]">
            含 v_leader_care_feed 隱私隔離視圖
          </p>
        </div>

        <div className="p-4 space-y-1">
          <p className="text-xs text-[#5A6B64]">Rows Read 最佳化索引</p>
          <p className="font-mono-num text-xl font-semibold text-[#133B31]">
            {verificationReport.index_count} 組索引
          </p>
          <p className="text-xs text-[#5A6B64]">
            WITHOUT ROWID 複合主鍵與部分覆蓋索引
          </p>
        </div>

        <div className="p-4 space-y-1">
          <p className="text-xs text-[#5A6B64]">牧養隱私防呆檢核</p>
          <p className="font-mono-num text-xl font-semibold text-[#166534]">
            {verificationReport.checks.filter((c) => c.passed).length} /{' '}
            {verificationReport.checks.length} 通過
          </p>
          <p className="text-xs text-[#5A6B64]">
            零上線時間欄位 · 1188/1189 即時撤回
          </p>
        </div>

        <div className="p-4 space-y-1">
          <p className="text-xs text-[#5A6B64]">A131 試行種子資料</p>
          <p className="font-mono-num text-xl font-semibold text-[#133B31]">
            2 小隊 · 10 人
          </p>
          <p className="text-xs text-[#5A6B64]">
            活水小隊 5 人 · 芥菜種小隊 5 人（含換隊史）
          </p>
        </div>
      </div>

      {/* SQL Code Viewer (schema.sql / seed_a131.sql) */}
      {(subTab === 'schema' || subTab === 'seed') && (
        <div className="bg-[#14221E] border border-[#243933] rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#243933] flex items-center justify-between gap-4 text-xs text-[#9BB0A8]">
            <span className="font-mono-num">
              db/{activeFilename} ·{' '}
              {activeSql.split('\n').length.toLocaleString('en-US')} 行
            </span>
            <button
              type="button"
              onClick={() => handleCopy(activeFilename, activeSql)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D6E8E0] hover:text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedKey === activeFilename ? (
                <>
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  已複製 {activeFilename}
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  複製完整 SQL
                </>
              )}
            </button>
          </div>
          <pre className="font-mono-num text-xs leading-relaxed text-[#E4EDE9] p-5 overflow-auto max-h-[680px]">
            {activeSql}
          </pre>
        </div>
      )}

      {/* Live SQLite Verification & EXPLAIN QUERY PLAN */}
      {subTab === 'verify' && (
        <div className="space-y-6">
          {/* Privacy & Idempotency Assertions */}
          <div className="bg-white border border-[#DFE2DA] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#DFE2DA] bg-[#F9FAF7]">
              <h2 className="text-sm font-semibold text-[#133B31]">
                SQLite 實機執行驗證項目（schema.sql + seed_a131.sql）
              </h2>
            </div>
            <div className="divide-y divide-[#EFF1EB]">
              {verificationReport.checks.map((chk) => (
                <div
                  key={chk.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-xs text-[#5A6B64]">
                        {chk.id}
                      </span>
                      <span className="font-medium text-[#172621]">
                        {chk.title}
                      </span>
                    </div>
                    <p className="text-xs text-[#5A6B64]">{chk.detail}</p>
                  </div>
                  <span className="text-xs font-medium text-[#166534] whitespace-nowrap shrink-0">
                    {chk.passed ? '已通過' : '未通過'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Live v_leader_care_feed Output Preview */}
          <div className="bg-white border border-[#DFE2DA] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#DFE2DA] bg-[#F9FAF7] flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <h2 className="text-sm font-semibold text-[#133B31]">
                帶領者陪伴中心視圖輸出（v_leader_care_feed）
              </h2>
              <span className="text-xs text-[#5A6B64]">
                僅顯示主動求助、公開陪讀／代禱與未回覆留言，不含章數與私人筆記
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#FAFBF8] border-b border-[#EAECE6] text-xs font-medium text-[#5A6B64]">
                  <tr>
                    <th className="py-2.5 pl-5 pr-3 whitespace-nowrap">類別</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">小隊／組員</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">互動類型</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">內容摘要</th>
                    <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                      他者回覆
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFF1EB] text-xs">
                  {verificationReport.care_feed_preview.map((row) => (
                    <tr key={row.item_id} className="hover:bg-[#FAFBF8]">
                      <td className="py-3 pl-5 pr-3 font-medium text-[#133B31] whitespace-nowrap">
                        {CARE_CATEGORY_LABEL[row.care_category] ??
                          row.care_category}
                      </td>
                      <td className="py-3 px-3 text-[#172621] whitespace-nowrap">
                        {row.team_name} · {row.member_display_name}
                      </td>
                      <td className="py-3 px-3 text-[#5A6B64] whitespace-nowrap">
                        {SHARE_TYPE_LABEL[row.share_type] ?? row.share_type}
                      </td>
                      <td className="py-3 px-3 text-[#172621] max-w-md">
                        {row.summary_text}
                        {row.contact_window && (
                          <span className="block text-[#6C5840] mt-0.5">
                            方便聯絡時段：{row.contact_window}
                          </span>
                        )}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right font-mono-num text-[#5A6B64] whitespace-nowrap">
                        {row.other_reply_count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* EXPLAIN QUERY PLAN for D1 Rows Read */}
          <div className="bg-white border border-[#DFE2DA] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#DFE2DA] bg-[#F9FAF7]">
              <h2 className="text-sm font-semibold text-[#133B31]">
                Cloudflare D1 查詢計畫檢核（EXPLAIN QUERY PLAN）
              </h2>
            </div>
            <div className="divide-y divide-[#EFF1EB]">
              {verificationReport.query_plans.map((qp) => (
                <div key={qp.name} className="p-5 space-y-2">
                  <p className="text-sm font-medium text-[#172621]">
                    {qp.name}
                  </p>
                  <p className="font-mono-num text-xs text-[#4F615A] bg-[#F6F7F4] px-3 py-2 rounded-lg overflow-x-auto">
                    {qp.sql}
                  </p>
                  <div className="font-mono-num text-xs text-[#166534] space-y-0.5 pl-1">
                    {qp.details.map((line, i) => (
                      <div key={i}>{line}</div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
