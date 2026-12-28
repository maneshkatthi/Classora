import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { studentApi } from '@/lib/api';
import type { PublicSubject, SystemStatus } from '@/types/api';
import { ClassoraHeader } from '@/components/ClassoraHeader';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { GridBackground } from '@/components/ui/grid-background';
import { TopicAllocationModal } from '@/components/TopicAllocationModal';
import { RollSelectionPage } from '@/pages/RollSelectionPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { BrowseClassPage } from '@/pages/BrowseClassPage';
import { PresentationViewerPage } from '@/pages/PresentationViewerPage';

const SELECTED_ROLL_STORAGE_KEY = 'classora.selected_roll';

function PortalShell() {
  const navigate = useNavigate();
  useEffect(()=>{
    if(!navigator.onLine && ['/', '/dashboard','/subjects'].includes(location.pathname)) navigate('/browse',{replace:true})
  },[navigate])
  const [selectedRoll, setSelectedRoll] = useState<string | null>(() => {
    try {
      return window.sessionStorage.getItem(SELECTED_ROLL_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [studentId,setStudentId] = useState(() => {
    try { return sessionStorage.getItem('classora.student_id') } catch { return null }
  })
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [activeUploadsCount, setActiveUploadsCount] = useState(0);
  const [confirmSwitchOpen, setConfirmSwitchOpen] = useState(false);
  const [activeTopicSubject, setActiveTopicSubject] = useState<PublicSubject | null>(null);

  const refreshStatus = useCallback(async (signal?: AbortSignal) => {
    try {
      const status = await studentApi.getStatus(signal);
      setSystemStatus(status);
    } catch {
      // Non-fatal status check
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    refreshStatus(controller.signal);
    return () => controller.abort();
  }, [refreshStatus]);

  const handleSelectRoll = (roll: string, id: string) => {
    setStudentId(id);
    const normalized = roll.trim().toUpperCase();
    setSelectedRoll(normalized);
    try {
      window.sessionStorage.setItem(SELECTED_ROLL_STORAGE_KEY, normalized);
      sessionStorage.setItem('classora.student_id',id);
    } catch {
      // Ignore storage errors
    }
    navigate('/dashboard');
  };

  // Deliberate student change: keep active roll intact until a new roll is explicitly selected,
  // and guard against interrupting an in-progress upload.
  const handleRequestChangeRoll = useCallback(() => {
    if (activeUploadsCount > 0) {
      setConfirmSwitchOpen(true);
      return;
    }
    navigate('/');
  }, [activeUploadsCount, navigate]);

  const handleUploadActiveChange = useCallback((active: boolean) => {
    setActiveUploadsCount((prev) => Math.max(0, prev + (active ? 1 : -1)));
  }, []);

  return (
    <GridBackground className="min-h-dvh text-[#1D1D1F]">
      <ClassoraHeader
        selectedRoll={selectedRoll}
        activeTopicSubject={activeTopicSubject}
        onSelectTopicSubject={setActiveTopicSubject}
      />
      <Routes>
        <Route
          path="/"
          element={
            <RollSelectionPage
              systemStatus={systemStatus}
              onSelectRoll={handleSelectRoll}
            />
          }
        />
        <Route
          path="/dashboard"
          element={
            selectedRoll && studentId ? (
              <DashboardPage
                studentId={studentId}
                rollNumber={selectedRoll}
                systemStatus={systemStatus}
                onRefreshStatus={() => refreshStatus()}
                onRequestChangeRoll={handleRequestChangeRoll}
                onUploadActiveChange={handleUploadActiveChange}
              />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />
        <Route path="/subjects" element={<Navigate to="/dashboard" replace />} />
        <Route
          path="/browse"
          element={
            <BrowseClassPage
              rollNumber={selectedRoll}
              systemStatus={systemStatus}
              onRequestChangeRoll={handleRequestChangeRoll}
            />
          }
        />
        <Route
          path="/present/:versionId"
          element={<PresentationViewerPage />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <ConfirmDialog
        open={confirmSwitchOpen}
        title="Upload in progress"
        description="An upload is currently in progress. Leaving this workspace now may interrupt it. Are you sure you want to change roll number?"
        confirmLabel="Change Roll Number"
        cancelLabel="Stay Here"
        destructive
        onConfirm={() => {
          setConfirmSwitchOpen(false);
          navigate('/');
        }}
        onCancel={() => setConfirmSwitchOpen(false)}
      />

      <TopicAllocationModal
        subject={activeTopicSubject}
        onClose={() => setActiveTopicSubject(null)}
      />
    </GridBackground>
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
