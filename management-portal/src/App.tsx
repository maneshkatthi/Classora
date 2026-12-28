import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import {
  ApiRequestError,
  getStoredToken,
  lastManagementRequest,
  managementApi,
  setStoredToken,
  setUnauthorizedHandler,
} from '@/lib/api';
import type { ManagementUser } from '@/types/api';
import { GridBackground } from '@/components/ui/grid-background';
import { AdminOperations } from '@/pages/AdminOperations';
import { CrHeader } from '@/components/CrHeader';
import { ManagementDataProvider } from '@/context/ManagementDataContext';
import { LoginPage } from '@/pages/LoginPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { StudentsPage } from '@/pages/StudentsPage';
import { SubjectsPage } from '@/pages/SubjectsPage';
import { TopicsPage } from '@/pages/TopicsPage';
import { SubmissionsPage } from '@/pages/SubmissionsPage';
import { ReadinessPage } from '@/pages/ReadinessPage';

function PortalShell() {
  const [user, setUser] = useState<ManagementUser | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setCheckingAuth(false);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    managementApi
      .getMe(controller.signal)
      .then((res) => {
        if (!cancelled) setUser(res.user);
      })
      .catch((err) => {
        if (cancelled || (err as Error).name === 'AbortError') return;
        if (err instanceof ApiRequestError && (err.status === 401 || err.status === 403)) {
          setStoredToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setCheckingAuth(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await managementApi.logout();
    } catch {
      // Ignore logout network errors
    } finally {
      setStoredToken(null);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    const idle = 30 * 60_000;
    let lastInput = Date.now();
    let timer: number;
    function checkIdle() {
      const remaining = lastInput + idle - Date.now();
      if (remaining <= 0) {
        setStoredToken(null);
        setUser(null);
      } else timer = window.setTimeout(checkIdle, remaining);
    }
    function activity(event: Event) {
      if (!event.isTrusted) return;
      const now = Date.now();
      if (now - lastInput >= idle) { checkIdle(); return }
      lastInput = now;
      // A CR editing a long form stays active without any background polling.
      if (user?.role === 'CR' && now - lastManagementRequest() > 15 * 60_000) {
        void managementApi.getMe().catch(() => {});
      }
    }
    checkIdle();
    window.addEventListener('pointerdown', activity);
    window.addEventListener('keydown', activity);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', activity);
      window.removeEventListener('keydown', activity);
    };
  }, [user]);

  if (checkingAuth) {
    return (
      <GridBackground className="min-h-dvh flex items-center justify-center text-[#1D1D1F]">
        <div className="min-h-dvh flex items-center justify-center">
          <div className="h-8 w-8 rounded-full border-2 border-[#D6DBE5] border-t-[#6D28D9] animate-spin" />
        </div>
      </GridBackground>
    );
  }

  if (!user) {
    return (
      <GridBackground className="min-h-dvh text-[#1D1D1F]">
        <LoginPage onSuccess={setUser} />
      </GridBackground>
    );
  }

  if (user.role === 'ADMIN') {
    return (
      <GridBackground className="min-h-dvh text-[#1D1D1F]">
        <Routes>
          <Route path="/" element={
            <AdminOperations userId={user.id} logout={handleLogout}/>
          }/>
          <Route path="*" element={<Navigate to="/" replace/>}/>
        </Routes>
      </GridBackground>
    )
  }

  return (
    <ManagementDataProvider>
      <GridBackground className="min-h-dvh text-[#1D1D1F]">
          <CrHeader
            user={user}
            pendingCount={pendingCount}
            onLogout={handleLogout}
          />
        <Routes>
          <Route path="/" element={<DashboardPage onPendingCountChange={setPendingCount} />} />
          <Route path="/students" element={<StudentsPage />} />
          <Route path="/subjects" element={<SubjectsPage />} />
          <Route path="/topics" element={<TopicsPage />} />
          <Route path="/submissions" element={<SubmissionsPage />} />
          <Route path="/readiness" element={<ReadinessPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </GridBackground>
    </ManagementDataProvider>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <PortalShell />
    </BrowserRouter>
  );
}

export default App;
