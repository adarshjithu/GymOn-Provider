import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  MapPin,
  Phone,
  Clock,
  Sparkles,
  ExternalLink,
  Pencil,
  CheckCircle2,
  Calendar,
  Layers,
  Compass,
  AlertCircle,
  Dumbbell,
  History,
} from 'lucide-react';
import type { GymItem } from '../../types';
import { gymService } from '../../api/gymService';
import { useAuth } from '../../context/AuthContext';
import { GymDetailsSkeleton } from '../skeletons';
import { parseGymRules } from '../../utils/gymRules';

interface GymDetailsPageProps {
  slug?: string;
  onBack?: () => void;
  onEdit?: (gym: GymItem) => void;
  onViewLeads?: (gymSlug: string) => void;
}

export function GymDetailsPage({ slug, onBack, onEdit, onViewLeads }: GymDetailsPageProps) {
  const { user } = useAuth();
  const { slug: urlSlug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const currentSlug = slug || urlSlug || '';

  const [gym, setGym] = useState<GymItem | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [copiedLink, setCopiedLink] = useState(false);

  const handleBack = () => {
    if (onBack) onBack();
    else navigate('/gyms');
  };

  const handleViewLeads = (targetSlug: string) => {
    if (onViewLeads) onViewLeads(targetSlug);
    else navigate(`/leads?gym=${encodeURIComponent(targetSlug)}`);
  };

  const handleCopyPublicLink = () => {
    const publicUrl = `${window.location.origin}/gyms/${gym?.slug || currentSlug}`;
    navigator.clipboard.writeText(publicUrl).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 3000);
    });
  };

  useEffect(() => {
    let isMounted = true;
    const loadGym = async () => {
      if (!currentSlug) return;
      try {
        setIsLoading(true);
        setError(null);
        const data = await gymService.getGymBySlug(currentSlug);
        if (isMounted) {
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
            if (!allowedIds.has(data._id || data.id)) {
              setError('Access Denied: You do not have permission to view this gym.');
              return;
            }
          }
          setGym(data);
        }
      } catch (err: any) {
        if (isMounted) {
          setError(err?.message || 'Could not load gym details.');
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    loadGym();
    return () => {
      isMounted = false;
    };
  }, [currentSlug, user]);

  if (isLoading) {
    return <GymDetailsSkeleton />;
  }

  if (error || !gym) {
    return (
      <div className="bg-white border border-slate-200/80 rounded-2xl p-12 text-center space-y-4 shadow-xs">
        <AlertCircle className="h-12 w-12 text-rose-500 mx-auto" />
        <h3 className="text-base font-bold text-slate-900">Gym Not Found</h3>
        <p className="text-xs text-slate-500 max-w-sm mx-auto">{error || 'No gym details available for this slug.'}</p>
        <button
          onClick={handleBack}
          className="px-4 py-2 rounded-xl bg-[#01E3E5] text-[#060E1E] text-xs font-bold hover:bg-[#00C8CB] transition-colors"
        >
          Return to My Gyms
        </button>
      </div>
    );
  }

  const isLive = gym.status === 'Live' || gym.status === 'APPROVED';
  const photos = gym.photos && gym.photos.length > 0 ? gym.photos : [
    'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1200&q=80',
  ];

  return (
    <div className="space-y-6">
      {/* 1. TOP NAVIGATION & HEADER ACTION BAR */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <button
          onClick={handleBack}
          className="inline-flex items-center space-x-2 text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer group self-start"
        >
          <div className="p-1.5 rounded-lg bg-white border border-slate-200 group-hover:bg-slate-100 transition-colors">
            <ArrowLeft className="h-4 w-4" />
          </div>
          <span>Back to My Gyms</span>
        </button>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto">
          <button
            onClick={() => handleViewLeads(gym.slug)}
            className="flex-1 sm:flex-initial px-3.5 sm:px-4 py-2 bg-[#01E3E5]/10 border border-[#01E3E5]/35 hover:bg-[#01E3E5]/20 text-[#008C8E] text-xs font-bold rounded-xl transition-all shadow-xs flex items-center justify-center space-x-1.5 cursor-pointer"
          >
            <span>View Customer Leads</span>
          </button>

          <button
            onClick={() => {
              if (onEdit) onEdit(gym);
              else navigate(`/gyms/${gym.slug}/edit`);
            }}
            className="flex-1 sm:flex-initial px-3.5 sm:px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl transition-all shadow-xs flex items-center justify-center space-x-1.5 cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5 text-slate-500" />
            <span>Edit Gym</span>
          </button>

          <button
            onClick={handleCopyPublicLink}
            className="w-full sm:w-auto px-4 py-2 bg-[#01E3E5] hover:bg-[#00C8CB] text-[#060E1E] text-xs font-bold rounded-xl transition-all shadow-xs flex items-center justify-center space-x-1.5 cursor-pointer"
            title="Copy Public Listing Link"
          >
            <span>{copiedLink ? 'Link Copied!' : 'Copy Public Link'}</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 2. GYM MAIN INFO HERO BANNER */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4 sm:gap-6">
        <div className="flex items-center space-x-3.5 sm:space-x-4 min-w-0">
          <div className="h-14 w-14 sm:h-16 sm:w-16 rounded-2xl bg-[#060E1E] border border-slate-800 text-[#01E3E5] flex items-center justify-center font-black text-xl shadow-md shrink-0">
            <Dumbbell className="h-7 w-7 sm:h-8 sm:w-8 text-[#01E3E5]" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center space-x-2.5 sm:space-x-3">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight truncate">
                {gym.gymName}
              </h1>
              <span
                className={`px-2.5 sm:px-3 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold shrink-0 ${isLive
                    ? 'bg-[#01E3E5]/15 text-[#008C8E] border border-[#01E3E5]/30'
                    : 'bg-[#FEF6E7] text-[#D97706] border border-amber-300'
                  }`}
              >
                {isLive ? 'Live' : 'Draft'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs text-slate-500 font-medium mt-1">
              <span className="flex items-center truncate">
                <MapPin className="h-3.5 w-3.5 text-slate-400 mr-1 shrink-0" />
                <span className="truncate">{gym.city || gym.address}</span>
              </span>
              {gym.gymId && (
                <>
                  <span>&bull;</span>
                  <span className="font-mono font-bold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded text-[10px] sm:text-[11px] truncate">
                    ID: {gym.gymId}
                  </span>
                </>
              )}
              <span>&bull;</span>
              <span className="font-mono text-slate-400 bg-slate-100 px-2 py-0.5 rounded text-[10px] sm:text-[11px] truncate">
                slug: {gym.slug}
              </span>
            </div>
          </div>
        </div>

        {/* Pricing Quick Display */}
        <div className="flex flex-wrap items-center gap-4 sm:gap-6 border-t md:border-t-0 md:border-l border-slate-200/80 pt-3.5 sm:pt-4 md:pt-0 md:pl-6 w-full md:w-auto justify-between md:justify-end">
          <div>
            <p className="text-[10px] sm:text-[11px] font-semibold text-slate-400 uppercase">Day Pass</p>
            <p className="text-lg sm:text-xl font-black text-slate-900">
              {gym.dayPassPrice > 0 ? `₹${gym.dayPassPrice}` : 'Unpriced'}
            </p>
          </div>
          {gym.monthlyMembershipPrice ? (
            <div>
              <p className="text-[10px] sm:text-[11px] font-semibold text-slate-400 uppercase">Monthly</p>
              <p className="text-lg sm:text-xl font-black text-slate-900">₹{gym.monthlyMembershipPrice}</p>
            </div>
          ) : null}
          {gym.threeMonthMembershipPrice ? (
            <div>
              <p className="text-[10px] sm:text-[11px] font-semibold text-slate-400 uppercase">3 Months</p>
              <p className="text-lg sm:text-xl font-black text-[#008C8E]">₹{gym.threeMonthMembershipPrice}</p>
            </div>
          ) : null}
        </div>
      </div>

      {/* 3. PHOTO GALLERY */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-xs space-y-4">
        <div className="h-56 sm:h-80 md:h-96 w-full rounded-xl overflow-hidden bg-slate-900 relative">
          <img
            src={photos[activePhotoIndex]}
            alt={gym.gymName}
            className="w-full h-full object-cover transition-all duration-300"
          />
          <div className="absolute bottom-4 left-4 bg-black/60 backdrop-blur-xs text-white text-xs px-3 py-1.5 rounded-lg font-medium">
            Photo {activePhotoIndex + 1} of {photos.length}
          </div>
        </div>

        {photos.length > 1 && (
          <div className="flex items-center space-x-3 overflow-x-auto pb-2">
            {photos.map((url, idx) => (
              <button
                key={idx}
                onClick={() => setActivePhotoIndex(idx)}
                className={`h-16 w-24 rounded-lg overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${activePhotoIndex === idx
                    ? 'border-[#01E3E5] scale-105 shadow-md'
                    : 'border-transparent opacity-60 hover:opacity-100'
                  }`}
              >
                <img src={url} alt={`Thumbnail ${idx + 1}`} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 4. DETAILS GRID (DESCRIPTION, FACILITIES, HOURS & LOCATION) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        {/* Left Column (2 Cols wide): About & Facilities */}
        <div className="lg:col-span-2 space-y-4 sm:space-y-6">
          {/* About Section */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
              <Sparkles className="h-4 w-4 text-[#008C8E]" />
              <span>About the Gym</span>
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {gym.description ||
                'This gym is officially registered on GYMON. It features top-grade equipment, qualified trainers, and offers day passes as well as long-term memberships for fitness enthusiasts.'}
            </p>
          </div>

          {/* Gym Rules Section */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
              <AlertCircle className="h-4 w-4 text-[#008C8E]" />
              <span>Gym Rules</span>
            </h3>
            {gym.gymRules && parseGymRules(gym.gymRules).length > 0 ? (
              <div className="flex flex-wrap gap-2 sm:gap-2.5">
                {parseGymRules(gym.gymRules).map((rule, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center space-x-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs font-semibold text-slate-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#008C8E]" />
                    <span>{rule}</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">No gym rules listed yet.</p>
            )}
          </div>

          {/* Facilities & Amenities */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
              <Layers className="h-4 w-4 text-[#008C8E]" />
              <span>Facilities & Amenities</span>
            </h3>

            {gym.facilities && gym.facilities.length > 0 ? (
              <div className="flex flex-wrap gap-2 sm:gap-2.5">
                {gym.facilities.map((fac, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center space-x-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs font-semibold text-slate-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#008C8E]" />
                    <span>{fac}</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">No facilities listed yet.</p>
            )}
          </div>

          {/* Operating Hours */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
              <Clock className="h-4 w-4 text-[#008C8E]" />
              <span>Operating Hours</span>
            </h3>

            {gym.openingHours && gym.openingHours.length > 0 ? (
              <div className="divide-y divide-slate-100 text-xs">
                {gym.openingHours.map((slot, idx) => (
                  <div key={idx} className="py-2.5 flex items-center justify-between">
                    <span className="font-semibold text-slate-800">{slot.day}</span>
                    <span className="text-slate-600">
                      {slot.isClosed ? (
                        <span className="text-rose-500 font-semibold">Closed</span>
                      ) : (
                        `${slot.open} – ${slot.close}`
                      )}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">Hours not configured.</p>
            )}
          </div>

          {/* Tariff & Price History Section */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
                <History className="h-4 w-4 text-[#008C8E]" />
                <span>Pricing Plans & History</span>
              </h3>
              <span className="text-[11px] font-semibold text-slate-400">
                Date-tracked tariffs
              </span>
            </div>

            {/* Current Rates Summary Grid */}
            <div className="grid grid-cols-3 gap-3 p-3.5 bg-slate-50/80 border border-slate-200/70 rounded-xl">
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Day Pass</p>
                <p className="text-base font-black text-slate-900 mt-0.5">₹{gym.dayPassPrice}</p>
                <p className="text-[10px] text-emerald-600 font-semibold mt-0.5">Active</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Monthly</p>
                <p className="text-base font-black text-slate-900 mt-0.5">₹{gym.monthlyMembershipPrice || '—'}</p>
                <p className="text-[10px] text-emerald-600 font-semibold mt-0.5">Active</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">3 Months</p>
                <p className="text-base font-black text-[#008C8E] mt-0.5">₹{gym.threeMonthMembershipPrice || '—'}</p>
                <p className="text-[10px] text-emerald-600 font-semibold mt-0.5">Active</p>
              </div>
            </div>

            {/* Historical Price Revisions Timeline */}
            <div className="space-y-2 pt-1">
              <h4 className="text-xs font-bold text-slate-700">Archived Price Revisions</h4>
              {gym.priceHistory && gym.priceHistory.length > 0 ? (
                <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden">
                  {gym.priceHistory.map((rec, idx) => {
                    const fromDate = rec.effectiveFrom ? new Date(rec.effectiveFrom).toLocaleDateString() : 'Baseline';
                    const toDate = rec.effectiveTo ? new Date(rec.effectiveTo).toLocaleDateString() : 'Present (Active)';
                    const isCurrent = !rec.effectiveTo;
                    const planLabel = rec.planType === 'DAY_PASS' ? 'Day Pass' : rec.planType === 'MONTHLY_1' ? '1 Month' : rec.planType === 'MONTHLY_3' ? '3 Months' : rec.planType;
                    return (
                      <div key={idx} className="p-3 flex items-center justify-between text-xs hover:bg-slate-50/50 transition-colors">
                        <div>
                          <div className="flex items-center space-x-2">
                            <span className="font-bold text-slate-800">{planLabel}</span>
                            <span className="font-black text-slate-900">₹{rec.price}</span>
                            {isCurrent && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Current
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Period: <span className="font-medium text-slate-700">{fromDate}</span> → <span className="font-medium text-slate-700">{toDate}</span>
                          </p>
                          {rec.changeReason && (
                            <p className="text-[10px] text-slate-400 italic mt-0.5">Note: {rec.changeReason}</p>
                          )}
                        </div>
                        <span className="text-[10px] font-bold text-slate-400 uppercase">
                          {rec.changedByRole || 'SYSTEM'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic py-2">
                  No historical rate revisions recorded yet. Current rates have been active since listing inception.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Contact, Location & System Info */}
        <div className="space-y-4 sm:space-y-6">
          {/* Location & Contact Card */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
              <Compass className="h-4 w-4 text-[#008C8E]" />
              <span>Location & Contact</span>
            </h3>

            <div className="space-y-3 text-xs">
              <div className="flex items-start space-x-3">
                <MapPin className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-slate-800">{gym.address}</p>
                  <p className="text-slate-500 mt-0.5">{gym.city}</p>
                </div>
              </div>

              {gym.phoneNumber && (
                <div className="flex items-center space-x-3 pt-2 border-t border-slate-100">
                  <Phone className="h-4 w-4 text-slate-400 shrink-0" />
                  <a
                    href={`tel:${gym.phoneNumber}`}
                    className="font-semibold text-[#008C8E] hover:underline"
                  >
                    {gym.phoneNumber}
                  </a>
                </div>
              )}

              {gym.gpsLocation && (
                <div className="pt-2 border-t border-slate-100">
                  <p className="text-[11px] font-semibold text-slate-400 uppercase">GPS Coordinates</p>
                  <p className="font-mono text-slate-600 mt-0.5">
                    {gym.gpsLocation.latitude.toFixed(4)}, {gym.gpsLocation.longitude.toFixed(4)}
                  </p>
                  <a
                    href={`https://maps.google.com/?q=${gym.gpsLocation.latitude},${gym.gpsLocation.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center space-x-1 text-xs text-[#008C8E] hover:underline mt-1 font-semibold"
                  >
                    <span>View on Google Maps</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* Listing Status & Meta Card */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
              <Calendar className="h-4 w-4 text-[#008C8E]" />
              <span>Listing Metadata</span>
            </h3>

            <div className="space-y-2 text-xs divide-y divide-slate-100">
              <div className="py-1.5 flex justify-between">
                <span className="text-slate-500">Status</span>
                <span className="font-bold text-slate-800">{isLive ? 'Active / Live' : 'Draft'}</span>
              </div>
              <div className="py-1.5 flex justify-between">
                <span className="text-slate-500">Slug Identifier</span>
                <span className="font-mono text-slate-800">{gym.slug}</span>
              </div>
              <div className="py-1.5 flex justify-between">
                <span className="text-slate-500">Last Updated</span>
                <span className="text-slate-800 font-medium">{gym.updatedAt || 'Recently'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

