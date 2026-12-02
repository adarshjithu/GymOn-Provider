import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  Clock,
  PauseCircle,
  Plus,
  Search,
  LayoutGrid,
  List as ListIcon,
  MapPin,
  Pencil,
  Eye,
  Users,
  MoreVertical,
  ChevronDown,
  RefreshCw,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import type { GymItem, CustomerLeadItem } from '../../types';
import { gymService } from '../../api/gymService';
import { leadService } from '../../api/leadService';
import { calculateNearbyAveragePrices } from '../../utils/geoUtils';
import { useAuth } from '../../context/AuthContext';
import { MyGymsSkeleton, MyGymsCardsSkeleton } from '../skeletons';

interface MyGymsPageProps {
  onViewDetails?: (slug: string) => void;
  onAddNewGym?: () => void;
  onEditGym?: (gym: GymItem) => void;
  onViewGymLeads?: (gymSlug: string) => void;
}

export function MyGymsPage({ onViewDetails, onAddNewGym, onEditGym, onViewGymLeads }: MyGymsPageProps) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const handleViewGym = (slug: string) => {
    if (onViewDetails) onViewDetails(slug);
    else navigate(`/gyms/${slug}`);
  };

  const handleViewLeads = (gymSlug: string) => {
    if (onViewGymLeads) onViewGymLeads(gymSlug);
    else navigate(`/leads?gym=${encodeURIComponent(gymSlug)}`);
  };

  const [gyms, setGyms] = useState<GymItem[]>([]);
  const [leads, setLeads] = useState<CustomerLeadItem[]>([]);
  const [platformGyms, setPlatformGyms] = useState<GymItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Live' | 'Pending' | 'Draft' | 'Inactive'>('All');
  const [sortBy, setSortBy] = useState<'recently' | 'price-asc' | 'price-desc' | 'name'>('recently');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const fetchGyms = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const [gymsData, leadsData, allGymsData] = await Promise.all([
        gymService.getProviderGyms(user?.id || user?._id).catch((err) => {
          console.error('Failed to load provider gyms:', err);
          return [] as GymItem[];
        }),
        leadService.getLeads({ limit: 100 }).catch((err) => {
          console.error('Failed to load leads:', err);
          return { leads: [] as CustomerLeadItem[] };
        }),
        gymService.getAllPlatformGyms().catch((err) => {
          console.error('Failed to load platform gyms:', err);
          return [] as GymItem[];
        }),
      ]);

      let resolvedGyms = Array.isArray(gymsData) ? gymsData : [];
      if (user?.role === 'sub_provider' && user?.hasAllGymsAccess === false && Array.isArray(user?.assignedGyms)) {
        const allowedIds = new Set(
          user.assignedGyms.map((g: any) => (typeof g === 'object' && g ? g._id || g.id : g)).filter(Boolean)
        );
        resolvedGyms = resolvedGyms.filter((g) => allowedIds.has(g._id || g.id));
      }

      setGyms(resolvedGyms);
      setLeads(Array.isArray(leadsData?.leads) ? leadsData.leads : []);
      setPlatformGyms(Array.isArray(allGymsData) ? allGymsData : []);
    } catch (err: any) {
      console.error('Failed to load gyms:', err);
      setError(err?.message || 'Unable to connect to the backend server.');
      setGyms([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchGyms();
  }, [user]);

  // Current Month Helper
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();

  const isCreatedThisMonth = (dateStr?: string | Date) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return false;
    return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
  };

  // Helper to compute nearby 10 km average price for a specific gym
  const getGymNearbyAvgPrice = (gym: GymItem) => {
    const lat = gym.gpsLocation?.latitude;
    const lng = gym.gpsLocation?.longitude;
    const pool = platformGyms.length > 0 ? platformGyms : gyms;
    const stats = calculateNearbyAveragePrices(pool, lat, lng, 10);
    if (stats && stats.dayPass > 0) return stats.dayPass;
    return gym.dayPassPrice || 150;
  };

  // Helper to compute this month's revenue for a specific gym (from CLOSED leads)
  const getGymThisMonthRevenue = (gym: GymItem) => {
    const gymId = gym._id || gym.id;
    const gymClosedLeads = leads.filter((l) => {
      if (!isCreatedThisMonth(l.createdAt)) return false;
      if (l.status !== 'CLOSED') return false;
      const leadGymId = typeof l.gym === 'object' ? l.gym?._id || l.gym?.id : l.gym;
      return (
        leadGymId === gymId ||
        l.gymSlug === gym.slug ||
        (l.gymName && gym.gymName && l.gymName.toLowerCase() === gym.gymName.toLowerCase())
      );
    });

    return gymClosedLeads.reduce((total, lead) => {
      const price = Number(lead.dayPassPrice) || Number(gym.dayPassPrice) || 0;
      const passes = Number(lead.numberOfPasses) || 1;
      return total + price * passes;
    }, 0);
  };

  // Compute Stats
  const totalGyms = gyms.length;
  const liveGyms = gyms.filter((g) => g.status === 'Live' || g.status === 'APPROVED').length;
  const pendingGyms = gyms.filter((g) => g.status === 'Pending' || g.status === 'PENDING_APPROVAL').length;
  const draftGyms = gyms.filter((g) => g.status === 'Draft' || g.status === 'DRAFT').length;
  const inactiveGyms = gyms.filter((g) => g.status === 'Inactive' || g.status === 'REJECTED').length;

  // Filter and Sort
  const filteredGyms = useMemo(() => {
    return gyms
      .filter((gym) => {
        // Status filter
        if (statusFilter !== 'All') {
          if (statusFilter === 'Live' && gym.status !== 'Live' && gym.status !== 'APPROVED') return false;
          if (statusFilter === 'Pending' && gym.status !== 'Pending' && gym.status !== 'PENDING_APPROVAL') return false;
          if (statusFilter === 'Draft' && gym.status !== 'Draft' && gym.status !== 'DRAFT') return false;
          if (statusFilter === 'Inactive' && gym.status !== 'Inactive' && gym.status !== 'REJECTED') return false;
        }

        // Search query
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchName = gym.gymName.toLowerCase().includes(q);
          const matchCity = gym.city?.toLowerCase().includes(q);
          const matchAddr = gym.address?.toLowerCase().includes(q);
          return matchName || matchCity || matchAddr;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'price-asc') return a.dayPassPrice - b.dayPassPrice;
        if (sortBy === 'price-desc') return b.dayPassPrice - a.dayPassPrice;
        if (sortBy === 'name') return a.gymName.localeCompare(b.gymName);
        return 0; // recently added (default)
      });
  }, [gyms, searchQuery, statusFilter, sortBy]);

  // Helpers for avatar color and initials
  const getInitials = (name?: string) => {
    if (!name) return 'GY';
    return name
      .trim()
      .split(/\s+/)
      .map((w) => w[0] || '')
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'GY';
  };

  const getAvatarStyle = (name: string) => {
    if (name.toLowerCase().includes('muscle')) {
      return { bg: 'bg-[#0E1712]', text: 'text-[#A3E635]', ring: 'border-lime-500/20' };
    }
    if (name.toLowerCase().includes('power')) {
      return { bg: 'bg-[#1C1206]', text: 'text-[#F59E0B]', ring: 'border-amber-500/20' };
    }
    return { bg: 'bg-[#0A111F]', text: 'text-[#01E3E5]', ring: 'border-[#01E3E5]/30' };
  };

  const isSubProvider = user?.role === 'sub_provider';
  const canCreateGym = !isSubProvider || user?.permissions?.canCreateGym !== false;
  const canEditGym = !isSubProvider || user?.permissions?.canEditGym !== false;

  const handleAddGymClick = () => {
    if (onAddNewGym) {
      onAddNewGym();
    } else {
      navigate('/gyms/new');
    }
  };

  const handleEditClick = (gym: GymItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!canEditGym) return;
    if (onEditGym) {
      onEditGym(gym);
    } else {
      navigate(`/gyms/${gym.slug}/edit`);
    }
  };

  if (isLoading && gyms.length === 0) {
    return <MyGymsSkeleton viewMode={viewMode} />;
  }

  return (
    <div className="space-y-5">
      {/* 1. PAGE HEADER & PRIMARY ACTION BAR (Admin Gyms.tsx Pattern) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">My Gyms</h1>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Add, edit, and track pricing benchmarks across your registered gym facilities.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={fetchGyms}
            className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 shadow-2xs flex items-center space-x-1.5 cursor-pointer transition-colors"
            title="Refresh gym list"
          >
            <RefreshCw className="h-3.5 w-3.5 text-slate-500" />
            <span>Refresh</span>
          </button>

          {canCreateGym ? (
            <button
              type="button"
              onClick={handleAddGymClick}
              className="px-4 py-2 rounded-xl bg-[#01E3E5] hover:bg-[#00C8CB] text-[#060E1E] font-bold text-xs flex items-center space-x-1.5 transition-colors shadow-xs cursor-pointer"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Add New Gym</span>
            </button>
          ) : (
            <div
              className="px-3.5 py-2 rounded-xl bg-slate-100 border border-slate-200 text-slate-400 text-xs font-semibold flex items-center space-x-1.5"
              title="Your account does not have permission to add new gyms"
            >
              <span>Creation Restricted</span>
            </div>
          )}
        </div>
      </div>

      {/* 2. CLICKABLE KPI METRIC CARDS (Admin 4-Column Row, 2x2 on Mobile) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: Total Gyms */}
        <div
          onClick={() => setStatusFilter('All')}
          className={`bg-white rounded-2xl p-3.5 sm:p-5 border shadow-xs flex items-center space-x-3 sm:space-x-4 cursor-pointer transition-all ${
            statusFilter === 'All'
              ? 'border-[#060E1E] ring-2 ring-[#060E1E]/10'
              : 'border-slate-200/80 hover:border-slate-300'
          }`}
        >
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-slate-50 border border-slate-200/80 text-slate-700 flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4 sm:w-5 sm:h-5 stroke-[1.75]" />
          </div>
          <div className="min-w-0">
            <div className="text-xl sm:text-2xl font-black text-slate-900 leading-none">
              {isLoading ? '-' : totalGyms}
            </div>
            <p className="text-[11px] sm:text-xs font-bold text-slate-700 mt-1 truncate">Total Gyms</p>
            <p className="text-[10px] sm:text-[11px] text-slate-400 truncate">All facilities</p>
          </div>
        </div>

        {/* Card 2: Live Facilities */}
        <div
          onClick={() => setStatusFilter('Live')}
          className={`bg-white rounded-2xl p-3.5 sm:p-5 border shadow-xs flex items-center space-x-3 sm:space-x-4 cursor-pointer transition-all ${
            statusFilter === 'Live'
              ? 'border-[#008C8E] ring-2 ring-[#01E3E5]/30'
              : 'border-slate-200/80 hover:border-slate-300'
          }`}
        >
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-[#01E3E5]/12 border border-[#01E3E5]/30 text-[#008C8E] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 stroke-[1.75]" />
          </div>
          <div className="min-w-0">
            <div className="text-xl sm:text-2xl font-black text-slate-900 leading-none">
              {isLoading ? '-' : liveGyms}
            </div>
            <p className="text-[11px] sm:text-xs font-bold text-slate-700 mt-1 truncate">Live Gyms</p>
            <p className="text-[10px] sm:text-[11px] text-slate-400 truncate">Published</p>
          </div>
        </div>

        {/* Card 3: Pending Approval */}
        <div
          onClick={() => setStatusFilter('Pending')}
          className={`bg-white rounded-2xl p-3.5 sm:p-5 border shadow-xs flex items-center space-x-3 sm:space-x-4 cursor-pointer transition-all ${
            statusFilter === 'Pending'
              ? 'border-amber-600 ring-2 ring-amber-500/20'
              : 'border-slate-200/80 hover:border-slate-300'
          }`}
        >
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4 sm:w-5 sm:h-5 stroke-[1.75]" />
          </div>
          <div className="min-w-0">
            <div className="text-xl sm:text-2xl font-black text-amber-700 leading-none">
              {isLoading ? '-' : pendingGyms}
            </div>
            <p className="text-[11px] sm:text-xs font-bold text-slate-700 mt-1 truncate">Pending</p>
            <p className="text-[10px] sm:text-[11px] text-amber-600 font-medium truncate">Under review</p>
          </div>
        </div>

        {/* Card 4: Draft & Offline */}
        <div
          onClick={() => setStatusFilter('Draft')}
          className={`bg-white rounded-2xl p-3.5 sm:p-5 border shadow-xs flex items-center space-x-3 sm:space-x-4 cursor-pointer transition-all ${
            statusFilter === 'Draft' || statusFilter === 'Inactive'
              ? 'border-slate-800 ring-2 ring-slate-800/10'
              : 'border-slate-200/80 hover:border-slate-300'
          }`}
        >
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center shrink-0">
            <PauseCircle className="w-4 h-4 sm:w-5 sm:h-5 stroke-[1.75]" />
          </div>
          <div className="min-w-0">
            <div className="text-xl sm:text-2xl font-black text-slate-900 leading-none">
              {isLoading ? '-' : draftGyms + inactiveGyms}
            </div>
            <p className="text-[11px] sm:text-xs font-bold text-slate-700 mt-1 truncate">Draft / Offline</p>
            <p className="text-[10px] sm:text-[11px] text-slate-400 truncate">Saved or paused</p>
          </div>
        </div>
      </div>

      {/* Success Notification Banner */}
      {successBanner && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between shadow-xs animate-in fade-in">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
            <span>{successBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
            className="text-emerald-700 hover:text-emerald-900 p-1 cursor-pointer font-bold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 3. FILTER & TOOLBAR CARD (Admin Gyms.tsx Pattern) */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs space-y-4">
        {/* Status Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'All', label: 'All', count: totalGyms },
                { id: 'Live', label: 'Live', count: liveGyms },
                { id: 'Pending', label: 'Pending', count: pendingGyms },
                { id: 'Draft', label: 'Draft', count: draftGyms },
                { id: 'Inactive', label: 'Inactive', count: inactiveGyms },
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                    active
                      ? 'bg-[#060E1E] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                      active ? 'bg-slate-800 text-[#01E3E5]' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Grid / Table Toggle */}
          <div className="flex items-center bg-slate-100 border border-slate-200/80 rounded-xl p-1 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-[#01E3E5] text-[#060E1E] shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
              title="Grid View"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-[#01E3E5] text-[#060E1E] shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
              title="Table View"
            >
              <ListIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Search & Sort Controls */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search gym by name, city, or address..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#01E3E5] focus:bg-white transition-all"
            />
          </div>

          <div className="relative w-full md:w-56">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              aria-label="Sort gyms"
              className="w-full appearance-none bg-slate-50 border border-slate-200 rounded-xl pl-3.5 pr-9 py-2 text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#01E3E5] focus:bg-white transition-all cursor-pointer"
            >
              <option value="recently">Sort: Recently Added</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="name">Gym Name (A-Z)</option>
            </select>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* 3. CONTENT AREA: ERROR / LOADING / EMPTY / GRID / TABLE */}
      {error ? (
        <div className="bg-white border border-rose-200/90 rounded-2xl p-12 text-center space-y-4 shadow-xs">
          <div className="h-14 w-14 rounded-full bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-500 mx-auto">
            <AlertCircle className="h-7 w-7" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">Server Offline or Connection Error</h3>
            <p className="text-xs text-rose-600 mt-1 max-w-md mx-auto font-medium">
              {error}
            </p>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              Please ensure the backend server is running on port 5000 and try again.
            </p>
          </div>
          <button
            onClick={fetchGyms}
            className="px-5 py-2.5 rounded-xl bg-[#01E3E5] hover:bg-[#00C8CB] text-[#060E1E] text-xs font-bold transition-all shadow-sm cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      ) : isLoading ? (
        <MyGymsCardsSkeleton viewMode={viewMode} />
      ) : filteredGyms.length === 0 ? (
        <div className="bg-white border border-slate-200/80 rounded-2xl p-16 text-center space-y-4 shadow-xs">
          <div className="h-16 w-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
            <Building2 className="h-8 w-8" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">No gyms match your criteria</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              Try adjusting your search query or status filter to see other registered gyms.
            </p>
          </div>
          <button
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('All');
            }}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 transition-colors"
          >
            Clear Filters
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        /* GRID VIEW */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 sm:gap-6">
          {filteredGyms.map((gym) => {
            const isLive = gym.status === 'Live' || gym.status === 'APPROVED';
            const isPending = gym.status === 'Pending' || gym.status === 'PENDING_APPROVAL';
            const avatarStyle = getAvatarStyle(gym.gymName);
            const initials = getInitials(gym.gymName);
            const coverPhoto =
              gym.photos && gym.photos[0]
                ? gym.photos[0]
                : 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=800&q=80';
            const gymRevenue = getGymThisMonthRevenue(gym);
            const suggestedPrice = getGymNearbyAvgPrice(gym);

            return (
              <div
                key={gym.id || gym.slug}
                className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-all group flex flex-col justify-between"
              >
                <div>
                  {/* Card Cover Image with Status Badge */}
                  <div
                    onClick={() => handleViewGym(gym.slug)}
                    className="relative h-44 w-full overflow-hidden bg-slate-900 cursor-pointer"
                  >
                    <img
                      src={coverPhoto}
                      alt={gym.gymName}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent pointer-events-none" />

                    {/* Status Pill Badge */}
                    <span
                      className={`absolute top-3.5 right-3.5 px-3 py-1 rounded-full text-[11px] font-bold shadow-md ${
                        isLive
                          ? 'bg-[#E6FCFC] text-[#008C8E] border border-[#01E3E5]/40'
                          : isPending
                          ? 'bg-amber-100 text-amber-800 border border-amber-300 animate-pulse'
                          : 'bg-slate-100 text-slate-700 border border-slate-300'
                      }`}
                    >
                      {isLive ? 'Live' : isPending ? 'Pending Approval' : 'Draft'}
                    </span>
                  </div>

                  {/* Card Header Body */}
                  <div className="p-4 sm:p-5 space-y-3">
                    {/* Row 1: Avatar, Full Name & Location (Left) + More Options (Right) */}
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center space-x-3 min-w-0 flex-1">
                        {/* Circular Logo */}
                        <div
                          className={`h-11 w-11 rounded-full ${avatarStyle.bg} ${avatarStyle.text} border-2 ${avatarStyle.ring} font-black text-sm flex items-center justify-center shrink-0 shadow-xs`}
                        >
                          {initials}
                        </div>

                        <div className="min-w-0 flex-1">
                          <button
                            onClick={() => handleViewGym(gym.slug)}
                            className="text-base font-bold text-slate-900 hover:text-[#008C8E] transition-colors text-left line-clamp-1 cursor-pointer block truncate w-full"
                            title={gym.gymName}
                          >
                            {gym.gymName}
                          </button>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 font-medium mt-0.5">
                            <span className="flex items-center truncate max-w-[140px]">
                              <MapPin className="h-3.5 w-3.5 text-slate-400 mr-1 shrink-0" />
                              <span className="truncate">{gym.city || gym.address}</span>
                            </span>
                            {gym.gymId && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200/80 text-[10px] font-mono font-bold text-slate-600">
                                {gym.gymId}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* 3-dots more menu */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleViewGym(gym.slug);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                        title="More options"
                      >
                        <MoreVertical className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Row 2: Price Line */}
                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between">
                      <div className="min-w-0">
                        {gym.dayPassPrice > 0 ? (
                          <div className="flex items-baseline">
                            <span className="text-base font-black text-slate-900">
                              ₹{gym.dayPassPrice}
                            </span>
                            <span className="text-xs text-slate-500 font-medium ml-1 whitespace-nowrap">
                              / day pass
                            </span>
                          </div>
                        ) : (
                          <div className="text-xs text-slate-400 font-medium italic">
                            Not published yet
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Stacked "One-by-One" Buttons: This Month Total Revenue & Suggested Price */}
                    <div className="space-y-2 pt-0.5">
                      {/* Button 1: This Month Total Revenue */}
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          handleViewLeads(gym.slug);
                        }}
                        className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl bg-[#01E3E5]/10 hover:bg-[#01E3E5]/20 text-slate-800 border border-[#01E3E5]/35 shadow-2xs transition-colors cursor-pointer"
                        title="Total revenue earned by this gym this month from closed customer leads (Click to view leads)"
                      >
                        <span className="text-[11px] font-bold text-[#007678] uppercase tracking-wider whitespace-nowrap">
                          THIS MONTH TOTAL REVENUE
                        </span>
                        <span className="text-xs sm:text-sm font-black text-slate-900 ml-2 whitespace-nowrap">
                          ₹{gymRevenue.toLocaleString('en-IN')}
                        </span>
                      </div>

                      {/* Button 2: Suggested Price */}
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEditClick(gym, e);
                        }}
                        className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl bg-[#01E3E5]/10 hover:bg-[#01E3E5]/20 text-slate-800 border border-[#01E3E5]/35 shadow-2xs transition-colors cursor-pointer"
                        title="Suggested average price based on nearest 10 km gyms (Click to update pricing in Edit)"
                      >
                        <div className="flex items-center space-x-1.5 text-xs font-bold text-[#007678] whitespace-nowrap">
                          <Sparkles className="h-3.5 w-3.5 text-[#008C8E] shrink-0" />
                          <span>10 km suggested:</span>
                        </div>
                        <span className="text-xs sm:text-sm font-black text-slate-900 ml-2 whitespace-nowrap">
                          ₹{suggestedPrice}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom Action Buttons Row */}
                <div className="px-5 py-3.5 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-slate-600">
                  <button
                    onClick={(e) => handleEditClick(gym, e)}
                    className="flex items-center space-x-1.5 hover:text-[#008C8E] transition-colors cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5 text-slate-400" />
                    <span>Edit</span>
                  </button>

                  <button
                    onClick={() => handleViewGym(gym.slug)}
                    className="flex items-center space-x-1.5 hover:text-[#008C8E] transition-colors cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5 text-slate-400" />
                    <span>Preview</span>
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleViewLeads(gym.slug);
                    }}
                    className="flex items-center space-x-1 hover:text-[#008C8E] transition-colors cursor-pointer"
                  >
                    <Users className="h-3.5 w-3.5 text-slate-400 mr-0.5" />
                    <span>Leads</span>
                    <span className="h-4 min-w-[16px] px-1 rounded-full bg-[#01E3E5] text-[#060E1E] text-[9px] font-bold flex items-center justify-center">
                      {gym.leadsCount ?? 0}
                    </span>
                  </button>

                  <button
                    onClick={() => handleViewGym(gym.slug)}
                    className="p-1 hover:text-[#008C8E] text-slate-400 transition-colors cursor-pointer"
                    title="Details"
                  >
                    <MoreVertical className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* TABLE / LIST VIEW */
        <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/70 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="px-3.5 sm:px-6 py-3 sm:py-4">Gym Name</th>
                  <th className="px-3.5 sm:px-6 py-3 sm:py-4">Location</th>
                  <th className="px-3.5 sm:px-6 py-3 sm:py-4">Day Pass</th>
                  <th className="px-3.5 sm:px-6 py-3 sm:py-4">Suggested Price</th>
                  <th className="px-3.5 sm:px-6 py-3 sm:py-4">This Month Revenue</th>
                  <th className="px-3.5 sm:px-6 py-3 sm:py-4">Status</th>
                  <th className="px-3.5 sm:px-6 py-3 sm:py-4">Last Updated</th>
                  <th className="px-3.5 sm:px-6 py-3 sm:py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredGyms.map((gym) => {
                  const isLive = gym.status === 'Live' || gym.status === 'APPROVED';
                  const isPending = gym.status === 'Pending' || gym.status === 'PENDING_APPROVAL';
                  const avatarStyle = getAvatarStyle(gym.gymName);
                  const initials = getInitials(gym.gymName);
                  const gymRevenue = getGymThisMonthRevenue(gym);
                  const suggestedPrice = getGymNearbyAvgPrice(gym);

                  return (
                    <tr
                      key={gym.id || gym.slug}
                      onClick={() => handleViewGym(gym.slug)}
                      className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                    >
                      {/* Name & Avatar */}
                      <td className="px-3.5 sm:px-6 py-3 sm:py-4 whitespace-nowrap">
                        <div className="flex items-center space-x-3">
                          <div
                            className={`h-9 w-9 rounded-full ${avatarStyle.bg} ${avatarStyle.text} font-bold text-xs flex items-center justify-center shrink-0 border ${avatarStyle.ring}`}
                          >
                            {initials}
                          </div>
                          <div>
                            <span className="font-bold text-slate-900 group-hover:text-[#008C8E] transition-colors block">
                              {gym.gymName}
                            </span>
                            {gym.gymId && (
                              <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200/80 text-[10px] font-mono font-bold text-slate-600">
                                {gym.gymId}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Location */}
                      <td className="px-3.5 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-slate-600 font-medium">
                        {gym.city || gym.address}
                      </td>

                      {/* Day Pass Price */}
                      <td className="px-3.5 sm:px-6 py-3 sm:py-4 whitespace-nowrap font-bold text-slate-900">
                        {gym.dayPassPrice > 0 ? `₹${gym.dayPassPrice}` : '—'}
                      </td>

                      {/* Suggested Price */}
                      <td className="px-3.5 sm:px-6 py-3 sm:py-4 whitespace-nowrap">
                        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-lg bg-[#01E3E5]/10 border border-[#01E3E5]/30 text-[#008C8E] font-bold text-xs">
                          <Sparkles className="h-3 w-3" />
                          <span>₹{suggestedPrice}</span>
                        </span>
                      </td>

                      {/* This Month Revenue */}
                      <td className="px-3.5 sm:px-6 py-3 sm:py-4 whitespace-nowrap font-bold text-emerald-800">
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200/70 text-xs">
                          ₹{gymRevenue.toLocaleString('en-IN')}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="px-3.5 sm:px-6 py-3 sm:py-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-3 py-1 rounded-full text-[11px] font-bold ${
                            isLive
                              ? 'bg-[#01E3E5]/15 text-[#008C8E]'
                              : isPending
                              ? 'bg-amber-100 text-amber-800 border border-amber-300 animate-pulse'
                              : 'bg-[#FEF6E7] text-[#D97706]'
                          }`}
                        >
                          {isLive ? 'Live' : isPending ? 'Pending Approval' : 'Draft'}
                        </span>
                      </td>

                      {/* Last Updated */}
                      <td className="px-3.5 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-slate-500 font-medium text-[11px]">
                        {gym.updatedAt || 'Recently'}
                      </td>

                      {/* Actions */}
                      <td className="px-3.5 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-right">
                        <div
                          className="flex items-center justify-end space-x-3 text-slate-400"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            onClick={() => handleViewGym(gym.slug)}
                            className="hover:text-[#008C8E] transition-colors p-1 cursor-pointer"
                            title="Preview Gym Details"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleViewLeads(gym.slug)}
                            className="hover:text-[#008C8E] transition-colors p-1 cursor-pointer flex items-center space-x-1"
                            title="View Leads"
                          >
                            <Users className="h-4 w-4" />
                            <span className="h-4 min-w-[16px] px-1 rounded-full bg-[#01E3E5] text-[#060E1E] text-[9px] font-bold flex items-center justify-center">
                              {gym.leadsCount ?? 0}
                            </span>
                          </button>
                          <button
                            onClick={(e) => handleEditClick(gym, e)}
                            className="hover:text-[#008C8E] transition-colors p-1 cursor-pointer"
                            title="Edit Gym"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleViewGym(gym.slug)}
                            className="hover:text-slate-700 transition-colors p-1 cursor-pointer"
                            title="More Options"
                          >
                            <MoreVertical className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Table Footer */}
          <div className="px-6 py-3.5 bg-[#F8FAFC] border-t border-slate-200/80 flex items-center justify-between text-xs text-slate-500 font-medium">
            <div className="flex items-center space-x-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#008C8E]" />
              <span>
                Showing {filteredGyms.length} of {gyms.length} gyms
              </span>
            </div>
            <button
              onClick={fetchGyms}
              className="flex items-center space-x-1 text-slate-600 hover:text-[#008C8E] transition-colors"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Refresh list</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

