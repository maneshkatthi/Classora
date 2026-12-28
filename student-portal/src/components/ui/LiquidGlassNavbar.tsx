import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  FileSpreadsheet,
  FolderKanban,
  Loader2,
} from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { studentApi } from '@/lib/api';
import type { PublicSubject } from '@/types/api';

interface LiquidGlassNavbarProps {
  selectedRoll: string | null;
  activeTopicSubject: PublicSubject | null;
  onSelectTopicSubject: (subject: PublicSubject) => void;
}

interface NavItem {
  id: string;
  label: string;
  to: string;
  icon: React.ReactNode;
}

export function LiquidGlassNavbar({
  selectedRoll,
  activeTopicSubject,
  onSelectTopicSubject,
}: LiquidGlassNavbarProps) {
  const location = useLocation();
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const mobileDropdownRef = useRef<HTMLDivElement | null>(null);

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

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const insideDesktop = dropdownRef.current?.contains(target);
      const insideMobile = mobileDropdownRef.current?.contains(target);
      if (!insideDesktop && !insideMobile) {
        setTopicsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTopicsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [topicsOpen]);

  // Hide navigation inside fullscreen Smart Board presentation mode
  if (location.pathname.startsWith('/present/')) {
    return null;
  }

  const showStudentNav = Boolean(selectedRoll) && location.pathname !== '/';

  const toggleTopicsDropdown = async () => {
    const nextOpen = !topicsOpen;
    setTopicsOpen(nextOpen);
    if (!nextOpen) return;

    setLoadingSubjects(true);
    setSubjectsError(null);
    try {
      const res = await studentApi.getSubjects();
      setSubjects(res.subjects);
    } catch (err) {
      setSubjectsError((err as Error).message || 'Unable to load subjects.');
    } finally {
      setLoadingSubjects(false);
    }
  };

  const handleChooseSubject = (subject: PublicSubject) => {
    setTopicsOpen(false);
    onSelectTopicSubject(subject);
  };

  const navItems: NavItem[] = showStudentNav
    ? [
        {
          id: 'subjects',
          label: 'My Subjects',
          to: '/dashboard',
          icon: <BookOpen className="h-4 w-4" aria-hidden="true" />,
        },
        {
          id: 'browse',
          label: 'Class Files',
          to: '/browse',
          icon: <FolderKanban className="h-4 w-4" aria-hidden="true" />,
        },
      ]
    : [];

  const isTopicsHighlighted = topicsOpen || Boolean(activeTopicSubject);

  const renderDropdownPanel = (alignClass: string) => (
    <div
      role="menu"
      aria-label="Select a subject to view PPT topics"
      className={`absolute ${alignClass} w-72 max-w-[calc(100vw-2rem)] rounded-[18px] bg-white/95 backdrop-blur-md border border-[#D6DBE5] shadow-[0_14px_36px_rgba(20,28,46,0.12)] p-1.5 z-50 transition-opacity duration-150`}
    >
      <div className="px-3 py-2 border-b border-[#EEF1F6]">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#636773]">
          Select Subject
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
          <div className="px-3 py-3 text-[13px] text-[#636773]">
            No subjects available.
          </div>
        ) : (
          subjects.map((sub) => (
            <button
              key={sub.id}
              type="button"
              role="menuitem"
              onClick={() => handleChooseSubject(sub)}
              className="w-full min-h-[42px] px-3 py-2 rounded-[12px] text-left flex items-center justify-between gap-2 hover:bg-[#EEF1F6] focus:bg-[#EEF1F6] transition-colors cursor-pointer"
            >
              <span className="text-[13.5px] font-medium text-[#1D1D1F] truncate">
                {sub.name}
              </span>
              {sub.has_topic_allocation ? (
                <span className="shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#EEF5FD] text-[#0071E3]">
                  Published
                </span>
              ) : (
                <span className="shrink-0 text-[11px] text-[#868A96]">
                  None
                </span>
              )}
            </button>
          ))
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Top Primary Navigation */}
      <header className="sticky top-0 z-40 w-full px-4 pt-3.5 pb-2">
        <nav
          aria-label="Primary navigation"
          className="mx-auto max-w-4xl nav-surface rounded-full px-4 sm:px-5 py-2 flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-2.5 pl-1">
            <span className="font-editorial text-[21px] font-medium text-[#1D1D1F] tracking-tight">
              Classora
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-1.5">
            {navItems.map((item) => (
              <NavLink
                key={item.id}
                to={item.to}
                className={({ isActive }) =>
                  `inline-flex items-center gap-2 min-h-[38px] px-4 rounded-full text-[13.5px] font-medium transition-colors duration-150 ${
                    isActive && !activeTopicSubject
                      ? 'bg-[#1D1D1F] text-white'
                      : 'text-[#636773] hover:text-[#1D1D1F] hover:bg-[#EEF1F6]'
                  }`
                }
              >
                {item.icon}
                <span>{item.label}</span>
              </NavLink>
            ))}

            {/* See PPT Topics Dropdown */}
            <div ref={dropdownRef} className="relative">
              <button
                type="button"
                aria-expanded={topicsOpen}
                aria-haspopup="menu"
                onClick={toggleTopicsDropdown}
                className={`inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full text-[13.5px] font-medium transition-colors duration-150 cursor-pointer ${
                  isTopicsHighlighted
                    ? 'bg-[#1D1D1F] text-white'
                    : 'text-[#636773] hover:text-[#1D1D1F] hover:bg-[#EEF1F6]'
                }`}
              >
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                <span>See PPT Topics</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-150 ${
                    topicsOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {topicsOpen && renderDropdownPanel('right-0 mt-2.5')}
            </div>
          </div>

          {/* Mobile compact See PPT Topics trigger when on Roll Selection screen */}
          {!showStudentNav && (
            <div ref={mobileDropdownRef} className="sm:hidden relative">
              <button
                type="button"
                aria-expanded={topicsOpen}
                aria-haspopup="menu"
                onClick={toggleTopicsDropdown}
                className={`inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-full text-[13px] font-medium transition-colors duration-150 cursor-pointer ${
                  isTopicsHighlighted
                    ? 'bg-[#1D1D1F] text-white'
                    : 'text-[#636773] hover:text-[#1D1D1F] hover:bg-[#EEF1F6]'
                }`}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                <span>See PPT Topics</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-150 ${
                    topicsOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {topicsOpen && renderDropdownPanel('right-0 mt-2.5')}
            </div>
          )}
        </nav>
      </header>

      {/* Mobile Bottom Navigation */}
      {showStudentNav && (
        <nav
          aria-label="Mobile navigation"
          className="sm:hidden fixed bottom-3 inset-x-4 z-40 nav-surface rounded-full p-1.5 flex items-center justify-around gap-1"
        >
          {navItems.map((item) => (
            <NavLink
              key={item.id}
              to={item.to}
              className={({ isActive }) =>
                `flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-2.5 rounded-full text-[12.5px] font-medium transition-colors duration-150 ${
                  isActive && !activeTopicSubject
                    ? 'bg-[#1D1D1F] text-white'
                    : 'text-[#636773] hover:text-[#1D1D1F]'
                }`
              }
            >
              {item.icon}
              <span className="truncate">{item.label}</span>
            </NavLink>
          ))}

          <div ref={mobileDropdownRef} className="relative flex-1">
            <button
              type="button"
              aria-expanded={topicsOpen}
              aria-haspopup="menu"
              onClick={toggleTopicsDropdown}
              className={`w-full inline-flex items-center justify-center gap-1 min-h-[44px] px-2.5 rounded-full text-[12.5px] font-medium transition-colors duration-150 cursor-pointer ${
                isTopicsHighlighted
                  ? 'bg-[#1D1D1F] text-white'
                  : 'text-[#636773] hover:text-[#1D1D1F]'
              }`}
            >
              <FileSpreadsheet className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Topics</span>
              <ChevronDown
                className={`h-3 w-3 shrink-0 transition-transform duration-150 ${
                  topicsOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {topicsOpen && renderDropdownPanel('right-0 bottom-full mb-2.5')}
          </div>
        </nav>
      )}
    </>
  );
}
