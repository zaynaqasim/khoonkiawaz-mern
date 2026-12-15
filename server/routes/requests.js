// Blood requests: the public feed (FR-11, FR-12), posting (FR-10), my requests, "I can donate" and reports (FR-16).
import { Router } from 'express';
import { BloodRequest, User } from '../models.js';
import { route, str, objectId, HttpError, validationFailed } from '../http.js';
import { requireLogin, logActivity } from '../auth.js';
import { liveFilter, requestState } from '../matching.js';
import { sendMail, link } from '../mail.js';
import { BLOOD_GROUPS, AREAS, PHONE_RE, REPORT_REASONS, canGive, nextEligible } from '../../shared/blood.js';

const router = Router();
const DAY = 24 * 60 * 60 * 1000;

// GET /api/requests?group=B+ -> approved requests whose deadline has not passed. No phone numbers.
router.get('/', route(async (req, res) => {
  const group = str(req.query.group, 3);
  const filter = liveFilter();
  if (BLOOD_GROUPS.includes(group)) filter.patientBloodGroup = group;
  const list = await BloodRequest.find(filter).sort({ deadline: 1 }).lean();
  const me = req.user ? String(req.user._id) : null;
  res.json({
    requests: list.map((r) => ({
      id: String(r._id),
      patientBloodGroup: r.patientBloodGroup,
      units: r.units,
      hospital: r.hospital,
      area: r.area,
      deadline: r.deadline,
      offers: r.offers.length,
      mine: me === String(r.requester),
      offered: !!me && r.offers.some((o) => String(o.donor) === me),
    })),
  });
}));

// POST /api/requests -> 201 Created (pending approval) or 422 with an error per field
router.post('/', requireLogin, route(async (req, res) => {
  const f = {
    patientBloodGroup: str(req.body.patientBloodGroup, 3),
    units: Number(req.body.units),
    hospital: str(req.body.hospital, 120),
    area: str(req.body.area, 40),
    deadline: new Date(str(req.body.deadline, 40)),
    contactPhone: str(req.body.contactPhone, 15),
  };
  const fields = {};
  if (!BLOOD_GROUPS.includes(f.patientBloodGroup)) fields.patientBloodGroup = "Choose the patient's blood group.";
  if (!Number.isInteger(f.units) || f.units < 1 || f.units > 10) fields.units = 'Enter between 1 and 10 units.';
  if (f.hospital.length < 3) fields.hospital = 'Enter the hospital name.';
  if (f.area && !AREAS.includes(f.area)) fields.area = 'Choose an area from the list.';
  if (Number.isNaN(f.deadline.getTime())) fields.deadline = 'Choose a deadline.';
  else if (f.deadline <= new Date()) fields.deadline = 'The deadline must be in the future.';
  else if (f.deadline > new Date(Date.now() + 30 * DAY)) fields.deadline = 'The deadline must be within 30 days.';
  if (!PHONE_RE.test(f.contactPhone)) fields.contactPhone = 'Enter a valid number like 0300 1234567.';
  if (Object.keys(fields).length) throw validationFailed(fields);

  const created = await BloodRequest.create({ ...f, area: f.area || null, requester: req.user._id });
  await logActivity(req, req.user._id, 'request_posted', String(created._id));
  res.status(201).json({ id: String(created._id), message: 'Request sent for admin approval. Matching donors are emailed once it is approved.' });
}));

// GET /api/requests/mine -> my requests with their state, and the donors who offered (with their numbers)
router.get('/mine', requireLogin, route(async (req, res) => {
  const list = await BloodRequest.find({ requester: req.user._id })
    .sort({ createdAt: -1 })
    .populate({ path: 'offers.donor', select: 'name donor.bloodGroup donor.phone' }) // phone shared by donor's consent
    .lean();
  res.json({
    requests: list.map((r) => ({
      id: String(r._id),
      patientBloodGroup: r.patientBloodGroup,
      units: r.units,
      hospital: r.hospital,
      area: r.area,
      deadline: r.deadline,
      notifiedCount: r.notifiedCount,
      state: requestState(r),
      offers: r.offers.filter((o) => o.donor).map((o) => ({
        name: o.donor.name, bloodGroup: o.donor.donor.bloodGroup, phone: o.donor.donor.phone,
      })),
    })),
  });
}));

// PATCH /api/requests/:id { status: "fulfilled" } -> removes my live request from the feed
router.patch('/:id', requireLogin, route(async (req, res) => {
  if (req.body.status !== 'fulfilled') throw validationFailed({ status: 'Only "fulfilled" can be set here.' });
  const updated = await BloodRequest.findOneAndUpdate(
    { _id: objectId(req.params.id, 'Request'), requester: req.user._id, ...liveFilter() },
    { status: 'fulfilled', fulfilledAt: new Date() },
    { new: true }
  );
  if (!updated) throw new HttpError(404, 'Only your own live requests can be marked fulfilled.');
  res.json({ message: 'Marked fulfilled and removed from the feed. Thank you!' });
}));

/** A live request by id, or 404. */
async function liveRequest(id) {
  const r = await BloodRequest.findOne({ _id: objectId(id, 'Request'), ...liveFilter() }).populate('requester', 'name email');
  if (!r) throw new HttpError(404, 'This request is no longer live.');
  return r;
}

// POST /api/requests/:id/offers -> "I can donate": the donor consents to share their number (FR-14)
router.post('/:id/offers', requireLogin, route(async (req, res) => {
  const r = await liveRequest(req.params.id);
  const me = await User.findById(req.user._id).select('+donor.phone');
  const d = me.donor;
  if (!me.isDonor || !d.bloodGroup || !d.phone) throw new HttpError(422, 'Complete your donor profile (blood group and phone) first.');
  if (String(r.requester._id) === String(me._id)) throw new HttpError(422, 'This is your own request.');
  if (!canGive(d.bloodGroup, r.patientBloodGroup)) {
    throw new HttpError(422, `Your blood group (${d.bloodGroup}) cannot be given to a ${r.patientBloodGroup} patient.`);
  }
  const next = nextEligible(d.lastDonationDate, d.gender);
  if (next) throw new HttpError(422, `You can donate again from ${next.toDateString()}. Thank you for your earlier donation!`);
  if (r.offers.some((o) => String(o.donor) === String(me._id))) throw new HttpError(409, 'You already offered to help with this request.');

  r.offers.push({ donor: me._id });
  await r.save();
  await logActivity(req, me._id, 'offer', String(r._id));
  await sendMail(r.requester.email, `A donor can help: ${me.name}`,
    `Hi ${r.requester.name},\n\n${me.name} (${d.bloodGroup}) can donate for your request at ${r.hospital}.\n` +
      `Phone: ${d.phone} (shared with you only, with the donor's consent)\n\nMark the request fulfilled once you have enough donors:\n${link('/requester?tab=mine')}`);
  res.status(201).json({ message: 'Thank you. The requester has your number and will call you.' });
}));

// POST /api/requests/:id/reports { reason, details } -> 201, or 409 if I already reported it (FR-16)
router.post('/:id/reports', requireLogin, route(async (req, res) => {
  const r = await liveRequest(req.params.id);
  const reason = str(req.body.reason, 40);
  const details = str(req.body.details, 300);
  if (!REPORT_REASONS.includes(reason)) throw validationFailed({ reason: 'Choose a reason for the report.' });
  if (r.reports.some((x) => String(x.reporter) === String(req.user._id))) throw new HttpError(409, 'You already reported this request.');
  r.reports.push({ reporter: req.user._id, reason, details });
  await r.save();
  await logActivity(req, req.user._id, 'report', String(r._id));
  res.status(201).json({ message: 'Report sent. An admin will review it.' });
}));

export default router;
