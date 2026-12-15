// Finding donors who can help a patient (FR-6, FR-8, FR-9, FR-13).
import { User } from './models.js';
import { COMPAT, addMonths, waitMonths } from '../shared/blood.js';

/**
 * MongoDB filter: the donor's waiting period has passed (FR-6).
 * Men wait 3 months after a donation, women 4. Donors who never gave are always eligible.
 */
export function eligibleFilter(now = new Date()) {
  return {
    $or: [
      { 'donor.lastDonationDate': null },
      { 'donor.gender': 'Male', 'donor.lastDonationDate': { $lte: addMonths(now, -waitMonths('Male')) } },
      { 'donor.gender': 'Female', 'donor.lastDonationDate': { $lte: addMonths(now, -waitMonths('Female')) } },
    ],
  };
}

/** Everything that makes a donor searchable: active account, donor, available, eligible. */
export function searchableFilter() {
  return { status: 'active', isDonor: true, 'donor.isAvailable': true, ...eligibleFilter() };
}

/**
 * Compatible, eligible, available donors for a patient's blood group (FR-9).
 * The phone number is excluded by the schema (select:false), so it can never leak from here (NFR-7).
 */
export async function findDonors(patientGroup, { area = null, excludeId = null, withEmail = false } = {}) {
  const filter = { ...searchableFilter(), 'donor.bloodGroup': { $in: COMPAT[patientGroup] } };
  if (area) filter['donor.area'] = area;
  if (excludeId) filter._id = { $ne: excludeId };

  const fields = 'name donor.bloodGroup donor.area donor.donationCount' + (withEmail ? ' email' : '');
  const donors = await User.find(filter).select(fields).limit(100).lean();

  // Exact blood-group matches first, then the most experienced donors.
  return donors.sort(
    (a, b) =>
      (b.donor.bloodGroup === patientGroup) - (a.donor.bloodGroup === patientGroup) ||
      b.donor.donationCount - a.donor.donationCount ||
      a.name.localeCompare(b.name)
  );
}

/** Human label for a request's state; approved requests past their deadline count as expired (FR-12). */
export function requestState(r, now = new Date()) {
  if (r.status === 'approved') return new Date(r.deadline) > now ? 'Live' : 'Expired';
  return { pending: 'Pending approval', rejected: 'Rejected', fulfilled: 'Fulfilled', removed: 'Removed' }[r.status];
}

/** MongoDB filter for requests shown on the public feed (FR-11, FR-12). */
export function liveFilter(now = new Date()) {
  return { status: 'approved', deadline: { $gt: now } };
}
