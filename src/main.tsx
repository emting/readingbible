import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// 註冊離線 Service Worker（僅提供 App Shell 與靜態共讀表快取，不含推播通知）
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // 在受限瀏覽器或內嵌環境中略過註冊錯誤，不影響主功能
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
