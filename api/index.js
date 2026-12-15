// Vercel entry point. Vercel turns this file into a serverless function, and vercel.json sends every
// /api/... request here. An Express app is a plain (req, res) handler, so it can be exported as is.
import app from '../server/app.js';

export default app;
