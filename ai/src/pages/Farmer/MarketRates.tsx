// ai/src/pages/Farmer/MarketRates.tsx  (REPLACE WHOLE FILE)
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, ArrowLeft, MapPin, AlertTriangle, RefreshCw, LocateFixed } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';
import { useAuth } from '../../auth/AuthContext';
import {
  marketService,
  cropName,
  cityName,
  unitLabel,
  money,
  type CityRates,
} from '../../services/market';

const TEXT = {
  en: {
    showing: 'Showing rates for',
    change: 'Change location',
    useLocation: 'Use my current location',
    locating: 'Finding your location...',
    locDenied: 'Location permission was denied. Allow location in your browser or pick a city.',
    locUnsupported: 'Your browser does not support location.',
    locError: 'Could not get your location. Please pick a city manually.',
    locNearest: 'Nearest market city to you:',
    sourceName: 'Punjab Agriculture Marketing Information Service (amis.pk)',
    locFar: 'No Punjab mandi market found near your location. Please pick a city.',
    unsupported: 'Live mandi rates are currently available for Punjab markets only. Please choose a Punjab city.',
    loading: 'Loading live rates...',
    retry: 'Try again',
    error: 'Could not load live market rates. Please check your connection and try again.',
    ratesDate: 'Rates dated',
    source: 'Source',
    stale: 'Live source is unreachable right now. Showing the last rates we received.',
    noMatch: 'No market rates found matching your search.',
    notToday: 'No recent rate available for',
    lastRate: 'No rate today. Last available rate from',
    range: 'Min - Max Range',
    all: 'All',
    grains: 'Grains & Crops',
    veg: 'Vegetables',
    fruits: 'Fruits',
  },
  ur: {
    showing: 'ریٹس دکھائے جا رہے ہیں:',
    change: 'مقام تبدیل کریں',
    useLocation: 'میری موجودہ لوکیشن استعمال کریں',
    locating: 'آپ کی لوکیشن معلوم کی جا رہی ہے...',
    locDenied: 'لوکیشن کی اجازت نہیں ملی۔ براؤزر میں اجازت دیں یا شہر خود منتخب کریں۔',
    locUnsupported: 'آپ کا براؤزر لوکیشن سپورٹ نہیں کرتا۔',
    locError: 'لوکیشن معلوم نہیں ہو سکی۔ شہر خود منتخب کریں۔',
    locNearest: 'آپ کے قریب ترین منڈی شہر:',
    sourceName: 'پنجاب زرعی مارکیٹنگ انفارمیشن سروس (amis.pk)',
    locFar: 'آپ کی لوکیشن کے قریب پنجاب کی کوئی منڈی نہیں ملی۔ شہر خود منتخب کریں۔',
    unsupported: 'تازہ منڈی ریٹس فی الحال صرف پنجاب کی منڈیوں کے لیے دستیاب ہیں۔ براہ کرم پنجاب کا کوئی شہر منتخب کریں۔',
    loading: 'تازہ ریٹس لوڈ ہو رہے ہیں...',
    retry: 'دوبارہ کوشش کریں',
    error: 'تازہ ریٹس لوڈ نہیں ہو سکے۔ انٹرنیٹ چیک کر کے دوبارہ کوشش کریں۔',
    ratesDate: 'ریٹس کی تاریخ',
    source: 'ماخذ',
    stale: 'تازہ ماخذ ابھی دستیاب نہیں۔ آخری موصول شدہ ریٹس دکھائے جا رہے ہیں۔',
    noMatch: 'آپ کی تلاش کے مطابق کوئی ریٹ نہیں ملا۔',
    notToday: 'ان کا حالیہ ریٹ دستیاب نہیں:',
    lastRate: 'آج ریٹ نہیں آیا۔ آخری دستیاب ریٹ بتاریخ',
    range: 'کم سے کم - زیادہ سے زیادہ',
    all: 'تمام',
    grains: 'اناج اور فصلیں',
    veg: 'سبزیاں',
    fruits: 'پھل',
  },
} as const;

type Category = 'all' | 'Grains & Crops' | 'Vegetables' | 'Fruits';

export const MarketRates: React.FC = () => {
  const { language, t } = useLanguage();
  const { user } = useAuth();
  const navigate = useNavigate();
  const L = language === 'en' ? TEXT.en : TEXT.ur; // Punjabi uses Urdu script
  const lang = language as 'en' | 'ur' | 'pa';

  // The city chosen at signup (saved in user.location); Lahore if none saved.
  const homeCity = user?.location?.trim() || 'Lahore';

  const [selectedCity, setSelectedCity] = useState<string>(homeCity);
  const [cityOptions, setCityOptions] = useState<string[]>([]);
  const [rates, setRates] = useState<CityRates | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [locating, setLocating] = useState(false);
  const [locMsg, setLocMsg] = useState<string>('');

  const [category, setCategory] = useState<Category>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // If the profile loads after first render, follow the signup city.
  useEffect(() => {
    setSelectedCity(homeCity);
  }, [homeCity]);

  // City list
  useEffect(() => {
    marketService.getCities().then(setCityOptions).catch(() => setCityOptions([]));
  }, []);

  // Live rates for the selected city
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    marketService
      .getRates(selectedCity)
      .then((data) => {
        if (!cancelled) setRates(data);
      })
      .catch(() => {
        if (!cancelled) {
          setRates(null);
          setFailed(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCity, reloadKey]);

  // "Use my current location": browser GPS -> nearest Punjab mandi city
  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocMsg(L.locUnsupported);
      return;
    }
    setLocating(true);
    setLocMsg(L.locating);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const near = await marketService.getNearestCity(
            pos.coords.latitude,
            pos.coords.longitude
          );
          if (near.city) {
            setSelectedCity(near.city);
            setLocMsg(`${L.locNearest} ${cityName(near.city, lang)} (~${near.distanceKm} km)`);
          } else {
            setLocMsg(L.locFar);
          }
        } catch {
          setLocMsg(L.locError);
        } finally {
          setLocating(false);
        }
      },
      (err) => {
        setLocMsg(err.code === err.PERMISSION_DENIED ? L.locDenied : L.locError);
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  };

  // Make sure the signup city is always in the dropdown, even if unsupported
  const options = useMemo(() => {
    const set = new Set(cityOptions);
    set.add(homeCity);
    set.add(selectedCity);
    return Array.from(set).sort();
  }, [cityOptions, homeCity, selectedCity]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return (rates?.items ?? []).filter(
      (item) =>
        (category === 'all' || item.category === category) &&
        (q === '' ||
          item.name.toLowerCase().includes(q) ||
          cropName(item.id, item.name, lang).includes(searchTerm.trim()))
    );
  }, [rates, category, searchTerm, lang]);

  const categoryLabels: Record<Category, string> = {
    all: L.all,
    'Grains & Crops': L.grains,
    Vegetables: L.veg,
    Fruits: L.fruits,
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
      {/* Top Header */}
      <div className="flex items-center justify-between pb-4 border-b border-[#DDE8DD]">
        <button
          type="button"
          onClick={() => navigate('/farmer/dashboard')}
          className="flex items-center gap-1.5 text-sm font-bold text-[#5F6B63] hover:text-[#2E7D32]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t.back}</span>
        </button>

        <h1 className="w-full text-center text-xl sm:text-2xl font-extrabold text-[#1F2933]">
          💰 {t.marketTitle}
        </h1>
      </div>

      {/* Location bar: signup city by default + change location */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-[#DDE8DD] rounded-2xl px-4 py-3">
        <div className="flex items-center gap-2 text-sm text-[#1F2933]">
          <MapPin className="w-4 h-4 text-[#2E7D32]" />
          <span className="text-[#5F6B63]">{L.showing}</span>
          <span className="font-extrabold">{cityName(selectedCity, lang)}</span>
        </div>

        <div className="flex items-center gap-2">
          {selectedCity !== homeCity && (
            <button
              type="button"
              onClick={() => setSelectedCity(homeCity)}
              className="text-xs font-bold text-[#2E7D32] hover:underline"
            >
              {L.myCity}
            </button>
          )}
          <button
            type="button"
            onClick={useCurrentLocation}
            disabled={locating}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-bold border border-[#2E7D32] text-[#2E7D32] hover:bg-[#E8F5E9] disabled:opacity-60"
          >
            <LocateFixed className="w-4 h-4" />
            {locating ? L.locating : L.useLocation}
          </button>
          <select
            aria-label={L.change}
            value={selectedCity}
            onChange={(e) => setSelectedCity(e.target.value)}
            className="px-4 py-2 bg-white border border-[#DDE8DD] rounded-2xl text-sm font-semibold text-[#1F2933] focus:outline-hidden focus:ring-2 focus:ring-[#2E7D32]"
          >
            {options.map((c) => (
              <option key={c} value={c}>
                {cityName(c, lang)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {locMsg && !locating && (
        <p className="text-xs font-semibold text-[#5F6B63] -mt-4">{locMsg}</p>
      )}

      {/* Search + category chips */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#5F6B63] absolute left-3.5 top-3.5" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t.searchCropPlaceholder}
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#DDE8DD] rounded-2xl text-sm focus:outline-hidden focus:ring-2 focus:ring-[#2E7D32]"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {(Object.keys(categoryLabels) as Category[]).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                category === c
                  ? 'bg-[#2E7D32] text-white border-[#2E7D32]'
                  : 'bg-white text-[#5F6B63] border-[#DDE8DD] hover:border-[#4CAF50]'
              }`}
            >
              {categoryLabels[c]}
            </button>
          ))}
        </div>
      </div>

      {/* Status banners */}
      {rates?.stale && (
        <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3">
          <AlertTriangle className="w-4 h-4" /> {L.stale}
        </div>
      )}

      {/* Rates list */}
      <div className="space-y-4">
        {loading ? (
          <div className="glass-card p-12 text-center rounded-3xl border border-[#DDE8DD] text-[#5F6B63]">
            {L.loading}
          </div>
        ) : failed ? (
          <div className="glass-card p-12 text-center rounded-3xl border border-[#DDE8DD] text-[#5F6B63] space-y-3">
            <p>{L.error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#2E7D32] hover:underline"
            >
              <RefreshCw className="w-4 h-4" /> {L.retry}
            </button>
          </div>
        ) : rates && !rates.supported ? (
          <div className="glass-card p-12 text-center rounded-3xl border border-[#DDE8DD] text-[#5F6B63]">
            {L.unsupported}
          </div>
        ) : filtered.length === 0 ? (
          <div className="glass-card p-12 text-center rounded-3xl border border-[#DDE8DD] text-[#5F6B63]">
            {L.noMatch}
          </div>
        ) : (
          filtered.map((rate) => (
            <div
              key={rate.id}
              className="glass-card rounded-3xl p-6 border border-[#DDE8DD] hover:border-[#4CAF50] shadow-sm transition-all space-y-4 bg-white"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase px-2 py-0.5 rounded-full bg-[#E8F5E9] text-[#2E7D32]">
                      {categoryLabels[rate.category]}
                    </span>
                    <span className="text-xs font-semibold text-[#5F6B63]">
                      📍 {cityName(rates?.city ?? selectedCity, lang)}
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-[#1F2933] mt-1">{cropName(rate.id, rate.name, lang)}</h3>
                </div>

                <div className="text-left sm:text-right">
                  <span className="text-xs text-[#5F6B63]">{unitLabel(rate.unit, lang)}</span>
                  <div className="text-2xl font-extrabold text-[#2E7D32]">
                    {money(rate.modalPrice, lang)}
                  </div>
                </div>
              </div>

              {rate.isOld && rate.rateDate && (
                <div className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5">
                  ⏱ {L.lastRate} {rate.rateDate}
                </div>
              )}

              <div className="bg-[#F8FAF7] p-3 rounded-xl border border-[#DDE8DD] text-xs">
                <span className="text-[#5F6B63]">{L.range}:</span>
                <p className="text-sm font-bold text-[#1F2933] mt-0.5">
                  {money(rate.minPrice, lang)} - {money(rate.maxPrice, lang)}
                </p>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Footer: source, date, crops with no rate today */}
      {rates?.supported && (
        <div className="text-[11px] text-[#5F6B63] space-y-1">
          <p>
            {L.source}: {L.sourceName}
            {rates.ratesDate ? ` · ${L.ratesDate} ${rates.ratesDate}` : ''}
          </p>
          {rates.unavailable.length > 0 && (
            <p>
              {L.notToday}: {rates.unavailable.map((u) => cropName(u.id, u.name, lang)).join(language === 'en' ? ', ' : '، ')}
            </p>
          )}
        </div>
      )}
    </div>
  );
};