// FR-7: the daily availability check, run by Vercel Cron (or `npm run reminders` locally).
//  1. Donors who have not confirmed availability for 90 days get a reminder email.
//  2. Donors who ignored the reminder for 14 days are marked unavailable (hidden from search).
import { User } from './models.js';
import { sendMail, link } from './mail.js';

const DAY = 24 * 60 * 60 * 1000;

export async function runReminders(now = new Date()) {
  const due = await User.find({
    status: 'active',
    isDonor: true,
    'donor.isAvailable': true,
    'donor.confirmedAt': { $lt: new Date(now - 90 * DAY) },
    'donor.reminderSentAt': null,
  }).select('name email');

  for (const d of due) {
    await sendMail(d.email, 'Are you still available to donate blood?',
      `Hi ${d.name},\n\nIt has been 90 days since you last confirmed your availability on KhoonKiAwaz.\n` +
        `Please confirm within 14 days so patients can keep finding you:\n${link('/donor?tab=availability')}\n\n` +
        'If we do not hear from you, you will be hidden from search until you confirm.');
    await User.updateOne({ _id: d._id }, { 'donor.reminderSentAt': now });
  }

  // Ignored for 14 days: reminder sent before now-14d, and no confirmation since the reminder.
  const ignored = await User.find({
    'donor.isAvailable': true,
    'donor.reminderSentAt': { $ne: null, $lt: new Date(now - 14 * DAY) },
  }).select('donor.confirmedAt donor.reminderSentAt');
  const toHide = ignored.filter((u) => u.donor.confirmedAt < u.donor.reminderSentAt).map((u) => u._id);
  if (toHide.length) await User.updateMany({ _id: { $in: toHide } }, { 'donor.isAvailable': false });

  return { remindersSent: due.length, markedUnavailable: toHide.length };
}
