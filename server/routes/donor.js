// The donor's own profile and availability (FR-4, FR-5, FR-7).
import { Router } from 'express';
import { User } from '../models.js';
import { route, str, HttpError, validationFailed } from '../http.js';
import { requireLogin } from '../auth.js';
import { BLOOD_GROUPS, AREAS, GENDERS, PHONE_RE, NAME_RE, nextEligible } from '../../shared/blood.js';

const router = Router();
router.use(requireLogin);

const me = (req) => User.findById(req.user._id).select('+donor.phone');

function profileJson(user) {
  const d = user.donor;
  return {
    isDonor: user.isDonor,
    name: user.name,
    bloodGroup: d.bloodGroup,
    gender: d.gender,
    age: d.age,
    area: d.area,
    phone: d.phone, // the donor sees their own number
    lastDonationDate: d.lastDonationDate,
    donationCount: d.donationCount,
    isAvailable: d.isAvailable,
    confirmedAt: d.confirmedAt,
    nextEligible: nextEligible(d.lastDonationDate, d.gender),
    complete: !!(d.bloodGroup && d.phone && d.gender && d.area),
  };
}

// GET /api/donor -> my donor profile
router.get('/', route(async (req, res) => res.json(profileJson(await me(req)))));

// POST /api/donor/join -> become a donor
router.post('/join', route(async (req, res) => {
  const user = await me(req);
  user.isDonor = true;
  await user.save();
  res.json(profileJson(user));
}));

// PUT /api/donor { name, bloodGroup, gender, age, area, phone, lastDonationDate } -> 200 or 422
router.put('/', route(async (req, res) => {
  const user = await me(req);
  if (!user.isDonor) throw new HttpError(403, 'Join as a donor first.');

  const f = {
    name: str(req.body.name, 80),
    bloodGroup: str(req.body.bloodGroup, 3),
    gender: str(req.body.gender, 6),
    age: Number(req.body.age),
    area: str(req.body.area, 40),
    phone: str(req.body.phone, 15),
    last: str(req.body.lastDonationDate, 10),
  };
  const fields = {};
  if (!NAME_RE.test(f.name)) fields.name = 'Enter your full name (letters only).';
  if (!BLOOD_GROUPS.includes(f.bloodGroup)) fields.bloodGroup = 'Choose your blood group.';
  if (!GENDERS.includes(f.gender)) fields.gender = 'Choose your gender (it sets your waiting period).';
  if (!Number.isInteger(f.age) || f.age < 18 || f.age > 60) fields.age = 'Donors must be between 18 and 60.';
  if (!AREAS.includes(f.area)) fields.area = 'Choose your area.';
  if (!PHONE_RE.test(f.phone)) fields.phone = 'Enter a valid number like 0300 1234567.';
  let lastDate = null;
  if (f.last) {
    lastDate = new Date(`${f.last}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.last) || Number.isNaN(lastDate.getTime())) fields.lastDonationDate = 'Enter a valid date.';
    else if (lastDate > new Date()) fields.lastDonationDate = 'This date cannot be in the future.';
  }
  if (Object.keys(fields).length) throw validationFailed(fields);

  // A newer donation date than before counts as one more donation.
  const old = user.donor.lastDonationDate;
  if (lastDate && (!old || lastDate > old)) user.donor.donationCount += 1;

  user.name = f.name;
  Object.assign(user.donor, {
    bloodGroup: f.bloodGroup, gender: f.gender, age: f.age, area: f.area, phone: f.phone, lastDonationDate: lastDate,
  });
  await user.save();
  const next = nextEligible(lastDate, f.gender);
  res.json({
    ...profileJson(user),
    message: next ? `Profile saved. You will be hidden from search until ${next.toDateString()}.` : 'Profile saved. You are eligible to donate.',
  });
}));

// PATCH /api/donor/availability { available: true|false } (FR-5)
router.patch('/availability', route(async (req, res) => {
  if (typeof req.body.available !== 'boolean') throw validationFailed({ available: 'Send true or false.' });
  const user = await me(req);
  user.donor.isAvailable = req.body.available;
  if (req.body.available) user.donor.confirmedAt = new Date();
  user.donor.reminderSentAt = null;
  await user.save();
  res.json({ ...profileJson(user), message: req.body.available ? 'You are now available.' : 'You are hidden from search.' });
}));

// POST /api/donor/confirm -> "I'm still available" for another 90 days (FR-7)
router.post('/confirm', route(async (req, res) => {
  const user = await me(req);
  Object.assign(user.donor, { isAvailable: true, confirmedAt: new Date(), reminderSentAt: null });
  await user.save();
  res.json({ ...profileJson(user), message: 'Thanks! Availability confirmed for 90 days.' });
}));

export default router;
