// English and Arabic copy, and locale-aware formatting. Arabic copy follows the design
// canvas where it exists (navigation, course page, file types); digits stay Western (0–9)
// in both languages, and codes, years and sizes are isolated with <bdi> in the markup.
// Stored college and department values stay in English; only labels are translated.

export const LANGS = ['en', 'ar'];
let current = 'en';
export const lang = () => current;
export const setLang = (l) => { current = LANGS.includes(l) ? l : 'en'; };
export const isRtl = () => current === 'ar';

const en = {
  'brand.tagline': 'Past exams and lecture notes for QU students, one search away.',
  'nav.main': 'Main',
  'nav.home': 'Home',
  'nav.archive': 'Archive',
  'nav.saved': 'Saved',
  'nav.contribute': 'Contribute',
  'nav.skip': 'Skip to content',
  'nav.toArabic': 'Switch to Arabic',
  'nav.toEnglish': 'Switch to English',
  'nav.toNight': 'Switch to Night theme',
  'nav.toPaper': 'Switch to Paper theme',
  'search.label': 'Search courses and files',
  'search.placeholder': 'Search courses and files',
  'home.hint': 'Type a QU course code, like {code}, to find its past exams and notes.',
  'home.mostDownloaded': 'Most downloaded',
  'home.allTime': 'All time',
  'home.recent': 'Recently added',
  'home.seeAll': 'See all',
  'home.seeAllTop': 'See all most downloaded files',
  'home.seeAllRecent': 'See all recently added files',
  'home.empty': 'No files yet. Be the first to share one.',
  'file.download': 'Download {title}, {format}, {size}',
  'footer.about': 'About Masdar',
  'footer.contact': 'Contact',
  'footer.kofi': 'Support on Ko-fi',
  'footer.disclaimer': 'An independent student project, not affiliated with or endorsed by Qatar University.',
  'footer.copy': '© {year} Masdar',
  'error.load': 'Couldn’t load this page. Check your connection and try again.',
  'error.retry': 'Try again',
  'notFound.title': 'Page not found',
  'notFound.body': 'This page doesn’t exist, or it moved.',
  'notFound.home': 'Go to Home',
  'soon.title': 'Coming in the next step of the redesign',
  'type.exam': 'Exam', 'type.lecture-notes': 'Notes', 'type.assignment': 'Assignment', 'type.solution': 'Solution', 'type.other': 'Other',
  'types.exam': 'Exams', 'types.lecture-notes': 'Lecture notes', 'types.assignment': 'Assignments', 'types.solution': 'Solutions', 'types.other': 'Other',
  'semester.fall': 'Fall', 'semester.spring': 'Spring', 'semester.summer': 'Summer',
};

const ar = {
  'brand.tagline': 'الامتحانات السابقة وملاحظات المحاضرات لطلاب جامعة قطر، ببحث واحد.',
  'nav.main': 'التنقل الرئيسي',
  'nav.home': 'الرئيسية',
  'nav.archive': 'الأرشيف',
  'nav.saved': 'المحفوظات',
  'nav.contribute': 'ساهم',
  'nav.skip': 'انتقل إلى المحتوى',
  'nav.toArabic': 'التبديل إلى العربية',
  'nav.toEnglish': 'التبديل إلى الإنجليزية',
  'nav.toNight': 'التبديل إلى الوضع الليلي',
  'nav.toPaper': 'التبديل إلى الوضع الورقي',
  'search.label': 'ابحث عن مقرر أو ملف',
  'search.placeholder': 'ابحث عن مقرر أو ملف',
  'home.hint': 'اكتب رمز مقرر في جامعة قطر، مثل {code}، لتجد امتحاناته السابقة وملاحظاته.',
  'home.mostDownloaded': 'الأكثر تحميلًا',
  'home.allTime': 'منذ البداية',
  'home.recent': 'أضيف مؤخرًا',
  'home.seeAll': 'عرض الكل',
  'home.seeAllTop': 'عرض كل الملفات الأكثر تحميلًا',
  'home.seeAllRecent': 'عرض كل الملفات المضافة مؤخرًا',
  'home.empty': 'لا توجد ملفات بعد. كن أول من يشارك ملفًا.',
  'file.download': 'تحميل {title}، {format}، {size}',
  'footer.about': 'عن مصدر',
  'footer.contact': 'تواصل معنا',
  'footer.kofi': 'ادعمنا على Ko-fi',
  'footer.disclaimer': 'مشروع طلابي مستقل، غير تابع لجامعة قطر ولا معتمد منها.',
  'footer.copy': '© {year} مصدر',
  'error.load': 'تعذّر تحميل هذه الصفحة. تحقق من اتصالك وحاول مجددًا.',
  'error.retry': 'حاول مجددًا',
  'notFound.title': 'الصفحة غير موجودة',
  'notFound.body': 'هذه الصفحة غير موجودة، أو نُقلت.',
  'notFound.home': 'اذهب إلى الرئيسية',
  'soon.title': 'تأتي في الخطوة التالية من إعادة التصميم',
  'type.exam': 'امتحان', 'type.lecture-notes': 'ملاحظات', 'type.assignment': 'واجب', 'type.solution': 'حل', 'type.other': 'أخرى',
  'types.exam': 'الامتحانات', 'types.lecture-notes': 'ملاحظات المحاضرات', 'types.assignment': 'الواجبات', 'types.solution': 'الحلول', 'types.other': 'أخرى',
  'semester.fall': 'خريف', 'semester.spring': 'ربيع', 'semester.summer': 'صيف',
};

const DICT = { en, ar };

export function t(key, params = {}) {
  const s = DICT[current][key] ?? en[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (params[k] ?? ''));
}

// Locale with Western digits for Arabic.
const loc = () => (current === 'ar' ? 'ar-u-nu-latn' : 'en');

// "132 downloads" / "132 تحميلًا" with proper Arabic plural forms.
const AR_DOWNLOADS = { zero: '{n} تحميل', one: 'تحميل واحد', two: 'تحميلان', few: '{n} تحميلات', many: '{n} تحميلًا', other: '{n} تحميل' };
const AR_FILES = { zero: 'لا ملفات', one: 'ملف واحد', two: 'ملفان', few: '{n} ملفات', many: '{n} ملفًا', other: '{n} ملف' };
const EN_PLURAL = { downloads: ['{n} download', '{n} downloads'], files: ['{n} file', '{n} files'] };

export function plural(kind, n) {
  n = Number(n) || 0;
  if (current === 'ar') {
    const form = n === 0 ? 'zero' : new Intl.PluralRules('ar').select(n);
    return ({ downloads: AR_DOWNLOADS, files: AR_FILES })[kind][form].replace('{n}', n.toLocaleString(loc()));
  }
  return EN_PLURAL[kind][n === 1 ? 0 : 1].replace('{n}', n.toLocaleString('en'));
}

export function relativeDay(date) {
  const d = new Date(date);
  if (isNaN(d)) return '';
  const days = Math.round((startOfDay(new Date()) - startOfDay(d)) / 86400000);
  if (days < 7) {
    const s = new Intl.RelativeTimeFormat(loc(), { numeric: 'auto' }).format(-days, 'day');
    return current === 'ar' ? s : s.charAt(0).toUpperCase() + s.slice(1);
  }
  return new Intl.DateTimeFormat(loc(), { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
}
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export function fileSize(bytes) {
  const b = Number(bytes) || 0;
  if (!b) return '';
  if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

export function fileFormat(name = '', url = '') {
  const m = /\.([a-z0-9]{2,5})(?:$|\?)/i.exec(name) || /\.([a-z0-9]{2,5})(?:$|\?)/i.exec(url);
  return m ? m[1].toUpperCase() : 'LINK';
}

export const typeLabel = (type) => t(`type.${type}`) || type;
export const typesLabel = (type) => t(`types.${type}`) || type;
export function semesterLabel(semester) {
  const key = String(semester || '').toLowerCase();
  return ['fall', 'spring', 'summer'].includes(key) ? t(`semester.${key}`) : (semester || '');
}
