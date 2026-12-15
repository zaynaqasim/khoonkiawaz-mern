// Email. MAIL_DRIVER=outbox saves every email in the "outbox" collection, which the admin panel shows:
// ideal for local testing and demos with no real inbox. MAIL_DRIVER=smtp sends real email with Nodemailer.
import nodemailer from 'nodemailer';
import { config } from './config.js';
import { Outbox } from './models.js';
import { findDonors } from './matching.js';

let transport = null;

export async function sendMail(to, subject, text) {
  const body = `${text}\n\n--\nKhoonKiAwaz, the campus blood donor network\n${config.appUrl}`;
  if (config.mail.driver !== 'smtp') {
    await Outbox.create({ to, subject, body });
    return true;
  }
  try {
    transport ||= nodemailer.createTransport({
      host: config.mail.host,
      port: config.mail.port,
      secure: config.mail.port === 465,
      auth: config.mail.user ? { user: config.mail.user, pass: config.mail.pass } : undefined,
    });
    await transport.sendMail({ from: config.mail.from, to, subject, text: body });
    return true;
  } catch (err) {
    // A failed email must not break the action that triggered it: log it and carry on.
    console.error('Email failed:', err.message);
    return false;
  }
}

export const link = (path) => `${config.appUrl}${path}`;

/** True when emails are only saved locally, so the UI may show links that would normally arrive by email. */
export const showDevLinks = () => config.mail.driver !== 'smtp';

export function fmtWhen(date) {
  return new Date(date).toLocaleString('en-GB', {
    timeZone: 'Asia/Karachi', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
  });
}

/** FR-13: once a request is approved, email every compatible, eligible, available donor. Returns the count. */
export async function notifyMatchingDonors(request) {
  const donors = await findDonors(request.patientBloodGroup, {
    area: request.area,
    excludeId: request.requester,
    withEmail: true,
  });
  for (const d of donors) {
    await sendMail(
      d.email,
      `Urgent: ${request.patientBloodGroup} blood needed at ${request.hospital}`,
      `Hi ${d.name},\n\nA patient at ${request.hospital} needs ${request.units} unit(s) of ${request.patientBloodGroup} blood ` +
        `before ${fmtWhen(request.deadline)}.\nYour blood group (${d.donor.bloodGroup}) is compatible.\n\n` +
        `If you can help, open the request feed and press "I can donate":\n${link('/feed')}\n\n` +
        'Your phone number is shared only if you choose to help.'
    );
  }
  return donors.length;
}
