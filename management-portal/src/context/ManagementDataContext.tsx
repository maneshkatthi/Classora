import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { managementApi } from '@/lib/api';
import type {
  ManagementStudent,
  ManagementSubject,
  SubjectReadinessPayload,
} from '@/types/api';

interface ManagementDataContextValue {
  students: ManagementStudent[];
  subjects: ManagementSubject[];
  readinessBySubject: Record<string, SubjectReadinessPayload>;
  hasLoadedStudents: boolean;
  hasLoadedSubjects: boolean;
  hasLoadedReadiness: boolean;
  refreshingStudents: boolean;
  refreshingSubjects: boolean;
  refreshingDashboard: boolean;
  studentsError: string | null;
  subjectsError: string | null;
  dashboardError: string | null;
  ensureStudents: (force?: boolean) => Promise<void>;
  ensureSubjects: (force?: boolean) => Promise<void>;
  ensureDashboard: (force?: boolean) => Promise<void>;
  patchReadinessCompletion: (
    subjectId: string,
    studentId: string,
    isDone: boolean,
    doneAtIst: string | null
  ) => void;
  clearCache: () => void;
}

const ManagementDataContext = createContext<ManagementDataContextValue | null>(null);

const STALE_MS = 30_000;

export function ManagementDataProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [students, setStudents] = useState<ManagementStudent[]>([]);
  const [subjects, setSubjects] = useState<ManagementSubject[]>([]);
  const [readinessBySubject, setReadinessBySubject] = useState<
    Record<string, SubjectReadinessPayload>
  >({});

  const [hasLoadedStudents, setHasLoadedStudents] = useState(false);
  const [hasLoadedSubjects, setHasLoadedSubjects] = useState(false);
  const [hasLoadedReadiness, setHasLoadedReadiness] = useState(false);

  const [refreshingStudents, setRefreshingStudents] = useState(false);
  const [refreshingSubjects, setRefreshingSubjects] = useState(false);
  const [refreshingDashboard, setRefreshingDashboard] = useState(false);

  const [studentsError, setStudentsError] = useState<string | null>(null);
  const [subjectsError, setSubjectsError] = useState<string | null>(null);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  const lastStudentsAt = useRef(0);
  const lastSubjectsAt = useRef(0);
  const lastReadinessAt = useRef(0);

  const inFlightStudents = useRef<Promise<ManagementStudent[]> | null>(null);
  const inFlightSubjects = useRef<Promise<ManagementSubject[]> | null>(null);

  const fetchStudents = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && lastStudentsAt.current > 0 && now - lastStudentsAt.current < STALE_MS) {
      return students;
    }
    if (inFlightStudents.current) return inFlightStudents.current;

    setRefreshingStudents(true);
    setStudentsError(null);
    const p = managementApi
      .getStudents()
      .then((res) => {
        setStudents(res.students);
        setHasLoadedStudents(true);
        lastStudentsAt.current = Date.now();
        return res.students;
      })
      .catch((err) => {
        setStudentsError((err as Error).message || 'Unable to load student roster.');
        throw err;
      })
      .finally(() => {
        setRefreshingStudents(false);
        inFlightStudents.current = null;
      });

    inFlightStudents.current = p;
    return p;
  }, [students]);

  const fetchSubjects = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && lastSubjectsAt.current > 0 && now - lastSubjectsAt.current < STALE_MS) {
      return subjects;
    }
    if (inFlightSubjects.current) return inFlightSubjects.current;

    setRefreshingSubjects(true);
    setSubjectsError(null);
    const p = managementApi
      .getSubjects()
      .then((res) => {
        setSubjects(res.subjects);
        setHasLoadedSubjects(true);
        lastSubjectsAt.current = Date.now();
        return res.subjects;
      })
      .catch((err) => {
        setSubjectsError((err as Error).message || 'Unable to load subjects.');
        throw err;
      })
      .finally(() => {
        setRefreshingSubjects(false);
        inFlightSubjects.current = null;
      });

    inFlightSubjects.current = p;
    return p;
  }, [subjects]);

  const ensureStudents = useCallback(
    async (force = false) => {
      if (force) { lastSubjectsAt.current = 0; lastReadinessAt.current = 0 }
      await fetchStudents(force).catch(() => {});
    },
    [fetchStudents]
  );

  const ensureSubjects = useCallback(
    async (force = false) => {
      if (force) lastReadinessAt.current = 0;
      await fetchSubjects(force).catch(() => {});
    },
    [fetchSubjects]
  );

  const ensureDashboard = useCallback(
    async (force = false) => {
      const now = Date.now();
      const shouldFetchReadiness =
        force ||
        lastReadinessAt.current === 0 ||
        now - lastReadinessAt.current >= STALE_MS;

      setRefreshingDashboard(true);
      setDashboardError(null);
      try {
        // Fetch students and subjects in parallel; KPIs + Subject Overview render immediately
        const [, loadedSubjects] = await Promise.all([
          fetchStudents(force),
          fetchSubjects(force),
        ]);

        if (shouldFetchReadiness && loadedSubjects.length > 0) {
          const readinessList = (await managementApi.getClassReadiness()).items;
          const nextMap: Record<string, SubjectReadinessPayload> = {};
          for (const item of readinessList) {
            nextMap[item.subject.id] = item;
          }
          setReadinessBySubject(nextMap);
          setHasLoadedReadiness(true);
          lastReadinessAt.current = Date.now();
        } else if (loadedSubjects.length === 0) {
          setReadinessBySubject({});
          setHasLoadedReadiness(true);
          lastReadinessAt.current = Date.now();
        }
      } catch (err) {
        setDashboardError(
          (err as Error).message || 'Unable to load CR dashboard data.'
        );
      } finally {
        setRefreshingDashboard(false);
      }
    },
    [fetchStudents, fetchSubjects]
  );

  const patchReadinessCompletion = useCallback(
    (
      subjectId: string,
      studentId: string,
      isDone: boolean,
      doneAtIst: string | null
    ) => {
      let nextDoneCount: number | null = null;
      setReadinessBySubject((prev) => {
        const current = prev[subjectId];
        if (!current) return prev;
        const rows = current.rows.map((r) =>
          r.student_id === studentId
            ? { ...r, is_done: isDone, done_at_ist: doneAtIst }
            : r
        );
        const done = rows.filter((r) => r.student_is_active && r.is_done).length;
        nextDoneCount = done;
        return {
          ...prev,
          [subjectId]: {
            ...current,
            counts: { ...current.counts, done },
            rows,
          },
        };
      });

      setSubjects((prev) =>
        prev.map((sub) => {
          if (sub.id !== subjectId) return sub;
          const doneCount =
            nextDoneCount !== null
              ? nextDoneCount
              : Math.max(0, sub.progress.done_count + (isDone ? 1 : -1));
          return {
            ...sub,
            progress: { ...sub.progress, done_count: doneCount },
          };
        })
      );
    },
    []
  );

  const clearCache = useCallback(() => {
    setStudents([]);
    setSubjects([]);
    setReadinessBySubject({});
    setHasLoadedStudents(false);
    setHasLoadedSubjects(false);
    setHasLoadedReadiness(false);
    lastStudentsAt.current = 0;
    lastSubjectsAt.current = 0;
    lastReadinessAt.current = 0;
  }, []);

  return (
    <ManagementDataContext.Provider
      value={{
        students,
        subjects,
        readinessBySubject,
        hasLoadedStudents,
        hasLoadedSubjects,
        hasLoadedReadiness,
        refreshingStudents,
        refreshingSubjects,
        refreshingDashboard,
        studentsError,
        subjectsError,
        dashboardError,
        ensureStudents,
        ensureSubjects,
        ensureDashboard,
        patchReadinessCompletion,
        clearCache,
      }}
    >
      {children}
    </ManagementDataContext.Provider>
  );
}

export function useManagementData() {
  const ctx = useContext(ManagementDataContext);
  if (!ctx) {
    throw new Error('useManagementData must be used inside ManagementDataProvider');
  }
  return ctx;
}
