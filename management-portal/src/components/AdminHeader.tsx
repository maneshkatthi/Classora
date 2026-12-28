import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  ChevronDown,
  Info,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  RotateCcw,
  ScrollText,
  ShieldCheck,
  SlidersHorizontal,
  UserCog,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { ManagementUser, PublicSystemStatus } from '@/types/api';
import { managementApi } from '@/lib/api';
import { getPlatformNotices } from '@/lib/systemStatus';
import {
  LiquidNavbar,
  type LiquidNavItem,
} from '@/components/ui/liquid-glass-navbar';

interface AdminHeaderProps {
  user: ManagementUser;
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

export function AdminHeader({ user, onLogout }: AdminHeaderProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const actionsRef = useRef<HTMLDivElement | null>(null);

  const [profileOpen, setProfileOpen] = useState(false);
  const [noticesOpen, setNoticesOpen] = useState(false);
  const [systemStatus, setSystemStatus] = useState<PublicSystemStatus | null>(
    null
  );
  const [noticesLoading, setNoticesLoading] = useState(true);
  const [noticesError, setNoticesError] = useState<string | null>(null);
  const [compactNav, setCompactNav] = useState<boolean>(() =>
    typeof window === 'undefined' ? true : window.innerWidth < 1024
  );

  const loadNotices = useCallback(async (signal?: AbortSignal) => {
    setNoticesLoading(true);
    setNoticesError(null);
    try {
      const status = await managementApi.getPublicStatus(signal);
      if (!signal?.aborted) setSystemStatus(status);
    } catch (err) {
      if (signal?.aborted) return;
      setSystemStatus(null);
      setNoticesError(
        (err as Error).message || 'Unable to load system notices.'
      );
    } finally {
      if (!signal?.aborted) setNoticesLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadNotices(controller.signal);
    return () => controller.abort();
  }, [loadNotices]);

  useEffect(() => {
    const update = () => setCompactNav(window.innerWidth < 1024);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  useEffect(() => {
    setProfileOpen(false);
    setNoticesOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!profileOpen && !noticesOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        actionsRef.current &&
        !actionsRef.current.contains(event.target as Node)
      ) {
        setProfileOpen(false);
        setNoticesOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileOpen(false);
        setNoticesOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [profileOpen, noticesOpen]);

  const notices = useMemo(
    () => getPlatformNotices(systemStatus),
    [systemStatus]
  );

  const activeIndex = useMemo(() => {
    if (location.pathname === '/') return 0;
    if (location.pathname.startsWith('/admin/users')) return 1;
    if (location.pathname.startsWith('/admin/system')) return 2;
    if (location.pathname.startsWith('/admin/activity')) return 3;
    if (location.pathname.startsWith('/admin/reset')) return 4;
    return -1;
  }, [location.pathname]);

  const navItems: LiquidNavItem[] = useMemo(
    () => [
      {
        label: 'Dashboard',
        icon: (
          <LayoutDashboard className="h-[17px] w-[17px]" aria-hidden="true" />
        ),
        fx: 'glow',
        onClick: () => navigate('/'),
      },
      {
        label: 'User Management',
        icon: <UserCog className="h-[17px] w-[17px]" aria-hidden="true" />,
        fx: 'pop',
        onClick: () => navigate('/admin/users'),
      },
      {
        label: 'System Management',
        icon: (
          <SlidersHorizontal
            className="h-[17px] w-[17px]"
            aria-hidden="true"
          />
        ),
        fx: 'spin',
        onClick: () => navigate('/admin/system'),
      },
      {
        label: 'Activity Logs',
        icon: <ScrollText className="h-[17px] w-[17px]" aria-hidden="true" />,
        fx: 'wave',
        onClick: () => navigate('/admin/activity'),
      },
      {
        label: 'System Reset',
        icon: <RotateCcw className="h-[17px] w-[17px]" aria-hidden="true" />,
        fx: 'drop',
        onClick: () => navigate('/admin/reset'),
      },
    ],
    [navigate]
  );

  return (
    <>
      <header className="sticky top-0 z-40 w-full px-3 sm:px-6 pt-3 pb-2">
        <div className="mx-auto max-w-7xl flex items-center justify-between gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2 px-2 py-1.5 rounded-full hover:bg-black/[0.04] transition-colors cursor-pointer shrink-0"
            aria-label="Classora Admin Dashboard"
          >
            <ClassoraMark />
            <span className="hidden xl:inline text-[13px] sm:text-[14px] font-semibold tracking-[0.14em] uppercase text-[#1D1D1F]">
              CLASSORA
            </span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] sm:text-[11px] font-medium bg-[#F3EEFF] text-[#4C1D95] border border-[#DDD6FE]">
              ADMIN
            </span>
          </button>

          <div className="hidden lg:flex justify-center min-w-0">
            <LiquidNavbar
              tone="light"
              sound={false}
              active={activeIndex}
              items={navItems}
            />
          </div>

          <div
            ref={actionsRef}
            className="relative flex items-center gap-1.5 sm:gap-2 shrink-0"
          >
            <button
              type="button"
              onClick={() => {
                setNoticesOpen((open) => !open);
                setProfileOpen(false);
              }}
              aria-expanded={noticesOpen}
              aria-haspopup="dialog"
              aria-label={
                notices.length > 0
                  ? `Admin notifications, ${notices.length} active`
                  : 'Admin notifications'
              }
              className="relative h-10 w-10 rounded-full bg-white/90 backdrop-blur-md border border-[#D6DBE5] hover:bg-white inline-flex items-center justify-center text-[#1D1D1F] transition-colors cursor-pointer"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {notices.length > 0 && (
                <span
                  className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#C92A2A] ring-2 ring-white"
                  aria-hidden="true"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setProfileOpen((open) => !open);
                setNoticesOpen(false);
              }}
              aria-expanded={profileOpen}
              aria-haspopup="menu"
              aria-label="Admin account menu"
              className="min-h-[40px] px-2.5 sm:pl-2.5 sm:pr-3 rounded-full bg-white/90 backdrop-blur-md border border-[#D6DBE5] hover:bg-white inline-flex items-center gap-1.5 sm:gap-2 text-[13px] font-medium text-[#1D1D1F] transition-colors cursor-pointer"
            >
              <span className="h-6 w-6 rounded-full bg-[#F3EEFF] flex items-center justify-center text-[#4C1D95]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="hidden xl:inline max-w-[110px] truncate">
                {user.display_name}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-[#636773] transition-transform duration-150 ${
                  profileOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {noticesOpen && (
              <div
                role="dialog"
                aria-label="Admin notifications"
                className="absolute right-0 top-full mt-2 w-[330px] max-w-[calc(100vw-1.5rem)] rounded-[16px] bg-white/95 backdrop-blur-md border border-[#D6DBE5] shadow-[0_14px_36px_rgba(20,28,46,0.12)] p-2 z-50"
              >
                <div className="flex items-center justify-between gap-2 px-2 py-1.5 border-b border-[#EEF1F6]">
                  <div>
                    <p className="text-[13px] font-medium text-[#1D1D1F]">
                      System notices
                    </p>
                    <p className="text-[11px] text-[#636773]">
                      From /public/status
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => loadNotices()}
                    disabled={noticesLoading}
                    aria-label="Refresh system notices"
                    className="h-8 w-8 rounded-full hover:bg-[#F5F5F7] inline-flex items-center justify-center text-[#636773] transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        noticesLoading ? 'animate-spin' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                <div className="max-h-[320px] overflow-y-auto p-1">
                  {noticesLoading ? (
                    <div className="space-y-2 p-2" aria-live="polite">
                      <div className="h-12 rounded-[10px] bg-[#F4F6FA] animate-pulse" />
                      <div className="h-12 rounded-[10px] bg-[#F4F6FA] animate-pulse" />
                    </div>
                  ) : noticesError ? (
                    <div className="p-3">
                      <p className="text-[12.5px] font-medium text-[#9A5B00]">
                        System notices unavailable
                      </p>
                      <p className="mt-1 text-[11.5px] text-[#636773] leading-relaxed">
                        {noticesError}
                      </p>
                    </div>
                  ) : notices.length === 0 ? (
                    <div className="p-3">
                      <p className="text-[12.5px] font-medium text-[#1D1D1F]">
                        No active system notices
                      </p>
                      <p className="mt-1 text-[11.5px] text-[#636773] leading-relaxed">
                        Global pause, maintenance, and reset signals are clear.
                      </p>
                    </div>
                  ) : (
                    notices.map((notice) => (
                      <Link
                        key={notice.key}
                        to={notice.href}
                        onClick={() => setNoticesOpen(false)}
                        className="block rounded-[10px] p-2.5 hover:bg-[#F5F5F7] transition-colors"
                      >
                        <div className="flex gap-2">
                          {notice.tone === 'danger' ? (
                            <AlertCircle
                              className="h-4 w-4 shrink-0 mt-0.5 text-[#C92A2A]"
                              aria-hidden="true"
                            />
                          ) : notice.tone === 'warning' ? (
                            <AlertTriangle
                              className="h-4 w-4 shrink-0 mt-0.5 text-[#9A5B00]"
                              aria-hidden="true"
                            />
                          ) : (
                            <Info
                              className="h-4 w-4 shrink-0 mt-0.5 text-[#0071E3]"
                              aria-hidden="true"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="text-[12.5px] font-medium text-[#1D1D1F]">
                              {notice.title}
                            </p>
                            <p className="mt-0.5 text-[11.5px] text-[#636773] leading-relaxed">
                              {notice.body}
                            </p>
                            <span className="mt-1 inline-block text-[11.5px] font-medium text-[#0071E3]">
                              {notice.linkLabel}
                            </span>
                          </div>
                        </div>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            )}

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

      <div className="lg:hidden fixed bottom-3 inset-x-0 z-40 flex justify-center px-3 pb-[env(safe-area-inset-bottom)] pointer-events-none">
        <div className="pointer-events-auto max-w-full">
          <LiquidNavbar
            tone="light"
            sound={false}
            compact={compactNav}
            active={activeIndex}
            items={navItems}
          />
        </div>
      </div>
    </>
  );
}
