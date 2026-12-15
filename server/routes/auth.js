// Accounts: register, confirm email, log in, log out, who am I, forgot and reset password (FR-1 to FR-3).
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { User, Activity } from '../models.js';
import { route, str, HttpError, validationFailed } from '../http.js';
import { setLoginCookie, clearLoginCookie, publicUser, emailAllowed, logActivity } from '../auth.js';
import { sendMail, link, showDevLinks } from '../mail.js';
import { NAME_RE, passwordProblem } from '../../shared/blood.js';

const router = Router();
const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');
const newToken = () => crypto.randomBytes(32).toString('hex');
const isToken = (t) => /^[a-f0-9]{64}$/.test(t);

// POST /api/auth/register -> 201 Created, 409 Conflict (email taken) or 422 (invalid fields)
router.post('/register', route(async (req, res) => {
  const name = str(req.body.name, 80);
  const email = str(req.body.email, 120).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const wantsToDonate = req.body.donor === true;

  const fields = {};
  if (!NAME_RE.test(name)) fields.name = 'Enter your full name (letters only).';
  if (!emailAllowed(email)) fields.email = 'Use your university email, e.g. name@seecs.edu.pk';
  const pwProblem = passwordProblem(password);
  if (pwProblem) fields.password = pwProblem;
  if (Object.keys(fields).length) throw validationFailed(fields);

  if (await User.exists({ email })) {
    throw new HttpError(409, 'An account with this email already exists.', { email: 'An account with this email already exists. Try logging in.' });
  }

  const token = newToken();
  await User.create({
    name,
    email,
    passwordHash: await bcrypt.hash(password, 10), // bcrypt, cost 10 (NFR-6)
    isDonor: wantsToDonate,
    verifyToken: sha256(token), // only the hash is stored, so a database leak can't activate accounts
  });

  const verifyLink = link(`/verify?token=${token}`);
  await sendMail(email, 'Confirm your KhoonKiAwaz account',
    `Hi ${name},\n\nPlease confirm your university email to activate your account:\n${verifyLink}\n\nIf you did not sign up, ignore this email.`);

  res.status(201).json({
    message: 'Check your inbox for a confirmation link.',
    ...(showDevLinks() ? { devLink: `/verify?token=${token}` } : {}),
  });
}));

// POST /api/auth/verify { token } -> 200, or 404 if the link is invalid or already used
router.post('/verify', route(async (req, res) => {
  const token = str(req.body.token, 64);
  const user = isToken(token) ? await User.findOne({ verifyToken: sha256(token), status: 'pending' }) : null;
  if (!user) throw new HttpError(404, 'This confirmation link is invalid or was already used. Try logging in.');
  user.status = 'active';
  user.emailVerifiedAt = new Date();
  user.verifyToken = null;
  await user.save();
  res.json({ message: 'Email confirmed. You can now log in.' });
}));

// POST /api/auth/login -> 200 + cookie, 401 wrong password, 403 pending/suspended, 429 too many failures
router.post('/login', route(async (req, res) => {
  const email = str(req.body.email, 120).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  // Brute-force protection: 5 failed attempts for one email in 15 minutes locks it for a while.
  const recentFails = await Activity.countDocuments({
    action: 'login_failed', detail: email, createdAt: { $gt: new Date(Date.now() - 15 * 60 * 1000) },
  });
  if (recentFails >= 5) throw new HttpError(429, 'Too many failed attempts. Please wait 15 minutes or reset your password.');

  const user = email ? await User.findOne({ email }).select('+passwordHash') : null;
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    await logActivity(req, user?._id, 'login_failed', email);
    throw new HttpError(401, 'Email or password is incorrect.'); // same message either way: don't reveal which emails exist
  }
  if (user.status === 'pending') throw new HttpError(403, 'Please confirm your email first. We sent a link to your university inbox.');
  if (user.status === 'suspended') throw new HttpError(403, 'This account is suspended. Contact the university health society.');

  user.lastLoginAt = new Date();
  await user.save();
  setLoginCookie(res, user._id);
  await logActivity(req, user._id, 'login');
  res.json({ user: publicUser(user) });
}));

// POST /api/auth/logout -> 204 No Content
router.post('/logout', (req, res) => {
  clearLoginCookie(res);
  res.status(204).end();
});

// GET /api/auth/me -> the logged-in user, or null
router.get('/me', (req, res) => res.json({ user: publicUser(req.user) }));

// POST /api/auth/forgot { email } -> always 200, so nobody can find out which emails are registered
router.post('/forgot', route(async (req, res) => {
  const email = str(req.body.email, 120).toLowerCase();
  const user = email ? await User.findOne({ email, status: 'active' }) : null;
  let devLink;
  if (user) {
    const token = newToken();
    user.resetToken = sha256(token);
    user.resetExpires = new Date(Date.now() + 60 * 60 * 1000); // one hour
    await user.save();
    await sendMail(email, 'Reset your KhoonKiAwaz password',
      `Hi ${user.name},\n\nUse this link within one hour to choose a new password:\n${link(`/reset?token=${token}`)}\n\nIf you did not ask for this, ignore this email.`);
    if (showDevLinks()) devLink = `/reset?token=${token}`;
  }
  res.json({ message: 'If an account exists for that email, we have sent a reset link. It works for one hour.', ...(devLink ? { devLink } : {}) });
}));

// POST /api/auth/reset { token, password } -> 200, 404 expired link, 422 weak password
router.post('/reset', route(async (req, res) => {
  const token = str(req.body.token, 64);
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const user = isToken(token)
    ? await User.findOne({ resetToken: sha256(token), resetExpires: { $gt: new Date() } })
    : null;
  if (!user) throw new HttpError(404, 'This reset link is invalid or has expired. Ask for a new one.');
  const problem = passwordProblem(password);
  if (problem) throw validationFailed({ password: problem });
  user.passwordHash = await bcrypt.hash(password, 10);
  user.resetToken = null;
  user.resetExpires = null;
  await user.save();
  res.json({ message: 'Password changed. Log in with your new password.' });
}));

export default router;
