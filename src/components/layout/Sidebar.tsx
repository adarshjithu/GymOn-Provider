import { useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  BarChart3,
  Building2,
  Users,
  User,
  ShieldCheck,
  LogOut,
  X,
} from 'lucide-react';
import type { TabType } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { GymOnLogo, GymOnIcon } from '../common/GymOnLogo';

interface SidebarProps {
  activeTab?: string;
  isSidebarOpen: boolean; // desktop expanded / collapsed
  isMobileOpen?: boolean; // mobile drawer open / closed
  onSelectTab: (tab: TabType) => void;
  onClose?: () => void;
}

export function Sidebar({
  activeTab,
  isSidebarOpen,
  isMobileOpen = false,
  onSelectTab,
  onClose,
}: SidebarProps) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const pathname = location.pathname;

  const isSubProvider = user?.role === 'sub_provider';

  const menuItems: { name: TabType; path: string; icon: React.ElementType }[] = [
    { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    { name: 'Analysis', path: '/analysis', icon: BarChart3 },
    { name: 'My Gyms', path: '/gyms', icon: Building2 },
    { name: 'Customer Leads', path: '/leads', icon: Users },
    { name: 'Profile', path: '/profile', icon: User },
    ...(!isSubProvider
      ? [{ name: 'Users & Access' as TabType, path: '/users', icon: ShieldCheck }]
      : []),
  ];

  const currentTab = (): string => {
    if (pathname === '/' || pathname === '/dashboard') return 'Dashboard';
    if (pathname.startsWith('/analysis')) return 'Analysis';
    if (pathname.startsWith('/gyms')) return 'My Gyms';
    if (pathname.startsWith('/leads')) return 'Customer Leads';
    if (pathname.startsWith('/profile')) return 'Profile';
    if (pathname.startsWith('/users')) return 'Users & Access';
    return activeTab || 'Dashboard';
  };

  const handleTabClick = (item: { name: TabType; path: string }) => {
    if (onClose) onClose();
    navigate(item.path);
    onSelectTab(item.name);
  };

  const activeName = currentTab();

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-2xs z-40 md:hidden transition-opacity duration-300"
          aria-hidden="true"
        />
      )}

      {/* Unified Collapsible Desktop + Mobile Slide-out Sidebar */}
      <aside
        className={`bg-[#060E1E] text-white flex flex-col justify-between transition-all duration-300 select-none border-r border-slate-800 shadow-xl
          fixed inset-y-0 left-0 z-50 w-72 md:static md:translate-x-0 shrink-0
          ${isMobileOpen ? 'translate-x-0' : '-translate-x-full'}
          ${isSidebarOpen ? 'md:w-64' : 'md:w-20'}
        `}
      >
        <div className="flex flex-col flex-1 min-h-0">
          {/* Brand Logo Header - matches Admin min-h-[69px] divider */}
          <div className="px-4 py-4 sm:px-5 sm:py-5 flex items-center justify-between border-b border-slate-800/80 min-h-[69px]">
            <div
              onClick={() => {
                if (onClose) onClose();
                navigate('/dashboard');
                onSelectTab('Dashboard');
              }}
              className="flex items-center cursor-pointer min-w-0 w-full"
            >
              {isSidebarOpen || isMobileOpen ? (
                <GymOnLogo size="md" />
              ) : (
                <div className="w-full flex justify-center">
                  <GymOnIcon className="h-8 w-8" />
                </div>
              )}
            </div>

            {/* Close Button on Mobile Drawer */}
            <button
              type="button"
              onClick={onClose}
              className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors shrink-0"
              title="Close Navigation"
              aria-label="Close sidebar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Navigation Menu */}
          <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeName === item.name;

              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => handleTabClick(item)}
                  className={`w-full flex items-center px-3.5 py-2.5 rounded-xl font-semibold text-xs transition-all duration-150 cursor-pointer ${
                    !isSidebarOpen && !isMobileOpen ? 'justify-center' : 'space-x-3'
                  } ${
                    isActive
                      ? 'bg-[#01E3E5] text-[#060E1E] font-bold shadow-lg shadow-[#01E3E5]/20'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                  }`}
                  title={!isSidebarOpen && !isMobileOpen ? item.name : undefined}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-[#060E1E]' : 'text-slate-400'
                    }`}
                  />
                  {(isSidebarOpen || isMobileOpen) && (
                    <span className="truncate">{item.name}</span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Sign Out & User Footer */}
        <div className="p-3 border-t border-slate-800/80 space-y-2">
          {user && (isSidebarOpen || isMobileOpen) && (
            <div className="md:hidden px-3 py-2 rounded-xl bg-slate-900/50 flex items-center space-x-2.5">
              <div className="h-8 w-8 rounded-full bg-[#01E3E5] text-[#060E1E] font-bold text-xs flex items-center justify-center shrink-0">
                {user.name ? user.name[0]?.toUpperCase() : 'P'}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-white truncate">{user.name}</p>
                <p className="text-[11px] text-slate-400 truncate">
                  {user.gymName || 'GYMON Partner'}
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              if (onClose) onClose();
              onSelectTab('Logout');
            }}
            className={`w-full flex items-center px-3.5 py-2.5 rounded-xl text-xs font-semibold text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer ${
              !isSidebarOpen && !isMobileOpen ? 'justify-center' : 'space-x-3'
            }`}
            title="Sign Out"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {(isSidebarOpen || isMobileOpen) && <span>Sign Out</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
