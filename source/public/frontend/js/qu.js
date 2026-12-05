import { lang } from './i18n.js';

// Qatar University colleges and their departments. Stored values stay in English (as they
// are in the database); Arabic is only used for display. The submit forms use this list too.
export const COLLEGES = {
  'College of Arts and Sciences': { icon: 'flask',
    ar: 'كلية الآداب والعلوم',
    departments: {
      'Arabic Language Department': 'اللغة العربية',
      'Biological & Environmental Sciences Department': 'العلوم البيولوجية والبيئية',
      'Chemistry & Earth Sciences Department': 'الكيمياء وعلوم الأرض',
      'English Literature and Linguistics Department': 'الأدب الإنجليزي واللسانيات',
      'Humanities Department': 'العلوم الإنسانية',
      'International Affairs Department': 'الشؤون الدولية',
      'Mass Communication Department': 'الإعلام',
      'Mathematics and Statistics Department': 'الرياضيات والإحصاء',
      'Physics and Material Sciences Department': 'الفيزياء وعلوم المواد',
      'Social Sciences Department': 'العلوم الاجتماعية',
    },
  },
  'College of Business and Economics': { icon: 'briefcase',
    ar: 'كلية الإدارة والاقتصاد',
    departments: {
      'Accounting and Information Systems Department': 'المحاسبة ونظم المعلومات',
      'Finance and Economics Department': 'المالية والاقتصاد',
      'Management and Marketing Department': 'الإدارة والتسويق',
    },
  },
  'College of Education': { icon: 'cap',
    ar: 'كلية التربية',
    departments: {
      'Educational Sciences Department': 'العلوم التربوية',
      'Psychological Sciences Department': 'العلوم النفسية',
      'Physical Education Department': 'التربية البدنية',
      'Art Education Department': 'التربية الفنية',
    },
  },
  'College of Engineering': { icon: 'gear',
    ar: 'كلية الهندسة',
    departments: {
      'Architecture and Urban Planning Department': 'العمارة والتخطيط العمراني',
      'Chemical Engineering Department': 'الهندسة الكيميائية',
      'Civil and Environmental Engineering Department': 'الهندسة المدنية والبيئية',
      'Computer Science & Engineering Department': 'علوم وهندسة الحاسب',
      'Electrical Engineering Department': 'الهندسة الكهربائية',
      'General Engineering Department': 'الهندسة العامة',
      'Mechanical and Industrial Engineering Department': 'الهندسة الميكانيكية والصناعية',
    },
  },
  'College of Health Sciences': { icon: 'pulse',
    ar: 'كلية العلوم الصحية',
    departments: {
      'Biomedical Sciences Department': 'العلوم الطبية الحيوية',
      'Public Health Department': 'الصحة العامة',
      'Physical Therapy & Rehabilitation Science Department': 'العلاج الطبيعي وعلوم التأهيل',
      'Human Nutrition Department': 'التغذية البشرية',
    },
  },
  'College of Law': { icon: 'scales',
    ar: 'كلية القانون',
    departments: {
      'Private Law Department': 'القانون الخاص',
      'Public Law Department': 'القانون العام',
      'Legal Skills Department': 'المهارات القانونية',
    },
  },
  'College of Medicine': { icon: 'stethoscope',
    ar: 'كلية الطب',
    departments: {
      'Basic Medical Sciences Department': 'العلوم الطبية الأساسية',
      'Population Medicine Department': 'طب المجتمع',
    },
  },
  'College of Pharmacy': { icon: 'capsule',
    ar: 'كلية الصيدلة',
    departments: {
      'Clinical Pharmacy and Pharmacy Practice Department': 'الصيدلة السريرية والممارسة الصيدلانية',
      'Pharmacognosy Department': 'العقاقير',
      'Medicinal Chemistry Department': 'الكيمياء الدوائية',
      'Pharmacology Department': 'علم الأدوية',
      'Pharmacokinetics Department': 'الحرائك الدوائية',
      'Pharmaceutics Department': 'الصيدلانيات',
    },
  },
  'College of Sharia and Islamic Studies': { icon: 'crescent',
    ar: 'كلية الشريعة والدراسات الإسلامية',
    departments: {
      'Islamic Jurisprudence Department': 'الفقه وأصوله',
      'Islamic Culture & Preaching Department': 'الثقافة الإسلامية والدعوة',
      'Foundations of Islam Department': 'أصول الدين',
    },
  },
  'College of Nursing': { icon: 'cross', ar: 'كلية التمريض', departments: { 'Nursing Department': 'التمريض' } },
  'College of Dental Medicine': { icon: 'tooth', ar: 'كلية طب الأسنان', departments: { 'Dental Medicine Department': 'طب الأسنان' } },
  'College of Sport Sciences': { icon: 'trophy',
    ar: 'كلية علوم الرياضة',
    departments: { 'Sports Coaching Department': 'التدريب الرياضي', 'Sports Management Department': 'الإدارة الرياضية' },
  },
};

// "College of Engineering" → "College of Engineering" / "كلية الهندسة"
export function collegeName(college) {
  return lang() === 'ar' ? (COLLEGES[college]?.ar || college || '') : (college || '');
}

// "Computer Science & Engineering Department" → "Computer Science & Engineering" / "علوم وهندسة الحاسب"
export function departmentName(department, college) {
  if (!department) return '';
  if (lang() === 'ar') {
    const ar = COLLEGES[college]?.departments[department]
      || Object.values(COLLEGES).map((c) => c.departments[department]).find(Boolean);
    if (ar) return ar;
  }
  return department.replace(/\s+Department$/i, '');
}

// Short college name for breadcrumbs: "Engineering" / "الهندسة"
export function collegeShort(college) {
  const name = collegeName(college);
  return lang() === 'ar' ? name.replace(/^كلية\s+/, '') : name.replace(/^College of\s+/i, '');
}

// URL-safe slugs for archive routes: "College of Engineering" → "engineering"
export const slug = (s) => String(s || '').toLowerCase().replace(/^college of\s+/, '').replace(/\s+department$/, '')
  .replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
