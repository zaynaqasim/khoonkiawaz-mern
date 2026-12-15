// Fills the database with demo data: npm run seed
// WARNING: it deletes everything in the KhoonKiAwaz collections first.
// Every demo account uses the password  Donate@123
// Dates are relative to "now", so the demo always has live requests and upcoming drives.
import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from '../server/db.js';
import { User, BloodRequest, ContactRequest, Event, Activity, Outbox } from '../server/models.js';
import { addMonths } from '../shared/blood.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const now = Date.now();
const ago = (ms) => new Date(now - ms);
const ahead = (ms) => new Date(now + ms);
const monthsAgo = (n) => addMonths(new Date(), -n);
const dateIn = (days) => new Date(now + days * DAY).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });

await connectDB();
console.log('Connected. Clearing old data...');
await Promise.all([User, BloodRequest, ContactRequest, Event, Activity, Outbox].map((m) => m.deleteMany({})));
await Promise.all([User, BloodRequest, ContactRequest, Event, Activity, Outbox].map((m) => m.syncIndexes()));

const passwordHash = await bcrypt.hash('Donate@123', 10);

// key, name, email, role, isDonor, status, donor profile (or null)
const people = [
  ['admin', 'Admin User', 'admin@nust.edu.pk', 'admin', false, 'active', null],
  ['ayesha', 'Ayesha Khan', 'ayesha.khan@seecs.edu.pk', 'member', true, 'active', ['O-', 'Female', 21, 'H-12 (NUST)', '0300 1112233', monthsAgo(5), 4, true, ago(10 * DAY), null]],
  ['zara', 'Zara Ahmed', 'zara.ahmed@seecs.edu.pk', 'member', false, 'active', null],
  // Bilal ignored his 90-day reminder 15 days ago (FR-7)
  ['bilal', 'Bilal Rehman', 'bilal.rehman@seecs.edu.pk', 'member', true, 'active', ['A+', 'Male', 22, 'G-13', '0301 2223344', monthsAgo(4), 2, true, ago(110 * DAY), ago(15 * DAY)]],
  ['hira', 'Hira Saeed', 'hira.saeed@seecs.edu.pk', 'member', true, 'active', ['B+', 'Female', 20, 'I-8', '0302 3334455', null, 1, true, ago(20 * DAY), null]],
  ['usman', 'Usman Tariq', 'usman.tariq@nust.edu.pk', 'member', true, 'active', ['O+', 'Male', 34, 'H-12 (NUST)', '0303 4445566', monthsAgo(6), 3, true, ago(5 * DAY), null]],
  ['maryam', 'Maryam Farooq', 'maryam.farooq@seecs.edu.pk', 'member', true, 'active', ['A-', 'Female', 23, 'F-10', '0304 5556677', monthsAgo(8), 5, true, ago(30 * DAY), null]],
  ['hamza', 'Hamza Ali', 'hamza.ali@seecs.edu.pk', 'member', true, 'active', ['AB+', 'Male', 24, 'Bahria Town', '0305 6667788', monthsAgo(7), 2, true, ago(12 * DAY), null]],
  ['sana', 'Sana Javed', 'sana.javed@seecs.edu.pk', 'member', true, 'active', ['B-', 'Female', 19, 'H-12 (NUST)', '0306 7778899', null, 1, true, ago(3 * DAY), null]],
  // Faizan is due a 90-day reminder (FR-7)
  ['faizan', 'Faizan Malik', 'faizan.malik@nust.edu.pk', 'member', true, 'active', ['O+', 'Male', 41, 'G-13', '0307 8889900', monthsAgo(9), 6, true, ago(95 * DAY), null]],
  // Noor switched availability off (FR-5)
  ['noor', 'Noor Zafar', 'noor.zafar@seecs.edu.pk', 'member', true, 'active', ['A+', 'Female', 22, 'H-12 (NUST)', '0308 9990011', monthsAgo(6), 2, false, ago(40 * DAY), null]],
  ['zain', 'Zain Haider', 'zain.haider@seecs.edu.pk', 'member', true, 'active', ['O-', 'Male', 21, 'I-8', '0309 1231234', monthsAgo(5), 3, true, ago(7 * DAY), null]],
  ['iqra', 'Iqra Batool', 'iqra.batool@seecs.edu.pk', 'member', true, 'active', ['B+', 'Female', 20, 'Satellite Town', '0310 2342345', null, 1, true, ago(9 * DAY), null]],
  ['talha', 'Talha Naveed', 'talha.naveed@seecs.edu.pk', 'member', true, 'active', ['A+', 'Male', 23, 'H-12 (NUST)', '0311 3453456', monthsAgo(4), 2, true, ago(11 * DAY), null]],
  // Omar donated 1 month ago, so he is hidden until eligible (FR-6)
  ['omar', 'Omar Latif', 'omar.latif@seecs.edu.pk', 'member', true, 'active', ['O-', 'Male', 26, 'H-12 (NUST)', '0312 4564567', monthsAgo(1), 2, true, ago(2 * DAY), null]],
  ['test', 'Test User', 'test.user@nust.edu.pk', 'member', false, 'suspended', null],
  ['sara', 'Sara Qureshi', 'sara.qureshi@seecs.edu.pk', 'member', false, 'active', null],
  ['ali', 'Ali Raza', 'ali.raza@nust.edu.pk', 'member', false, 'active', null],
];

const u = {};
for (const [key, name, email, role, isDonor, status, d] of people) {
  const donor = d
    ? {
        bloodGroup: d[0], gender: d[1], age: d[2], area: d[3], phone: d[4], lastDonationDate: d[5],
        donationCount: d[6], isAvailable: d[7], confirmedAt: d[8], reminderSentAt: d[9],
      }
    : undefined;
  u[key] = await User.create({ name, email, passwordHash, role, isDonor, status, emailVerifiedAt: new Date(), donor });
}

// Requests: 5 live, 3 waiting for approval, 1 fulfilled, 1 expired.
const reqs = {};
const requestRows = [
  ['pims', 'zara', 'O-', 2, 'PIMS, Islamabad', null, '0321 5550101', ahead(6 * HOUR), 'approved', 2],
  ['shifa', 'sara', 'B+', 1, 'Shifa International', 'I-8', '0322 5550202', ahead(20 * HOUR), 'approved', 2],
  ['poly', 'zara', 'A+', 3, 'Polyclinic Hospital', 'H-12 (NUST)', '0321 5550101', ahead(9 * HOUR), 'approved', 2],
  ['maroof', 'ali', 'AB-', 1, 'Maroof International', null, '0323 5550303', ahead(3 * DAY), 'approved', 3],
  ['kulsum', 'sara', 'O+', 2, 'Kulsum International', 'G-13', '0322 5550202', ahead(4 * DAY), 'approved', 1],
  ['pimsB', 'sara', 'B-', 2, 'PIMS, Islamabad', null, '0322 5550202', ahead(1 * DAY), 'pending', 0],
  ['shifaA', 'ali', 'A-', 1, 'Shifa International', 'F-10', '0323 5550303', ahead(10 * HOUR), 'pending', 0],
  ['holy', 'zara', 'O+', 2, 'Holy Family Hospital', 'Satellite Town', '0321 5550101', ahead(2 * DAY), 'pending', 0],
  ['cmh', 'zara', 'O+', 1, 'CMH Rawalpindi', null, '0321 5550101', ago(8 * DAY), 'fulfilled', 3],
  ['alimed', 'ali', 'A-', 1, 'Ali Medical Centre', 'F-10', '0323 5550303', ago(2 * DAY), 'approved', 1],
];
for (const [key, by, group, units, hospital, area, phone, deadline, status, notified] of requestRows) {
  reqs[key] = await BloodRequest.create({
    requester: u[by]._id, patientBloodGroup: group, units, hospital, area, contactPhone: phone, deadline, status,
    notifiedCount: notified,
    ...(status !== 'pending' ? { approvedBy: u.admin._id, approvedAt: ago(3 * HOUR) } : {}),
    ...(status === 'fulfilled' ? { fulfilledAt: ago(9 * DAY) } : {}),
  });
}

// Zain offered to donate for the PIMS request from the feed.
reqs.pims.offers.push({ donor: u.zain._id, createdAt: ago(HOUR) });
await reqs.pims.save();

// Open reports (FR-16): two on Shifa, one on Maroof.
reqs.shifa.reports.push(
  { reporter: u.hira._id, reason: 'Wrong details', details: 'Phone number looks invalid', createdAt: ago(2 * HOUR) },
  { reporter: u.usman._id, reason: 'Wrong details', details: 'Could not reach this number', createdAt: ago(HOUR) }
);
await reqs.shifa.save();
reqs.maroof.reports.push({ reporter: u.bilal._id, reason: 'Already fulfilled', details: 'Still shown after it was fulfilled', createdAt: ago(3 * HOUR) });
await reqs.maroof.save();

// Contact requests (FR-14): two waiting for Ayesha, and Zara's sent requests in every state.
// Our own createdAt values are kept, so some requests look hours or days old.
await ContactRequest.insertMany([
  { requester: u.zara._id, donor: u.ayesha._id, request: reqs.pims._id, status: 'pending', createdAt: ago(2 * HOUR) },
  { requester: u.omar._id, donor: u.ayesha._id, status: 'pending', createdAt: ago(HOUR) },
  { requester: u.zara._id, donor: u.usman._id, request: reqs.cmh._id, status: 'accepted', createdAt: ago(9 * DAY), respondedAt: ago(9 * DAY) },
  { requester: u.zara._id, donor: u.talha._id, request: reqs.poly._id, status: 'declined', createdAt: ago(HOUR), respondedAt: ago(HOUR / 2) },
  { requester: u.zara._id, donor: u.zain._id, request: reqs.pims._id, status: 'pending', createdAt: ago(1.5 * HOUR) },
]);

// Upcoming campus blood drives.
await Event.insertMany([
  { title: 'SEECS Winter Blood Drive', venue: 'SEECS Auditorium', date: dateIn(10), startTime: '09:00', endTime: '15:00', organiser: 'University Health Society', createdBy: u.admin._id, attendees: [u.ayesha._id, u.usman._id, u.zain._id] },
  { title: 'Student Centre Drive', venue: 'Student Centre Lawn', date: dateIn(22), startTime: '10:00', endTime: '16:00', organiser: 'Red Crescent partner', createdBy: u.admin._id, attendees: [u.sana._id] },
  { title: 'NBS Alumni Drive', venue: 'NBS Atrium', date: dateIn(35), startTime: '09:30', endTime: '14:30', organiser: 'Health Society and Alumni', createdBy: u.admin._id, attendees: [] },
]);

console.log(`Seeded ${people.length} users, ${requestRows.length} requests, 5 contact requests and 3 blood drives.`);
console.log('Log in with admin@nust.edu.pk, ayesha.khan@seecs.edu.pk or zara.ahmed@seecs.edu.pk, password Donate@123');
await disconnectDB();
