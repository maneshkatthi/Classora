import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  FileSpreadsheet,
  FolderKanban,
  Loader2,
  NotebookTabs,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { studentApi } from '@/lib/api';
import type { PublicSubject } from '@/types/api';
import { LiquidNavbar, type LiquidNavItem } from '@/components/ui/liquid-glass-navbar';

interface ClassoraHeaderProps {
  selectedRoll: string | null;
  activeTopicSubject: PublicSubject | null;
  onSelectTopicSubject: (subject: PublicSubject) => void;
}

/**
 * Geometric C symbol — black on light surfaces, no gradients or app-icon box.
 */
function ClassoraMark() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0 text-[#1D1D1F]"
    >
      <path
        d="M17.5 6.8A7.5 7.5 0 1 0 17.5 17.2"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="17.5" cy="12" r="1.6" fill="currentColor" />
    </svg>
  );
}

export function ClassoraHeader({
  selectedRoll,
  activeTopicSubject,
  onSelectTopicSubject,
}: ClassoraHeaderProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [topicsOpen, setTopicsOpen] = useState(false);
  const [subjects, setSubjects] = useState<PublicSubject[]>([]);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [subjectsError, setSubjectsError] = useState<string | null>(null);

  // Close dropdown on route change
  useEffect(() => {
    setTopicsOpen(false);
  }, [location.pathname]);

  // Close dropdown on outside click or Escape
  useEffect(() => {
    if (!topicsOpen) return;

    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setTopicsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTopicsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [topicsOpen]);

  const showStudentNav = Boolean(selectedRoll) && location.pathname !== '/';

  // Determine active index from URL (or See PPT Topics when dropdown/modal is open)
  const activeIndex = useMemo(() => {
    if (!showStudentNav) return 0; // On landing page, only See PPT Topics is in the pill
    if (topicsOpen || activeTopicSubject) return 2;
    if (location.pathname === '/browse') return 1;
    return 0; // '/dashboard'
  }, [showStudentNav, location.pathname, topicsOpen, activeTopicSubject]);

  const toggleTopicsDropdown = async () => {
    const nextOpen = !topicsOpen;
    setTopicsOpen(nextOpen);
    if (!nextOpen) return;

    setLoadingSubjects(true);
    setSubjectsError(null);
    try {
      const res = await studentApi.getSubjects();
      setSubjects(res.subjects.filter((s) => s.has_topic_allocation));
    } catch (err) {
      setSubjectsError((err as Error).message || 'Unable to load subjects.');
    } finally {
      setLoadingSubjects(false);
    }
  };

  const navItems: LiquidNavItem[] = useMemo(() => {
    const topicsItem: LiquidNavItem = {
      label: 'See PPT Topics',
      icon: (
        <span className="inline-flex items-center gap-0.5">
          <NotebookTabs className="h-[17px] w-[17px]" aria-hidden="true" />
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform duration-150 ${
              topicsOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </span>
      ),
      fx: 'drop',
      ariaExpanded: topicsOpen,
      ariaHasPopup: 'menu',
      onClick: toggleTopicsDropdown,
    };

    if (!showStudentNav) {
      return [topicsItem];
    }

    return [
      {
        label: 'My Subjects',
        icon: <BookOpen className="h-[17px] w-[17px]" aria-hidden="true" />,
        fx: 'spin',
        onClick: () => {
          setTopicsOpen(false);
          navigate('/dashboard');
        },
      },
      {
        label: 'Class Files',
        icon: <FolderKanban className="h-[17px] w-[17px]" aria-hidden="true" />,
        fx: 'plane',
        onClick: () => {
          setTopicsOpen(false);
          navigate('/browse');
        },
      },
      topicsItem,
    ];
  }, [navigate, showStudentNav, topicsOpen]);

  // Hide navbar inside fullscreen Smart Board presentation mode
  if (location.pathname.startsWith('/present/')) {
    return null;
  }

  return (
    <header className="sticky top-0 z-40 w-full px-4 pt-3.5 pb-2">
      <div
        ref={containerRef}
        className="mx-auto max-w-5xl flex flex-wrap items-center justify-between gap-3 relative"
      >
        {/* Separate Classora Brand */}
        <button
          type="button"
          onClick={() => navigate(selectedRoll ? '/dashboard' : '/')}
          className="inline-flex items-center gap-2.5 px-2 py-1.5 rounded-full hover:bg-black/[0.04] transition-colors cursor-pointer"
          aria-label="Classora home"
        >
          <ClassoraMark />
          <span className="text-[14px] font-semibold tracking-[0.14em] uppercase text-[#1D1D1F]">
            CLASSORA
          </span>
        </button>

        {/* Nimbus Liquid Glass Navigation Pill */}
        <div className="relative max-w-full">
          <LiquidNavbar
            tone="light"
            sound={false}
            active={activeIndex}
            items={navItems}
          />

          {/* Floating See PPT Topics Dropdown */}
          {topicsOpen && (
            <div
              role="menu"
              aria-label="Published PPT Topic Allocations"
              className="motion-panel-enter absolute right-0 mt-2.5 w-72 max-w-[calc(100vw-2rem)] rounded-[18px] bg-white/95 backdrop-blur-md border border-[#D6DBE5] shadow-[0_16px_40px_rgba(20,28,46,0.12)] p-1.5 z-50"
            >
              <div className="px-3 py-2 border-b border-[#EEF1F6]">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#636773]">
                  Published PPT Topics
                </p>
              </div>

              <div className="mt-1 max-h-64 overflow-y-auto space-y-0.5">
                {loadingSubjects ? (
                  <div className="py-6 flex items-center justify-center gap-2 text-[13px] text-[#636773]">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Loading subjects…</span>
                  </div>
                ) : subjectsError ? (
                  <div className="px-3 py-3 text-[13px] text-[#C92A2A]">
                    {subjectsError}
                  </div>
                ) : subjects.length === 0 ? (
                  <div className="px-3 py-4 text-center text-[13px] text-[#636773]">
                    No published topic allocations yet.
                  </div>
                ) : (
                  subjects.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setTopicsOpen(false);
                        onSelectTopicSubject(sub);
                      }}
                      className="w-full min-h-[42px] px-3 py-2 rounded-[12px] text-left flex items-center justify-between gap-2 hover:bg-[#F3EEFF] focus:bg-[#F3EEFF] transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <FileSpreadsheet
                          className="h-4 w-4 text-[#6D28D9] shrink-0"
                          aria-hidden="true"
                        />
                        <span className="text-[13.5px] font-medium text-[#1D1D1F] truncate">
                          {sub.name}
                        </span>
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
