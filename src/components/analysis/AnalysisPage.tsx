import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Building2,
  Calendar,
  CheckCircle2,
  IndianRupee,
  RefreshCw,
  Users,
  AlertCircle,
  Filter,
  TrendingUp,
} from 'lucide-react';
import type { GymItem, CustomerLeadItem } from '../../types';
import { gymService } from '../../api/gymService';
import { leadService } from '../../api/leadService';
import { useAuth } from '../../context/AuthContext';

type PeriodFilterMode = 'monthly' | 'yearly' | 'specific';
type ChartViewMode = 'timeline' | 'byGym';

interface SummaryMetrics {
  revenue: number;
  converted: number;
  totalLeads: number;
}

interface ChartBucket {
  label: string;
  total: number;
  contacted: number;
  converted: number;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function formatDateInput(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getLeadDate(lead: CustomerLeadItem): Date | null {
  const candidate = lead.createdAt || lead.preferredDate;
  if (!candidate) return null;
  const parsed = new Date(candidate);
  return isNaN(parsed.getTime()) ? null : parsed;
}

function leadMatchesGym(lead: CustomerLeadItem, gym: GymItem): boolean {
  const gymId = gym._id || gym.id;
  const leadGymId =
    typeof lead.gym === 'object' && lead.gym
      ? (lead.gym as any)._id || (lead.gym as any).id
      : lead.gym;

  return Boolean(
    (gymId && leadGymId && leadGymId === gymId) ||
      (gym.slug && lead.gymSlug && lead.gymSlug === gym.slug) ||
      (gym.gymName &&
        lead.gymName &&
        lead.gymName.toLowerCase() === gym.gymName.toLowerCase())
  );
}

function computeSummary(
  items: CustomerLeadItem[],
  gyms: GymItem[]
): SummaryMetrics {
  let revenue = 0;
  let converted = 0;

  items.forEach((lead) => {
    if (lead.status === 'CLOSED') {
      converted += 1;
      const matchedGym = gyms.find((g) => leadMatchesGym(lead, g));
      const price =
        Number(lead.dayPassPrice) || Number(matchedGym?.dayPassPrice) || 0;
      const passes = Number(lead.numberOfPasses) || 1;
      revenue += price * passes;
    }
  });

  return {
    revenue,
    converted,
    totalLeads: items.length,
  };
}

export function AnalysisPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const now = useMemo(() => new Date(), []);
  const [gyms, setGyms] = useState<GymItem[]>([]);
  const [leads, setLeads] = useState<CustomerLeadItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Filter state: Monthly, Yearly, Specific Period
  const [filterMode, setFilterMode] = useState<PeriodFilterMode>('monthly');
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth());
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [startDate, setStartDate] = useState<string>(() =>
    formatDateInput(new Date(now.getFullYear(), now.getMonth(), 1))
  );
  const [endDate, setEndDate] = useState<string>(() => formatDateInput(now));

  // Optional gym filter (clicking a GYM-N card toggles focus) & chart mode
  const [selectedGymKey, setSelectedGymKey] = useState<string | null>(null);
  const [chartViewMode, setChartViewMode] = useState<ChartViewMode>('timeline');
  const [hoveredBucketIdx, setHoveredBucketIdx] = useState<number | null>(null);

  const loadAnalysisData = async () => {
    try {
      setIsLoading(true);
      setErrorMessage(null);

      const [gymsData, firstLeadsPage] = await Promise.all([
        gymService.getProviderGyms(user?.id || user?._id),
        leadService.getLeads({ page: 1, limit: 100 }),
      ]);

      let allLeads: CustomerLeadItem[] = Array.isArray(firstLeadsPage.leads)
        ? [...firstLeadsPage.leads]
        : [];
      const totalPages = Math.min(firstLeadsPage.pagination?.totalPages || 1, 10);

      if (totalPages > 1) {
        const pagePromises = [];
        for (let pg = 2; pg <= totalPages; pg += 1) {
          pagePromises.push(leadService.getLeads({ page: pg, limit: 100 }));
        }
        const restPages = await Promise.all(pagePromises);
        restPages.forEach((res) => {
          if (Array.isArray(res.leads)) {
            allLeads = allLeads.concat(res.leads);
          }
        });
      }

      let resolvedGyms = Array.isArray(gymsData) ? gymsData : [];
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
        allLeads = allLeads.filter((lead) => {
          const leadGymId =
            typeof lead.gym === 'object' && lead.gym
              ? (lead.gym as any)._id || (lead.gym as any).id
              : lead.gym;
          return allowedIds.has(leadGymId);
        });
      }

      setGyms(resolvedGyms);
      setLeads(allLeads);
    } catch (err: any) {
      console.error('Failed to load analysis data:', err);
      setErrorMessage(err?.message || 'Unable to load analysis data from server.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAnalysisData();
  }, [user]);

  // Available years present in lead timestamps + current year
  const yearOptions = useMemo(() => {
    const years = new Set<number>([now.getFullYear(), now.getFullYear() - 1]);
    leads.forEach((lead) => {
      const d = getLeadDate(lead);
      if (d) years.add(d.getFullYear());
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [leads, now]);

  // Overall (all-time) summary across all gyms
  const overallSummary = useMemo(
    () => computeSummary(leads, gyms),
    [leads, gyms]
  );

  // Leads filtered strictly by Monthly / Yearly / Specific Period
  const periodFilteredLeads = useMemo(() => {
    return leads.filter((lead) => {
      const d = getLeadDate(lead);
      if (!d) return false;

      if (filterMode === 'monthly') {
        return (
          d.getMonth() === selectedMonth && d.getFullYear() === selectedYear
        );
      }

      if (filterMode === 'yearly') {
        return d.getFullYear() === selectedYear;
      }

      // Specific period (inclusive calendar date range)
      const leadTime = new Date(
        d.getFullYear(),
        d.getMonth(),
        d.getDate()
      ).getTime();

      if (startDate) {
        const s = new Date(`${startDate}T00:00:00`).getTime();
        if (!isNaN(s) && leadTime < s) return false;
      }
      if (endDate) {
        const e = new Date(`${endDate}T23:59:59`).getTime();
        if (!isNaN(e) && leadTime > e) return false;
      }
      return true;
    });
  }, [leads, filterMode, selectedMonth, selectedYear, startDate, endDate]);

  // Period summary (respects filter above)
  const periodSummary = useMemo(
    () => computeSummary(periodFilteredLeads, gyms),
    [periodFilteredLeads, gyms]
  );

  const periodLabel = useMemo(() => {
    if (filterMode === 'monthly') {
      return `${SHORT_MONTHS[selectedMonth]} ${selectedYear}`;
    }
    if (filterMode === 'yearly') {
      return `Year ${selectedYear}`;
    }
    if (startDate && endDate) {
      return `${startDate} to ${endDate}`;
    }
    return startDate || endDate || 'Custom Period';
  }, [filterMode, selectedMonth, selectedYear, startDate, endDate]);

  // Per-gym stats computed strictly from periodFilteredLeads
  const gymAnalyticsList = useMemo(() => {
    return gyms.map((gym, index) => {
      const key = gym._id || gym.id || gym.slug || `gym-${index}`;
      const gymLeads = periodFilteredLeads.filter((l) =>
        leadMatchesGym(l, gym)
      );
      const metrics = computeSummary(gymLeads, [gym]);
      return {
        key,
        gym,
        code: `GYM-${index + 1}`,
        leads: gymLeads,
        ...metrics,
      };
    });
  }, [gyms, periodFilteredLeads]);

  const activeGymObj = useMemo(() => {
    if (!selectedGymKey) return null;
    return (
      gymAnalyticsList.find((g) => g.key === selectedGymKey)?.gym || null
    );
  }, [selectedGymKey, gymAnalyticsList]);

  // Chart data source: filtered by period + optional focused gym
  const chartSourceLeads = useMemo(() => {
    if (!activeGymObj) return periodFilteredLeads;
    return periodFilteredLeads.filter((l) => leadMatchesGym(l, activeGymObj));
  }, [periodFilteredLeads, activeGymObj]);

  const chartBuckets = useMemo<ChartBucket[]>(() => {
    if (chartViewMode === 'byGym') {
      if (gymAnalyticsList.length === 0) return [];
      return gymAnalyticsList.map((entry) => ({
        label:
          entry.gym.gymName.length > 14
            ? `${entry.gym.gymName.slice(0, 13)}…`
            : entry.gym.gymName,
        total: entry.totalLeads,
        contacted: entry.leads.filter((l) => l.status === 'CONTACTED').length,
        converted: entry.converted,
      }));
    }

    if (filterMode === 'monthly') {
      const buckets: ChartBucket[] = [
        { label: 'Week 1', total: 0, contacted: 0, converted: 0 },
        { label: 'Week 2', total: 0, contacted: 0, converted: 0 },
        { label: 'Week 3', total: 0, contacted: 0, converted: 0 },
        { label: 'Week 4', total: 0, contacted: 0, converted: 0 },
      ];
      chartSourceLeads.forEach((lead) => {
        const d = getLeadDate(lead);
        if (!d) return;
        const dayOfMonth = d.getDate();
        const idx = dayOfMonth <= 7 ? 0 : dayOfMonth <= 14 ? 1 : dayOfMonth <= 21 ? 2 : 3;
        buckets[idx].total += 1;
        if (lead.status === 'CONTACTED') buckets[idx].contacted += 1;
        if (lead.status === 'CLOSED') buckets[idx].converted += 1;
      });
      return buckets;
    }

    if (filterMode === 'yearly') {
      const buckets: ChartBucket[] = SHORT_MONTHS.map((m) => ({
        label: m,
        total: 0,
        contacted: 0,
        converted: 0,
      }));
      chartSourceLeads.forEach((lead) => {
        const d = getLeadDate(lead);
        if (!d) return;
        const mIdx = d.getMonth();
        buckets[mIdx].total += 1;
        if (lead.status === 'CONTACTED') buckets[mIdx].contacted += 1;
        if (lead.status === 'CLOSED') buckets[mIdx].converted += 1;
      });
      return buckets;
    }

    // Specific Period: split selected range into 4 balanced buckets
    const startMs = startDate
      ? new Date(`${startDate}T00:00:00`).getTime()
      : now.getTime() - 29 * 86400000;
    const endMs = endDate
      ? new Date(`${endDate}T23:59:59`).getTime()
      : now.getTime();
    const safeStart = isNaN(startMs) ? now.getTime() - 29 * 86400000 : startMs;
    const safeEnd =
      isNaN(endMs) || endMs < safeStart ? safeStart + 86400000 : endMs;
    const step = (safeEnd - safeStart) / 4;

    const buckets: ChartBucket[] = Array.from({ length: 4 }, (_, idx) => {
      const bStart = new Date(safeStart + idx * step);
      const bEnd = new Date(safeStart + (idx + 1) * step);
      const sLbl = bStart.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
      });
      const eLbl = bEnd.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
      });
      return {
        label: sLbl === eLbl ? sLbl : `${sLbl}–${eLbl}`,
        total: 0,
        contacted: 0,
        converted: 0,
      };
    });

    chartSourceLeads.forEach((lead) => {
      const d = getLeadDate(lead);
      if (!d) return;
      const t = d.getTime();
      const ratio = step > 0 ? (t - safeStart) / step : 0;
      const idx = Math.max(0, Math.min(3, Math.floor(ratio)));
      buckets[idx].total += 1;
      if (lead.status === 'CONTACTED') buckets[idx].contacted += 1;
      if (lead.status === 'CLOSED') buckets[idx].converted += 1;
    });

    return buckets;
  }, [
    chartViewMode,
    gymAnalyticsList,
    filterMode,
    chartSourceLeads,
    startDate,
    endDate,
    now,
  ]);

  // SVG Chart Metrics
  const maxBarValue = useMemo(() => {
    const rawMax = Math.max(
      ...chartBuckets.flatMap((b) => [b.total, b.contacted, b.converted]),
      0
    );
    if (rawMax === 0) return 5;
    if (rawMax <= 5) return Math.ceil(rawMax * 1.2);
    return Math.ceil((rawMax * 1.2) / 5) * 5;
  }, [chartBuckets]);

  const yTicks = useMemo(() => {
    const steps = 5;
    return Array.from({ length: steps + 1 }, (_, i) =>
      Math.round((maxBarValue / steps) * (steps - i))
    );
  }, [maxBarValue]);

  const svgWidth = 680;
  const svgHeight = 290;
  const padLeft = 40;
  const padRight = 18;
  const padTop = 26;
  const padBottom = 42;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  return (
    <div className="space-y-5 pb-10">
      {/* 1. PAGE HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Analysis
          </h1>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Track overall &amp; period-wise revenue, converted leads, and gym lead performance.
          </p>
        </div>

        <button
          type="button"
          onClick={loadAnalysisData}
          className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 shadow-2xs flex items-center space-x-1.5 cursor-pointer transition-colors self-start sm:self-auto"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 text-slate-500 ${isLoading ? 'animate-spin' : ''}`}
          />
          <span>Refresh</span>
        </button>
      </div>

      {errorMessage && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={loadAnalysisData}
            className="px-3 py-1 bg-white border border-rose-200 rounded-lg font-bold text-rose-700 hover:bg-rose-100/60"
          >
            Retry
          </button>
        </div>
      )}

      {/* ============================================================== */}
      {/* 2. TOP OVERVIEW + PERIOD SUMMARY + FILTER BANNER               */}
      {/* ============================================================== */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-xs grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Summary Box 1: Overall (All Time) */}
        <div className="lg:col-span-4 rounded-xl bg-slate-50/90 border border-slate-200/80 p-4 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Overall Summary (All Time)
            </span>
            <TrendingUp className="h-4 w-4 text-slate-400" />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600">Total Revenue</span>
              <span className="text-base font-black text-slate-900">
                {isLoading ? '—' : `₹${overallSummary.revenue.toLocaleString('en-IN')}`}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600">
                Total Converted Leads
              </span>
              <span className="text-sm font-bold text-emerald-700">
                {isLoading ? '—' : overallSummary.converted}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600">Total Leads</span>
              <span className="text-sm font-bold text-slate-900">
                {isLoading ? '—' : overallSummary.totalLeads}
              </span>
            </div>
          </div>
        </div>

        {/* Summary Box 2: Filtered Period Totals */}
        <div className="lg:col-span-4 rounded-xl bg-[#01E3E5]/10 border border-[#01E3E5]/30 p-4 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#007678] uppercase tracking-wider truncate">
              Filtered Period
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-[#008C8E] border border-[#01E3E5]/40 shrink-0">
              {periodLabel}
            </span>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700">Total Revenue</span>
              <span className="text-base font-black text-slate-900">
                {isLoading ? '—' : `₹${periodSummary.revenue.toLocaleString('en-IN')}`}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700">
                Total Converted Leads
              </span>
              <span className="text-sm font-bold text-emerald-700">
                {isLoading ? '—' : periodSummary.converted}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700">Total Leads</span>
              <span className="text-sm font-bold text-[#007678]">
                {isLoading ? '—' : periodSummary.totalLeads}
              </span>
            </div>
          </div>
        </div>

        {/* Box 3: Filter Controls (Monthly, Yearly, Specific Period) */}
        <div className="lg:col-span-4 rounded-xl bg-white border border-slate-200 p-4 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center space-x-1.5">
              <Filter className="h-3.5 w-3.5 text-[#008C8E]" />
              <span>Filter Period</span>
            </span>
            <Calendar className="h-4 w-4 text-slate-400" />
          </div>

          {/* Filter Mode Pills */}
          <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
            {(
              [
                { id: 'monthly', label: 'Monthly' },
                { id: 'yearly', label: 'Yearly' },
                { id: 'specific', label: 'Specific' },
              ] as const
            ).map((mode) => {
              const active = filterMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setFilterMode(mode.id)}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#01E3E5] text-[#060E1E] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>

          {/* Mode-Specific Inputs */}
          {filterMode === 'monthly' && (
            <div className="grid grid-cols-2 gap-2">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                aria-label="Select month"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#01E3E5] cursor-pointer"
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx}>
                    {name}
                  </option>
                ))}
              </select>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                aria-label="Select year"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#01E3E5] cursor-pointer"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          )}

          {filterMode === 'yearly' && (
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              aria-label="Select year"
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#01E3E5] cursor-pointer"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  Full Year {y}
                </option>
              ))}
            </select>
          )}

          {filterMode === 'specific' && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                  From
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#01E3E5]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                  To
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#01E3E5]"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ============================================================== */}
      {/* 3. BOTTOM WORKSPACE: GYM CARDS (LEFT) + LEAD CHART (RIGHT)     */}
      {/* ============================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: GYM-1, GYM-2, ... CARDS (Filtered by Period) */}
        <div className="lg:col-span-5 space-y-3.5">
          <div className="flex items-center justify-between px-0.5">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Gym Breakdown ({periodLabel})
              </h2>
              <p className="text-[11px] text-slate-500">
                Click a gym card to filter the chart, or click again for all gyms
              </p>
            </div>
            {selectedGymKey && (
              <button
                type="button"
                onClick={() => setSelectedGymKey(null)}
                className="text-[11px] font-bold text-[#008C8E] hover:underline cursor-pointer shrink-0"
              >
                Show All Gyms
              </button>
            )}
          </div>

          {isLoading ? (
            <div className="space-y-3 animate-pulse">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-3"
                >
                  <div className="h-5 w-40 bg-slate-200 rounded" />
                  <div className="grid grid-cols-3 gap-2">
                    <div className="h-14 bg-slate-100 rounded-xl" />
                    <div className="h-14 bg-slate-100 rounded-xl" />
                    <div className="h-14 bg-slate-100 rounded-xl" />
                  </div>
                </div>
              ))}
            </div>
          ) : gymAnalyticsList.length === 0 ? (
            <div className="bg-white border border-slate-200/80 rounded-2xl p-8 text-center space-y-3 shadow-xs">
              <Building2 className="h-8 w-8 text-slate-300 mx-auto" />
              <p className="text-xs font-bold text-slate-700">No gyms registered yet</p>
              <button
                type="button"
                onClick={() => navigate('/gyms/new')}
                className="px-4 py-2 bg-[#01E3E5] text-[#060E1E] text-xs font-bold rounded-xl cursor-pointer hover:bg-[#00C8CB]"
              >
                Add First Gym
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {gymAnalyticsList.map((entry) => {
                const isSelected = selectedGymKey === entry.key;
                return (
                  <div
                    key={entry.key}
                    onClick={() =>
                      setSelectedGymKey((prev) =>
                        prev === entry.key ? null : entry.key
                      )
                    }
                    className={`bg-white rounded-2xl p-4 sm:p-5 border shadow-xs cursor-pointer transition-all space-y-3.5 ${
                      isSelected
                        ? 'border-[#008C8E] ring-2 ring-[#01E3E5]/30'
                        : 'border-slate-200/90 hover:border-slate-300'
                    }`}
                  >
                    {/* Card Header: GYM-N badge + Name */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center space-x-2.5 min-w-0">
                        <span className="px-2 py-0.5 rounded-lg bg-[#060E1E] text-[#01E3E5] text-[10px] font-black tracking-wide shrink-0">
                          {entry.code}
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 truncate">
                            {entry.gym.gymName}
                          </h3>
                          <p className="text-[11px] text-slate-400 truncate">
                            {entry.gym.city || entry.gym.address || 'Location'}
                          </p>
                        </div>
                      </div>

                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                        {periodLabel}
                      </span>
                    </div>

                    {/* 3 Metrics Row: Total Revenue, Total Converted Leads, Total Leads */}
                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-slate-400 uppercase">
                            Revenue
                          </span>
                          <IndianRupee className="h-3 w-3 text-emerald-600" />
                        </div>
                        <div className="text-sm sm:text-base font-black text-slate-900 mt-1 truncate">
                          ₹{entry.revenue.toLocaleString('en-IN')}
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-200/70">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-emerald-700 uppercase">
                            Converted
                          </span>
                          <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                        </div>
                        <div className="text-sm sm:text-base font-black text-emerald-800 mt-1">
                          {entry.converted}
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-[#01E3E5]/10 border border-[#01E3E5]/30">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-[#007678] uppercase">
                            Total Leads
                          </span>
                          <Users className="h-3 w-3 text-[#008C8E]" />
                        </div>
                        <div className="text-sm sm:text-base font-black text-slate-900 mt-1">
                          {entry.totalLeads}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: LEAD BASED CHART (Grouped Multi-Series Bar Chart) */}
        <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-4">
          {/* Chart Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#01E3E5]/15 border border-[#01E3E5]/30 text-[#008C8E] flex items-center justify-center shrink-0">
                <BarChart3 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900 tracking-tight">
                  Lead Based Chart
                </h3>
                <p className="text-[11px] text-slate-400 font-medium">
                  {activeGymObj
                    ? `Filtered for ${activeGymObj.gymName} • ${periodLabel}`
                    : `All facilities • ${periodLabel}`}
                </p>
              </div>
            </div>

            {/* View Toggle: Timeline vs By Gym */}
            <div className="flex items-center bg-slate-100 p-1 rounded-xl self-start sm:self-auto shrink-0">
              <button
                type="button"
                onClick={() => setChartViewMode('timeline')}
                className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  chartViewMode === 'timeline'
                    ? 'bg-[#060E1E] text-[#01E3E5] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Timeline
              </button>
              <button
                type="button"
                onClick={() => setChartViewMode('byGym')}
                className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  chartViewMode === 'byGym'
                    ? 'bg-[#060E1E] text-[#01E3E5] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                By Gym
              </button>
            </div>
          </div>

          {/* Grouped Bar Chart SVG */}
          <div className="w-full overflow-x-auto">
            {chartBuckets.length === 0 ? (
              <div className="py-16 text-center text-xs text-slate-400">
                No chart data available for the selected filter.
              </div>
            ) : (
              <svg
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="w-full min-w-[460px] h-auto select-none"
                role="img"
                aria-label="Lead based grouped bar chart"
              >
                {/* Horizontal Grid Lines & Y-Axis Ticks */}
                {yTicks.map((tick, idx) => {
                  const y = padTop + (idx / (yTicks.length - 1)) * plotH;
                  return (
                    <g key={`y-${idx}`}>
                      <line
                        x1={padLeft}
                        y1={y}
                        x2={svgWidth - padRight}
                        y2={y}
                        stroke="#E2E8F0"
                        strokeWidth={1}
                        strokeDasharray={idx === yTicks.length - 1 ? undefined : '3 3'}
                      />
                      <text
                        x={padLeft - 8}
                        y={y + 4}
                        textAnchor="end"
                        fontSize="10"
                        fontWeight="600"
                        fill="#94A3B8"
                      >
                        {tick}
                      </text>
                    </g>
                  );
                })}

                {/* Category Columns (3 Grouped Bars per Category) */}
                {chartBuckets.map((bucket, idx) => {
                  const groupW = plotW / chartBuckets.length;
                  const groupCenterX = padLeft + idx * groupW + groupW / 2;
                  const barW = Math.min(20, Math.max(8, (groupW * 0.68) / 3));
                  const barGap = Math.max(2, barW * 0.2);
                  const totalGroupBarsW = barW * 3 + barGap * 2;
                  const startX = groupCenterX - totalGroupBarsW / 2;

                  const series = [
                    { key: 'total', value: bucket.total, fill: '#060E1E', label: 'Total Leads' },
                    { key: 'contacted', value: bucket.contacted, fill: '#F59E0B', label: 'Contacted' },
                    { key: 'converted', value: bucket.converted, fill: '#01B8BA', label: 'Converted' },
                  ];

                  const isHovered = hoveredBucketIdx === idx;

                  return (
                    <g
                      key={bucket.label}
                      onMouseEnter={() => setHoveredBucketIdx(idx)}
                      onMouseLeave={() => setHoveredBucketIdx(null)}
                      className="cursor-pointer"
                    >
                      {/* Subtle hover column highlight */}
                      {isHovered && (
                        <rect
                          x={padLeft + idx * groupW + 4}
                          y={padTop - 6}
                          width={groupW - 8}
                          height={plotH + 10}
                          rx={8}
                          fill="#F1F5F9"
                        />
                      )}

                      {series.map((s, sIdx) => {
                        const barH = Math.max(
                          s.value > 0 ? 4 : 0,
                          (s.value / maxBarValue) * plotH
                        );
                        const bx = startX + sIdx * (barW + barGap);
                        const by = padTop + plotH - barH;

                        return (
                          <g key={s.key}>
                            <rect
                              x={bx}
                              y={by}
                              width={barW}
                              height={barH}
                              rx={Math.min(4, barW / 3)}
                              fill={s.fill}
                            />
                            {/* Value label right above each bar */}
                            <text
                              x={bx + barW / 2}
                              y={by - 5}
                              textAnchor="middle"
                              fontSize="9.5"
                              fontWeight="700"
                              fill="#334155"
                            >
                              {s.value}
                            </text>
                          </g>
                        );
                      })}

                      {/* Category X-axis Label */}
                      <text
                        x={groupCenterX}
                        y={padTop + plotH + 20}
                        textAnchor="middle"
                        fontSize={chartBuckets.length > 8 ? '9' : '10.5'}
                        fontWeight="700"
                        fill={isHovered ? '#0F172A' : '#64748B'}
                      >
                        {bucket.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}
          </div>

          {/* Series Legend */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-center gap-5 text-xs font-semibold text-slate-600">
            <div className="flex items-center space-x-2">
              <span className="w-3 h-3 rounded-sm bg-[#060E1E] inline-block" />
              <span>Total Leads</span>
            </div>
            <div className="flex items-center space-x-2">
              <span className="w-3 h-3 rounded-sm bg-[#F59E0B] inline-block" />
              <span>Contacted</span>
            </div>
            <div className="flex items-center space-x-2">
              <span className="w-3 h-3 rounded-sm bg-[#01B8BA] inline-block" />
              <span>Converted (Closed)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
