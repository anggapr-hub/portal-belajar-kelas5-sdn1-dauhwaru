/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ActiveView,
  ConnectionMode,
  HasilGasingRow,
  HasilUjianRow,
  PortalDatabase,
} from './types/portal';
import { FALLBACK_PORTAL_DATA } from './data/fallbackData';
import {
  SOAL_GASING_STORAGE_KEY,
  extractSettings,
  fetchAllPortalData,
  loadLocalSoalGasing,
  mergeSoalGasingLists,
} from './services/gasApi';
import { WelcomeView } from './components/WelcomeView';
import { MateriView } from './components/MateriView';
import { EvaluasiView } from './components/EvaluasiView';
import { GasingView } from './components/GasingView';
import { GuruPanelView } from './components/GuruPanelView';

const AUTO_SYNC_INTERVAL_MS = 15000;
const VIEW_TRANSITION = {
  duration: 0.28,
  ease: [0.22, 1, 0.36, 1] as const,
};

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('welcome');
  const [db, setDb] = useState<PortalDatabase>(() => {
    const base = structuredClone(FALLBACK_PORTAL_DATA);
    const localSoalGasing = loadLocalSoalGasing();
    if (localSoalGasing.length > 0) {
      base.SoalGasing = mergeSoalGasingLists(base.SoalGasing, localSoalGasing);
    }
    return base;
  });
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('loading');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | undefined>(undefined);
  const [isExamRunning, setIsExamRunning] = useState<boolean>(false);

  const isFetchingRef = useRef<boolean>(false);

  const loadData = useCallback(async (silent = false) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    if (!silent) setIsRefreshing(true);

    try {
      const result = await fetchAllPortalData();
      setDb(() => ({
        ...result.data,
        SoalGasing: mergeSoalGasingLists(result.data.SoalGasing, loadLocalSoalGasing()),
      }));
      setConnectionMode(result.isLive ? 'live' : 'fallback');
      setErrorMessage(result.errorMessage);
      if (result.isLive) {
        setLastSyncedAt(new Date());
      }
    } finally {
      isFetchingRef.current = false;
      if (!silent) setIsRefreshing(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    loadData(false);
  }, [loadData]);

  // Real-time automatic sync: periodic polling + refresh on tab focus/visibility
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !isExamRunning) {
        loadData(true);
      }
    }, AUTO_SYNC_INTERVAL_MS);

    const handleFocusOrVisible = () => {
      if (document.visibilityState === 'visible' && !isExamRunning) {
        loadData(true);
      }
    };

    const handleStorageChange = (ev: StorageEvent) => {
      if (ev.key === SOAL_GASING_STORAGE_KEY) {
        setDb((prev) => ({
          ...prev,
          SoalGasing: mergeSoalGasingLists(prev.SoalGasing, loadLocalSoalGasing()),
        }));
      }
    };

    window.addEventListener('focus', handleFocusOrVisible);
    window.addEventListener('storage', handleStorageChange);
    document.addEventListener('visibilitychange', handleFocusOrVisible);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', handleFocusOrVisible);
      window.removeEventListener('storage', handleStorageChange);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
    };
  }, [isExamRunning, loadData]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeView]);

  const settings = useMemo(() => extractSettings(db.Pengaturan), [db.Pengaturan]);

  const handleAppendHasilUjian = useCallback((row: HasilUjianRow) => {
    setDb((prev) => ({
      ...prev,
      HasilUjian: [...prev.HasilUjian, row],
    }));
  }, []);

  const handleAppendHasilGasing = useCallback((row: HasilGasingRow) => {
    setDb((prev) => ({
      ...prev,
      HasilGasing: [...prev.HasilGasing, row],
    }));
  }, []);

  const renderActiveView = () => {
    if (activeView === 'materi') {
      return (
        <MateriView
          materiList={db.Materi}
          onBack={() => setActiveView('welcome')}
          connectionMode={connectionMode}
          isRefreshing={isRefreshing}
          onRefresh={() => loadData(false)}
          errorMessage={errorMessage}
          lastSyncedAt={lastSyncedAt}
        />
      );
    }

    if (activeView === 'evaluasi') {
      return (
        <EvaluasiView
          bankSoal={db.BankSoal}
          hasilUjian={db.HasilUjian}
          dataSiswa={db.DataSiswa}
          settings={settings}
          connectionMode={connectionMode}
          isRefreshing={isRefreshing}
          onRefresh={() => loadData(false)}
          onBack={() => setActiveView('welcome')}
          onAppendHasilUjian={handleAppendHasilUjian}
          onExamRunningChange={setIsExamRunning}
          errorMessage={errorMessage}
          lastSyncedAt={lastSyncedAt}
        />
      );
    }

    if (activeView === 'gasing') {
      return (
        <GasingView
          soalGasing={db.SoalGasing}
          hasilGasing={db.HasilGasing}
          dataSiswa={db.DataSiswa}
          settings={settings}
          connectionMode={connectionMode}
          isRefreshing={isRefreshing}
          onRefresh={() => loadData(false)}
          onBack={() => setActiveView('welcome')}
          onAppendHasilGasing={handleAppendHasilGasing}
          errorMessage={errorMessage}
          lastSyncedAt={lastSyncedAt}
        />
      );
    }

    if (activeView === 'guru') {
      return (
        <GuruPanelView
          db={db}
          settings={settings}
          connectionMode={connectionMode}
          isRefreshing={isRefreshing}
          onRefresh={() => loadData(false)}
          onBack={() => setActiveView('welcome')}
          onUpdateDb={setDb}
          errorMessage={errorMessage}
          lastSyncedAt={lastSyncedAt}
        />
      );
    }

    return (
      <WelcomeView
        onNavigate={setActiveView}
        connectionMode={connectionMode}
        isRefreshing={isRefreshing}
        onRefresh={() => loadData(false)}
        errorMessage={errorMessage}
        lastSyncedAt={lastSyncedAt}
      />
    );
  };

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={activeView}
        initial={{ opacity: 0, y: 10, scale: 0.994 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -6, scale: 0.996 }}
        transition={VIEW_TRANSITION}
        className="min-h-screen"
      >
        {renderActiveView()}
      </motion.div>
    </AnimatePresence>
  );
}
