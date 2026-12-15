// The Express application. Every request passes through this middleware chain, top to bottom:
//   security headers -> JSON body parser -> cookies -> config check -> CSRF guard -> database -> current user -> routes
// If any step calls next(error) or throws, the error handler at the bottom builds the response.
import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { checkConfig, config } from './config.js';
import { connectDB } from './db.js';
import { loadUser } from './auth.js';
import { HttpError } from './http.js';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import requestRoutes from './routes/requests.js';
import contactRoutes from './routes/contacts.js';
import donorRoutes from './routes/donor.js';
import adminRoutes from './routes/admin.js';
import cronRoutes from './routes/cron.js';

const app = express();
app.disable('x-powered-by'); // don't advertise the framework
app.set('trust proxy', 1); // Vercel sits in front of us: trust its X-Forwarded-For for client IPs

// 1. Security headers: Content-Security-Policy, X-Frame-Options, nosniff, HSTS and more.
app.use(helmet());

// 2. Parse JSON bodies (small limit so huge payloads are refused with 413) and cookies.
app.use(express.json({ limit: '20kb' }));
app.use(cookieParser());

// 3. Refuse to run without the settings we need, with a message that says what is missing.
app.use((req, res, next) => {
  const missing = checkConfig();
  if (missing.length) return next(new HttpError(500, `Server is not configured. Missing: ${missing.join(', ')}`));
  next();
});

// 4. CSRF guard: every request that changes data must carry our custom header. A form or script on
//    another website cannot add it without our permission (the browser would need CORS, which we never allow).
app.use((req, res, next) => {
  const changesData = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  if (changesData && req.get('X-Requested-With') !== 'KhoonKiAwaz') {
    return next(new HttpError(403, 'Request blocked: missing security header (CSRF protection).'));
  }
  next();
});

// 5. Connect to MongoDB (reused between requests). 503 Service Unavailable if it cannot be reached.
app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    console.error('MongoDB connection failed:', err.message);
    next(new HttpError(503, 'The database is not reachable right now. Please try again shortly.'));
  }
});

// 6. Who is logged in (from the HttpOnly cookie).
app.use(loadUser);

// 7. Routes. Each file groups the endpoints for one part of the site.
app.get('/api/health', (req, res) => res.json({ ok: true, database: mongoose.connection.readyState === 1 }));
app.use('/api/auth', authRoutes);
app.use('/api', publicRoutes);
app.use('/api/requests', requestRoutes);
app.use('/api/contacts', contactRoutes);
app.use('/api/donor', donorRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/cron', cronRoutes);

// 8. Unknown API address: 404 Not Found.
app.use((req, res, next) => next(new HttpError(404, `No API endpoint for ${req.method} ${req.path}`)));

// 9. Error handler: turns every kind of failure into one JSON shape { error, fields } with the right status code.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  let status = err.status || 500;
  let message = err.message;
  let fields = err.fields;

  if (err instanceof mongoose.Error.ValidationError) {
    // Mongoose schema rules (enum, min, max, required) caught bad data
    status = 422;
    message = 'Please fix the highlighted fields.';
    fields = Object.fromEntries(Object.entries(err.errors).map(([k, e]) => [k.split('.').pop(), e.message]));
  } else if (err instanceof mongoose.Error.CastError) {
    status = 400;
    message = `Invalid value for ${err.path}.`;
  } else if (err.code === 11000) {
    status = 409; // duplicate key, e.g. an email that already exists
    message = 'That already exists.';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'The request body is not valid JSON.';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'The request is too large.';
  }

  if (status >= 500 && !(err instanceof HttpError)) console.error(err); // log unexpected crashes only
  // Never show internal details (stack traces, queries) to users in production.
  if (status === 500 && config.production && !(err instanceof HttpError)) message = 'Something went wrong on our side.';
  res.status(status).json({ error: message, ...(fields ? { fields } : {}) });
});

export default app;
