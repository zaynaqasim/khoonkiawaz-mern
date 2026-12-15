// Pages anyone can see without an account: home summary, donor search (FR-8, FR-9) and blood drives.
import { Router } from 'express';
import { BloodRequest, Event } from '../models.js';
import { route, str, HttpError, shortName, objectId } from '../http.js';
import { requireLogin } from '../auth.js';
import { findDonors, liveFilter } from '../matching.js';
import { BLOOD_GROUPS, AREAS } from '../../shared/blood.js';

const router = Router();

/** Today's date in Pakistan as "YYYY-MM-DD", for comparing with event dates. */
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });

// GET /api/home -> the three most urgent live requests, how many are live, and the next blood drive
router.get('/home', route(async (req, res) => {
  const [live, liveCount, nextDrive] = await Promise.all([
    BloodRequest.find(liveFilter()).sort({ deadline: 1 }).limit(3).select('patientBloodGroup hospital units deadline').lean(),
    BloodRequest.countDocuments(liveFilter()),
    Event.findOne({ date: { $gte: today() } }).sort({ date: 1, startTime: 1 }).select('-attendees').lean(),
  ]);
  res.json({ live, liveCount, nextDrive });
}));

// GET /api/donors?group=O-&area=G-13 -> 200 with donors, or 400 for an unknown blood group
router.get('/donors', route(async (req, res) => {
  const group = str(req.query.group, 3);
  const area = str(req.query.area, 40);
  if (!BLOOD_GROUPS.includes(group)) throw new HttpError(400, 'Choose a blood group from the list.');
  if (area && !AREAS.includes(area)) throw new HttpError(400, 'Choose an area from the list.');

  const donors = await findDonors(group, { area: area || null, excludeId: req.user?._id });
  res.json({
    donors: donors.map((d) => ({
      id: String(d._id),
      name: shortName(d.name), // first name + initial only
      bloodGroup: d.donor.bloodGroup,
      area: d.donor.area,
      donationCount: d.donor.donationCount,
    })),
  });
}));

// GET /api/events -> upcoming blood drives with how many are going, and whether I am
router.get('/events', route(async (req, res) => {
  const events = await Event.find({ date: { $gte: today() } }).sort({ date: 1, startTime: 1 }).lean();
  const me = req.user ? String(req.user._id) : null;
  res.json({
    events: events.map(({ attendees, ...e }) => ({
      ...e,
      going: attendees.length,
      mine: !!me && attendees.some((a) => String(a) === me),
    })),
  });
}));

// PUT /api/events/:id/attendance -> I will attend; DELETE -> I won't. Both are safe to repeat (idempotent).
router.put('/events/:id/attendance', requireLogin, route(async (req, res) => {
  const event = await Event.findOneAndUpdate(
    { _id: objectId(req.params.id, 'Blood drive'), date: { $gte: today() } },
    { $addToSet: { attendees: req.user._id } }, // $addToSet never adds the same id twice
    { new: true }
  );
  if (!event) throw new HttpError(404, 'This blood drive has ended or was removed.');
  res.json({ going: event.attendees.length, mine: true });
}));

router.delete('/events/:id/attendance', requireLogin, route(async (req, res) => {
  const event = await Event.findByIdAndUpdate(objectId(req.params.id, 'Blood drive'), { $pull: { attendees: req.user._id } }, { new: true });
  if (!event) throw new HttpError(404, 'This blood drive has ended or was removed.');
  res.json({ going: event.attendees.length, mine: false });
}));

export default router;
