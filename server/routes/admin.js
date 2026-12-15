// Admin panel API (FR-11, FR-13, FR-15, FR-16). Every route needs the admin role: 401 if logged out, 403 otherwise.
import { Router } from 'express';
import { BloodRequest, User, Event, Outbox, ContactRequest } from '../models.js';
import { route, str, objectId, HttpError, validationFailed, escapeRegex } from '../http.js';
import { requireAdmin } from '../auth.js';
import { liveFilter } from '../matching.js';
import { notifyMatchingDonors, sendMail, link } from '../mail.js';
import { today } from './public.js';

const router = Router();
router.use(requireAdmin);

// GET /api/admin/stats -> the proposal's success metrics
router.get('/stats', route(async (req, res) => {
  const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const [donors, confirmed, live, fulfilled, expired, pending, reported] = await Promise.all([
    User.countDocuments({ isDonor: true, status: 'active' }),
    User.countDocuments({ isDonor: true, status: 'active', 'donor.confirmedAt': { $gte: ninetyDaysAgo } }),
    BloodRequest.countDocuments(liveFilter()),
    BloodRequest.countDocuments({ status: 'fulfilled' }),
    BloodRequest.countDocuments({ status: 'approved', deadline: { $lte: new Date() } }),
    BloodRequest.countDocuments({ status: 'pending' }),
    BloodRequest.countDocuments({ 'reports.status': 'open' }),
  ]);
  const closed = fulfilled + expired;
  res.json({
    donors, live, pending, reported,
    fulfilRate: closed ? Math.round((100 * fulfilled) / closed) : null,
    activeRate: donors ? Math.round((100 * confirmed) / donors) : null,
  });
}));

// GET /api/admin/requests?view=pending|live
router.get('/requests', route(async (req, res) => {
  const filter = req.query.view === 'live' ? liveFilter() : { status: 'pending' };
  const list = await BloodRequest.find(filter).sort({ deadline: 1 }).populate('requester', 'name').lean();
  res.json({
    requests: list.map((r) => ({
      id: String(r._id), patientBloodGroup: r.patientBloodGroup, units: r.units, hospital: r.hospital,
      area: r.area, deadline: r.deadline, contactPhone: r.contactPhone, requesterName: r.requester?.name,
    })),
  });
}));

// PATCH /api/admin/requests/:id { action: "approve" | "reject" | "remove" }
router.patch('/requests/:id', route(async (req, res) => {
  const action = str(req.body.action, 10);
  const id = objectId(req.params.id, 'Request');

  if (action === 'approve' || action === 'reject') {
    const r = await BloodRequest.findOne({ _id: id, status: 'pending' }).populate('requester', 'name email');
    if (!r) throw new HttpError(404, 'This request was already moderated.');
    if (action === 'reject') {
      r.status = 'rejected';
      await r.save();
      return res.json({ message: 'Request rejected.' });
    }
    Object.assign(r, { status: 'approved', approvedBy: req.user._id, approvedAt: new Date() });
    await r.save();
    r.notifiedCount = await notifyMatchingDonors({ ...r.toObject(), requester: r.requester._id }); // FR-13
    await r.save();
    await sendMail(r.requester.email, 'Your blood request is live',
      `Hi ${r.requester.name},\n\nYour request for ${r.patientBloodGroup} blood at ${r.hospital} was approved and ` +
        `${r.notifiedCount} matching donor(s) were emailed.\n${link('/requester?tab=mine')}`);
    return res.json({ message: `Approved. ${r.notifiedCount} matching donor(s) emailed.`, notified: r.notifiedCount });
  }

  if (action === 'remove') {
    const r = await BloodRequest.findOneAndUpdate({ _id: id, status: 'approved' }, { status: 'removed' });
    if (!r) throw new HttpError(404, 'Only live requests can be removed.');
    return res.json({ message: 'Request removed from the feed.' });
  }
  throw validationFailed({ action: 'Action must be approve, reject or remove.' });
}));

// GET /api/admin/reports -> requests with open reports, most-reported first
router.get('/reports', route(async (req, res) => {
  const list = await BloodRequest.find({ 'reports.status': 'open' }).populate('requester', 'name').lean();
  res.json({
    reports: list
      .map((r) => {
        const open = r.reports.filter((x) => x.status === 'open');
        return {
          requestId: String(r._id), patientBloodGroup: r.patientBloodGroup, hospital: r.hospital,
          poster: r.requester?.name, count: open.length,
          reasons: [...new Set(open.map((x) => x.reason))].join(', '),
          details: open.map((x) => x.details).filter(Boolean).join(' | '),
        };
      })
      .sort((a, b) => b.count - a.count),
  });
}));

// PATCH /api/admin/reports/:requestId { action: "dismiss" | "suspend" }
router.patch('/reports/:requestId', route(async (req, res) => {
  const action = str(req.body.action, 10);
  const r = await BloodRequest.findById(objectId(req.params.requestId, 'Request'));
  if (!r) throw new HttpError(404, 'Request not found.');
  if (!['dismiss', 'suspend'].includes(action)) throw validationFailed({ action: 'Action must be dismiss or suspend.' });

  for (const rep of r.reports) if (rep.status === 'open') rep.status = action === 'dismiss' ? 'dismissed' : 'actioned';
  if (action === 'suspend') {
    r.status = 'removed';
    await User.updateOne({ _id: r.requester, role: { $ne: 'admin' } }, { status: 'suspended' });
  }
  await r.save();
  res.json({ message: action === 'dismiss' ? 'Report dismissed.' : 'Request removed and account suspended.' });
}));

// GET /api/admin/users?q=ali -> search by name or email
router.get('/users', route(async (req, res) => {
  const q = str(req.query.q, 60);
  const filter = q ? { $or: [{ name: new RegExp(escapeRegex(q), 'i') }, { email: new RegExp(escapeRegex(q), 'i') }] } : {};
  const users = await User.find(filter).sort({ createdAt: -1 }).limit(200).lean();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const counts = await ContactRequest.aggregate([
    { $match: { createdAt: { $gt: since } } },
    { $group: { _id: '$requester', n: { $sum: 1 } } },
  ]);
  const contactsToday = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
  res.json({
    users: users.map((u) => ({
      id: String(u._id), name: u.name, email: u.email, role: u.role, isDonor: u.isDonor,
      status: u.status, contactsToday: contactsToday[String(u._id)] || 0,
    })),
  });
}));

// PATCH /api/admin/users/:id { status: "active" | "suspended" }
router.patch('/users/:id', route(async (req, res) => {
  const status = str(req.body.status, 10);
  if (!['active', 'suspended'].includes(status)) throw validationFailed({ status: 'Status must be active or suspended.' });
  const updated = await User.findOneAndUpdate(
    { _id: objectId(req.params.id, 'User'), role: { $ne: 'admin' }, status: { $ne: 'pending' } },
    { status },
    { new: true }
  );
  if (!updated) throw new HttpError(404, 'User not found, or an admin or unconfirmed account (these cannot be changed).');
  res.json({ message: status === 'suspended' ? 'User suspended.' : 'User restored.' });
}));

// POST /api/admin/events -> 201 Created or 422
router.post('/events', route(async (req, res) => {
  const f = {
    title: str(req.body.title, 100), venue: str(req.body.venue, 100), organiser: str(req.body.organiser, 100),
    date: str(req.body.date, 10), startTime: str(req.body.startTime, 5), endTime: str(req.body.endTime, 5),
  };
  const fields = {};
  if (f.title.length < 3) fields.title = 'Enter a title (3 to 100 characters).';
  if (f.venue.length < 3) fields.venue = 'Enter the venue.';
  if (f.organiser.length < 3) fields.organiser = 'Enter the organiser.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date) || f.date < today()) fields.date = 'Choose today or a future date.';
  if (!/^\d{2}:\d{2}$/.test(f.startTime)) fields.startTime = 'Choose a start time.';
  if (!/^\d{2}:\d{2}$/.test(f.endTime) || f.endTime <= f.startTime) fields.endTime = 'End time must be after the start time.';
  if (Object.keys(fields).length) throw validationFailed(fields);
  const event = await Event.create({ ...f, createdBy: req.user._id });
  res.status(201).json({ id: String(event._id), message: 'Blood drive posted to the calendar.' });
}));

// DELETE /api/admin/events/:id -> 204 No Content
router.delete('/events/:id', route(async (req, res) => {
  const gone = await Event.findByIdAndDelete(objectId(req.params.id, 'Blood drive'));
  if (!gone) throw new HttpError(404, 'Blood drive not found.');
  res.status(204).end();
}));

// GET /api/admin/outbox -> the 50 newest emails saved when MAIL_DRIVER=outbox
router.get('/outbox', route(async (req, res) => {
  res.json({ emails: await Outbox.find().sort({ createdAt: -1 }).limit(50).lean() });
}));

export default router;
