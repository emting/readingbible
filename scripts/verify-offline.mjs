// 本機驗收：模擬 4G 載入、離線打卡與自動同步、Console Error、觸控熱區、簡易壓測。
// 先啟動：bun x vite build && bun x tsx scripts/local-server.ts
// 需安裝 playwright-core，並以 CHROMIUM 指定瀏覽器路徑。
import { createHmac } from 'node:crypto';
const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright-core');

const BASE = process.env.BASE ?? 'http://127.0.0.1:8787';
const SECRET = process.env.SECRET ?? 'local-test-secret-only-0123456789';
const USER = 'usr_a131_member_02';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const unsigned = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER, exp: Math.floor(Date.now() / 1000) + 600 })}`;
const token = `${unsigned}.${createHmac('sha256', SECRET).update(unsigned).digest('base64url')}`;
const serverTotal = async () =>
  (await (await fetch(`${BASE}/api/me/today`, { headers: { Authorization: `Bearer ${token}` } })).json())
    .progress.total_completed_chapters;

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
let failed = false;
const check = (name, ok, detail = '') => {
  failed ||= !ok;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`);
};

for (const signedIn of [false, true]) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  if (signedIn) await context.addInitScript((t) => { if (location.protocol.startsWith('http')) sessionStorage.setItem('bible-joy:token', t); }, token);
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  // 預設採 Chrome DevTools「Fast 4G」：165ms 延遲、下載 9Mbps、上傳 1.5Mbps
  // SLOW=1 改用慢速 4G：150ms、1.6Mbps / 750Kbps
  const slow = Boolean(process.env.SLOW);
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: slow ? 150 : 165,
    downloadThroughput: slow ? 200000 : 1125000,
    uploadThroughput: slow ? 93750 : 187500,
  });
  const label = signedIn ? '已登入' : '未登入';
  const openToday = () => page.getByRole('button', { name: /今日/ }).last().click();

  // 冷載入 5 次（每次清除快取與 Service Worker）取中位數，避免單次 CPU 抖動
  const times = [];
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  for (let i = 0; i < 5; i++) {
    await page.goto('about:blank');
    await cdp.send('Storage.clearDataForOrigin', { origin: BASE, storageTypes: 'service_workers,cache_storage' });
    const t = Date.now();
    await page.goto(BASE, { waitUntil: 'commit' });
    await page.locator('h1').first().waitFor();
    times.push(Date.now() - t);
  }
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: false });
  const median = [...times].sort((a, b) => a - b)[2];
  check(`${label} 首頁 4G 冷載入中位數`, median < 1500, `${median}ms（${times.join(', ')}）`);
  await page.reload();
  await page.locator('h1').first().waitFor();
  let start = Date.now();
  await openToday();
  await page.getByText('早段').first().waitFor();
  check(`${label} 今日讀經頁`, Date.now() - start < 1500, `${Date.now() - start}ms`);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(500);

  const before = signedIn ? await serverTotal() : 0;
  // 先解除限速模擬再斷網，避免模擬設定覆蓋離線狀態
  await cdp.send('Network.disable');
  await cdp.detach();
  await context.setOffline(true);
  await page.reload();
  await page.locator('h1').first().waitFor();
  await openToday();
  await page.getByText('早段').first().waitFor();
  check(`${label} 離線重新開啟今日清單`, true);
  await page.getByRole('button', { name: /小組|小隊|同行/ }).last().click();
  const teamShown = await page.getByText(/新瓶裝新酒 · 活水小隊/).first()
    .waitFor({ timeout: 5000 }).then(() => true, () => false);
  check(`${label} 離線可開啟延後載入的分頁`, teamShown);
  await openToday();
  await page.getByRole('button', { name: /段已讀完/ }).first().click();
  const queued = () => page.evaluate(() =>
    Object.entries(localStorage).filter(([k]) => k.includes('sync_queue')).flatMap(([, v]) => JSON.parse(v)).length);
  await page.waitForTimeout(300);
  check(`${label} 離線勾選已暫存`, (await queued()) > 0);
  if (signedIn) check('離線期間伺服器紀錄未變動', (await serverTotal()) === before);
  await context.setOffline(false);
  await page.waitForTimeout(3000);
  if (signedIn) {
    const after = await serverTotal();
    check('恢復連線後自動同步', (await queued()) === 0 && after > before, `${before} -> ${after}`);
  } else {
    check('未登入時紀錄保留不遺失', (await queued()) > 0);
  }
  check(`${label} 無 Console Error`, errors.length === 0, errors.join(' | '));

  const small = await page.evaluate(() =>
    [...document.querySelectorAll('button, select, a[href], input')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        const inline = getComputedStyle(el).display === 'inline';
        return r.width > 0 && !inline && el.type !== 'checkbox' && el.type !== 'radio' && (r.height < 47.5 || r.width < 47.5);
      })
      .map((el) => (el.textContent || el.tagName).trim().slice(0, 20)));
  check(`${label} 今日頁觸控熱區 >= 48px`, small.length === 0, small.join(','));
  await context.close();
}

const t0 = Date.now();
const results = await Promise.all(
  Array.from({ length: 200 }, () => fetch(`${BASE}/api/me/today`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.status)));
check('壓測 200 個併發請求', results.every((s) => s === 200), `${Date.now() - t0}ms`);
await browser.close();
process.exit(failed ? 1 : 0);
