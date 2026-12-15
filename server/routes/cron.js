// GET /api/cron/reminders, called once a day by Vercel Cron (see vercel.json).
// Vercel sends "Authorization: Bearer <CRON_SECRET>", so nobody else can trigger it (401 otherwise).
import { Router } from 'express';
import { route, HttpError } from '../http.js';
import { config } from '../config.js';
import { runReminders } from '../reminders.js';

const router = Router();

router.get('/reminders', route(async (req, res) => {
  if (!config.cronSecret || req.get('Authorization') !== `Bearer ${config.cronSecret}`) {
    throw new HttpError(401, 'Not allowed.');
  }
  res.json(await runReminders());
}));

export default router;
