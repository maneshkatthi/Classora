import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  NotebookTabs,
  User,
  Users,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { ManagementUser } from '@/types/api';
import { LiquidNavbar, type LiquidNavItem } from '@/components/ui/liquid-glass-navbar';

interface CrHeaderProps {
  user: ManagementUser;
  pendingCount?: number;
  onLogout: () => void;
}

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

export function CrHeader({ user, onLogout }: CrHeaderProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    setProfileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!profileOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [profileOpen]);

  const activeIndex = useMemo(() => {
    if (location.pathname.startsWith('/students')) return 1;
    if (location.pathname.startsWith('/subjects')) return 2;
    if (location.pathname.startsWith('/topics')) return 3;
    if (location.pathname.startsWith('/submissions')) return 4;
    if (location.pathname.startsWith('/readiness')) return 5;
    return 0; // '/'
  }, [location.pathname]);

  const navItems: LiquidNavItem[] = useMemo(
    () => [
      {
        label: 'Dashboard',
        icon: <LayoutDashboard className="h-[17px] w-[17px]" aria-hidden="true" />,
        fx: 'glow',
        onClick: () => navigate('/'),
      },
      {
        label: 'Students',
        icon: <Users className="h-[17px] w-[17px]" aria-hidden="true" />,
        fx: 'pop',
        onClick: () => navigate('/students'),
      },
      {
        label: 'Subjects',
        icon: <BookOpen className="h-[17px] w-[17px]" aria-hidden="true" />,
        fx: 'spin',
        onClick: () => navigate('/subjects'),
      },
      {
        label: 'Topics',
        icon: <NotebookTabs className="h-[17px] w-[17px]" aria-hidden="true" />,
        fx: 'drop',
        onClick: () => navigate('/topics'),
      },
      {
        label: 'Submissions',
        icon: <FolderKanban className="h-[17px] w-[17px]" aria-hidden="true" />,
        fx: 'plane',
        onClick: () => navigate('/submissions'),
      },
      {
        label: 'Readiness',
        icon: <CheckCircle2 className="h-[17px] w-[17px]" aria-hidden="true" />,
        fx: 'wave',
        onClick: () => navigate('/readiness'),
      },
    ],
    [navigate]
  );

  return (
    <>
      <header className="sticky top-0 z-40 w-full px-3 sm:px-6 pt-3 pb-2">
        <div className="mx-auto max-w-7xl flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Classora Brand */}
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2 px-2 py-1.5 rounded-full hover:bg-black/[0.04] transition-colors cursor-pointer shrink-0"
            aria-label="Classora CR Dashboard"
          >
            <ClassoraMark />
            <span className="text-[13px] sm:text-[14px] font-semibold tracking-[0.14em] uppercase text-[#1D1D1F]">
              CLASSORA
            </span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] sm:text-[11px] font-medium bg-[#F3EEFF] text-[#4C1D95] border border-[#DDD6FE]">
              {user.role}
            </span>
          </button>

          {/* Desktop (>= 1024px): Floating Nimbus Liquid Navbar */}
          <div className="hidden lg:flex justify-center">
            <LiquidNavbar
              tone="light"
              sound={false}
              active={activeIndex}
              items={navItems}
            />
          </div>

          {/* Right: CR Profile Menu */}
          <div className="flex items-center gap-1.5 sm:gap-2 relative shrink-0" ref={menuRef}>
            <button
              type="button"
              onClick={() => setProfileOpen((v) => !v)}
              aria-expanded={profileOpen}
              aria-haspopup="menu"
              aria-label="CR account menu"
              className="min-h-[40px] px-2.5 sm:pl-2.5 sm:pr-3 rounded-full bg-white/90 backdrop-blur-md border border-[#D6DBE5] hover:bg-white inline-flex items-center gap-1.5 sm:gap-2 text-[13px] font-medium text-[#1D1D1F] transition-colors cursor-pointer"
            >
              <span className="h-6 w-6 rounded-full bg-[#EEF1F6] flex items-center justify-center text-[#636773]">
                <User className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="hidden sm:inline max-w-[110px] truncate">
                {user.display_name}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-[#636773] transition-transform duration-150 ${
                  profileOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {profileOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-2 w-56 max-w-[calc(100vw-1.5rem)] rounded-[16px] bg-white/95 backdrop-blur-md border border-[#D6DBE5] shadow-[0_14px_36px_rgba(20,28,46,0.12)] p-1.5 z-50"
              >
                <div className="px-3 py-2 border-b border-[#EEF1F6]">
                  <p className="text-[13px] font-medium text-[#1D1D1F] truncate">
                    {user.display_name}
                  </p>
                  <p className="text-[11px] text-[#636773]">
                    Role: {user.role} · 30m idle timeout
                  </p>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={onLogout}
                  className="mt-1 w-full min-h-[38px] px-3 rounded-[10px] text-left text-[13px] font-medium text-[#C92A2A] hover:bg-[#FFF0F0] inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile & Tablet (< 1024px): Fixed Bottom Nimbus LiquidNavbar Pill */}
      <div className="lg:hidden fixed bottom-3 inset-x-0 z-40 flex justify-center px-3 pb-[env(safe-area-inset-bottom)] pointer-events-none">
        <div className="pointer-events-auto">
          <LiquidNavbar
            tone="light"
            sound={false}
            active={activeIndex}
            items={navItems}
          />
        </div>
      </div>
    </>
  );
}
