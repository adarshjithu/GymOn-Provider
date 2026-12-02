import { useState, useRef, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Trash2,
  Sparkles,
  X,
} from 'lucide-react';
import type { IOpeningHour, CreateGymPayload } from '../../types';
import { gymService } from '../../api/gymService';
import { useAuth } from '../../context/AuthContext';
import { LocationPickerMap } from '../common/LocationPickerMap';
import { OperatingScheduleManager } from '../common/OperatingScheduleManager';
import { calculateNearbyAveragePrices } from '../../utils/geoUtils';
import {
  POPULAR_GYM_RULES,
  DEFAULT_GYM_RULES,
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

const PHOTO_PRESETS = [
  { name: 'Cardio Deck', url: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1200&q=80' },
  { name: 'Strength & Weights', url: 'https://images.unsplash.com/photo-1581009146145-b5ef050c2e1e?auto=format&fit=crop&w=1200&q=80' },
  { name: 'CrossFit Floor', url: 'https://images.unsplash.com/photo-1517838277536-f5f99be501cd?auto=format&fit=crop&w=1200&q=80' },
  { name: 'Lockers & Spa', url: 'https://images.unsplash.com/photo-1540497077202-7c8a3999166f?auto=format&fit=crop&w=1200&q=80' },
];

const interpolateGymDescription = (
  template: string,
  name: string,
  addr: string,
  cityName: string
): string => {
  if (!template) return '';
  const gym = name.trim() || 'our fitness club';
  const area = addr.trim() || 'your neighborhood';
  const city = cityName.trim() || 'your city';

  return template
    .replace(/\{\{\s*gym_name\s*\}\}/gi, gym)
    .replace(/\{\{\s*area\s*\}\}/gi, area)
    .replace(/\{\{\s*city\s*\}\}/gi, city);
};

export function CreateGymPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isSubProvider = user?.role === 'sub_provider';
  const canCreateGym = !isSubProvider || user?.permissions?.canCreateGym !== false;

  // Form State
  const [gymName, setGymName] = useState<string>('');
  const [phoneNumber, setPhoneNumber] = useState<string>(user?.phone || '');
  const [address, setAddress] = useState<string>('');
  const [city, setCity] = useState<string>('');
  const [facilityType, setFacilityType] = useState<string>('Unisex');
  const [status, setStatus] = useState<'APPROVED' | 'DRAFT'>('APPROVED');
  const [dayPassPrice, setDayPassPrice] = useState<string>('150');
  const [monthlyPrice, setMonthlyPrice] = useState<string>('1999');
  const [threeMonthPrice, setThreeMonthPrice] = useState<string>('4999');

  const [latitude, setLatitude] = useState<string>('12.9716');
  const [longitude, setLongitude] = useState<string>('77.5946');
  const [platformGyms, setPlatformGyms] = useState<any[]>([]);

  useEffect(() => {
    let isMounted = true;
    gymService
      .getAllPlatformGyms()
      .then((gyms) => {
        if (!isMounted || !Array.isArray(gyms) || gyms.length === 0) return;
        setPlatformGyms(gyms);
      })
      .catch((err) => {
        console.error('Failed to load platform gyms for price averages:', err);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Compute nearby 10km average prices dynamically
  const avgPrices = useMemo(() => {
    return calculateNearbyAveragePrices(platformGyms, latitude, longitude, 10);
  }, [platformGyms, latitude, longitude]);

  const handleApplyAllAverages = () => {
    if (!avgPrices) return;
    setMonthlyPrice(String(avgPrices.monthly));
    setDayPassPrice(String(avgPrices.dayPass));
    setThreeMonthPrice(String(avgPrices.threeMonth));
  };

  // Gym Description & Template State
  const [description, setDescription] = useState<string>('');
  const [gymRulesList, setGymRulesList] = useState<string[]>(DEFAULT_GYM_RULES);
  const [customRule, setCustomRule] = useState<string>('');
  const [rawTemplate, setRawTemplate] = useState<string>('');
  const [templateId, setTemplateId] = useState<number | null>(null);
  const [isDescriptionManuallyEdited, setIsDescriptionManuallyEdited] = useState<boolean>(false);

  // Fetch an unused description template on mount
  useEffect(() => {
    let isMounted = true;
    gymService
      .getNextGymDescription()
      .then((tpl) => {
        if (!isMounted || !tpl) return;
        setRawTemplate(tpl.description);
        setTemplateId(tpl.templateId);
        setDescription(interpolateGymDescription(tpl.description, gymName, address, city));
      })
      .catch((err) => {
        console.warn('Failed to load initial gym description template:', err);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Dynamically interpolate template as user updates gym name, address, or city (if not manually edited)
  useEffect(() => {
    if (!isDescriptionManuallyEdited && rawTemplate) {
      setDescription(interpolateGymDescription(rawTemplate, gymName, address, city));
    }
  }, [gymName, address, city, rawTemplate, isDescriptionManuallyEdited]);

  const handleSuggestAnotherTemplate = async () => {
    try {
      const nextTpl = await gymService.getNextGymDescription(templateId || undefined);
      if (nextTpl) {
        setRawTemplate(nextTpl.description);
        setTemplateId(nextTpl.templateId);
        setIsDescriptionManuallyEdited(false);
        setDescription(interpolateGymDescription(nextTpl.description, gymName, address, city));
      }
    } catch (err) {
      console.warn('Failed to suggest another template:', err);
    }
  };

  const [facilities, setFacilities] = useState<string[]>([
    'Cardio Equipment',
    'Free Weights',
    'Locker Rooms',
    'Air Conditioning',
    'Wi-Fi',
  ]);
  const [customFacility, setCustomFacility] = useState<string>('');

  const [openingHours, setOpeningHours] = useState<IOpeningHour[]>([
    {
      day: 'Monday',
      open: '06:00 AM',
      close: '10:00 PM',
      isClosed: false,
    },
  ]);

  // Photos State
  const [photos, setPhotos] = useState<string[]>([
    PHOTO_PRESETS[0].url,
    PHOTO_PRESETS[1].url,
  ]);
  const [newPhotoUrl, setNewPhotoUrl] = useState<string>('');
  const [isUploadingFiles, setIsUploadingFiles] = useState<boolean>(false);

  // Submit & Feedback State
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Toggle Facility
  const toggleFacility = (facility: string) => {
    setFacilities((prev) =>
      prev.includes(facility) ? prev.filter((f) => f !== facility) : [...prev, facility]
    );
  };

  const handleAddCustomFacility = () => {
    const trimmed = customFacility.trim();
    if (!trimmed) return;
    if (!facilities.includes(trimmed)) {
      setFacilities((prev) => [...prev, trimmed]);
    }
    setCustomFacility('');
  };

  // Toggle & Custom Gym Rules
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

  // Handle S3 Direct File Upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const fileList = Array.from(files);
    setIsUploadingFiles(true);
    setFeedback(null);

    try {
      const uploadedUrls = await gymService.uploadImages(fileList);
      if (uploadedUrls.length > 0) {
        setPhotos((prev) => [...prev, ...uploadedUrls]);
        setFeedback({
          type: 'success',
          text: `Successfully uploaded ${uploadedUrls.length} photo${uploadedUrls.length > 1 ? 's' : ''}!`,
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to upload images.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setIsUploadingFiles(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleAddPhotoUrl = () => {
    const trimmed = newPhotoUrl.trim();
    if (!trimmed) return;
    if (photos.includes(trimmed)) return;
    setPhotos((prev) => [...prev, trimmed]);
    setNewPhotoUrl('');
  };

  const handleRemovePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const togglePhotoPreset = (url: string) => {
    if (photos.includes(url)) {
      setPhotos((prev) => prev.filter((p) => p !== url));
    } else {
      setPhotos((prev) => [...prev, url]);
    }
  };

  const submitWithStatus = async (chosenStatus: 'APPROVED' | 'DRAFT') => {
    setFeedback(null);

    if (!canCreateGym) {
      setFeedback({
        type: 'error',
        text: 'Access Denied: You do not have permission to create a gym.',
      });
      return;
    }

    if (!gymName.trim()) {
      setFeedback({ type: 'error', text: 'Please enter a valid gym name.' });
      return;
    }
    if (!phoneNumber.trim()) {
      setFeedback({ type: 'error', text: 'Please enter a contact phone number.' });
      return;
    }
    if (!address.trim()) {
      setFeedback({ type: 'error', text: 'Please enter a physical gym address.' });
      return;
    }
    if (!city.trim()) {
      setFeedback({ type: 'error', text: 'Please specify the city.' });
      return;
    }

    const dayPass = parseFloat(dayPassPrice);
    if (isNaN(dayPass) || dayPass < 0) {
      setFeedback({ type: 'error', text: 'Please enter a valid day pass price.' });
      return;
    }

    const payload: CreateGymPayload = {
      gymName: gymName.trim(),
      phoneNumber: phoneNumber.trim(),
      address: address.trim(),
      city: city.trim(),
      status: chosenStatus,
      dayPassPrice: dayPass,
      gymType: facilityType,
      description: description.trim(),
      gymRules: formatGymRules(gymRulesList),
      descriptionTemplateId: templateId || undefined,
      facilities,
      openingHours,
      photos,
      providerId: user?.id || user?._id,
    };

    if (monthlyPrice.trim()) {
      const mPrice = parseFloat(monthlyPrice);
      if (!isNaN(mPrice) && mPrice >= 0) {
        payload.monthlyMembershipPrice = mPrice;
      }
    }

    if (threeMonthPrice.trim()) {
      const tmPrice = parseFloat(threeMonthPrice);
      if (!isNaN(tmPrice) && tmPrice >= 0) {
        payload.threeMonthMembershipPrice = tmPrice;
      }
    }

    if (latitude.trim() && longitude.trim()) {
      const lat = parseFloat(latitude);
      const lng = parseFloat(longitude);
      if (!isNaN(lat) && !isNaN(lng)) {
        payload.gpsLocation = { latitude: lat, longitude: lng };
      }
    }

    try {
      setIsSubmitting(true);
      const newGym = await gymService.createGym(payload);
      setFeedback({
        type: 'success',
        text: `Gym "${newGym.gymName}" registered successfully! Redirecting...`,
      });
      setTimeout(() => {
        navigate(`/gyms/${newGym.slug || newGym.id || ''}`);
      }, 1200);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create gym.';
      setFeedback({ type: 'error', text: msg });
      setIsSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitWithStatus(status);
  };

  if (!canCreateGym) {
    return (
      <div className="bg-white border border-slate-200/80 rounded-2xl p-12 text-center space-y-4 shadow-xs max-w-2xl mx-auto">
        <AlertCircle className="h-10 w-10 text-amber-500 mx-auto" />
        <h3 className="text-base font-bold text-slate-900">Gym Creation Restricted</h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Your account role is sub-provider and does not currently have permission to add new gyms.
        </p>
        <button
          onClick={() => navigate('/gyms')}
          className="px-5 py-2.5 bg-[#01E3E5] text-[#060E1E] text-xs font-bold rounded-xl cursor-pointer hover:bg-[#00C8CB] transition-colors"
        >
          Return to My Gyms
        </button>
      </div>
    );
  }

  const wordCount = description.trim() ? description.trim().split(/\s+/).length : 0;
  const providerDisplayName = user?.name || user?.gymName || 'Alex Morgan';

  return (
    <div className="max-w-4xl mx-auto space-y-5 pb-24 font-sans text-slate-800">
      {/* 1. TOP HEADER & NAVIGATION */}
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => navigate('/gyms')}
          className="inline-flex items-center space-x-1.5 text-xs text-slate-500 hover:text-[#008C8E] transition-colors font-medium cursor-pointer group"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-slate-400 group-hover:text-[#008C8E] group-hover:-translate-x-0.5 transition-transform" />
          <span>Back to My Gyms</span>
        </button>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Register new fitness center
            </h1>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              Provider: {providerDisplayName}
            </p>
          </div>

          {/* Live / Draft Status Pill Toggle */}
          <div className="flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200 self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setStatus('APPROVED')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                status === 'APPROVED'
                  ? 'bg-white text-emerald-700 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Live
            </button>
            <button
              type="button"
              onClick={() => setStatus('DRAFT')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                status === 'DRAFT'
                  ? 'bg-white text-slate-800 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Draft
            </button>
          </div>
        </div>
      </div>

      {/* Global Feedback Alert */}
      {feedback && (
        <div
          className={`p-4 rounded-2xl border text-xs font-semibold flex items-center justify-between shadow-xs animate-in fade-in ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center space-x-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-slate-700 font-bold p-1 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* ============================================================== */}
        {/* CARD 1: BASIC DETAILS                                          */}
        {/* ============================================================== */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-xs space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Basic details</h2>
            <p className="text-xs text-slate-500">Name, contact and where members can find you.</p>
          </div>

          {/* Provider Summary Pill Box */}
          <div className="bg-slate-50/80 border border-slate-200/70 rounded-xl p-3 flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 font-bold text-xs flex items-center justify-center uppercase">
                {providerDisplayName.charAt(0)}
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900">{providerDisplayName}</div>
                <div className="text-[10px] text-slate-400 font-medium">Gym provider</div>
              </div>
            </div>
            <div className="px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-[11px] font-mono font-bold">
              {user?.providerId || 'GNP-26-00001'}
            </div>
          </div>

          <div className="space-y-4 pt-1">
            {/* Gym name */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Gym name *</label>
              <input
                type="text"
                value={gymName}
                onChange={(e) => setGymName(e.target.value)}
                placeholder="e.g. Iron Forge Elite Fitness"
                required
                className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#01E3E5] focus:ring-1 focus:ring-[#01E3E5]"
              />
            </div>

            {/* 3-Column Row: Contact Phone, City, Facility Type */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Contact phone *</label>
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="+919745118290"
                  required
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#01E3E5] focus:ring-1 focus:ring-[#01E3E5]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">City *</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Bangalore"
                  required
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#01E3E5] focus:ring-1 focus:ring-[#01E3E5]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Facility type</label>
                <select
                  value={facilityType}
                  onChange={(e) => setFacilityType(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-[#01E3E5] focus:ring-1 focus:ring-[#01E3E5] cursor-pointer"
                >
                  {['Unisex', 'Men Only', 'Women Only'].map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Street address */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Street address *</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="e.g. 104, 12th Main Road, Koramangala"
                required
                className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#01E3E5] focus:ring-1 focus:ring-[#01E3E5]"
              />
            </div>
          </div>
        </div>

        {/* ============================================================== */}
        {/* CARD 2: PRICING (₹ INR)                                        */}
        {/* ============================================================== */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">Pricing (₹ INR)</h2>
                <span className="text-[10px] font-bold text-[#007678] bg-[#01E3E5]/10 px-2 py-0.5 rounded-full border border-[#01E3E5]/30">
                  10 km Avg Benchmark
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {avgPrices
                  ? avgPrices.label
                  : 'Suggested prices are calculated from the average of gyms within a 10 km radius.'}
              </p>
            </div>
            {avgPrices && (
              <button
                type="button"
                onClick={handleApplyAllAverages}
                className="text-xs font-bold text-[#008C8E] hover:text-[#006B6D] bg-[#01E3E5]/10 hover:bg-[#01E3E5]/20 px-3.5 py-1.5 rounded-xl border border-[#01E3E5]/35 transition-all cursor-pointer self-start sm:self-auto shrink-0"
              >
                Apply 10 km suggested prices
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
            {/* Monthly Card */}
            <div className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/40 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-slate-900">Monthly</h3>
                  <p className="text-[11px] text-slate-400">Regular 1-month membership plan</p>
                </div>
                <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md shrink-0">
                  Optional
                </span>
              </div>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-bold">₹</span>
                <input
                  type="number"
                  value={monthlyPrice}
                  onChange={(e) => setMonthlyPrice(e.target.value)}
                  placeholder="1999"
                  className="w-full pl-7 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:border-[#01E3E5] focus:ring-1 focus:ring-[#01E3E5]"
                />
              </div>
              {avgPrices && (
                <button
                  type="button"
                  onClick={() => setMonthlyPrice(String(avgPrices.monthly))}
                  className="text-[11px] font-bold text-[#007678] bg-[#01E3E5]/10 hover:bg-[#01E3E5]/20 border border-[#01E3E5]/30 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer w-full text-center"
                >
                  {monthlyPrice !== '' && Number(monthlyPrice) === avgPrices.monthly
                    ? `10 km Avg Applied: ₹${avgPrices.monthly} ✓`
                    : `Suggested (10 km avg): ₹${avgPrices.monthly}`}
                </button>
              )}
            </div>

            {/* Day pass Card */}
            <div className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/40 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-slate-900">
                    Day pass <span className="text-rose-500">*</span>
                  </h3>
                  <p className="text-[11px] text-slate-400">Single-entry walk-in fee</p>
                </div>
                <span className="text-[10px] font-bold text-[#007678] bg-[#01E3E5]/15 px-2 py-0.5 rounded-md shrink-0">
                  Required
                </span>
              </div>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-bold">₹</span>
                <input
                  type="number"
                  value={dayPassPrice}
                  onChange={(e) => setDayPassPrice(e.target.value)}
                  placeholder="150"
                  required
                  className="w-full pl-7 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:border-[#01E3E5] focus:ring-1 focus:ring-[#01E3E5]"
                />
              </div>
              {avgPrices && (
                <button
                  type="button"
                  onClick={() => setDayPassPrice(String(avgPrices.dayPass))}
                  className="text-[11px] font-bold text-[#007678] bg-[#01E3E5]/10 hover:bg-[#01E3E5]/20 border border-[#01E3E5]/30 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer w-full text-center"
                >
                  {dayPassPrice !== '' && Number(dayPassPrice) === avgPrices.dayPass
                    ? `10 km Avg Applied: ₹${avgPrices.dayPass} ✓`
                    : `Suggested (10 km avg): ₹${avgPrices.dayPass}`}
                </button>
              )}
            </div>

            {/* Quarterly Card */}
            <div className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/40 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-slate-900">Quarterly</h3>
                  <p className="text-[11px] text-slate-400">3-month membership bundle</p>
                </div>
                <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md shrink-0">
                  Optional
                </span>
              </div>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-bold">₹</span>
                <input
                  type="number"
                  value={threeMonthPrice}
                  onChange={(e) => setThreeMonthPrice(e.target.value)}
                  placeholder="4999"
                  className="w-full pl-7 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:border-[#01E3E5] focus:ring-1 focus:ring-[#01E3E5]"
                />
              </div>
              {avgPrices && (
                <button
                  type="button"
                  onClick={() => setThreeMonthPrice(String(avgPrices.threeMonth))}
                  className="text-[11px] font-bold text-[#007678] bg-[#01E3E5]/10 hover:bg-[#01E3E5]/20 border border-[#01E3E5]/30 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer w-full text-center"
                >
                  {threeMonthPrice !== '' && Number(threeMonthPrice) === avgPrices.threeMonth
                    ? `10 km Avg Applied: ₹${avgPrices.threeMonth} ✓`
                    : `Suggested (10 km avg): ₹${avgPrices.threeMonth}`}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ============================================================== */}
        {/* CARD 3: LOCATION                                               */}
        {/* ============================================================== */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-xs space-y-4">
          <LocationPickerMap
            latitude={latitude}
            longitude={longitude}
            address={address}
            city={city}
            label="Location"
            helperText="Search or click the map to place the pin."
            onLocationChange={(coords) => {
              setLatitude(coords.latitude);
              setLongitude(coords.longitude);
              if (coords.address && !address) setAddress(coords.address);
              if (coords.city) setCity(coords.city);
            }}
          />
        </div>

        {/* ============================================================== */}
        {/* CARD 4: ABOUT THE GYM                                          */}
        {/* ============================================================== */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">About the gym</h2>
              <p className="text-xs text-slate-500">What members will read on your listing.</p>
            </div>
            <button
              type="button"
              onClick={handleSuggestAnotherTemplate}
              className="text-xs font-bold text-[#008C8E] hover:text-[#006B6D] bg-[#01E3E5]/10 hover:bg-[#01E3E5]/20 px-3.5 py-1.5 rounded-xl border border-[#01E3E5]/35 transition-all cursor-pointer flex items-center space-x-1.5 self-start sm:self-auto"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Suggest another template</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <textarea
              rows={4}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setIsDescriptionManuallyEdited(true);
              }}
              placeholder="Describe your gym, coaching style, and what makes it different..."
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#01E3E5] focus:ring-1 focus:ring-[#01E3E5] leading-relaxed"
            />
            <div className="text-right text-[11px] text-slate-400 font-medium">
              {wordCount} / 250 words
            </div>
          </div>
        </div>

        {/* ============================================================== */}
        {/* CARD 4B: GYM RULES                                             */}
        {/* ============================================================== */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-xs space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Gym rules</h2>
            <p className="text-xs text-slate-500">{gymRulesList.length} selected</p>
          </div>

          {/* Rules Pills */}
          <div className="flex flex-wrap gap-2 pt-1">
            {POPULAR_GYM_RULES.map((rule) => {
              const isSelected = gymRulesList.includes(rule);
              return (
                <button
                  key={rule}
                  type="button"
                  onClick={() => toggleRule(rule)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer flex items-center space-x-1.5 border ${
                    isSelected
                      ? 'bg-[#01E3E5] text-[#060E1E] font-bold border-[#01E3E5]'
                      : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  <span>{isSelected ? '✓' : '+'}</span>
                  <span>{rule}</span>
                </button>
              );
            })}

            {/* Custom Rules rendered as active pills with remove button */}
            {gymRulesList
              .filter((r) => !POPULAR_GYM_RULES.includes(r))
              .map((custom) => (
                <span
                  key={custom}
                  className="px-3 py-1.5 rounded-full text-xs font-bold bg-[#01E3E5] text-[#060E1E] flex items-center space-x-1.5"
                >
                  <span>✓</span>
                  <span>{custom}</span>
                  <button
                    type="button"
                    onClick={() => toggleRule(custom)}
                    className="hover:bg-black/10 rounded-full p-0.5 ml-1 transition-colors cursor-pointer"
                    title="Remove custom rule"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
          </div>

          {/* Add Custom Rule Input Row */}
          <div className="flex items-center gap-2 pt-2">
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
              className="flex-1 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#01E3E5] focus:ring-1 focus:ring-[#01E3E5]"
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

        {/* ============================================================== */}
        {/* CARD 5: FACILITIES & AMENITIES                                 */}
        {/* ============================================================== */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-xs space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Facilities & amenities</h2>
            <p className="text-xs text-slate-500">{facilities.length} selected</p>
          </div>

          {/* Amenities Pills */}
          <div className="flex flex-wrap gap-2 pt-1">
            {POPULAR_FACILITIES.map((facility) => {
              const isSelected = facilities.includes(facility);
              return (
                <button
                  key={facility}
                  type="button"
                  onClick={() => toggleFacility(facility)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer flex items-center space-x-1.5 border ${
                    isSelected
                      ? 'bg-[#01E3E5] text-[#060E1E] font-bold border-[#01E3E5]'
                      : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  <span>{isSelected ? '✓' : '+'}</span>
                  <span>{facility}</span>
                </button>
              );
            })}

            {/* Custom Amenities rendered as active pills with remove button */}
            {facilities
              .filter((f) => !POPULAR_FACILITIES.includes(f))
              .map((custom) => (
                <span
                  key={custom}
                  className="px-3 py-1.5 rounded-full text-xs font-bold bg-[#01E3E5] text-[#060E1E] flex items-center space-x-1.5"
                >
                  <span>✓</span>
                  <span>{custom}</span>
                  <button
                    type="button"
                    onClick={() => toggleFacility(custom)}
                    className="hover:bg-black/10 rounded-full p-0.5 ml-1 transition-colors cursor-pointer"
                    title="Remove custom amenity"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
          </div>

          {/* Add Custom Facility Input Row */}
          <div className="flex items-center gap-2 pt-2">
            <input
              type="text"
              value={customFacility}
              onChange={(e) => setCustomFacility(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustomFacility();
                }
              }}
              placeholder="Add your own, e.g. Olympic lifting platform"
              className="flex-1 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#01E3E5] focus:ring-1 focus:ring-[#01E3E5]"
            />
            <button
              type="button"
              onClick={handleAddCustomFacility}
              className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs"
            >
              Add
            </button>
          </div>
        </div>

        {/* ============================================================== */}
        {/* CARD 6: OPENING HOURS                                          */}
        {/* ============================================================== */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-xs space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Opening hours</h2>
            <p className="text-xs text-slate-500">Add more than one slot per day for split shifts.</p>
          </div>

          <OperatingScheduleManager
            value={openingHours}
            onChange={setOpeningHours}
            layout="rows"
          />
        </div>

        {/* ============================================================== */}
        {/* CARD 7: PHOTOS                                                 */}
        {/* ============================================================== */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Photos</h2>
              <p className="text-xs text-slate-500">The first photo is the listing thumbnail.</p>
            </div>
            <span className="text-xs font-bold text-slate-400">
              {photos.length} added
            </span>
          </div>

          {/* Quick presets 4 dark tiles */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-500">Quick presets</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {PHOTO_PRESETS.map((preset) => {
                const isSelected = photos.includes(preset.url);
                return (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => togglePhotoPreset(preset.url)}
                    className={`relative h-20 rounded-xl overflow-hidden text-left p-3 flex flex-col justify-end transition-all cursor-pointer group border ${
                      isSelected
                        ? 'border-[#01E3E5] ring-2 ring-[#01E3E5]/30'
                        : 'border-slate-800/80 hover:border-slate-700'
                    }`}
                  >
                    <img
                      src={preset.url}
                      alt={preset.name}
                      className="absolute inset-0 w-full h-full object-cover brightness-50 group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="relative z-10 flex items-center justify-between w-full">
                      <span className="text-[11px] font-bold text-white drop-shadow">
                        {preset.name}
                      </span>
                      {isSelected && (
                        <span className="h-4 w-4 rounded-full bg-[#01E3E5] text-[#060E1E] font-bold flex items-center justify-center text-[10px]">
                          ✓
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* File Upload Box */}
          <div className="border border-dashed border-slate-200 rounded-2xl p-6 text-center space-y-3 bg-slate-50/50">
            <p className="text-xs text-slate-500">PNG, JPG or WEBP, up to 10 MB each</p>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={isUploadingFiles}
              onClick={() => fileInputRef.current?.click()}
              className="px-5 py-2.5 bg-[#01E3E5] hover:bg-[#00C8CB] text-[#060E1E] text-xs font-bold rounded-xl transition-all shadow-sm cursor-pointer disabled:opacity-50"
            >
              {isUploadingFiles ? (
                <span className="flex items-center space-x-1.5">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Processing...</span>
                </span>
              ) : (
                'Choose photos'
              )}
            </button>
          </div>

          {/* Manual URL Input */}
          <div className="flex items-center gap-2">
            <input
              type="url"
              value={newPhotoUrl}
              onChange={(e) => setNewPhotoUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddPhotoUrl();
                }
              }}
              placeholder="Or paste a photo URL"
              className="flex-1 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#01E3E5] focus:ring-1 focus:ring-[#01E3E5]"
            />
            <button
              type="button"
              onClick={handleAddPhotoUrl}
              className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs"
            >
              Add URL
            </button>
          </div>

          {/* Thumbnails Gallery */}
          {photos.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3 pt-2">
              {photos.map((url, idx) => (
                <div
                  key={idx}
                  className="relative group rounded-xl overflow-hidden aspect-video border border-slate-200 bg-slate-100 shadow-2xs"
                >
                  <img src={url} alt={`Gym photo ${idx + 1}`} className="w-full h-full object-cover" />
                  {idx === 0 && (
                    <span className="absolute top-1.5 left-1.5 bg-[#01E3E5] text-[#060E1E] text-[9px] font-bold px-1.5 py-0.5 rounded-md shadow">
                      Cover
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemovePhoto(idx)}
                    className="absolute top-1.5 right-1.5 bg-slate-900/80 hover:bg-rose-600 text-white rounded-md p-1 transition-colors opacity-0 group-hover:opacity-100 cursor-pointer"
                    title="Delete photo"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ============================================================== */}
        {/* BOTTOM ACTION BAR                                              */}
        {/* ============================================================== */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-slate-200/80">
          <p className="text-xs text-slate-400 font-medium">
            All fields marked * are required.
          </p>

          <div className="flex items-center space-x-3 self-end sm:self-auto">
            <button
              type="button"
              onClick={() => navigate('/gyms')}
              className="px-4 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => submitWithStatus('DRAFT')}
              className="px-4 py-2.5 border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold rounded-xl transition-all cursor-pointer disabled:opacity-50"
            >
              Save as draft
            </button>

            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-2.5 bg-[#01E3E5] hover:bg-[#00C8CB] text-[#060E1E] text-xs font-bold rounded-xl transition-all shadow-md shadow-[#01E3E5]/20 cursor-pointer disabled:opacity-50 flex items-center space-x-1.5"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Registering...</span>
                </>
              ) : (
                <span>Register gym</span>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
