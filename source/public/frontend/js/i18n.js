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
  'common.cancel': 'Cancel',
  'common.close': 'Close',
  'common.back': 'Back',
  'common.breadcrumb': 'Breadcrumb',
  'common.more': 'More',
  'course.files': '{n}',
  'course.lastAdded': 'last added {when}',
  'course.save': 'Save',
  'course.saved': 'Saved',
  'course.share': 'Share',
  'course.addFile': 'Add a file',
  'course.fileTypes': 'File types',
  'course.all': 'All',
  'course.year': 'Year',
  'course.allYears': 'All years',
  'course.download': 'Download',
  'course.moreFor': 'More for {title}: helpful, share, report',
  'course.shareFile': 'Share {title}',
  'course.reportFile': 'Report a problem with {title}',
  'course.emptyTitle': 'No files for this course yet',
  'course.emptyBody': 'It shows up only in search until someone adds a file. An old exam, notes or a solution all count.',
  'course.emptyCta': 'Add the first file',
  'course.emptyShare': 'Know someone who took it? Share this page in your group.',
  'course.noneTitle': 'No course {code} on Masdar yet',
  'course.noneBody': 'Nobody has added it yet. If you have material for it, share a file, or ask for the course to be added.',
  'course.coursesIn': 'Courses in {dept}',
  'course.savedToast': 'Saved on this device',
  'course.unsavedToast': 'Removed from Saved',
  'course.noFilesForYear': 'No files of this type for that year.',
  'helpful.label': 'Helped',
  'helpful.mark': 'Mark as helpful',
  'helpful.count': '{n} students found it helpful',
  'helpful.none': 'Be the first to say it helped',
  'helpful.thanks': 'Thanks, marked as helpful',
  'share.title': 'Share with your group',
  'share.whatsapp': 'Share to WhatsApp',
  'share.copy': 'Copy link',
  'share.copied': 'Link copied',
  'share.more': 'More options',
  'share.free': 'free on Masdar',
  'share.sub': 'WhatsApp or copy the link',
  'report.title': 'What is wrong?',
  'report.label': 'Report a problem',
  'report.wrong-course': 'Wrong course or type',
  'report.broken': 'File is broken or empty',
  'report.copyright': 'Copyright problem',
  'report.other': 'Something else',
  'report.details': 'Details (optional)',
  'report.send': 'Send report',
  'report.sent': 'Report sent. A moderator will check it.',
  'actions.download': 'Download',
  'error.bad_reason': 'Choose what is wrong.',
  'error.note_too_long': 'Details can be at most 500 characters.',
  'error.not_found': 'This file is no longer on Masdar.',
  'error.rate': 'Too many tries. Please wait a little and try again.',
  'error.network': 'Couldn’t reach Masdar. Check your connection and try again.',
  'search.title': 'Search',
  'search.clear': 'Clear search',
  'search.results': '{n} results',
  'search.oneResult': '1 result',
  'search.courses': 'Courses',
  'search.files': 'Files',
  'search.bestMatch': 'best match',
  'search.hint': 'Type a course code like {code}, a course name or a file title.',
  'search.noneTitle': 'Nothing matches “{q}”',
  'search.noneBody': 'No file or course with that name or code is on Masdar yet. If you have material for it, share it.',
  'search.shareFor': 'Share a file for {code}',
  'search.shareFile': 'Share a file',
  'search.request': 'Request the course',
  'search.allDownloads': 'Most downloaded',
  'search.allRecent': 'Recently added',
  'archive.title': 'Archive',
  'archive.intro': 'Colleges, departments and courses that have files. A course with no files yet is found through search.',
  'archive.departments': '{n} departments',
  'archive.oneDepartment': '1 department',
  'archive.courses': '{n} courses',
  'archive.oneCourse': '1 course',
  'archive.coursesWithFiles': '{n} courses with files',
  'archive.missingTitle': 'College missing?',
  'archive.missingBody': 'It appears once one of its courses has a file.',
  'archive.shareFirst': 'Share the first file',
  'saved.title': 'Saved',
  'saved.intro': 'Saved on this device only. No account, nothing to sign in to.',
  'saved.new': '{n} new',
  'saved.emptyTitle': 'Nothing saved yet',
  'saved.empty': 'Tap Save on a course page to keep it here. New files show a count until you open the course.',
  'saved.browse': 'Browse the archive',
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
  'common.cancel': 'إلغاء',
  'common.close': 'إغلاق',
  'common.back': 'رجوع',
  'common.breadcrumb': 'مسار التصفح',
  'common.more': 'المزيد',
  'course.files': '{n}',
  'course.lastAdded': 'آخر إضافة {when}',
  'course.save': 'حفظ',
  'course.saved': 'محفوظ',
  'course.share': 'مشاركة',
  'course.addFile': 'أضف ملفًا',
  'course.fileTypes': 'أنواع الملفات',
  'course.all': 'الكل',
  'course.year': 'السنة',
  'course.allYears': 'كل السنوات',
  'course.download': 'تحميل',
  'course.moreFor': 'المزيد: أفادني، مشاركة، إبلاغ ({title})',
  'course.shareFile': 'مشاركة {title}',
  'course.reportFile': 'الإبلاغ عن مشكلة في {title}',
  'course.emptyTitle': 'لا توجد ملفات لهذا المقرر بعد',
  'course.emptyBody': 'يظهر في البحث فقط حتى يضيف أحدهم ملفًا. امتحان قديم أو ملاحظات أو حل، كلها تفيد.',
  'course.emptyCta': 'أضف أول ملف',
  'course.emptyShare': 'تعرف من درس هذا المقرر؟ شارك هذه الصفحة في مجموعتك.',
  'course.noneTitle': 'لا يوجد مقرر {code} على مصدر بعد',
  'course.noneBody': 'لم يضفه أحد بعد. إن كان لديك مواد له، شارك ملفًا، أو اطلب إضافة المقرر.',
  'course.coursesIn': 'مقررات {dept}',
  'course.savedToast': 'حُفظ على هذا الجهاز',
  'course.unsavedToast': 'أزيل من المحفوظات',
  'course.noFilesForYear': 'لا توجد ملفات من هذا النوع لتلك السنة.',
  'helpful.label': 'أفادني',
  'helpful.mark': 'أفادني',
  'helpful.count': 'أفاد {n} من الطلاب',
  'helpful.none': 'كن أول من يقول إنه أفاده',
  'helpful.thanks': 'شكرًا، سُجّل أنه أفادك',
  'share.title': 'شارك مع مجموعتك',
  'share.whatsapp': 'مشاركة عبر واتساب',
  'share.copy': 'نسخ الرابط',
  'share.copied': 'نُسخ الرابط',
  'share.more': 'خيارات أخرى',
  'share.free': 'مجانًا على مصدر',
  'share.sub': 'واتساب أو نسخ الرابط',
  'report.title': 'ما المشكلة؟',
  'report.label': 'الإبلاغ عن مشكلة',
  'report.wrong-course': 'المقرر أو النوع خاطئ',
  'report.broken': 'الملف تالف أو فارغ',
  'report.copyright': 'مشكلة في حقوق النشر',
  'report.other': 'شيء آخر',
  'report.details': 'تفاصيل (اختياري)',
  'report.send': 'إرسال البلاغ',
  'report.sent': 'أُرسل البلاغ. سيراجعه أحد المشرفين.',
  'actions.download': 'تحميل',
  'error.bad_reason': 'اختر نوع المشكلة.',
  'error.note_too_long': 'يجب ألا تتجاوز التفاصيل 500 حرف.',
  'error.not_found': 'لم يعد هذا الملف على مصدر.',
  'error.rate': 'محاولات كثيرة. انتظر قليلًا ثم حاول مجددًا.',
  'error.network': 'تعذّر الوصول إلى مصدر. تحقق من اتصالك وحاول مجددًا.',
  'search.title': 'البحث',
  'search.clear': 'مسح البحث',
  'search.results': '{n} نتيجة',
  'search.oneResult': 'نتيجة واحدة',
  'search.courses': 'المقررات',
  'search.files': 'الملفات',
  'search.bestMatch': 'الأقرب',
  'search.hint': 'اكتب رمز مقرر مثل {code}، أو اسم مقرر، أو عنوان ملف.',
  'search.noneTitle': 'لا نتائج لـ «{q}»',
  'search.noneBody': 'لا يوجد ملف أو مقرر بهذا الاسم أو الرمز على مصدر بعد. إن كان لديك مواد له، شاركها.',
  'search.shareFor': 'شارك ملفًا لمقرر {code}',
  'search.shareFile': 'شارك ملفًا',
  'search.request': 'اطلب إضافة المقرر',
  'search.allDownloads': 'الأكثر تحميلًا',
  'search.allRecent': 'أضيف مؤخرًا',
  'archive.title': 'الأرشيف',
  'archive.intro': 'الكليات والأقسام والمقررات التي لها ملفات. المقرر الذي لا ملفات له بعد تجده عبر البحث.',
  'archive.departments': '{n} أقسام',
  'archive.oneDepartment': 'قسم واحد',
  'archive.courses': '{n} مقررات',
  'archive.oneCourse': 'مقرر واحد',
  'archive.coursesWithFiles': '{n} مقررات لها ملفات',
  'archive.missingTitle': 'كليتك غير موجودة؟',
  'archive.missingBody': 'تظهر حين يصبح لأحد مقرراتها ملف.',
  'archive.shareFirst': 'شارك أول ملف',
  'saved.title': 'المحفوظات',
  'saved.intro': 'محفوظة على هذا الجهاز فقط. بلا حساب ولا تسجيل دخول.',
  'saved.new': '{n} جديد',
  'saved.emptyTitle': 'لا شيء محفوظ بعد',
  'saved.empty': 'اضغط «حفظ» في صفحة أي مقرر ليبقى هنا. تظهر الملفات الجديدة بعدد حتى تفتح المقرر.',
  'saved.browse': 'تصفّح الأرشيف',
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
const AR_COURSES = { zero: 'لا مقررات', one: 'مقرر واحد', two: 'مقرران', few: '{n} مقررات', many: '{n} مقررًا', other: '{n} مقرر' };
const AR_DEPTS = { zero: 'لا أقسام', one: 'قسم واحد', two: 'قسمان', few: '{n} أقسام', many: '{n} قسمًا', other: '{n} قسم' };
const AR_RESULTS = { zero: 'لا نتائج', one: 'نتيجة واحدة', two: 'نتيجتان', few: '{n} نتائج', many: '{n} نتيجة', other: '{n} نتيجة' };
const AR_HELPFUL = { zero: 'لم يُفِد أحدًا بعد', one: 'أفاد طالبًا واحدًا', two: 'أفاد طالبين', few: 'أفاد {n} طلاب', many: 'أفاد {n} طالبًا', other: 'أفاد {n} طالب' };
const EN_PLURAL = {
  downloads: ['{n} download', '{n} downloads'], files: ['{n} file', '{n} files'],
  courses: ['{n} course', '{n} courses'], departments: ['{n} department', '{n} departments'],
  results: ['{n} result', '{n} results'], helpful: ['{n} student found it helpful', '{n} students found it helpful'],
};
const AR_PLURAL = { downloads: AR_DOWNLOADS, files: AR_FILES, courses: AR_COURSES, departments: AR_DEPTS, results: AR_RESULTS, helpful: AR_HELPFUL };

export function plural(kind, n) {
  n = Number(n) || 0;
  if (current === 'ar') {
    const form = n === 0 ? 'zero' : new Intl.PluralRules('ar').select(n);
    return AR_PLURAL[kind][form].replace('{n}', n.toLocaleString(loc()));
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
