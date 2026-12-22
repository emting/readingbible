// ============================================================================
// 外部線上經文、有聲聖經可抽換網址模板 Helper 與 Cloudflare R2 PDF 入口
// ============================================================================

export type BibleProviderId = 'youversion_cunp' | 'fhl_cuv' | 'biblegateway_cuv';

export interface BibleProviderConfig {
  id: BibleProviderId;
  label: string;
  description: string;
  /** 支援佔位符：{bookCode}、{bookName}、{chapter} */
  readTemplate: string;
  audioTemplate: string;
}

export const BIBLE_PROVIDERS: Record<BibleProviderId, BibleProviderConfig> = {
  youversion_cunp: {
    id: 'youversion_cunp',
    label: 'YouVersion 新標點和合本（神版）',
    description: '台灣教會最常用，同時支援清晰文字與免費中文有聲聖經',
    readTemplate:
      'https://www.bible.com/zh-TW/bible/46/{bookCode}.{chapter}.CUNP-%E7%A5%9E',
    audioTemplate:
      'https://www.bible.com/zh-TW/audio-bible/46/{bookCode}.{chapter}.CUNP-%E7%A5%9E',
  },
  fhl_cuv: {
    id: 'fhl_cuv',
    label: '信望愛聖經工具（和合本）',
    description: '台灣信望愛資訊中心，方便進一步查閱上下文與原文字彙',
    readTemplate:
      'https://bible.fhl.net/new/read.php?VERSION1=unv&chineses={bookName}&chap={chapter}',
    audioTemplate:
      'https://www.bible.com/zh-TW/audio-bible/46/{bookCode}.{chapter}.CUNP-%E7%A5%9E',
  },
  biblegateway_cuv: {
    id: 'biblegateway_cuv',
    label: 'BibleGateway 現代標點和合本',
    description: '簡潔網頁版閱讀介面，適合電腦與平板長段閱讀',
    readTemplate:
      'https://www.biblegateway.com/passage/?search={bookName}+{chapter}&version=CUVMPT',
    audioTemplate:
      'https://www.bible.com/zh-TW/audio-bible/46/{bookCode}.{chapter}.CUNP-%E7%A5%9E',
  },
};

function sanitizeHttpsUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // fallback below
  }
  return 'https://www.bible.com/zh-TW/bible/46/GEN.1.CUNP-%E7%A5%9E';
}

export function buildScriptureLinks(
  bookCode: string,
  bookName: string,
  chapterNumber: number,
  providerId: BibleProviderId = 'youversion_cunp'
): { readUrl: string; audioUrl: string } {
  const provider = BIBLE_PROVIDERS[providerId] ?? BIBLE_PROVIDERS.youversion_cunp;
  const fill = (tpl: string) =>
    sanitizeHttpsUrl(
      tpl
        .replaceAll('{bookCode}', encodeURIComponent(bookCode))
        .replaceAll('{bookName}', encodeURIComponent(bookName))
        .replaceAll('{chapter}', String(chapterNumber))
    );

  return {
    readUrl: fill(provider.readTemplate),
    audioUrl: fill(provider.audioTemplate),
  };
}

/**
 * 取得《17 週雙段共讀表.pdf》下載連結：
 * - 正式部署於 Cloudflare Pages 時，讀取 VITE_R2_PUBLIC_URL 指向 Cloudflare R2 公開儲存貯體
 * - 本機預覽尚未設定 R2 網域時，優雅回退至專案隨附的 PDF 檔案
 */
export function getReadingSchedulePdfUrl(): {
  url: string;
  sourceLabel: string;
} {
  const r2Base = (import.meta.env.VITE_R2_PUBLIC_URL as string | undefined)?.trim();
  if (r2Base && r2Base.startsWith('https://')) {
    const normalized = r2Base.replace(/\/+$/, '');
    return {
      url: `${normalized}/docs/17周雙段共讀表.pdf`,
      sourceLabel: 'Cloudflare R2 雲端下載',
    };
  }
  return {
    url: '/assets/aistudio/____17_______d2a50659.pdf',
    sourceLabel: '離線可印版 PDF（共 6 頁）',
  };
}
