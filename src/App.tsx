import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  CloudOff,
  Home,
  RefreshCw,
  User,
  Users,
} from 'lucide-react';
import { BrandLogoMark } from './components/HeroLandscapeArt';
import { HomeView } from './components/HomeView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { TodayReadingView } from './components/TodayReadingView';
import { useBibleJoyStore } from './hooks/useBibleJoyStore';

// 非首屏分頁延後載入；Service Worker 安裝時仍會預先快取，離線可用
const JourneyView = lazy(() => import('./components/JourneyView').then((m) => ({ default: m.JourneyView })));
const MyAndLeaderView = lazy(() => import('./components/MyAndLeaderView').then((m) => ({ default: m.MyAndLeaderView })));
const TeamView = lazy(() => import('./components/TeamView').then((m) => ({ default: m.TeamView })));

type AppTab = 'home' | 'today' | 'journey' | 'team' | 'my';
type MySubTab = 'notes' | 'settings' | 'leader';

interface NavItem {
  id: AppTab;
  desktopLabel: string;
  mobileLabel: string;
  Icon: typeof Home;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', desktopLabel: '個人首頁', mobileLabel: '首頁', Icon: Home },
  { id: 'today', desktopLabel: '今日共讀', mobileLabel: '今日', Icon: BookOpen },
  {
    id: 'journey',
    desktopLabel: '全本旅程',
    mobileLabel: '旅程',
    Icon: CalendarDays,
  },
  { id: 'team', desktopLabel: '小隊同行', mobileLabel: '小隊', Icon: Users },
  { id: 'my', desktopLabel: '我的', mobileLabel: '我的', Icon: User },
];

export default function App() {
  const store = useBibleJoyStore();
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [selectedDayNumber, setSelectedDayNumber] = useState<number>(() =>
    Math.min(119, Math.max(1, store.progressStats.todayNumber))
  );
  const [composeScriptureRef, setComposeScriptureRef] = useState<string>('');
  const [mySubTab, setMySubTab] = useState<MySubTab>('notes');
  const [myViewVersion, setMyViewVersion] = useState<number>(0);

  // 切換 A131 試行情境角色時，自動對齊該角色的「今日共讀日序」
  useEffect(() => {
    setSelectedDayNumber(
      Math.min(119, Math.max(1, store.progressStats.todayNumber))
    );
  }, [store.profileId, store.progressStats.todayNumber]);

  const navigateTab = useCallback((tab: AppTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleGoToday = useCallback(
    (dayNumber?: number) => {
      const target =
        typeof dayNumber === 'number'
          ? Math.min(119, Math.max(1, dayNumber))
          : Math.min(119, Math.max(1, store.progressStats.todayNumber));
      setSelectedDayNumber(target);
      navigateTab('today');
    },
    [navigateTab, store.progressStats.todayNumber]
  );

  const handleComposeWithRef = useCallback(
    (scriptureRef: string) => {
      setComposeScriptureRef(scriptureRef);
      navigateTab('team');
    },
    [navigateTab]
  );

  const handleGoMy = useCallback(
    (subTab: MySubTab = 'notes') => {
      setMySubTab(subTab);
      setMyViewVersion((v) => v + 1);
      navigateTab('my');
    },
    [navigateTab]
  );

  const showSyncBar = !store.isOnline || store.pendingQueueCount > 0;

  return (
    <div className="min-h-screen bg-[#f8f8f3] text-[#133e37] flex flex-col">
      {/* 頂部導覽列：手機版採非固定式以保留最大閱讀空間，桌面版採置頂三區配置 */}
      <header className="relative md:sticky md:top-0 z-30 bg-[#f8f8f3]/95 backdrop-blur-md border-b border-[#d9e1d9]">
        <div className="max-w-[1150px] mx-auto px-4 sm:px-7 min-h-[64px] flex items-center justify-between gap-4 md:gap-8">
          {/* 區段 1：品牌識別 */}
          <button
            type="button"
            onClick={() => navigateTab('home')}
            className="inline-flex items-center gap-2.5 min-h-[44px] py-1 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#bb6b3f] rounded-lg"
            aria-label="回到讀經樂個人首頁"
          >
            <BrandLogoMark />
            <span className="flex flex-col leading-tight">
              <span className="font-serif-tc text-xl font-bold tracking-wide text-[#133e37]">
                讀經樂
              </span>
              <span className="text-[11px] font-medium text-[#536b62]">
                {store.profile.groupCode} {store.profile.groupName}
              </span>
            </span>
          </button>

          {/* 區段 2：桌面版單行主導覽（五大核心區塊） */}
          <nav
            aria-label="主導覽"
            className="hidden md:flex items-center gap-1 lg:gap-2 min-w-0"
          >
            {NAV_ITEMS.map(({ id, desktopLabel }) => {
              const isActive = activeTab === id;
              const showLeaderDot =
                id === 'my' &&
                store.profile.role === 'leader' &&
                (store.leaderCareFeed?.openCareRequests.length ?? 0) > 0;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() =>
                    id === 'my' ? handleGoMy('notes') : navigateTab(id)
                  }
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative inline-flex items-center gap-1.5 min-h-[44px] px-3.5 lg:px-4 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer rounded-lg focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#bb6b3f] ${
                    isActive
                      ? 'text-[#133e37]'
                      : 'text-[#536b62] hover:text-[#133e37] hover:bg-[#e9f0e5]/60'
                  }`}
                >
                  <span>{desktopLabel}</span>
                  {showLeaderDot && (
                    <span
                      className="text-xs font-bold text-[#9a472e]"
                      aria-label="有待接手陪讀請求"
                    >
                      ({store.leaderCareFeed?.openCareRequests.length})
                    </span>
                  )}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-3 right-3 h-[3px] rounded-full bg-[#9a472e]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* 區段 3：右側單一安裝入口（獨立 App 模式下自動隱藏） */}
          <div className="flex items-center justify-end shrink-0">
            <PWAInstallButton compact />
          </div>
        </div>
      </header>

      {/* 主內容區（預留底部行動導覽安全距離，避免遮擋點擊區域） */}
      <main className="flex-1 w-full max-w-[1150px] mx-auto px-4 sm:px-7 pt-5 pb-28 md:pt-7 md:pb-12">
        {/* 離線與背景同步條（僅於離線或尚有待同步勾選佇列時出現） */}
        {showSyncBar && (
          <div
            role="status"
            className="mb-5 rounded-xl bg-[#f7efe4] border border-[#e3d3bc] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-[#6b3c1c]"
          >
            <div className="flex items-center gap-2.5">
              <CloudOff className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {!store.isOnline
                  ? `目前處於離線狀態。您的勾選已安全保存在本機（待同步 ${store.pendingQueueCount} 筆），恢復連線後會自動傳送。`
                  : `尚有 ${store.pendingQueueCount} 筆離線閱讀紀錄等待同步至小組伺服器。`}
              </span>
            </div>
            {store.isOnline && store.pendingQueueCount > 0 && (
              <button
                type="button"
                onClick={() => void store.retrySyncNow()}
                disabled={store.isSyncing}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 text-sm font-semibold text-[#133e37] bg-[#fffefa] border border-[#c9d4c7] rounded-lg hover:border-[#1f604e] transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-4 h-4 ${store.isSyncing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                {store.isSyncing ? '同步中…' : '立即重試'}
              </button>
            )}
          </div>
        )}

        <Suspense fallback={<p role="status">載入中…</p>}>
        {activeTab === 'home' && (
          <HomeView
            store={store}
            onGoToday={handleGoToday}
            onGoJourney={() => navigateTab('journey')}
            onGoTeam={() => navigateTab('team')}
            onGoMyReflection={() => handleGoMy('notes')}
          />
        )}

        {activeTab === 'today' && (
          <TodayReadingView
            store={store}
            activeDayNumber={selectedDayNumber}
            onSelectDay={(day) => setSelectedDayNumber(day)}
            onComposeWithRef={handleComposeWithRef}
            onGoJourney={() => navigateTab('journey')}
          />
        )}

        {activeTab === 'journey' && (
          <JourneyView store={store} onOpenDay={handleGoToday} />
        )}

        {activeTab === 'team' && (
          <TeamView
            store={store}
            initialScriptureRef={composeScriptureRef}
            onClearInitialRef={() => setComposeScriptureRef('')}
          />
        )}

        {activeTab === 'my' && (
          <MyAndLeaderView
            key={`${store.profileId}-${mySubTab}-${myViewVersion}`}
            store={store}
            initialSubTab={mySubTab}
            onGoJourney={() => navigateTab('journey')}
          />
        )}
        </Suspense>
      </main>

      {/* 桌面版安靜頁尾 */}
      <footer className="hidden md:block border-t border-[#d9e1d9] bg-[#f4f5ef] py-5">
        <div className="max-w-[1150px] mx-auto px-7 flex flex-wrap items-center justify-between gap-3 text-xs text-[#536b62]">
          <span>
            讀經樂｜一起走完全本聖經 · {store.profile.groupCode}{' '}
            {store.profile.groupName} 試行版
          </span>
          <span>
            新教 66 卷 1,189 章（119 天共讀＋14 天陪讀）· 不比較快慢、不追蹤上線
          </span>
        </div>
      </footer>

      {/* 手機版固定底部導覽列（五大核心分頁，拇指區 >= 56px 觸控高度） */}
      <nav
        aria-label="手機主導覽"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#fffefa]/96 backdrop-blur-md border-t border-[#d9e1d9] pb-safe"
      >
        <div className="grid grid-cols-5">
          {NAV_ITEMS.map(({ id, mobileLabel, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() =>
                  id === 'my' ? handleGoMy('notes') : navigateTab(id)
                }
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[58px] py-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-[-3px] focus-visible:outline-[#bb6b3f] ${
                  isActive ? 'text-[#1f604e]' : 'text-[#536b62]'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-4 h-[3px] rounded-b-full bg-[#9a472e]"
                  />
                )}
                <Icon
                  className="w-5 h-5 shrink-0"
                  strokeWidth={isActive ? 2.25 : 1.85}
                  aria-hidden="true"
                />
                <span className="leading-none">{mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* 無障礙 Toast 提示（避開底部導覽列） */}
      {store.toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[92vw] px-5 py-3 rounded-xl bg-[#133e37] text-[#fffefa] text-sm font-medium shadow-lg text-center"
        >
          {store.toast}
        </div>
      )}
    </div>
  );
}
