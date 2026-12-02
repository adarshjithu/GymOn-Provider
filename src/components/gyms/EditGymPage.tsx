import { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  Image as ImageIcon,
  Save,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Trash2,
  Plus,
  Star,
  Check,
  Sparkles,
  DollarSign,
  ExternalLink,
  ShieldCheck,
  Upload,
  FileText,
  X,
} from 'lucide-react';
import type { IOpeningHour, UpdateGymPayload } from '../../types';
import { gymService } from '../../api/gymService';
import { useAuth } from '../../context/AuthContext';
import { EditGymSkeleton } from '../skeletons';
import { LocationPickerMap } from '../common/LocationPickerMap';
import { OperatingScheduleManager } from '../common/OperatingScheduleManager';
import { calculateNearbyAveragePrices } from '../../utils/geoUtils';
import {
  POPULAR_GYM_RULES,
  parseGymRules,
  formatGymRules,
} from '../../utils/gymRules';

const POPULAR_FACILITIES = [
  'Cardio Equipment',
  'Free Weights',
  'CrossFit Zone',
  'Personal Training',
  'Locker Rooms',
  'Showers',
  'Steam & Sauna',
  'Air Conditioning',
  'Wi-Fi',
  'Parking',
  'Yoga Studio',
  'Juice Bar & Café',
];

const DEFAULT_DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const QUICK_PHOTO_PRESETS = [
  { name: 'Cardio Deck', url: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1200&q=80' },
  { name: 'Strength & Weights', url: 'https://images.unsplash.com/photo-1581009146145-b5ef050c2e1e?auto=format&fit=crop&w=1200&q=80' },
  { name: 'CrossFit Zone', url: 'https://images.unsplash.com/photo-1517838277536-f5f99be501cd?auto=format&fit=crop&w=1200&q=80' },
  { name: 'Lockers & Amenities', url: 'https://images.unsplash.com/photo-1574680096145-d05b474e2155?auto=format&fit=crop&w=1200&q=80' },
];

export function EditGymPage() {
  const { slug: urlSlug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const isSubProvider = user?.role === 'sub_provider';
  const canEditGym = !isSubProvider || user?.permissions?.canEditGym !== false;

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // ==================== 1. BASIC DETAILS STATE ====================
  const [gymName, setGymName] = useState<string>('');
  const [phoneNumber, setPhoneNumber] = useState<string>('');
  const [address, setAddress] = useState<string>('');
  const [city, setCity] = useState<string>('');
  const [status, setStatus] = useState<string>('APPROVED');
  const [dayPassPrice, setDayPassPrice] = useState<string>('0');
  const [monthlyPrice, setMonthlyPrice] = useState<string>('');
  const [threeMonthPrice, setThreeMonthPrice] = useState<string>('');
  const [changeReason, setChangeReason] = useState<string>('');
  const [latitude, setLatitude] = useState<string>('');
  const [longitude, setLongitude] = useState<string>('');
  const [platformGyms, setPlatformGyms] = useState<any[]>([]);

  useEffect(() => {
    gymService.getAllPlatformGyms().then((res) => {
      if (Array.isArray(res) && res.length > 0) {
        setPlatformGyms(res);
      }
    });
  }, []);

  // Compute nearby 10km average prices dynamically
  const avgPrices = useMemo(() => {
    return calculateNearbyAveragePrices(platformGyms, latitude, longitude, 10);
  }, [platformGyms, latitude, longitude]);

  const handleApplyAllAverages = () => {
    if (!avgPrices) return;
    setDayPassPrice(String(avgPrices.dayPass));
    setMonthlyPrice(String(avgPrices.monthly));
    setThreeMonthPrice(String(avgPrices.threeMonth));
  };
  const [description, setDescription] = useState<string>('');
  const [gymRulesList, setGymRulesList] = useState<string[]>([]);
  const [customRule, setCustomRule] = useState<string>('');
  const [facilities, setFacilities] = useState<string[]>([]);
  const [openingHours, setOpeningHours] = useState<IOpeningHour[]>([]);

  const [isSavingDetails, setIsSavingDetails] = useState<boolean>(false);
  const [detailsFeedback, setDetailsFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // ==================== 2. PHOTOS STATE ====================
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [newPhotoUrl, setNewPhotoUrl] = useState<string>('');
  const [isUploadingFiles, setIsUploadingFiles] = useState<boolean>(false);
  const [uploadProgressText, setUploadProgressText] = useState<string>('');
  const [isSavingPhotos, setIsSavingPhotos] = useState<boolean>(false);
  const [photosFeedback, setPhotosFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Load gym on mount
  useEffect(() => {
    let isMounted = true;
    if (!urlSlug) {
      setFetchError('Gym identifier is missing.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setFetchError(null);

    gymService
      .getGymBySlug(urlSlug)
      .then((gym) => {
        if (!isMounted) return;

        // Restriction check for sub-providers
        if (isSubProvider && user?.hasAllGymsAccess === false && Array.isArray(user?.assignedGyms)) {
          const allowedIds = new Set(
            user.assignedGyms
              .map((g: any) => (typeof g === 'object' && g ? g._id || g.id : g))
              .filter(Boolean)
          );
          if (!allowedIds.has(gym._id || gym.id)) {
            setFetchError('Access Denied: You do not have permission to view or edit this gym.');
            return;
          }
        }

        if (!canEditGym) {
          setFetchError('Access Denied: Your account does not have permission to edit gyms.');
          return;
        }

        setGymName(gym.gymName || '');
        setPhoneNumber(gym.phoneNumber || '');
        setAddress(gym.address || '');
        setCity(gym.city || '');
        setStatus(gym.status === 'Live' || gym.status === 'APPROVED' ? 'APPROVED' : 'DRAFT');
        setDayPassPrice(String(gym.dayPassPrice ?? 0));
        setMonthlyPrice(gym.monthlyMembershipPrice ? String(gym.monthlyMembershipPrice) : '');
        setThreeMonthPrice(
          gym.threeMonthMembershipPrice ? String(gym.threeMonthMembershipPrice) : ''
        );
        setLatitude(gym.gpsLocation?.latitude ? String(gym.gpsLocation.latitude) : '');
        setLongitude(gym.gpsLocation?.longitude ? String(gym.gpsLocation.longitude) : '');
        setDescription(gym.description || '');
        setGymRulesList(parseGymRules(gym.gymRules));
        setFacilities(gym.facilities || []);

        if (gym.openingHours && gym.openingHours.length > 0) {
          setOpeningHours(gym.openingHours);
        } else {
          setOpeningHours(
            DEFAULT_DAYS.map((day) => ({
              day,
              open: '06:00 AM',
              close: '10:00 PM',
              isClosed: day === 'Sunday',
            }))
          );
        }

        setPhotos(gym.photos || []);
      })
      .catch((err) => {
        if (!isMounted) return;
        setFetchError(err.message || 'Unable to retrieve gym details from server.');
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [urlSlug]);

  // Facility toggle
  const toggleFacility = (facility: string) => {
    setFacilities((prev) =>
      prev.includes(facility) ? prev.filter((f) => f !== facility) : [...prev, facility]
    );
  };

  // Gym rule toggle & custom add
  const toggleRule = (rule: string) => {
    setGymRulesList((prev) =>
      prev.includes(rule) ? prev.filter((r) => r !== rule) : [...prev, rule]
    );
  };

  const handleAddCustomRule = () => {
    const trimmed = customRule.trim();
    if (!trimmed) return;
    if (!gymRulesList.includes(trimmed)) {
      setGymRulesList((prev) => [...prev, trimmed]);
    }
    setCustomRule('');
  };

  // Save Basic Details
  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setDetailsFeedback(null);

    if (!gymName.trim()) {
      setDetailsFeedback({ type: 'error', text: 'Gym name is required.' });
      return;
    }
    if (!phoneNumber.trim()) {
      setDetailsFeedback({ type: 'error', text: 'Phone number is required.' });
      return;
    }
    if (!address.trim()) {
      setDetailsFeedback({ type: 'error', text: 'Address is required.' });
      return;
    }
    if (!city.trim()) {
      setDetailsFeedback({ type: 'error', text: 'City is required.' });
      return;
    }

    const payload: UpdateGymPayload = {
      gymName: gymName.trim(),
      phoneNumber: phoneNumber.trim(),
      address: address.trim(),
      city: city.trim(),
      status,
      dayPassPrice: parseFloat(dayPassPrice) || 0,
      description: description.trim(),
      gymRules: formatGymRules(gymRulesList),
      facilities,
      openingHours,
    };

    if (monthlyPrice.trim()) {
      payload.monthlyMembershipPrice = parseFloat(monthlyPrice) || 0;
    }
    if (threeMonthPrice.trim()) {
      payload.threeMonthMembershipPrice = parseFloat(threeMonthPrice) || 0;
    }
    if (changeReason.trim()) {
      payload.changeReason = changeReason.trim();
    }

    if (latitude.trim() && longitude.trim()) {
      const lat = parseFloat(latitude);
      const lng = parseFloat(longitude);
      if (!isNaN(lat) && !isNaN(lng)) {
        payload.gpsLocation = { latitude: lat, longitude: lng };
      }
    }

    try {
      setIsSavingDetails(true);
      await gymService.updateGym(urlSlug || '', payload);
      setDetailsFeedback({ type: 'success', text: 'Gym details saved successfully!' });
      setTimeout(() => setDetailsFeedback(null), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save gym details.';
      setDetailsFeedback({ type: 'error', text: msg });
    } finally {
      setIsSavingDetails(false);
    }
  };

  // Photos Actions
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const fileList = Array.from(files);
    setIsUploadingFiles(true);
    setUploadProgressText(`Uploading ${fileList.length} image${fileList.length > 1 ? 's' : ''} to S3...`);
    setPhotosFeedback(null);

    try {
      const uploadedUrls = await gymService.uploadImages(fileList);
      if (uploadedUrls.length > 0) {
        setPhotos((prev) => [...prev, ...uploadedUrls]);
        setPhotosFeedback({
          type: 'success',
          text: `Uploaded ${uploadedUrls.length} image${uploadedUrls.length > 1 ? 's' : ''} to S3 bucket! Click "Save Photos" to persist changes.`,
        });
      } else {
        setPhotosFeedback({
          type: 'error',
          text: 'No image URLs were returned from the server.',
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to upload images.';
      setPhotosFeedback({ type: 'error', text: msg });
    } finally {
      setIsUploadingFiles(false);
      setUploadProgressText('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleAddPhoto = () => {
    const trimmed = newPhotoUrl.trim();
    if (!trimmed) return;
    if (photos.includes(trimmed)) {
      setPhotosFeedback({ type: 'error', text: 'This photo is already in the gallery.' });
      return;
    }
    setPhotos((prev) => [...prev, trimmed]);
    setNewPhotoUrl('');
    setPhotosFeedback(null);
  };

  const handleRemovePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
    setPhotosFeedback(null);
  };

  const handleMakeCover = (index: number) => {
    if (index === 0) return;
    setPhotos((prev) => {
      const target = prev[index];
      const rest = prev.filter((_, i) => i !== index);
      return [target, ...rest];
    });
    setPhotosFeedback({
      type: 'success',
      text: 'Primary cover photo assigned! Click "Save Photos" to confirm changes.',
    });
  };

  // Save Photos
  const handleSavePhotos = async () => {
    setPhotosFeedback(null);

    try {
      setIsSavingPhotos(true);
      await gymService.updateGymPhotos(urlSlug || '', photos);
      setPhotosFeedback({ type: 'success', text: 'Photos saved successfully!' });
      setTimeout(() => setPhotosFeedback(null), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save gym photos.';
      setPhotosFeedback({ type: 'error', text: msg });
    } finally {
      setIsSavingPhotos(false);
    }
  };

  if (isLoading) {
    return <EditGymSkeleton />;
  }

  if (fetchError) {
    return (
      <div className="bg-white border border-slate-200/80 rounded-2xl p-12 text-center space-y-4 shadow-xs">
        <AlertCircle className="h-10 w-10 text-rose-500 mx-auto" />
        <h3 className="text-sm font-bold text-slate-900">Gym Not Found</h3>
        <p className="text-xs text-slate-500 max-w-sm mx-auto">{fetchError}</p>
        <button
          onClick={() => navigate('/gyms')}
          className="px-4 py-2 bg-[#01E3E5] hover:bg-[#00C8CB] text-[#060E1E] text-xs font-bold rounded-xl cursor-pointer transition-colors"
        >
          Return to My Gyms
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16 font-sans">
      {/* 1. TOP BREADCRUMB & HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center space-x-3 sm:space-x-4 min-w-0">
          <button
            type="button"
            onClick={() => navigate(`/gyms/${urlSlug}`)}
            className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer shadow-xs shrink-0"
            title="Back to Gym Details"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight truncate">
              Edit Gym Profile
            </h1>
            <p className="text-xs text-slate-500 font-medium mt-0.5 truncate">
              {gymName}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-3 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => navigate(`/gyms/${urlSlug}`)}
            className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl transition-all shadow-xs flex items-center space-x-1.5 cursor-pointer"
          >
            <span>Preview Details</span>
            <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
          </button>
        </div>
      </div>

      {/* ============================================================== */}
      {/* SECTION 1: GYM DETAILS (INDEPENDENT SAVE)                      */}
      {/* ============================================================== */}
      <form
        onSubmit={handleSaveDetails}
        className="bg-white border border-slate-200/80 rounded-2xl shadow-xs overflow-hidden"
      >
        {/* Card Header Bar */}
        <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 bg-gradient-to-r from-white via-white to-slate-50/60">
          <div className="flex items-center space-x-3.5">
            <div className="h-10 w-10 rounded-xl bg-[#01E3E5]/10 border border-[#01E3E5]/25 text-[#008C8E] flex items-center justify-center shrink-0">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-sm font-bold text-slate-900">1. Gym Details & Operations</h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                  Step 1
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium">
                Identity, location, membership pricing, description, amenities, and schedules.
              </p>
            </div>
          </div>

          {/* Segmented Status Pill */}
          <div className="flex items-center p-1 bg-slate-100 border border-slate-200/80 rounded-xl self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setStatus('APPROVED')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                status === 'APPROVED'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Live on GYMON</span>
            </button>
            <button
              type="button"
              onClick={() => setStatus('DRAFT')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                status === 'DRAFT'
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>Draft Mode</span>
            </button>
          </div>
        </div>

        {/* Card Body */}
        <div className="p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6">
          {!canEditGym && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold flex items-center space-x-2.5 shadow-xs">
              <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                Read-Only Mode: As a sub-provider without gym editing privileges, you can inspect details here, but editing is restricted by your primary provider.
              </span>
            </div>
          )}

          {/* Sub-section A: Identity & Contact */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center space-x-1.5">
              <span>Basic Information</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-1">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Gym Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={gymName}
                  onChange={(e) => setGymName(e.target.value)}
                  placeholder="e.g. Iron Fitness Center"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#01E3E5]/25 focus:border-[#01E3E5] transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Phone Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="e.g. +91 98765 43210"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#01E3E5]/25 focus:border-[#01E3E5] transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  City <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Bangalore"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#01E3E5]/25 focus:border-[#01E3E5] transition-all"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Full Physical Address <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. 4th Floor, Platinum Plaza, 100 Ft Road, Indiranagar"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#01E3E5]/25 focus:border-[#01E3E5] transition-all"
                />
              </div>
            </div>

          </div>

          {/* Sub-section B: Pricing & Membership Tiers */}
          <div className="pt-2 border-t border-slate-100 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center space-x-1.5">
                <DollarSign className="h-3.5 w-3.5 text-slate-400" />
                <span>Pricing Plans & Membership</span>
              </h3>
              {avgPrices && (
                <div className="flex items-center space-x-2">
                  <span className="text-[11px] text-[#007678] font-semibold hidden sm:inline bg-[#01E3E5]/10 px-2.5 py-0.5 rounded-lg border border-[#01E3E5]/30">
                    {avgPrices.label}
                  </span>
                  <button
                    type="button"
                    onClick={handleApplyAllAverages}
                    className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-[#01E3E5]/10 hover:bg-[#01E3E5]/20 border border-[#01E3E5]/35 text-[#008C8E] text-[10px] font-bold transition-all cursor-pointer shadow-2xs active:scale-95"
                    title="Apply average prices for all plans"
                  >
                    <Sparkles className="h-3 w-3 text-[#008C8E]" />
                    <span>Apply All Averages</span>
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* 1. 1 Month */}
              <div className="p-4 rounded-xl border border-slate-200/90 bg-slate-50/50 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">1 Month Membership</span>
                  <span className="text-[10px] font-semibold text-slate-400">Optional</span>
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={monthlyPrice}
                    onChange={(e) => setMonthlyPrice(e.target.value)}
                    placeholder="1500"
                    className="w-full pl-7 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#01E3E5]/25 focus:border-[#01E3E5]"
                  />
                </div>
                <div className="flex items-center justify-between pt-0.5">
                  <p className="text-[10px] text-slate-400 font-medium">Monthly subscription</p>
                  {avgPrices && (
                    <button
                      type="button"
                      onClick={() => setMonthlyPrice(String(avgPrices.monthly))}
                      className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#01E3E5]/10 hover:bg-[#01E3E5]/20 text-[#008C8E] border border-[#01E3E5]/30 cursor-pointer"
                    >
                      <Sparkles className="h-2.5 w-2.5" />
                      <span>Suggest: ₹{avgPrices.monthly}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 2. Day Pass */}
              <div className="p-4 rounded-xl border border-slate-200/90 bg-slate-50/50 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">Day Pass Price</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-100">
                    Mandatory
                  </span>
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={dayPassPrice}
                    onChange={(e) => setDayPassPrice(e.target.value)}
                    placeholder="150"
                    className="w-full pl-7 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#01E3E5]/25 focus:border-[#01E3E5]"
                  />
                </div>
                <div className="flex items-center justify-between pt-0.5">
                  <p className="text-[10px] text-slate-400 font-medium">Single entry pass rate</p>
                  {avgPrices && (
                    <button
                      type="button"
                      onClick={() => setDayPassPrice(String(avgPrices.dayPass))}
                      className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#01E3E5]/10 hover:bg-[#01E3E5]/20 text-[#008C8E] border border-[#01E3E5]/30 cursor-pointer"
                    >
                      <Sparkles className="h-2.5 w-2.5" />
                      <span>Suggest: ₹{avgPrices.dayPass}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 3. 3 Months */}
              <div className="p-4 rounded-xl border border-slate-200/90 bg-slate-50/50 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">3 Months Membership</span>
                  <span className="text-[10px] font-semibold text-slate-400">Optional</span>
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={threeMonthPrice}
                    onChange={(e) => setThreeMonthPrice(e.target.value)}
                    placeholder="3800"
                    className="w-full pl-7 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#01E3E5]/25 focus:border-[#01E3E5]"
                  />
                </div>
                <div className="flex items-center justify-between pt-0.5">
                  <p className="text-[10px] text-slate-400 font-medium">Quarterly package</p>
                  {avgPrices && (
                    <button
                      type="button"
                      onClick={() => setThreeMonthPrice(String(avgPrices.threeMonth))}
                      className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#01E3E5]/10 hover:bg-[#01E3E5]/20 text-[#008C8E] border border-[#01E3E5]/30 cursor-pointer"
                    >
                      <Sparkles className="h-2.5 w-2.5" />
                      <span>Suggest: ₹{avgPrices.threeMonth}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Price change audit & notice */}
            <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-2 mt-3">
              <div className="flex items-center space-x-2 text-slate-700 text-xs font-bold">
                <ShieldCheck className="h-4 w-4 text-[#008C8E]" />
                <span>Price Revision & Date-Tracking Notice</span>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Updating your pricing will automatically archive your previous rates with today&apos;s date and activate the new rates from today onwards. Past leads and historical revenue analysis will preserve their original prices.
              </p>
              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">
                  Reason for Price Revision (Optional)
                </label>
                <input
                  type="text"
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  placeholder="e.g. Annual inflation revision, Summer promotional tariff"
                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#01E3E5]/25 focus:border-[#01E3E5]"
                />
              </div>
            </div>
          </div>

          {/* Sub-section C: About / Description */}
          <div className="pt-2 border-t border-slate-100 space-y-1.5">
            <label className="block text-xs font-bold text-slate-900 flex items-center space-x-1.5">
              <FileText className="h-4 w-4 text-[#008C8E]" />
              <span>Gym Description & About Us</span>
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Highlight equipment brands, qualified trainers, special workout zones, changing rooms, and member community..."
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#01E3E5]/25 focus:border-[#01E3E5] leading-relaxed transition-all resize-y"
            />
          </div>

          {/* Sub-section C2: Gym Rules */}
          <div className="pt-2 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Gym Rules
              </h3>
              <span className="text-[11px] text-slate-400 font-medium">
                {gymRulesList.length} Selected
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {POPULAR_GYM_RULES.map((rule) => {
                const isSelected = gymRulesList.includes(rule);
                return (
                  <button
                    key={rule}
                    type="button"
                    onClick={() => toggleRule(rule)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold transition-all flex items-center space-x-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-[#01E3E5] text-[#060E1E] font-bold shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-800'
                    }`}
                  >
                    {isSelected ? (
                      <Check className="h-3.5 w-3.5 stroke-[3] text-[#060E1E]" />
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                    )}
                    <span>{rule}</span>
                  </button>
                );
              })}

              {/* Custom gym rules */}
              {gymRulesList
                .filter((r) => !POPULAR_GYM_RULES.includes(r))
                .map((rule) => (
                  <span
                    key={rule}
                    className="px-3 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 bg-[#01E3E5] text-[#060E1E] shadow-xs animate-in fade-in"
                  >
                    <Check className="h-3.5 w-3.5 stroke-[3] text-[#060E1E]" />
                    <span>{rule}</span>
                    <button
                      type="button"
                      onClick={() => toggleRule(rule)}
                      className="ml-1 hover:bg-black/15 rounded-full p-0.5 transition-colors cursor-pointer"
                      title={`Remove ${rule}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
            </div>

            {/* Add Custom Rule Input */}
            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={customRule}
                onChange={(e) => setCustomRule(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomRule();
                  }
                }}
                placeholder="Add your own, e.g. Keep bags in lockers"
                className="flex-1 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#01E3E5]/25 focus:border-[#01E3E5]"
              />
              <button
                type="button"
                onClick={handleAddCustomRule}
                className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs"
              >
                Add
              </button>
            </div>
          </div>

          {/* Sub-section D: Facilities & Amenities */}
          <div className="pt-2 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Facilities & Amenities
              </h3>
              <span className="text-[11px] text-slate-400 font-medium">
                {facilities.length} Selected
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {POPULAR_FACILITIES.map((fac) => {
                const isSelected = facilities.includes(fac);
                return (
                  <button
                    key={fac}
                    type="button"
                    onClick={() => toggleFacility(fac)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold transition-all flex items-center space-x-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-[#01E3E5] text-[#060E1E] font-bold shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-800'
                    }`}
                  >
                    {isSelected ? (
                      <Check className="h-3.5 w-3.5 stroke-[3] text-[#060E1E]" />
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                    )}
                    <span>{fac}</span>
                  </button>
                );
              })}

              {/* Custom facilities */}
              {facilities
                .filter((f) => !POPULAR_FACILITIES.includes(f))
                .map((fac) => (
                  <span
                    key={fac}
                    className="px-3 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 bg-[#01E3E5] text-[#060E1E] shadow-xs animate-in fade-in"
                  >
                    <Check className="h-3.5 w-3.5 stroke-[3] text-[#060E1E]" />
                    <span>{fac}</span>
                    <button
                      type="button"
                      onClick={() => toggleFacility(fac)}
                      className="ml-1 hover:bg-black/15 rounded-full p-0.5 transition-colors cursor-pointer"
                      title={`Remove ${fac}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
            </div>
          </div>

          {/* Sub-section E: Operating Hours & Multi-Slots */}
          <div className="pt-2 border-t border-slate-100">
            <OperatingScheduleManager
              value={openingHours}
              onChange={setOpeningHours}
            />
          </div>

          {/* Sub-section F: Location GPS & Google Map Picker */}
          <div className="pt-2 border-t border-slate-100 space-y-3">
            <LocationPickerMap
              latitude={latitude}
              longitude={longitude}
              address={address}
              city={city}
              label="Location Coordinates (Select on Google Map)"
              helperText="Reposition your gym pin by clicking on the map, dragging the marker, or searching your location."
              onLocationChange={({ latitude: newLat, longitude: newLng, address: newAddr, city: newCity }) => {
                setLatitude(newLat);
                setLongitude(newLng);
                if (newAddr && (!address || address.trim() === '')) {
                  setAddress(newAddr);
                }
                if (newCity && (!city || city.trim() === '')) {
                  setCity(newCity);
                }
              }}
            />
          </div>
        </div>

        {/* Card Footer Action Bar */}
        <div className="px-4 sm:px-6 py-4 bg-slate-50/80 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-3">
          {detailsFeedback ? (
            <div
              className={`text-xs font-semibold flex items-center space-x-2 ${
                detailsFeedback.type === 'success' ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {detailsFeedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ) : (
                <AlertCircle className="h-4 w-4 text-rose-600" />
              )}
              <span>{detailsFeedback.text}</span>
            </div>
          ) : (
            <span className="text-[11px] text-slate-400">
              Only basic and operational details are saved here.
            </span>
          )}

          <button
            type="submit"
            disabled={isSavingDetails || !canEditGym}
            className="w-full sm:w-auto px-6 py-2.5 bg-[#01E3E5] hover:bg-[#00C8CB] text-[#060E1E] text-xs font-bold rounded-xl shadow-sm transition-all flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSavingDetails ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#060E1E]" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            <span>{isSavingDetails ? 'Saving Details...' : 'Save Gym Details'}</span>
          </button>
        </div>
      </form>

      {/* ============================================================== */}
      {/* SECTION 2: GYM PHOTOS (INDEPENDENT SAVE)                       */}
      {/* ============================================================== */}
      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-xs overflow-hidden">
        {/* Card Header Bar */}
        <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 bg-gradient-to-r from-white via-white to-slate-50/60">
          <div className="flex items-center space-x-3.5">
            <div className="h-10 w-10 rounded-xl bg-[#01E3E5]/10 border border-[#01E3E5]/25 text-[#008C8E] flex items-center justify-center shrink-0">
              <ImageIcon className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-sm font-bold text-slate-900">2. Photos & Media Showcase</h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                  Step 2
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium">
                Manage public listing photos. The first image is your primary showcase cover.
              </p>
            </div>
          </div>

          <span className="text-xs font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-full self-start sm:self-auto">
            {photos.length} Photos in Gallery
          </span>
        </div>

        {/* Card Body */}
        <div className="p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6">
          {/* Direct S3 Upload Dropzone / Button */}
          <div className="p-6 border-2 border-dashed border-[#01E3E5]/50 rounded-2xl bg-[#01E3E5]/5 hover:bg-[#01E3E5]/10 transition-colors flex flex-col items-center justify-center text-center space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleFileUpload}
              className="hidden"
              id="s3-gym-upload-edit"
            />
            <div className="h-12 w-12 rounded-2xl bg-[#01E3E5]/15 text-[#008C8E] flex items-center justify-center">
              {isUploadingFiles ? (
                <Loader2 className="h-6 w-6 animate-spin text-[#008C8E]" />
              ) : (
                <Upload className="h-6 w-6" />
              )}
            </div>
            <div>
              <p className="text-xs font-bold text-slate-800">
                {isUploadingFiles ? uploadProgressText : 'Upload photos directly from your computer'}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Saved instantly to your GYMON S3 storage bucket (PNG, JPG, WEBP)
              </p>
            </div>

            <label
              htmlFor="s3-gym-upload-edit"
              className={`px-5 py-2.5 bg-[#01E3E5] hover:bg-[#00C8CB] text-[#060E1E] text-xs font-bold rounded-xl transition-all shadow-xs flex items-center space-x-2 cursor-pointer ${
                isUploadingFiles ? 'opacity-50 pointer-events-none' : ''
              }`}
            >
              <Upload className="h-4 w-4" />
              <span>{isUploadingFiles ? 'Uploading to S3...' : 'Upload Photos'}</span>
            </label>
          </div>

          {/* Add Image Input Bar */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700">Or Paste Image URL</label>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <input
                type="url"
                value={newPhotoUrl}
                onChange={(e) => setNewPhotoUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddPhoto();
                  }
                }}
                placeholder="Paste direct image URL (e.g. https://images.unsplash.com/...)"
                className="flex-1 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#01E3E5]/25 focus:border-[#01E3E5]"
              />
              <button
                type="button"
                onClick={handleAddPhoto}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-all shadow-xs flex items-center justify-center space-x-1.5 cursor-pointer shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>Add to Gallery</span>
              </button>
            </div>

            {/* Quick Sample Presets */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-medium text-slate-400">Sample presets:</span>
              {QUICK_PHOTO_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => {
                    if (!photos.includes(preset.url)) {
                      setPhotos((prev) => [...prev, preset.url]);
                    }
                  }}
                  className="px-2.5 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-medium transition-colors cursor-pointer"
                >
                  + {preset.name}
                </button>
              ))}
            </div>
          </div>

          {/* Photos Grid */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Current Photos
              </span>
              <span className="text-[11px] text-slate-400">
                Click &quot;Make Cover&quot; to set the primary card image
              </span>
            </div>

            {photos.length === 0 ? (
              <div className="p-12 text-center border-2 border-dashed border-slate-200 rounded-2xl space-y-2">
                <ImageIcon className="h-10 w-10 text-slate-300 mx-auto" />
                <p className="text-xs font-bold text-slate-700">No photos configured</p>
                <p className="text-[11px] text-slate-400">
                  Add image URLs above to create your gym showcase.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {photos.map((url, idx) => {
                  const isCover = idx === 0;
                  return (
                    <div
                      key={idx}
                      className={`group relative rounded-2xl overflow-hidden border bg-slate-900 aspect-video flex flex-col justify-between transition-all ${
                        isCover
                          ? 'border-[#01E3E5] ring-2 ring-[#01E3E5]/30 shadow-md'
                          : 'border-slate-200 hover:shadow-md'
                      }`}
                    >
                      <img
                        src={url}
                        alt={`Gym Photo ${idx + 1}`}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />

                      {/* Cover Badge / Make Cover */}
                      <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between">
                        {isCover ? (
                          <span className="px-2.5 py-1 rounded-full bg-[#01E3E5] text-[#060E1E] text-[10px] font-bold flex items-center space-x-1 shadow-md">
                            <Star className="h-3 w-3 fill-[#060E1E]" />
                            <span>Cover</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleMakeCover(idx)}
                            className="px-2.5 py-1 rounded-full bg-black/60 hover:bg-black/80 text-white text-[10px] font-bold backdrop-blur-xs transition-colors cursor-pointer"
                          >
                            Make Cover
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(idx)}
                          className="p-1.5 rounded-full bg-black/60 hover:bg-rose-600 text-white transition-colors cursor-pointer"
                          title="Remove photo"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>

                      <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/60 text-white text-[9px] font-mono">
                        #{idx + 1}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Card Footer Action Bar */}
        <div className="px-4 sm:px-6 py-4 bg-slate-50/80 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-3">
          {photosFeedback ? (
            <div
              className={`text-xs font-semibold flex items-center space-x-2 ${
                photosFeedback.type === 'success' ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {photosFeedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ) : (
                <AlertCircle className="h-4 w-4 text-rose-600" />
              )}
              <span>{photosFeedback.text}</span>
            </div>
          ) : (
            <span className="text-[11px] text-slate-400">
              Only photo gallery items and cover order are saved here.
            </span>
          )}

          <button
            type="button"
            onClick={handleSavePhotos}
            disabled={isSavingPhotos || isUploadingFiles || !canEditGym}
            className="w-full sm:w-auto px-6 py-2.5 bg-[#01E3E5] hover:bg-[#00C8CB] text-[#060E1E] text-xs font-bold rounded-xl shadow-sm transition-all flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSavingPhotos ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#060E1E]" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            <span>{isSavingPhotos ? 'Saving Photos...' : isUploadingFiles ? 'Uploading Photos...' : 'Save Photos'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
