// MongoDB collections, defined as Mongoose schemas.
// Mongoose validates types and allowed values before anything is saved (a second line of defence after our own checks).
import mongoose from 'mongoose';
import { BLOOD_GROUPS, AREAS, GENDERS, REPORT_REASONS } from '../shared/blood.js';

const { Schema, model, models } = mongoose;
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name });

// ---- users: every account. The donor profile is EMBEDDED in the user document (one read, no join). ----
const donorSchema = new Schema(
  {
    bloodGroup: { type: String, enum: BLOOD_GROUPS, default: null },
    gender: { type: String, enum: GENDERS, default: null },
    age: { type: Number, min: 18, max: 60, default: null },
    area: { type: String, enum: AREAS, default: null },
    phone: { type: String, default: null, select: false }, // select:false = never returned unless asked for (NFR-7)
    lastDonationDate: { type: Date, default: null },
    donationCount: { type: Number, default: 0 },
    isAvailable: { type: Boolean, default: true },
    confirmedAt: { type: Date, default: Date.now }, // last "I'm still available" (FR-7)
    reminderSentAt: { type: Date, default: null },
  },
  { _id: false }
);

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false }, // bcrypt hash only (NFR-6)
    role: { type: String, enum: ['member', 'admin'], default: 'member' },
    isDonor: { type: Boolean, default: false },
    status: { type: String, enum: ['pending', 'active', 'suspended'], default: 'pending' },
    verifyToken: { type: String, default: null, select: false }, // SHA-256 of the emailed token
    resetToken: { type: String, default: null, select: false },
    resetExpires: { type: Date, default: null, select: false },
    emailVerifiedAt: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
    donor: { type: donorSchema, default: () => ({}) },
  },
  { timestamps: true }
);
userSchema.index({ 'donor.bloodGroup': 1, 'donor.isAvailable': 1, 'donor.area': 1 }); // fast search (NFR-2)

// ---- requests: urgent blood requests. Offers and reports are EMBEDDED arrays inside each request. ----
const offerSchema = new Schema({ donor: ref('User'), createdAt: { type: Date, default: Date.now } }, { _id: false });
const reportSchema = new Schema(
  {
    reporter: ref('User'),
    reason: { type: String, enum: REPORT_REASONS, required: true },
    details: { type: String, maxlength: 300, default: '' },
    status: { type: String, enum: ['open', 'dismissed', 'actioned'], default: 'open' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const requestSchema = new Schema(
  {
    requester: { ...ref('User'), required: true },
    patientBloodGroup: { type: String, enum: BLOOD_GROUPS, required: true },
    units: { type: Number, min: 1, max: 10, required: true },
    hospital: { type: String, required: true, trim: true, maxlength: 120 },
    area: { type: String, enum: AREAS, default: null }, // null = notify donors in all areas
    contactPhone: { type: String, required: true },
    deadline: { type: Date, required: true },
    status: { type: String, enum: ['pending', 'approved', 'rejected', 'fulfilled', 'removed'], default: 'pending' },
    notifiedCount: { type: Number, default: 0 },
    approvedBy: ref('User'),
    approvedAt: Date,
    fulfilledAt: Date,
    offers: { type: [offerSchema], default: [] },
    reports: { type: [reportSchema], default: [] },
  },
  { timestamps: true }
);
requestSchema.index({ status: 1, deadline: 1 });

// ---- contactrequests: "Contact donor" — the donor accepts (shares number) or declines (FR-14). ----
const contactSchema = new Schema(
  {
    requester: { ...ref('User'), required: true },
    donor: { ...ref('User'), required: true },
    request: ref('BloodRequest'),
    status: { type: String, enum: ['pending', 'accepted', 'declined'], default: 'pending' },
    respondedAt: Date,
  },
  { timestamps: true }
);
contactSchema.index({ requester: 1, createdAt: -1 });

// ---- events: campus blood drives (FR-15). Attendees are an array of user ids. ----
const eventSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 100 },
    venue: { type: String, required: true, trim: true, maxlength: 100 },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // "2026-12-20"
    startTime: { type: String, required: true, match: /^\d{2}:\d{2}$/ },
    endTime: { type: String, required: true, match: /^\d{2}:\d{2}$/ },
    organiser: { type: String, required: true, trim: true, maxlength: 100 },
    createdBy: ref('User'),
    attendees: { type: [{ type: Schema.Types.ObjectId, ref: 'User' }], default: [] },
  },
  { timestamps: true }
);

// ---- activity: logins, failed logins, contact attempts, reports. Deleted automatically after 90 days. ----
const activitySchema = new Schema({
  user: ref('User'),
  action: { type: String, required: true },
  detail: { type: String, default: '' },
  ip: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 90 },
});
activitySchema.index({ action: 1, detail: 1, createdAt: -1 });

// ---- outbox: emails saved instead of sent when MAIL_DRIVER=outbox (local and demo use). ----
const outboxSchema = new Schema({
  to: String,
  subject: String,
  body: String,
  createdAt: { type: Date, default: Date.now },
});

// "models.X ||" avoids redefining a model when Vercel reuses a warm function.
export const User = models.User || model('User', userSchema);
export const BloodRequest = models.BloodRequest || model('BloodRequest', requestSchema);
export const ContactRequest = models.ContactRequest || model('ContactRequest', contactSchema);
export const Event = models.Event || model('Event', eventSchema);
export const Activity = models.Activity || model('Activity', activitySchema);
export const Outbox = models.Outbox || model('Outbox', outboxSchema);
