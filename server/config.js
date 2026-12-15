// All settings come from environment variables (.env locally, the Vercel dashboard when deployed),
// so passwords and keys never appear in the code or in Git.

const env = process.env;

export const config = {
  mongoUri: env.MONGODB_URI || '',
  jwtSecret: env.JWT_SECRET || '',
  appUrl: (env.APP_URL || 'http://localhost:5173').replace(/\/$/, ''),
  production: env.NODE_ENV === 'production' || env.VERCEL === '1',
  allowedDomains: (env.ALLOWED_EMAIL_DOMAINS || 'nust.edu.pk,seecs.edu.pk').split(',').map((d) => d.trim().toLowerCase()).filter(Boolean),
  cronSecret: env.CRON_SECRET || '',
  mail: {
    driver: env.MAIL_DRIVER || 'outbox', // 'outbox' = save emails in MongoDB (demo); 'smtp' = really send them
    from: env.MAIL_FROM || 'KhoonKiAwaz <no-reply@khoonkiawaz.pk>',
    host: env.SMTP_HOST || '',
    port: Number(env.SMTP_PORT || 587),
    user: env.SMTP_USER || '',
    pass: env.SMTP_PASS || '',
  },
};

/** Stop with a clear message instead of a confusing crash later. */
export function checkConfig() {
  const missing = [];
  if (!config.mongoUri) missing.push('MONGODB_URI');
  if (!config.jwtSecret || config.jwtSecret.length < 16) missing.push('JWT_SECRET (at least 16 characters)');
  return missing;
}
