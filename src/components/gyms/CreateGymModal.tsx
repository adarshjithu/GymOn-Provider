import { useState, useEffect, useMemo } from 'react';
import {
  X,
  Building2,
  MapPin,
  Phone,
  Sparkles,
  Check,
  AlertCircle,
  Loader2,
  Clock,
  Plus,
} from 'lucide-react';
import { gymService } from '../../api/gymService';
import type { GymItem } from '../../types';
import { LocationPickerMap } from '../common/LocationPickerMap';
import { calculateNearbyAveragePrices } from '../../utils/geoUtils';
import {
  POPULAR_GYM_RULES,
  DEFAULT_GYM_RULES,
  formatGymRules,
} from '../../utils/gymRules';

interface CreateGymModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGymCreated: (gym: GymItem) => void;
  providerId?: string;
}

const AVAILABLE_FACILITIES = [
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
  { name: 'Lockers & Spa', url: 'https://images.unsplash.com/photo-1574680096145-d05b474e2155?auto=format&fit=crop&w=1200&q=80' },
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

export function CreateGymModal({ isOpen, onClose, onGymCreated, providerId }: CreateGymModalProps) {
  const [gymName, setGymName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [dayPassPrice, setDayPassPrice] = useState('');
  const [monthlyPrice, setMonthlyPrice] = useState('');
  const [threeMonthPrice, setThreeMonthPrice] = useState('');
  const [latitude, setLatitude] = useState('12.9716');
  const [longitude, setLongitude] = useState('77.5946');
  const [description, setDescription] = useState('');
  const [gymRulesList, setGymRulesList] = useState<string[]>(DEFAULT_GYM_RULES);
  const [customRule, setCustomRule] = useState('');
  const [rawTemplate, setRawTemplate] = useState('');
  const [templateId, setTemplateId] = useState<number | null>(null);
  const [isDescriptionManuallyEdited, setIsDescriptionManuallyEdited] = useState(false);
  const [isLoadingTemplate, setIsLoadingTemplate] = useState(false);

  // Fetch an unused description template when modal opens
  useEffect(() => {
    if (!isOpen) return;
    let isMounted = true;
    setIsLoadingTemplate(true);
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
      })
      .finally(() => {
        if (isMounted) setIsLoadingTemplate(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen]);

  // Dynamically interpolate template as user types name, address, or city
  useEffect(() => {
    if (!isDescriptionManuallyEdited && rawTemplate) {
      setDescription(interpolateGymDescription(rawTemplate, gymName, address, city));
    }
  }, [gymName, address, city, rawTemplate, isDescriptionManuallyEdited]);

  const handleSuggestAnotherTemplate = async () => {
    setIsLoadingTemplate(true);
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
    } finally {
      setIsLoadingTemplate(false);
    }
  };
  const [facilities, setFacilities] = useState<string[]>([
    'Air Conditioning',
    'Free Weights',
    'Cardio Equipment',
    'Locker Rooms',
  ]);
  const [selectedPhotos, setSelectedPhotos] = useState<string[]>([
    PHOTO_PRESETS[0]!.url,
  ]);
  const [customPhotoUrl, setCustomPhotoUrl] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Average Price Suggestions State (computed from nearest 10 km gyms)
  const [platformGyms, setPlatformGyms] = useState<GymItem[]>([]);

  useEffect(() => {
    if (!isOpen) return;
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
  }, [isOpen]);

  const avgPrices = useMemo(() => {
    return calculateNearbyAveragePrices(platformGyms, latitude, longitude, 10);
  }, [platformGyms, latitude, longitude]);

  const handleApplyAllAverages = () => {
    if (!avgPrices) return;
    setDayPassPrice(String(avgPrices.dayPass));
    setMonthlyPrice(String(avgPrices.monthly));
    setThreeMonthPrice(String(avgPrices.threeMonth));
  };

  if (!isOpen) return null;

  const toggleFacility = (facility: string) => {
    if (facilities.includes(facility)) {
      setFacilities(facilities.filter((f) => f !== facility));
    } else {
      setFacilities([...facilities, facility]);
    }
  };

  const togglePhotoPreset = (url: string) => {
    if (selectedPhotos.includes(url)) {
      if (selectedPhotos.length > 1) {
        setSelectedPhotos(selectedPhotos.filter((p) => p !== url));
      }
    } else {
      setSelectedPhotos([...selectedPhotos, url]);
    }
  };

  const handleAddCustomPhoto = () => {
    if (customPhotoUrl.trim() && !selectedPhotos.includes(customPhotoUrl.trim())) {
      setSelectedPhotos([...selectedPhotos, customPhotoUrl.trim()]);
      setCustomPhotoUrl('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!gymName.trim()) {
      setErrorMessage('Please enter a gym name.');
      return;
    }
    if (!address.trim() || !city.trim()) {
      setErrorMessage('Please enter a valid address and city.');
      return;
    }
    if (!phoneNumber.trim()) {
      setErrorMessage('Please enter a contact phone number.');
      return;
    }
    const dpPrice = Number(dayPassPrice);
    if (isNaN(dpPrice) || dpPrice < 0) {
      setErrorMessage('Please provide a valid day-pass price.');
      return;
    }

    try {
      setIsSubmitting(true);
      const payload = {
        providerId,
        gymName: gymName.trim(),
        address: address.trim(),
        city: city.trim(),
        phoneNumber: phoneNumber.trim(),
        dayPassPrice: dpPrice,
        monthlyMembershipPrice: monthlyPrice ? Number(monthlyPrice) : undefined,
        threeMonthMembershipPrice: threeMonthPrice ? Number(threeMonthPrice) : undefined,
        description: description.trim(),
        gymRules: formatGymRules(gymRulesList),
        descriptionTemplateId: templateId || undefined,
        facilities,
        photos: selectedPhotos,
        gpsLocation: {
          latitude: Number(latitude) || 12.9716,
          longitude: Number(longitude) || 77.5946,
        },
        openingHours: [
          { day: 'Monday - Friday', open: '06:00 AM', close: '10:00 PM', isClosed: false },
          { day: 'Saturday - Sunday', open: '07:00 AM', close: '08:00 PM', isClosed: false },
        ],
      };

      const newGym = await gymService.createGym(payload);
      onGymCreated(newGym);
      onClose();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to submit gym for approval.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white border border-slate-200/90 rounded-3xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200 my-auto">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 shrink-0">
          <div className="flex items-center space-x-3">
            <div className="h-10 w-10 rounded-xl bg-[#01E3E5]/10 border border-[#01E3E5]/25 flex items-center justify-center text-[#008C8E]">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                Add New Gym Facility
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Submit gym details for verification & admin approval
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Approval Notice Banner */}
        <div className="bg-amber-50/70 border-b border-amber-100/80 px-6 py-3 flex items-start space-x-3 text-xs text-amber-800">
          <Clock className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Admin Verification Notice:</span> Newly submitted gyms are reviewed by GYMON Main Admin. Once approved, your gym will automatically go live to customers on the platform.
          </div>
        </div>

        {/* Form Content */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto flex-1 space-y-5">
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center space-x-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Basic Details */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              1. Basic Information
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Gym Name *
                </label>
                <input
                  type="text"
                  required
                  value={gymName}
                  onChange={(e) => setGymName(e.target.value)}
                  placeholder="e.g. FitZone Elite Fitness"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#01E3E5] focus:bg-white transition-all"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Contact Phone Number *
                </label>
                <div className="relative">
                  <Phone className="h-3.5 w-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3.5 py-2.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#01E3E5] focus:bg-white transition-all"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Full Street Address *
                </label>
                <div className="relative">
                  <MapPin className="h-3.5 w-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="12th Main, 4th Block, Koramangala"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3.5 py-2.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#01E3E5] focus:bg-white transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  City *
                </label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Bengaluru"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#01E3E5] focus:bg-white transition-all"
                />
              </div>
            </div>

            {/* Map Location Picker */}
            <div className="pt-2">
              <LocationPickerMap
                latitude={latitude}
                longitude={longitude}
                address={address}
                city={city}
                label="Gym Location (Google Map)"
                helperText="Select or drag the pin to set the exact gym location."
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

          {/* Pricing Section */}
          <div className="space-y-4 pt-2 border-t border-slate-100">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                2. Membership & Pass Pricing
              </h4>
              {avgPrices && (
                <div className="flex items-center space-x-2">
                  <span className="text-[10px] text-[#007678] font-semibold hidden sm:inline bg-[#01E3E5]/10 px-2 py-0.5 rounded border border-[#01E3E5]/30">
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
              <div className="bg-emerald-50/40 border border-emerald-100/80 rounded-xl p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800">
                    1-Day Pass (₹) *
                  </label>
                  <span className="text-[9px] font-bold text-emerald-600 bg-emerald-100/60 px-1.5 py-0.5 rounded">
                    Required
                  </span>
                </div>
                <div className="relative">
                  <span className="text-slate-400 font-bold text-xs absolute left-3 top-1/2 -translate-y-1/2">₹</span>
                  <input
                    type="number"
                    required
                    min="0"
                    value={dayPassPrice}
                    onChange={(e) => setDayPassPrice(e.target.value)}
                    placeholder={avgPrices ? `e.g. ${avgPrices.dayPass}` : '150'}
                    className="w-full bg-white border border-slate-200 rounded-lg pl-7 pr-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-[#01E3E5]"
                  />
                </div>
                {avgPrices && (
                  <div className="flex justify-end pt-0.5">
                    <button
                      type="button"
                      onClick={() => setDayPassPrice(String(avgPrices.dayPass))}
                      className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer ${
                        dayPassPrice !== '' && Number(dayPassPrice) === avgPrices.dayPass
                          ? 'bg-[#01E3E5]/25 text-[#006B6D]'
                          : 'bg-[#01E3E5]/10 hover:bg-[#01E3E5]/20 text-[#008C8E] border border-[#01E3E5]/30 active:scale-95'
                      }`}
                      title="Click to apply suggested average"
                    >
                      <Sparkles className="h-2.5 w-2.5 text-[#008C8E]" />
                      <span>
                        {dayPassPrice !== '' && Number(dayPassPrice) === avgPrices.dayPass
                          ? `Avg: ₹${avgPrices.dayPass} ✓`
                          : `Suggest: ₹${avgPrices.dayPass}`}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">
                    Monthly Pass (₹)
                  </label>
                  <span className="text-[9px] font-medium text-slate-400">
                    Monthly
                  </span>
                </div>
                <div className="relative">
                  <span className="text-slate-400 font-bold text-xs absolute left-3 top-1/2 -translate-y-1/2">₹</span>
                  <input
                    type="number"
                    min="0"
                    value={monthlyPrice}
                    onChange={(e) => setMonthlyPrice(e.target.value)}
                    placeholder={avgPrices ? `e.g. ${avgPrices.monthly}` : '1499'}
                    className="w-full bg-white border border-slate-200 rounded-lg pl-7 pr-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-[#01E3E5]"
                  />
                </div>
                {avgPrices && (
                  <div className="flex justify-end pt-0.5">
                    <button
                      type="button"
                      onClick={() => setMonthlyPrice(String(avgPrices.monthly))}
                      className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer ${
                        monthlyPrice !== '' && Number(monthlyPrice) === avgPrices.monthly
                          ? 'bg-[#01E3E5]/25 text-[#006B6D]'
                          : 'bg-[#01E3E5]/10 hover:bg-[#01E3E5]/20 text-[#008C8E] border border-[#01E3E5]/30 active:scale-95'
                      }`}
                      title="Click to apply suggested average"
                    >
                      <Sparkles className="h-2.5 w-2.5 text-[#008C8E]" />
                      <span>
                        {monthlyPrice !== '' && Number(monthlyPrice) === avgPrices.monthly
                          ? `Avg: ₹${avgPrices.monthly} ✓`
                          : `Suggest: ₹${avgPrices.monthly}`}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">
                    3-Month Pass (₹)
                  </label>
                  <span className="text-[9px] font-bold text-[#008C8E] bg-[#01E3E5]/10 px-1.5 py-0.5 rounded">
                    Quarterly
                  </span>
                </div>
                <div className="relative">
                  <span className="text-slate-400 font-bold text-xs absolute left-3 top-1/2 -translate-y-1/2">₹</span>
                  <input
                    type="number"
                    min="0"
                    value={threeMonthPrice}
                    onChange={(e) => setThreeMonthPrice(e.target.value)}
                    placeholder={avgPrices ? `e.g. ${avgPrices.threeMonth}` : '3999'}
                    className="w-full bg-white border border-slate-200 rounded-lg pl-7 pr-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-[#01E3E5]"
                  />
                </div>
                {avgPrices && (
                  <div className="flex justify-end pt-0.5">
                    <button
                      type="button"
                      onClick={() => setThreeMonthPrice(String(avgPrices.threeMonth))}
                      className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer ${
                        threeMonthPrice !== '' && Number(threeMonthPrice) === avgPrices.threeMonth
                          ? 'bg-[#01E3E5]/25 text-[#006B6D]'
                          : 'bg-[#01E3E5]/10 hover:bg-[#01E3E5]/20 text-[#008C8E] border border-[#01E3E5]/30 active:scale-95'
                      }`}
                      title="Click to apply suggested average"
                    >
                      <Sparkles className="h-2.5 w-2.5 text-[#008C8E]" />
                      <span>
                        {threeMonthPrice !== '' && Number(threeMonthPrice) === avgPrices.threeMonth
                          ? `Avg: ₹${avgPrices.threeMonth} ✓`
                          : `Suggest: ₹${avgPrices.threeMonth}`}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Facilities */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              3. Available Facilities & Equipment
            </h4>
            <div className="flex flex-wrap gap-2">
              {AVAILABLE_FACILITIES.map((facility) => {
                const isSelected = facilities.includes(facility);
                return (
                  <button
                    type="button"
                    key={facility}
                    onClick={() => toggleFacility(facility)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all flex items-center space-x-1.5 ${
                      isSelected
                        ? 'bg-[#01E3E5]/15 border border-[#01E3E5] text-[#007678]'
                        : 'bg-slate-50 border border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                    <span>{facility}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center space-x-2 pt-1">
              <input
                type="url"
                value={customPhotoUrl}
                onChange={(e) => setCustomPhotoUrl(e.target.value)}
                placeholder="Or paste an image URL..."
                className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-[#01E3E5]"
              />
              <button
                type="button"
                onClick={handleAddCustomPhoto}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center space-x-1"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add URL</span>
              </button>
            </div>
          </div>

          {/* Description */}
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 block">
                Gym Description & Highlights
              </label>
              <button
                type="button"
                onClick={handleSuggestAnotherTemplate}
                disabled={isLoadingTemplate}
                className="inline-flex items-center space-x-1 text-[11px] font-semibold text-[#008C8E] hover:text-[#006B6D] disabled:opacity-50 transition-colors px-2 py-0.5 rounded-md hover:bg-[#01E3E5]/10"
                title="Generate another unused description template"
              >
                <Sparkles className={`w-3.5 h-3.5 ${isLoadingTemplate ? 'animate-spin' : ''}`} />
                <span>{isLoadingTemplate ? 'Loading...' : 'Suggest Another'}</span>
              </button>
            </div>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setIsDescriptionManuallyEdited(true);
              }}
              placeholder="Modern fitness center equipped with imported equipment, certified trainers, and clean locker rooms..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#01E3E5] focus:bg-white transition-all"
            />
            <p className="text-[11px] text-slate-400">
              ✨ Pre-filled with an unused template personalized to your gym. Editable at any time.
            </p>
          </div>

          {/* Gym Rules */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Gym Rules
              </h4>
              <span className="text-[11px] text-slate-400 font-medium">
                {gymRulesList.length} selected
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {POPULAR_GYM_RULES.map((rule) => {
                const isSelected = gymRulesList.includes(rule);
                return (
                  <button
                    type="button"
                    key={rule}
                    onClick={() =>
                      setGymRulesList((prev) =>
                        prev.includes(rule) ? prev.filter((r) => r !== rule) : [...prev, rule]
                      )
                    }
                    className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-all flex items-center space-x-1.5 border ${
                      isSelected
                        ? 'bg-[#01E3E5] border-[#01E3E5] text-[#060E1E] font-bold'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>{isSelected ? '✓' : '+'}</span>
                    <span>{rule}</span>
                  </button>
                );
              })}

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
                      onClick={() =>
                        setGymRulesList((prev) => prev.filter((r) => r !== custom))
                      }
                      className="hover:bg-black/10 rounded-full p-0.5 ml-1 transition-colors cursor-pointer"
                      title="Remove custom rule"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={customRule}
                onChange={(e) => setCustomRule(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const trimmed = customRule.trim();
                    if (trimmed && !gymRulesList.includes(trimmed)) {
                      setGymRulesList((prev) => [...prev, trimmed]);
                    }
                    setCustomRule('');
                  }
                }}
                placeholder="Add your own, e.g. Keep bags in lockers"
                className="flex-1 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#01E3E5]"
              />
              <button
                type="button"
                onClick={() => {
                  const trimmed = customRule.trim();
                  if (trimmed && !gymRulesList.includes(trimmed)) {
                    setGymRulesList((prev) => [...prev, trimmed]);
                  }
                  setCustomRule('');
                }}
                className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs"
              >
                Add
              </button>
            </div>
          </div>

          {/* Photos */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              4. Photos Preview
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {PHOTO_PRESETS.map((preset) => {
                const isSelected = selectedPhotos.includes(preset.url);
                return (
                  <div
                    key={preset.name}
                    onClick={() => togglePhotoPreset(preset.url)}
                    className={`relative rounded-xl overflow-hidden border-2 cursor-pointer transition-all group aspect-video ${
                      isSelected ? 'border-[#01E3E5] ring-2 ring-[#01E3E5]/30' : 'border-transparent opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={preset.url}
                      alt={preset.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-black/60 px-2 py-1 text-[10px] text-white font-medium truncate">
                      {preset.name}
                    </div>
                    {isSelected && (
                      <div className="absolute top-1.5 right-1.5 h-4 w-4 rounded-full bg-[#01E3E5] text-[#060E1E] flex items-center justify-center">
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex items-center space-x-2 pt-1">
              <input
                type="url"
                value={customPhotoUrl}
                onChange={(e) => setCustomPhotoUrl(e.target.value)}
                placeholder="Or paste an image URL..."
                className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-[#01E3E5]"
              />
              <button
                type="button"
                onClick={handleAddCustomPhoto}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center space-x-1"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add URL</span>
              </button>
            </div>
          </div>
        </form>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleSubmit}
            className="px-5 py-2.5 rounded-xl bg-[#01E3E5] hover:bg-[#00C8CB] text-[#060E1E] text-xs font-bold shadow-md shadow-[#01E3E5]/25 cursor-pointer flex items-center space-x-2 disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Submitting for Approval...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Submit Gym for Approval</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
