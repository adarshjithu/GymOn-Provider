import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Users,
  MapPin,
  Plus,
  ChevronRight,
  TrendingUp,
  Phone,
  Calendar,
  AlertCircle,
  RefreshCw,
  Check,
  CheckCircle2,
  IndianRupee,
  ArrowRight,
} from 'lucide-react';
import type { GymItem, CustomerLeadItem, LeadStatusType, TabType } from '../../types';
import { gymService } from '../../api/gymService';
import { leadService } from '../../api/leadService';
import { useAuth } from '../../context/AuthContext';
import { DashboardSkeleton } from '../skeletons/DashboardSkeleton';
import { calculateNearbyAveragePrices } from '../../utils/geoUtils';

interface DashboardPageProps {
  onNavigate?: (tab: TabType) => void;
}

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [gyms, setGyms] = useState<GymItem[]>([]);
  const [platformGyms, setPlatformGyms] = useState<GymItem[]>([]);
  const [leads, setLeads] = useState<CustomerLeadItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Load Dashboard Data (Gyms, Leads & All Platform Gyms for Nearby 10km Average)
  const loadDashboardData = async () => {
    try {
      setIsLoading(true);
      setErrorMessage(null);

      const [gymsData, leadsData, allGymsData] = await Promise.all([
        gymService.getProviderGyms(user?.id || user?._id).catch((err) => {
          console.error('Error loading provider gyms:', err);
          return [] as GymItem[];
        }),
        leadService.getLeads({ limit: 100 }).catch((err) => {
          console.error('Error loading provider leads:', err);
          return { leads: [] as CustomerLeadItem[] };
        }),
        gymService.getAllPlatformGyms().catch((err) => {
          console.error('Error loading platform gyms:', err);
          return [] as GymItem[];
        }),
      ]);

      let resolvedGyms = Array.isArray(gymsData) ? gymsData : [];
      let resolvedLeads = Array.isArray(leadsData?.leads) ? leadsData.leads : [];

      if (
        user?.role === 'sub_provider' &&
        user?.hasAllGymsAccess === false &&
        Array.isArray(user?.assignedGyms)
      ) {
        const allowedIds = new Set(
          user.assignedGyms
            .map((g: any) => (typeof g === 'object' && g ? g._id || g.id : g))
            .filter(Boolean)
        );
        resolvedGyms = resolvedGyms.filter((g) => allowedIds.has(g._id || g.id));
        resolvedLeads = resolvedLeads.filter((l) => {
          const leadGymId = typeof l.gym === 'object' && l.gym ? (l.gym as any)._id || (l.gym as any).id : l.gym;
          return allowedIds.has(leadGymId);
        });
      }

      setGyms(resolvedGyms);
      setLeads(resolvedLeads);
      setPlatformGyms(Array.isArray(allGymsData) ? allGymsData : []);
    } catch (err: any) {
      console.error('Dashboard load failed:', err);
      setErrorMessage(err?.message || 'Failed to load dashboard data.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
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

  // 1. Calculate Average Day Pass Price across provider's gyms or platform
  const avgMarketPrice = useMemo(() => {
    const validPrices = gyms
      .map((g) => Number(g.dayPassPrice))
      .filter((p) => !isNaN(p) && p > 0);
    if (validPrices.length === 0) return 150;
    return Math.round(validPrices.reduce((a, b) => a + b, 0) / validPrices.length);
  }, [gyms]);

  // Helper to compute nearby 10 km average price for a specific gym
  const getGymNearbyAvgPrice = (gym: GymItem) => {
    const lat = gym.gpsLocation?.latitude;
    const lng = gym.gpsLocation?.longitude;
    const pool = platformGyms.length > 0 ? platformGyms : gyms;
    const stats = calculateNearbyAveragePrices(pool, lat, lng, 10);
    return stats ? stats.dayPass : (gym.dayPassPrice || avgMarketPrice);
  };

  // 2. This Month Total Leads (Cumulative across all gyms)
  const thisMonthLeads = useMemo(() => {
    return leads.filter((l) => isCreatedThisMonth(l.createdAt));
  }, [leads, currentMonth, currentYear]);

  const thisMonthTotalLeadsCount = thisMonthLeads.length;

  // 3. This Month Total Revenue (Cumulative from CLOSED / converted leads only)
  const thisMonthRevenue = useMemo(() => {
    const closedLeads = thisMonthLeads.filter(
      (l) => l.status === 'CLOSED'
    );

    return closedLeads.reduce((total, lead) => {
      const price = Number(lead.dayPassPrice) || 0;
      const passes = Number(lead.numberOfPasses) || 1;
      return total + price * passes;
    }, 0);
  }, [thisMonthLeads]);

  // 4. Latest Customer Leads (Sorted by latest first)
  const latestLeads = useMemo(() => {
    return [...leads]
      .sort((a, b) => {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return timeB - timeA;
      })
      .slice(0, 8); // Top 8 most recent leads
  }, [leads]);

  // 5. Handle Status Toggle on Lead Action Button
  const handleToggleLeadStatus = async (lead: CustomerLeadItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const leadId = lead.id || lead._id;
    if (!leadId) return;

    // Cycle status: NEW -> CONTACTED -> CLOSED -> NEW
    let nextStatus: LeadStatusType = 'CONTACTED';
    if (lead.status === 'NEW') nextStatus = 'CONTACTED';
    else if (lead.status === 'CONTACTED') nextStatus = 'CLOSED';
    else if (lead.status === 'CLOSED') nextStatus = 'NEW';

    try {
      setIsUpdatingStatus(leadId);
      const updated = await leadService.updateLeadStatus(leadId, nextStatus);

      // Optimistically update local leads list
      setLeads((prev) =>
        prev.map((item) => {
          const itemId = item.id || item._id;
          if (itemId === leadId) {
            return {
              ...item,
              status: updated.status,
            };
          }
          return item;
        })
      );
    } catch (err) {
      console.error('Failed to update lead status:', err);
    } finally {
      setIsUpdatingStatus(null);
    }
  };

  const handleNavigateTab = (tab: TabType, path: string) => {
    navigate(path);
    if (onNavigate) onNavigate(tab);
  };

  const primaryGym = gyms[0];
  const userName = user?.name ? user.name.split(' ')[0] : 'Provider';
  const isSubProvider = user?.role === 'sub_provider';
  const canCreateGym = !isSubProvider || user?.permissions?.canCreateGym !== false;

  const liveGymsCount = gyms.filter(
    (g) => g.status === 'Live' || g.status === 'APPROVED'
  ).length;
  const pendingGymsCount = gyms.filter(
    (g) => g.status === 'Pending' || g.status === 'PENDING_APPROVAL'
  ).length;

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="space-y-5 pb-8">
      {errorMessage && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={loadDashboardData}
            className="px-3 py-1.5 bg-white border border-rose-200 rounded-xl text-rose-700 hover:bg-rose-100/60 transition-colors font-bold text-xs"
          >
            Retry
          </button>
        </div>
      )}

      {/* ============================================================== */}
      {/* 1. HEADER BAR (Admin DashboardHeader Pattern)                  */}
      {/* ============================================================== */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight truncate">
              Welcome back, {userName}
            </h1>
            <span className="inline-flex items-center space-x-1.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200/80 shrink-0">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>{primaryGym ? `${primaryGym.gymName.split(' ')[0]} LIVE` : 'Platform LIVE'}</span>
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
            Monitor facility performance, monthly revenue, and incoming day pass inquiries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadDashboardData}
            className="px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer"
            title="Refresh dashboard metrics"
          >
            <RefreshCw className="h-3.5 w-3.5 text-slate-500" />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavigateTab('My Gyms', '/gyms')}
            className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors flex items-center space-x-1.5 cursor-pointer shadow-2xs"
          >
            <Building2 className="h-3.5 w-3.5 text-slate-500" />
            <span>My Gyms</span>
          </button>

          {canCreateGym && (
            <button
              type="button"
              onClick={() => handleNavigateTab('My Gyms', '/gyms/new')}
              className="inline-flex items-center space-x-1.5 px-4 py-2 bg-[#01E3E5] hover:bg-[#00C8CB] text-[#060E1E] text-xs font-bold rounded-xl transition-colors shadow-xs cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              <span>Add New Gym</span>
            </button>
          )}
        </div>
      </div>

      {/* ============================================================== */}
      {/* 2. KPI OVERVIEW SECTION (Admin KpiCard Pattern)                */}
      {/* ============================================================== */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: Monthly Revenue */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 sm:p-4 shadow-xs flex flex-col justify-between space-y-2.5 sm:space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider leading-tight">
                This Month Revenue
              </p>
              <div className="mt-1 sm:mt-1.5 text-xl sm:text-2xl font-black text-slate-900 tracking-tight truncate">
                ₹{thisMonthRevenue.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 text-[10px] sm:text-[11px] text-slate-500 font-medium leading-tight">
            From closed leads
          </div>
        </div>

        {/* Card 2: Monthly Leads */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 sm:p-4 shadow-xs flex flex-col justify-between space-y-2.5 sm:space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider leading-tight">
                This Month Leads
              </p>
              <div className="mt-1 sm:mt-1.5 text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                {thisMonthTotalLeadsCount}
              </div>
            </div>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#01E3E5]/12 border border-[#01E3E5]/30 text-[#008C8E] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 text-[10px] sm:text-[11px] text-slate-500 font-medium leading-tight">
            Across {gyms.length} {gyms.length === 1 ? 'facility' : 'facilities'}
          </div>
        </div>

        {/* Card 3: Active Gyms */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 sm:p-4 shadow-xs flex flex-col justify-between space-y-2.5 sm:space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider leading-tight">
                Active Gyms
              </p>
              <div className="mt-1 sm:mt-1.5 text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                {liveGymsCount}
                <span className="text-xs sm:text-sm font-bold text-slate-400 ml-1">/ {gyms.length}</span>
              </div>
            </div>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 text-[10px] sm:text-[11px] text-slate-500 font-medium leading-tight">
            {pendingGymsCount > 0 ? `${pendingGymsCount} pending review` : 'All listings live'}
          </div>
        </div>

        {/* Card 4: Avg Day Pass Price */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 sm:p-4 shadow-xs flex flex-col justify-between space-y-2.5 sm:space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider leading-tight">
                Avg Day Pass
              </p>
              <div className="mt-1 sm:mt-1.5 text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                ₹{avgMarketPrice}
              </div>
            </div>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center shrink-0">
              <IndianRupee className="w-4 h-4" />
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 text-[10px] sm:text-[11px] text-slate-500 font-medium leading-tight">
            Pricing benchmark
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 3. WORKSPACE GRID: LEADS (LEFT/FIRST) + GYMS TABLE (RIGHT)     */}
      {/* ============================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* FIRST / LEFT COLUMN: RECENT CUSTOMER LEADS (lg:col-span-5) */}
        <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                <Users className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900 tracking-tight">
                  Recent Customer Leads
                </h3>
                <p className="text-[11px] text-slate-400 font-medium">
                  Latest inquiries — click status badge to update
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleNavigateTab('Customer Leads', '/leads')}
              className="text-xs font-bold text-[#008C8E] hover:underline flex items-center space-x-1 cursor-pointer shrink-0"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {latestLeads.length > 0 ? (
            <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto pr-0.5">
              {latestLeads.map((lead) => {
                const leadId = lead.id || lead._id || '';
                const isClosed = lead.status === 'CLOSED';
                const isContacted = lead.status === 'CONTACTED';
                const isBusy = isUpdatingStatus === leadId;

                const formattedDate = lead.createdAt
                  ? new Date(lead.createdAt).toLocaleDateString('en-GB', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })
                  : lead.preferredDate || 'Recent';

                return (
                  <div
                    key={leadId}
                    onClick={() => handleNavigateTab('Customer Leads', `/leads/${leadId}`)}
                    className="py-3 px-2 hover:bg-slate-50/80 rounded-xl transition-colors cursor-pointer group flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <div className="h-8 w-8 rounded-full bg-slate-100 border border-slate-200/80 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0">
                        {lead.customerName ? lead.customerName[0]?.toUpperCase() : 'C'}
                      </div>

                      <div className="min-w-0">
                        <h4 className="text-xs font-bold text-slate-900 truncate group-hover:text-[#008C8E] transition-colors">
                          {lead.customerName}
                        </h4>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 mt-0.5">
                          <span className="truncate max-w-[120px] font-medium text-slate-600">
                            {lead.gymName || 'Gym Facility'}
                          </span>
                          <span className="text-slate-300">•</span>
                          <span className="inline-flex items-center space-x-1 text-slate-400">
                            <Calendar className="h-2.5 w-2.5" />
                            <span>{formattedDate}</span>
                          </span>
                        </div>
                        <div className="flex items-center space-x-2 text-[11px] text-slate-400 mt-0.5">
                          {lead.customerPhone && (
                            <a
                              href={`tel:${lead.customerPhone}`}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center space-x-1 text-slate-500 hover:text-[#008C8E]"
                            >
                              <Phone className="h-2.5 w-2.5" />
                              <span>{lead.customerPhone}</span>
                            </a>
                          )}
                          {lead.dayPassPrice ? (
                            <span className="font-semibold text-slate-600">
                              ₹{lead.dayPassPrice} pass
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => handleToggleLeadStatus(lead, e)}
                      disabled={isBusy}
                      className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors cursor-pointer flex items-center space-x-1 ${
                        isClosed
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                          : isContacted
                          ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                          : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                      }`}
                      title="Click to cycle status: New -> Contacted -> Closed"
                    >
                      {isBusy ? (
                        <RefreshCw className="h-2.5 w-2.5 animate-spin" />
                      ) : isClosed ? (
                        <Check className="h-2.5 w-2.5" />
                      ) : null}
                      <span className="uppercase">
                        {isClosed ? 'Closed' : isContacted ? 'Contacted' : 'New'}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-10 text-center text-slate-400 text-xs space-y-2">
              <Users className="h-8 w-8 mx-auto opacity-30 text-slate-400" />
              <p className="font-semibold text-slate-600">No leads received yet</p>
              <p className="text-[11px] text-slate-400">
                New customer inquiries and day pass requests will appear here automatically.
              </p>
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-400">
            <span>Real-time customer inflow</span>
            <button
              type="button"
              onClick={() => handleNavigateTab('Customer Leads', '/leads')}
              className="text-slate-600 hover:text-slate-900 font-bold flex items-center space-x-1 cursor-pointer"
            >
              <span>All customer leads</span>
              <ChevronRight className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* SECOND / RIGHT COLUMN: MY GYMS PERFORMANCE TABLE (lg:col-span-7) */}
        <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#01E3E5]/12 border border-[#01E3E5]/30 text-[#008C8E] flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900 tracking-tight">
                  Your Gym Facilities
                </h3>
                <p className="text-[11px] text-slate-400 font-medium">
                  Day pass pricing, local 10 km benchmark &amp; monthly lead inflow
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleNavigateTab('My Gyms', '/gyms')}
              className="text-xs font-bold text-[#008C8E] hover:underline flex items-center space-x-1 cursor-pointer shrink-0"
            >
              <span>Manage All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {gyms.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[520px]">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    <th className="py-2.5 px-3">Gym Facility</th>
                    <th className="py-2.5 px-3">Pass / 10km Avg</th>
                    <th className="py-2.5 px-3 text-center">Month Leads</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                    <th className="py-2.5 px-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {gyms.map((gym) => {
                    const gymSlug = gym.slug || gym.gymName.toLowerCase().replace(/\s+/g, '-');
                    const gymId = gym._id || gym.id;

                    const gymThisMonthLeadsCount = thisMonthLeads.filter((l) => {
                      const leadGymId = typeof l.gym === 'object' ? l.gym?._id || l.gym?.id : l.gym;
                      return (
                        leadGymId === gymId ||
                        l.gymSlug === gym.slug ||
                        (l.gymName && gym.gymName && l.gymName.toLowerCase() === gym.gymName.toLowerCase())
                      );
                    }).length;

                    const isLive = gym.status === 'Live' || gym.status === 'APPROVED';
                    const isPending = gym.status === 'Pending' || gym.status === 'PENDING_APPROVAL';

                    return (
                      <tr key={gymId || gymSlug} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-3">
                          <div
                            onClick={() => handleNavigateTab('My Gyms', `/gyms/${gymSlug}`)}
                            className="font-bold text-slate-900 hover:text-[#008C8E] cursor-pointer transition-colors truncate max-w-[180px]"
                            title={gym.gymName}
                          >
                            {gym.gymName}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 mt-0.5">
                            <span className="inline-flex items-center space-x-1 truncate max-w-[120px]">
                              <MapPin className="h-3 w-3 shrink-0" />
                              <span className="truncate">{gym.city || gym.address || 'Location'}</span>
                            </span>
                            {gym.gymId && (
                              <span className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                {gym.gymId}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="font-bold text-slate-900">₹{gym.dayPassPrice || 0}</span>
                          <span className="text-slate-400 mx-1">/</span>
                          <span
                            className="text-[11px] font-semibold text-[#008C8E]"
                            title="Average price of gyms within 10 km"
                          >
                            ₹{getGymNearbyAvgPrice(gym)} avg
                          </span>
                        </td>

                        <td className="py-3 px-3 text-center">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-[#01E3E5]/10 text-[#007678] font-bold text-[11px]">
                            {gymThisMonthLeadsCount}
                          </span>
                        </td>

                        <td className="py-3 px-3 text-center">
                          <span
                            className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              isLive
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : isPending
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isLive ? 'bg-emerald-500' : isPending ? 'bg-amber-500' : 'bg-slate-400'
                              }`}
                            />
                            <span>{isLive ? 'Live' : isPending ? 'Pending' : 'Draft'}</span>
                          </span>
                        </td>

                        <td className="py-3 px-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              handleNavigateTab(
                                'Customer Leads',
                                `/leads?gym=${encodeURIComponent(gym.slug || gym.gymName)}`
                              )
                            }
                            className="text-[#008C8E] hover:underline font-bold text-[11px] cursor-pointer whitespace-nowrap"
                          >
                            View Leads
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-10 text-center space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-800">No Gyms Registered Yet</h4>
                <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                  Add your gym facility to start getting discovered by customers and receiving pass bookings.
                </p>
              </div>
              {canCreateGym && (
                <button
                  type="button"
                  onClick={() => handleNavigateTab('My Gyms', '/gyms/new')}
                  className="px-4 py-2 bg-[#01E3E5] text-[#060E1E] text-xs font-bold rounded-xl shadow-xs hover:bg-[#00C8CB] transition-colors cursor-pointer"
                >
                  + Add First Gym
                </button>
              )}
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-400">
            <span>{gyms.length} total registered {gyms.length === 1 ? 'facility' : 'facilities'}</span>
            <button
              type="button"
              onClick={() => handleNavigateTab('My Gyms', '/gyms')}
              className="text-slate-600 hover:text-slate-900 font-bold flex items-center space-x-1 cursor-pointer"
            >
              <span>View full gym list</span>
              <ChevronRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
