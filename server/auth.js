// Login state and role-based access control (FR-2, FR-3, NFR-8).
// After login the server sets an HttpOnly cookie holding a signed JWT with the user's id.
// JavaScript in the page cannot read the cookie, so an XSS bug cannot steal it.
import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { User, Activity } from './models.js';
import { HttpError, clientIp } from './http.js';

const COOKIE = 'kka_token';
const WEEK = 7 * 24 * 60 * 60 * 1000;

export function setLoginCookie(res, userId) {
  const token = jwt.sign({ sub: String(userId) }, config.jwtSecret, { expiresIn: '7d' });
  res.cookie(COOKIE, token, {
    httpOnly: true, // not readable by JavaScript
    sameSite: 'lax', // not sent with requests started by other sites (CSRF defence)
    secure: config.production, // HTTPS only when deployed
    maxAge: WEEK,
    path: '/',
  });
}

export function clearLoginCookie(res) {
  res.clearCookie(COOKIE, { path: '/' });
}

/**
 * Middleware on every request: if the cookie holds a valid token, load that user from the database.
 * The user is re-read each time, so a suspended account loses access immediately.
 */
export async function loadUser(req, res, next) {
  req.user = null;
  const token = req.cookies?.[COOKIE];
  if (!token) return next();
  try {
    const { sub } = jwt.verify(token, config.jwtSecret);
    const user = await User.findById(sub);
    if (user && user.status === 'active') req.user = user;
    else clearLoginCookie(res);
  } catch {
    clearLoginCookie(res); // expired or tampered token
  }
  next();
}

/** 401 Unauthorized when nobody is logged in. */
export function requireLogin(req, res, next) {
  if (!req.user) return next(new HttpError(401, 'Please log in to continue.'));
  next();
}

/** 403 Forbidden when logged in without the admin role. */
export function requireAdmin(req, res, next) {
  if (!req.user) return next(new HttpError(401, 'Please log in to continue.'));
  if (req.user.role !== 'admin') return next(new HttpError(403, 'Access restricted: this needs an admin account.'));
  next();
}

/** The user fields the browser may see. Never the password hash, tokens or phone number. */
export function publicUser(user) {
  if (!user) return null;
  const d = user.donor || {};
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    isDonor: user.isDonor,
    donor: user.isDonor
      ? {
          bloodGroup: d.bloodGroup, gender: d.gender, area: d.area,
          lastDonationDate: d.lastDonationDate, donationCount: d.donationCount,
          isAvailable: d.isAvailable, confirmedAt: d.confirmedAt,
        }
      : null,
  };
}

/** Registration is limited to the university's email domains and their subdomains (FR-1). */
export function emailAllowed(email) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return false;
  const domain = email.split('@')[1].toLowerCase();
  return config.allowedDomains.some((d) => domain === d || domain.endsWith('.' + d));
}

/** Record logins, failed logins, contact attempts and reports, so admins can spot abuse. */
export async function logActivity(req, userId, action, detail = '') {
  await Activity.create({ user: userId || null, action, detail: String(detail).slice(0, 200), ip: clientIp(req) });
}
