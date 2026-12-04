// ai/src/services/market.ts  (REPLACE WHOLE FILE)
// Live market data comes from the Agralyticx server (/api/market/*),
// which reads the Punjab Govt AMIS website. No hardcoded prices here.

const API_BASE = 'http://localhost:5000/api';

export interface MarketRate {
  id: number;
  name: string;
  category: 'Grains & Crops' | 'Vegetables' | 'Fruits';
  unit: string;
  minPrice: number;
  maxPrice: number;
  modalPrice: number;
  rateDate?: string; // date AMIS published this rate (DD-MM-YYYY)
  isOld?: boolean; // true = no rate today, this is the last known rate
}

export interface CityRates {
  city: string;
  supported: boolean;
  message?: string;
  source?: string;
  ratesDate?: string | null; // date AMIS published these rates (DD-MM-YYYY)
  fetchedAt?: string;
  stale?: boolean; // true if AMIS was unreachable and we show the last good copy
  items: MarketRate[];
  unavailable: { id: number; name: string }[]; // no recent rate at all
}

export interface NearestCity {
  city: string | null;
  distanceKm?: number;
  message?: string;
}

class MarketService {
  public async getCities(): Promise<string[]> {
    const res = await fetch(`${API_BASE}/market/cities`);
    if (!res.ok) throw new Error('Could not load cities');
    const data = await res.json();
    return data.cities as string[];
  }

  public async getNearestCity(lat: number, lon: number): Promise<NearestCity> {
    const res = await fetch(`${API_BASE}/market/nearest?lat=${lat}&lon=${lon}`);
    if (!res.ok) throw new Error('Could not find nearest city');
    return (await res.json()) as NearestCity;
  }

  public async getRates(city: string): Promise<CityRates> {
    const res = await fetch(
      `${API_BASE}/market/rates?city=${encodeURIComponent(city)}`
    );
    if (!res.ok) throw new Error('Could not load market rates');
    return (await res.json()) as CityRates;
  }
}

export const marketService = new MarketService();

// ---------------------------------------------------------------------------
// Urdu / Punjabi (Shahmukhi) names for AMIS commodities, cities and units.
// Keys are AMIS commodity ids. Anything missing falls back to the English name.
// ---------------------------------------------------------------------------

type Lang = 'en' | 'ur' | 'pa';

const CROP_UR: Record<number, string> = {
  // Grains & crops
  1: 'گندم', 3: 'باسمتی چاول سپر (نیا)', 4: 'چاول (اری)', 5: 'دھان باسمتی', 6: 'دھان (اری)',
  7: 'چینی', 8: 'سفید چنا باریک', 9: 'کالا چنا باریک', 10: 'دال چنا (باریک)', 11: 'مونگ',
  12: 'مونگ دال کوری', 13: 'ماش', 14: 'ماش دال (درآمدی) دھلی ہوئی', 15: 'مسور ثابت (مقامی)',
  16: 'مسور دال (مقامی) باریک', 17: 'مکئی', 18: 'باجرہ', 19: 'جوار', 20: 'توریا',
  29: 'لال مرچ ثابت (خشک)', 49: 'پھٹی (کپاس)', 50: 'بنولہ', 51: 'بنولہ کھل', 52: 'ہرا چارہ',
  53: 'توڑی', 57: 'باسمتی چاول سپر (پرانا)', 58: 'باسمتی چاول (385)', 63: 'مونگ پھلی',
  65: 'گڑ', 66: 'ماش دال (مقامی)', 67: 'سفید چنا (درآمدی) موٹا', 70: 'مسور ثابت (درآمدی)',
  72: 'مسور دال (درآمدی) موٹی', 99: 'بیسن', 112: 'دھان کائنات', 113: 'چاول کائنات (نیا)',
  116: 'سورج مکھی', 117: 'کینولا', 118: 'تل', 122: 'سرسوں کا بیج', 125: 'گنا',
  127: 'شکر', 138: 'جو', 142: 'دال چنا (موٹی)', 143: 'ماش دال (درآمدی) بغیر دھلی',
  144: 'کالا چنا موٹا', 145: 'چاول کائنات (پرانا)',
  // Vegetables
  21: 'آلو (تازہ)', 22: 'آلو (سٹور)', 23: 'پیاز', 24: 'لہسن (چائنہ)', 25: 'ادرک (چائنہ)',
  26: 'ٹماٹر', 27: 'پالک', 28: 'بینگن', 30: 'بھنڈی', 31: 'کریلا', 32: 'ٹنڈا دیسی',
  33: 'پیٹھا', 34: 'پھول گوبھی', 35: 'مٹر', 36: 'شلغم', 37: 'مولی', 38: 'گاجر',
  64: 'بند گوبھی', 68: 'ادرک (تھائی)', 73: 'لہسن (مقامی)', 74: 'کھیرا', 84: 'ہری مرچ',
  85: 'شملہ مرچ', 102: 'لوکی (کدو)', 103: 'گھیا توری', 105: 'میتھی', 106: 'مونگرے',
  107: 'اروی', 108: 'ساگ سرسوں', 109: 'گاجر (چائنہ)', 114: 'دھنیا', 115: 'پودینہ',
  123: 'ثابت ہلدی', 126: 'چھولیا', 129: 'ہرا پیاز', 130: 'بتھو', 134: 'آلو (شوگر فری)',
  135: 'ٹنڈے', 136: 'چقندر', 137: 'سنگھاڑا',
  // Fruits
  39: 'سیب کالا کولو (پہاڑی)', 40: 'سیب (گولڈن)', 41: 'سیب (امری)', 42: 'کیلا (درجن)',
  43: 'امرود', 44: 'مالٹا (100 عدد)', 45: 'کینو (100 عدد)', 46: 'انار (قندھاری)',
  47: 'انگور (دیگر)', 48: 'آم (چونسہ)', 55: 'آم (دسہری)', 56: 'آم (سندھڑی)',
  59: 'انار (بدانہ)', 60: 'مسمی (100 عدد)', 61: 'چکوترہ (100 عدد)', 62: 'آم (انور رٹول)',
  75: 'خربوزہ', 76: 'تربوز', 77: 'سیب کالا کولو (مدنی)', 78: 'آم (مالدہ)', 79: 'لیچی',
  80: 'سٹرابیری', 81: 'کھجور (اصیل)', 82: 'سیب (گچھا)', 83: 'لیموں (دیگر)', 86: 'لیموں (دیسی)',
  87: 'لیموں (چائنہ)', 88: 'آڑو', 89: 'آڑو (سپیشل)', 90: 'آلو بخارا', 91: 'آم (سہارنی)',
  92: 'آم (دیسی)', 93: 'خوبانی (پیلی)', 94: 'خوبانی (سفید)', 95: 'انار (دیسی)',
  96: 'انگور (گولا)', 97: 'انگور (سندیخانی)', 98: 'ناشپاتی', 100: 'میٹھا خربوزہ',
  101: 'میٹھا خربوزہ (شیریں)', 104: 'جامن', 110: 'جاپانی پھل', 111: 'شکر قندی', 119: 'بیر',
  120: 'ناریل', 124: 'پپیتا', 128: 'فروٹر (100 عدد)', 140: 'لوکاٹ', 141: 'کھجور (ایرانی)',
};

// Punjabi (Shahmukhi) differs from Urdu for a few common crops; others reuse Urdu.
const CROP_PA_OVERRIDE: Record<number, string> = {
  1: 'کنک', 17: 'مکی', 49: 'پھٹی (کپاہ)', 125: 'کماد', 63: 'مونگ پھلی',
};

const CITY_UR: Record<string, string> = {
  Lahore: 'لاہور', Faisalabad: 'فیصل آباد', Gujranwala: 'گوجرانوالہ', Okara: 'اوکاڑہ',
  Sargodha: 'سرگودھا', Rawalpindi: 'راولپنڈی', Multan: 'ملتان', 'Rahim Yar Khan': 'رحیم یار خان',
  Bhakkar: 'بھکر', Kasur: 'قصور', Sahiwal: 'ساہیوال', Vehari: 'وہاڑی', Burewala: 'بورے والا',
  Layyah: 'لیہ', Gujrat: 'گجرات', Khanewal: 'خانیوال', Muzaffargarh: 'مظفرگڑھ',
  Bahawalpur: 'بہاولپور', 'Toba Tek Singh': 'ٹوبہ ٹیک سنگھ', Bahawalnagar: 'بہاولنگر',
  Lodhran: 'لودھراں', Pakpattan: 'پاکپتن', Jhang: 'جھنگ', Sheikhupura: 'شیخوپورہ',
  Sialkot: 'سیالکوٹ', 'Dera Ghazi Khan': 'ڈیرہ غازی خان', Chakwal: 'چکوال', Jhelum: 'جہلم',
  Mianwali: 'میانوالی', Narowal: 'نارووال', Hafizabad: 'حافظ آباد', Chiniot: 'چنیوٹ',
  'Nankana Sahib': 'ننکانہ صاحب', 'Mandi Bahauddin': 'منڈی بہاؤالدین', Khushab: 'خوشاب',
  Rajanpur: 'راجن پور', Attock: 'اٹک', Kamoke: 'کامونکی', Wazirabad: 'وزیر آباد',
  Daska: 'ڈسکہ', Gojra: 'گوجرہ', Kamalia: 'کمالیہ', Jaranwala: 'جڑانوالہ',
  Chistian: 'چشتیاں', Mailsi: 'میلسی',
};

export function cropName(id: number, englishName: string, lang: Lang): string {
  if (lang === 'en') return englishName;
  if (lang === 'pa' && CROP_PA_OVERRIDE[id]) return CROP_PA_OVERRIDE[id];
  return CROP_UR[id] ?? englishName;
}

export function cityName(city: string, lang: Lang): string {
  if (lang === 'en') return city;
  return CITY_UR[city] ?? city;
}

// Unit text as shown on a card, e.g. "per 40 kg (Maund)" / "فی 40 کلو (من)"
export function unitLabel(unit: string, lang: Lang): string {
  if (lang === 'en') return `per ${unit}`;
  if (unit.startsWith('40 kg')) return 'فی 40 کلو (من)';
  if (unit === 'dozen') return 'فی درجن';
  if (unit === '100 pcs') return 'فی 100 عدد';
  return `فی ${unit}`;
}

export function money(amount: number, lang: Lang): string {
  const n = amount.toLocaleString('en-US');
  return lang === 'en' ? `Rs. ${n}` : `${n} روپے`;
}