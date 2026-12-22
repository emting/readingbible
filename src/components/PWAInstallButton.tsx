import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // 已以主畫面獨立 App（standalone）模式執行時自動隱藏
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-[#1f604e] rounded-xl hover:bg-[#12483a] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#bb6b3f]'
            : 'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-sm font-semibold text-[#133e37] bg-[#fffefa] border border-[#c9d4c7] rounded-xl hover:border-[#1f604e] hover:bg-[#f0f6ee] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#bb6b3f]'
        }
      >
        {isInstallable ? (
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        加入主畫面
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#133e37]/50 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md bg-[#fffefa] border border-[#d9e1d9] rounded-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold text-[#9a472e]">
                  手機桌面化使用
                </p>
                <h3
                  id="pwa-guide-title"
                  className="font-serif-tc text-xl font-bold text-[#133e37] mt-1"
                >
                  把「讀經樂」加到手機主畫面
                </h3>
              </div>
              <button
                type="button"
                aria-label="關閉視窗"
                onClick={() => setShowGuide(false)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#536b62] hover:bg-[#e9f0e5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-3 text-sm text-[#133e37] leading-relaxed">
                <p className="text-[#536b62]">
                  iPhone / iPad 請使用 Safari 開啟本頁，兩步驟即可像原生 App 一樣一鍵開啟：
                </p>
                <ol className="space-y-2.5 bg-[#faf4e8] rounded-xl p-4">
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono-num font-bold text-[#9a472e]">
                      1.
                    </span>
                    <span>
                      點選 Safari 底部工具列的{' '}
                      <strong className="inline-flex items-center gap-1 font-semibold">
                        <Share className="w-4 h-4 inline" aria-hidden="true" />
                        分享
                      </strong>{' '}
                      按鈕。
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono-num font-bold text-[#9a472e]">
                      2.
                    </span>
                    <span>
                      向下滑動並點選 <strong>「加入主畫面」</strong>，再點右上角「新增」。
                    </span>
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-[#133e37] leading-relaxed">
                <p className="text-[#536b62]">
                  加入主畫面後，在捷運或沒有網路時也能直接開啟讀經表並勾選章節：
                </p>
                <div className="space-y-2.5 bg-[#faf4e8] rounded-xl p-4">
                  <p>
                    <strong>Android Chrome：</strong>
                    點選右上角「⋮」選單 → 選擇「安裝應用程式」或「加到主畫面」。
                  </p>
                  <p>
                    <strong>iPhone Safari：</strong>
                    點選底部分享圖示 → 選擇「加入主畫面」。
                  </p>
                </div>
              </div>
            )}

            <p className="text-xs text-[#536b62]">
              安心提醒：加入主畫面不會開啟任何自動催讀推播，您可照自己的步調安靜閱讀。
            </p>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#1f604e] text-white text-sm font-semibold hover:bg-[#12483a] transition-colors cursor-pointer"
            >
              我知道了
            </button>
          </div>
        </div>
      )}
    </>
  );
}
