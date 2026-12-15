// "Contact donor" with consent (FR-14) and the daily limit (NFR-10).
// A requester asks; the donor accepts (their number is shared with that requester only) or declines.
import { Router } from 'express';
import { ContactRequest, BloodRequest, User } from '../models.js';
import { route, str, objectId, HttpError, shortName } from '../http.js';
import { requireLogin, logActivity } from '../auth.js';
import { searchableFilter } from '../matching.js';
import { sendMail, link } from '../mail.js';
import { DAILY_CONTACT_LIMIT } from '../../shared/blood.js';

const router = Router();
router.use(requireLogin); // every route in this file needs a logged-in user

/** "Ayesha K." already ends a sentence; a one-word name needs a full stop. */
const endSentence = (name) => (name.endsWith('.') ? name : `${name}.`);

const sentToday = (userId) =>
  ContactRequest.countDocuments({ requester: userId, createdAt: { $gt: new Date(Date.now() - 24 * 60 * 60 * 1000) } });

// POST /api/contacts { donorId } -> 201 Created, 404 donor unavailable, 409 already asked, 429 daily limit
router.post('/', route(async (req, res) => {
  const donorId = objectId(str(req.body.donorId, 24), 'Donor');
  if (donorId === String(req.user._id)) throw new HttpError(422, 'You cannot contact yourself.');

  const donor = await User.findOne({ _id: donorId, ...searchableFilter() }).select('name email');
  if (!donor) throw new HttpError(404, 'This donor is no longer available.');

  // The limit is checked first, so every request after the 10th is refused (bug found in testing).
  if ((await sentToday(req.user._id)) >= DAILY_CONTACT_LIMIT) {
    await logActivity(req, req.user._id, 'contact_limit', donorId);
    throw new HttpError(429, `You have reached the limit of ${DAILY_CONTACT_LIMIT} contact requests per day. Please try again tomorrow.`);
  }
  if (await ContactRequest.exists({ requester: req.user._id, donor: donorId, status: 'pending' })) {
    throw new HttpError(409, `You already asked ${endSentence(shortName(donor.name))} Wait for them to respond.`);
  }

  // Link it to the requester's newest open request so the donor sees which hospital it is for.
  const openRequest = await BloodRequest.findOne({
    requester: req.user._id, status: { $in: ['pending', 'approved'] }, deadline: { $gt: new Date() },
  }).sort({ createdAt: -1 });

  await ContactRequest.create({ requester: req.user._id, donor: donorId, request: openRequest?._id });
  await logActivity(req, req.user._id, 'contact_request', donorId);
  await sendMail(donor.email, 'Someone needs your help: a blood donation request',
    `Hi ${donor.name},\n\n${shortName(req.user.name)} from the university community has asked you to donate blood.\n` +
      `Your phone number has NOT been shared. Open your dashboard to accept (sharing your number with this requester only) or decline:\n${link('/donor?tab=contacts')}`);
  res.status(201).json({ message: `Request sent to ${endSentence(shortName(donor.name))} They can accept or decline.` });
}));

// GET /api/contacts/sent -> my sent requests; the donor's phone appears only once they accepted
router.get('/sent', route(async (req, res) => {
  const list = await ContactRequest.find({ requester: req.user._id })
    .sort({ createdAt: -1 }).limit(50)
    .populate('donor', 'name donor.bloodGroup donor.phone').lean();
  res.json({
    usedToday: await sentToday(req.user._id),
    limit: DAILY_CONTACT_LIMIT,
    contacts: list.filter((c) => c.donor).map((c) => ({
      id: String(c._id),
      status: c.status,
      createdAt: c.createdAt,
      bloodGroup: c.donor.donor.bloodGroup,
      name: c.status === 'accepted' ? c.donor.name : shortName(c.donor.name),
      phone: c.status === 'accepted' ? c.donor.donor.phone : null, // consent decides
    })),
  });
}));

// GET /api/contacts/received -> requests waiting for my answer (donor)
router.get('/received', route(async (req, res) => {
  const list = await ContactRequest.find({ donor: req.user._id, status: 'pending' })
    .sort({ createdAt: -1 })
    .populate('requester', 'name')
    .populate('request', 'hospital patientBloodGroup').lean();
  res.json({
    contacts: list.map((c) => ({
      id: String(c._id),
      requesterName: shortName(c.requester?.name || 'A member'),
      hospital: c.request?.hospital || null,
      patientBloodGroup: c.request?.patientBloodGroup || null,
      createdAt: c.createdAt,
    })),
  });
}));

// PATCH /api/contacts/:id { status: "accepted" | "declined" } -> only the donor, only while pending
router.patch('/:id', route(async (req, res) => {
  const status = str(req.body.status, 10);
  if (!['accepted', 'declined'].includes(status)) throw new HttpError(422, 'Status must be "accepted" or "declined".');
  const contact = await ContactRequest.findOneAndUpdate(
    { _id: objectId(req.params.id, 'Contact request'), donor: req.user._id, status: 'pending' },
    { status, respondedAt: new Date() },
    { new: true }
  ).populate('requester', 'name email');
  if (!contact) throw new HttpError(404, 'This contact request was already answered or does not exist.');

  const me = await User.findById(req.user._id).select('+donor.phone');
  await sendMail(contact.requester.email,
    status === 'accepted' ? `${me.name} accepted your request` : 'A donor could not help this time',
    status === 'accepted'
      ? `Hi ${contact.requester.name},\n\n${me.name} accepted your request. Phone: ${me.donor.phone} (shared with you only).\n${link('/requester?tab=status')}`
      : `Hi ${contact.requester.name},\n\n${shortName(me.name)} cannot donate right now. Please contact another donor:\n${link('/search')}`);
  res.json({ message: status === 'accepted' ? 'Number shared with the requester only.' : 'Request declined.' });
}));

export default router;
