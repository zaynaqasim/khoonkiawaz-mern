// End-to-end tests of the API: one or more per SRS requirement.
// They change data, so start from FRESH sample data:
//   npm run seed          (terminal 1)
//   npm run dev:api       (terminal 1, leave running)
//   npm test              (terminal 2)
// Needs MAIL_DRIVER=outbox (the tests read confirmation and reset links from the admin outbox)
// and the same .env as the server (for CRON_SECRET and the direct database check).
import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

const BASE = (process.env.TEST_URL || 'http://localhost:3001').replace(/\/$/, '');
const PW = 'Donate@123';
const PHONE = /03\d{2}[ -]?\d{7}/;

/** A tiny browser: remembers the login cookie and sends the CSRF header. */
class Client {
  cookie = '';
  async req(method, path, body, { csrf = true, headers = {} } = {}) {
    const h = { 'Content-Type': 'application/json', ...headers };
    if (csrf) h['X-Requested-With'] = 'KhoonKiAwaz';
    if (this.cookie) h.Cookie = this.cookie;
    const started = Date.now();
    const res = await fetch(`${BASE}/api${path}`, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const c of res.headers.getSetCookie()) {
      const [name, value] = c.split(';')[0].split('=');
      if (name === 'kka_token') this.cookie = value ? `kka_token=${value}` : '';
    }
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch { /* 204 has no body */ }
    return { status: res.status, data, text, ms: Date.now() - started, type: res.headers.get('content-type') || '' };
  }
  get(p, o) { return this.req('GET', p, undefined, o); }
  post(p, b = {}, o) { return this.req('POST', p, b, o); }
  put(p, b = {}) { return this.req('PUT', p, b); }
  patch(p, b = {}) { return this.req('PATCH', p, b); }
  del(p) { return this.req('DELETE', p); }
  login(email, password = PW) { return this.post('/auth/login', { email, password }); }
}

const guest = new Client();
const admin = new Client();
const names = (r) => r.data.donors.map((d) => d.name);

/** The newest token link of a kind ("verify" or "reset") emailed to an address, read from the admin outbox. */
async function emailedToken(to, kind) {
  const { data } = await admin.get('/admin/outbox');
  const mail = data.emails.find((m) => m.to === to && m.body.includes(`/${kind}?token=`));
  assert.ok(mail, `no ${kind} email found for ${to}`);
  return mail.body.match(/token=([a-f0-9]{64})/)[1];
}

test('setup: admin can log in', async () => {
  const r = await admin.login('admin@nust.edu.pk');
  assert.equal(r.status, 200, 'Run "npm run seed" first, and start the API with MAIL_DRIVER=outbox');
});

// ---------------- FR-1, FR-2 registration ----------------
const dua = new Client();
test('FR-1 a non-university email is rejected (422)', async () => {
  const r = await guest.post('/auth/register', { name: 'Dua Fatima', email: 'dua@gmail.com', password: 'abc12345', donor: true });
  assert.equal(r.status, 422);
  assert.match(r.data.fields.email, /university email/);
});
test('FR-1 a weak password is rejected beside the field (422)', async () => {
  const r = await guest.post('/auth/register', { name: 'Dua Fatima', email: 'dua.fatima@seecs.edu.pk', password: 'short', donor: true });
  assert.equal(r.status, 422);
  assert.match(r.data.fields.password, /at least 8/);
});
test('FR-1 a valid registration is created (201) and emails a link', async () => {
  const r = await guest.post('/auth/register', { name: 'Dua Fatima', email: 'dua.fatima@seecs.edu.pk', password: 'Blood2026', donor: true });
  assert.equal(r.status, 201);
  assert.ok(await emailedToken('dua.fatima@seecs.edu.pk', 'verify'));
});
test('FR-1 the same email twice is a conflict (409)', async () => {
  const r = await guest.post('/auth/register', { name: 'Dua Fatima', email: 'dua.fatima@seecs.edu.pk', password: 'Blood2026', donor: true });
  assert.equal(r.status, 409);
});
test('FR-1 login is blocked until the email is confirmed (403)', async () => {
  const r = await dua.login('dua.fatima@seecs.edu.pk', 'Blood2026');
  assert.equal(r.status, 403);
  assert.match(r.data.error, /confirm your email/);
});
test('FR-1 the confirmation link activates the account', async () => {
  const token = await emailedToken('dua.fatima@seecs.edu.pk', 'verify');
  assert.equal((await guest.post('/auth/verify', { token })).status, 200);
  assert.equal((await guest.post('/auth/verify', { token })).status, 404, 'a used link must not work twice');
  const r = await dua.login('dua.fatima@seecs.edu.pk', 'Blood2026');
  assert.equal(r.status, 200);
  assert.equal(r.data.user.isDonor, true);
});
test('FR-2 a donor can also use the requester endpoints', async () => {
  assert.equal((await dua.get('/requests/mine')).status, 200);
});

// ---------------- FR-3 login, logout, reset ----------------
const zara = new Client();
test('FR-3 a wrong password gives 401', async () => {
  const r = await zara.login('zara.ahmed@seecs.edu.pk', 'wrong-password');
  assert.equal(r.status, 401);
});
test('FR-3 log in, then log out ends the session (204)', async () => {
  assert.equal((await zara.login('zara.ahmed@seecs.edu.pk')).status, 200);
  assert.equal((await zara.get('/auth/me')).data.user.name, 'Zara Ahmed');
  assert.equal((await zara.post('/auth/logout')).status, 204);
  assert.equal((await zara.get('/auth/me')).data.user, null);
  assert.equal((await zara.get('/requests/mine')).status, 401);
});
test('FR-3 the reset link sets a new password', async () => {
  assert.equal((await guest.post('/auth/forgot', { email: 'zara.ahmed@seecs.edu.pk' })).status, 200);
  const token = await emailedToken('zara.ahmed@seecs.edu.pk', 'reset');
  assert.equal((await guest.post('/auth/reset', { token, password: 'weak' })).status, 422);
  assert.equal((await guest.post('/auth/reset', { token, password: 'NewPass123' })).status, 200);
  assert.equal((await zara.login('zara.ahmed@seecs.edu.pk', 'NewPass123')).status, 200);
});

// ---------------- FR-4, FR-5, FR-6 donor profile ----------------
const goodProfile = { name: 'Dua Fatima', bloodGroup: 'B+', gender: 'Female', age: 20, area: 'H-12 (NUST)', phone: '0333 1234567', lastDonationDate: '' };
test('FR-4 an invalid phone and a future donation date are rejected (422)', async () => {
  const r = await dua.put('/donor', { ...goodProfile, phone: '12345', lastDonationDate: '2099-01-01' });
  assert.equal(r.status, 422);
  assert.ok(r.data.fields.phone && r.data.fields.lastDonationDate);
});
test('FR-4 a valid profile is saved and appears in a matching search', async () => {
  assert.equal((await dua.put('/donor', goodProfile)).status, 200);
  assert.ok(names(await guest.get('/donors?group=B%2B&area=H-12%20(NUST)')).includes('Dua F.'));
});
test('FR-5 an unavailable donor is hidden from search', async () => {
  await dua.patch('/donor/availability', { available: false });
  assert.ok(!names(await guest.get('/donors?group=B%2B')).includes('Dua F.'));
  await dua.patch('/donor/availability', { available: true });
  assert.ok(names(await guest.get('/donors?group=B%2B')).includes('Dua F.'));
});
test('FR-6 a donor who gave 1 month ago (Omar) is hidden; Ayesha (5 months) is shown', async () => {
  const n = names(await guest.get('/donors?group=O-'));
  assert.ok(!n.includes('Omar L.'));
  assert.ok(n.includes('Ayesha K.'));
});
test('FR-6 recording a donation today hides the donor until eligible', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const r = await dua.put('/donor', { ...goodProfile, lastDonationDate: today });
  assert.equal(r.data.donationCount, 1);
  assert.ok(!names(await guest.get('/donors?group=B%2B')).includes('Dua F.'));
});

// ---------------- FR-7 reminders ----------------
test('FR-7 the reminder job needs its secret (401)', async () => {
  assert.equal((await guest.get('/cron/reminders')).status, 401);
});
test('FR-7 the job reminds Faizan and hides Bilal, who ignored his reminder', async () => {
  const r = await guest.get('/cron/reminders', { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.data, { remindersSent: 1, markedUnavailable: 1 });
  assert.ok(!names(await guest.get('/donors?group=A%2B&area=G-13')).includes('Bilal R.'));
});

// ---------------- FR-8, FR-9 search ----------------
test('FR-8 / FR-9 / NFR-2 a guest searches AB+ and gets many compatible groups, fast, with no phones', async () => {
  const r = await guest.get('/donors?group=AB%2B');
  assert.equal(r.status, 200);
  assert.ok(new Set(r.data.donors.map((d) => d.bloodGroup)).size >= 5);
  assert.ok(!PHONE.test(r.text), 'no phone number may appear in search results');
  assert.ok(r.ms < 2000, `search took ${r.ms} ms`);
});
test('FR-9 an unknown blood group is a bad request (400)', async () => {
  assert.equal((await guest.get('/donors?group=ZZ')).status, 400);
});

// ---------------- FR-10 to FR-13 requests ----------------
let newId;
test('FR-10 an invalid request gets an error per field (422)', async () => {
  const r = await zara.post('/requests', { patientBloodGroup: 'B+', units: 0, hospital: '', deadline: '2020-01-01T10:00:00Z', contactPhone: '123' });
  assert.equal(r.status, 422);
  for (const f of ['units', 'hospital', 'deadline', 'contactPhone']) assert.ok(r.data.fields[f], `missing error for ${f}`);
});
test('FR-10 a valid request is saved as pending (201)', async () => {
  const deadline = new Date(Date.now() + 24 * 3600e3).toISOString();
  const r = await zara.post('/requests', { patientBloodGroup: 'B+', units: 2, hospital: '<script>alert(1)</script> Shifa', area: '', deadline, contactPhone: '0321 5550101' });
  assert.equal(r.status, 201);
  newId = r.data.id;
  const mine = await zara.get('/requests/mine');
  assert.equal(mine.data.requests.find((x) => x.id === newId).state, 'Pending approval');
});
test('NFR-9 the API returns data as JSON (never HTML), so React shows the script tag as text', async () => {
  const r = await zara.get('/requests/mine');
  assert.match(r.type, /application\/json/);
});
test('FR-11 a pending request is not public', async () => {
  assert.ok(!(await guest.get('/requests')).data.requests.some((x) => x.id === newId));
});
test('FR-13 approval emails every compatible, eligible, available donor', async () => {
  const r = await admin.patch(`/admin/requests/${newId}`, { action: 'approve' });
  assert.equal(r.status, 200);
  assert.ok(r.data.notified >= 3, `only ${r.data.notified} donors emailed`);
  const { data } = await admin.get('/admin/outbox');
  assert.ok(data.emails.filter((m) => m.subject.startsWith('Urgent: B+')).length >= r.data.notified);
});
test('FR-11 the approved request appears on the feed; NFR-7 no phones on public pages', async () => {
  const feed = await guest.get('/requests');
  assert.ok(feed.data.requests.some((x) => x.id === newId));
  assert.ok(!PHONE.test(feed.text));
  assert.ok(!PHONE.test((await guest.get('/home')).text));
});
test('FR-15 an admin can reject a request', async () => {
  const pending = await admin.get('/admin/requests?view=pending');
  const shifa = pending.data.requests.find((x) => x.hospital === 'Shifa International');
  assert.equal((await admin.patch(`/admin/requests/${shifa.id}`, { action: 'reject' })).status, 200);
  assert.equal((await admin.patch(`/admin/requests/${shifa.id}`, { action: 'reject' })).status, 404, 'already moderated');
});
test('FR-12 a request past its deadline is not on the feed', async () => {
  assert.ok(!(await guest.get('/requests')).data.requests.some((x) => x.hospital === 'Ali Medical Centre'));
});
test('FR-12 marking fulfilled removes it from the feed', async () => {
  assert.equal((await zara.patch(`/requests/${newId}`, { status: 'fulfilled' })).status, 200);
  assert.ok(!(await guest.get('/requests')).data.requests.some((x) => x.id === newId));
});

// ---------------- FR-14 contact with consent ----------------
const hira = new Client();
const ayesha = new Client();
test('FR-14 a requester contacts a donor (201); asking twice is a conflict (409)', async () => {
  const s = await zara.get('/donors?group=B%2B&area=I-8');
  const id = s.data.donors[0].id;
  assert.equal((await zara.post('/contacts', { donorId: id })).status, 201);
  assert.equal((await zara.post('/contacts', { donorId: id })).status, 409);
});
test('FR-14 the phone stays hidden until the donor accepts, then only that requester sees it', async () => {
  assert.ok(!(await zara.get('/contacts/sent')).text.includes('0302 3334455'));
  await hira.login('hira.saeed@seecs.edu.pk');
  const received = await hira.get('/contacts/received');
  const id = received.data.contacts[0].id;
  assert.equal((await hira.patch(`/contacts/${id}`, { status: 'accepted' })).status, 200);
  assert.ok((await zara.get('/contacts/sent')).text.includes('0302 3334455'));
  assert.ok(!(await guest.get('/donors?group=B%2B')).text.includes('0302 3334455'));
});
test('FR-14 a donor can decline; a second answer is refused (404)', async () => {
  await ayesha.login('ayesha.khan@seecs.edu.pk');
  const id = (await ayesha.get('/contacts/received')).data.contacts[0].id;
  assert.equal((await ayesha.patch(`/contacts/${id}`, { status: 'declined' })).status, 200);
  assert.equal((await ayesha.patch(`/contacts/${id}`, { status: 'accepted' })).status, 404);
});
test('FR-14 "I can donate" shares the donor’s number with the requester', async () => {
  const pims = (await guest.get('/requests?group=O-')).data.requests.find((x) => x.hospital === 'PIMS, Islamabad');
  assert.equal((await ayesha.post(`/requests/${pims.id}/offers`)).status, 201);
  assert.equal((await ayesha.post(`/requests/${pims.id}/offers`)).status, 409);
  assert.ok((await zara.get('/requests/mine')).text.includes('0300 1112233'));
});
test('FR-14 a donor whose blood group cannot help is refused (422)', async () => {
  const usman = new Client();
  await usman.login('usman.tariq@nust.edu.pk'); // O+ cannot give to an O- patient
  const pims = (await guest.get('/requests?group=O-')).data.requests.find((x) => x.hospital === 'PIMS, Islamabad');
  const r = await usman.post(`/requests/${pims.id}/offers`);
  assert.equal(r.status, 422);
  assert.match(r.data.error, /cannot be given/);
});

// ---------------- NFR-10 daily contact limit ----------------
test('NFR-10 the 11th contact request in a day is refused (429)', async () => {
  const sara = new Client();
  await sara.login('sara.qureshi@seecs.edu.pk');
  const ids = (await sara.get('/donors?group=AB%2B')).data.donors.map((d) => d.id);
  assert.ok(ids.length >= 10, `need 10 donors, found ${ids.length}`);
  const codes = [];
  for (const id of ids.slice(0, 10)) codes.push((await sara.post('/contacts', { donorId: id })).status);
  assert.deepEqual(codes, Array(10).fill(201));
  assert.equal((await sara.post('/contacts', { donorId: ids[0] })).status, 429);
});

// ---------------- FR-15 events, FR-16 reports ----------------
test('FR-15 an invalid blood drive is rejected (422); a valid one is created (201) and listed', async () => {
  const bad = await admin.post('/admin/events', { title: '', venue: 'Hall', date: '2020-01-01', startTime: '10:00', endTime: '09:00', organiser: 'Health Society' });
  assert.equal(bad.status, 422);
  assert.ok(bad.data.fields.date && bad.data.fields.endTime && bad.data.fields.title);
  const date = new Date(Date.now() + 5 * 86400e3).toISOString().slice(0, 10);
  const ok = await admin.post('/admin/events', { title: 'Test Drive 2026', venue: 'C1 Hall', date, startTime: '10:00', endTime: '14:00', organiser: 'Health Society' });
  assert.equal(ok.status, 201);
  assert.ok((await guest.get('/events')).data.events.some((e) => e.title === 'Test Drive 2026'));
  assert.equal((await admin.del(`/admin/events/${ok.data.id}`)).status, 204);
});
test('FR-15 attending a drive is a PUT, cancelling is a DELETE', async () => {
  const ev = (await zara.get('/events')).data.events[0];
  assert.equal((await zara.put(`/events/${ev._id}/attendance`)).data.mine, true);
  assert.equal((await zara.del(`/events/${ev._id}/attendance`)).data.mine, false);
});
test('FR-15 an admin can remove a live request', async () => {
  const live = await admin.get('/admin/requests?view=live');
  const kulsum = live.data.requests.find((x) => x.hospital === 'Kulsum International');
  assert.equal((await admin.patch(`/admin/requests/${kulsum.id}`, { action: 'remove' })).status, 200);
  assert.ok(!(await guest.get('/requests')).data.requests.some((x) => x.hospital === 'Kulsum International'));
});
test('FR-16 members report a request; the admin removes it and suspends the poster', async () => {
  const maroof = (await guest.get('/requests')).data.requests.find((x) => x.hospital === 'Maroof International');
  assert.equal((await zara.post(`/requests/${maroof.id}/reports`, { reason: 'Looks fake', details: 'Number not reachable' })).status, 201);
  assert.equal((await zara.post(`/requests/${maroof.id}/reports`, { reason: 'Looks fake' })).status, 409);
  const reports = (await admin.get('/admin/reports')).data.reports;
  assert.equal(reports.find((x) => x.requestId === maroof.id).count, 2);
  assert.equal((await admin.patch(`/admin/reports/${maroof.id}`, { action: 'suspend' })).status, 200);
  const r = await new Client().login('ali.raza@nust.edu.pk');
  assert.equal(r.status, 403);
  assert.match(r.data.error, /suspended/);
});

// ---------------- Security and access control ----------------
test('NFR-8 a member gets 403 on admin endpoints; a guest gets 401', async () => {
  assert.equal((await ayesha.get('/admin/stats')).status, 403);
  assert.equal((await new Client().get('/admin/stats')).status, 401);
});
test('NFR-9 NoSQL injection in the login form fails safely (401)', async () => {
  const r = await new Client().post('/auth/login', { email: { $ne: null }, password: { $ne: null } });
  assert.equal(r.status, 401);
});
test('NFR-9 a data change without the CSRF header is refused (403)', async () => {
  const r = await zara.req('POST', '/requests', {}, { csrf: false });
  assert.equal(r.status, 403);
});
test('NFR-9 five wrong passwords lock the email for 15 minutes (429)', async () => {
  const c = new Client();
  for (let i = 0; i < 5; i++) await c.login('omar.latif@seecs.edu.pk', 'wrong');
  assert.equal((await c.login('omar.latif@seecs.edu.pk')).status, 429);
});
test('NFR-6 passwords are stored only as bcrypt hashes', async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  const doc = await mongoose.connection.collection('users').findOne({ email: 'dua.fatima@seecs.edu.pk' });
  await mongoose.disconnect();
  assert.match(doc.passwordHash, /^\$2[aby]\$10\$/);
  assert.ok(!doc.passwordHash.includes('Blood2026'));
});
test('NFR-1 public endpoints respond in under a second', async () => {
  for (const p of ['/home', '/donors?group=O-', '/requests', '/events']) {
    const r = await guest.get(p);
    assert.ok(r.ms < 1000, `${p} took ${r.ms} ms`);
  }
});
