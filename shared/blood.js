// Shared by the React front end AND the Express server, so both apply exactly the same rules.
// Blood-group compatibility (FR-9), eligibility (FR-6) and the lists used in forms.

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

// Patient group => donor groups that can give to it (red cells).
export const COMPAT = {
  'A+': ['A+', 'A-', 'O+', 'O-'],
  'A-': ['A-', 'O-'],
  'B+': ['B+', 'B-', 'O+', 'O-'],
  'B-': ['B-', 'O-'],
  'AB+': ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
  'AB-': ['A-', 'B-', 'AB-', 'O-'],
  'O+': ['O+', 'O-'],
  'O-': ['O-'],
};

export const AREAS = ['H-12 (NUST)', 'G-13', 'G-8', 'H-8', 'I-8', 'F-10', 'Bahria Town', 'Satellite Town'];
export const GENDERS = ['Female', 'Male'];
export const REPORT_REASONS = ['Looks fake', 'Already fulfilled', 'Wrong details', 'Other'];

// Pakistani mobile number, e.g. 0300 1234567 or 0300-1234567
export const PHONE_RE = /^03\d{2}[ -]?\d{7}$/;
export const NAME_RE = /^[\p{L} .'-]{2,80}$/u;

export const DAILY_CONTACT_LIMIT = 10;

export function canGive(donorGroup, patientGroup) {
  return (COMPAT[patientGroup] || []).includes(donorGroup);
}

/** Months a donor must wait after a whole-blood donation: 3 for men, 4 for women. */
export function waitMonths(gender) {
  return gender === 'Male' ? 3 : 4;
}

export function addMonths(date, months) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

/** The date the donor can give again, or null if they are eligible now. */
export function nextEligible(lastDonation, gender, now = new Date()) {
  if (!lastDonation) return null;
  const next = addMonths(lastDonation, waitMonths(gender));
  return next > now ? next : null;
}

/** At least 8 characters with a letter and a number. Returns an error message or ''. */
export function passwordProblem(password) {
  if (typeof password !== 'string' || password.length < 8) return 'Password must be at least 8 characters.';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Use at least one letter and one number.';
  return '';
}
