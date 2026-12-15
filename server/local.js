// Local development server: `npm run dev` starts this (API on port 3001) together with Vite (site on 5173).
// Vite forwards every /api request here (see vite.config.js), so the browser sees one origin.
import app from './app.js';
import { checkConfig } from './config.js';

const missing = checkConfig();
if (missing.length) {
  console.error(`\n  Missing settings in .env: ${missing.join(', ')}\n  Copy .env.example to .env and fill it in.\n`);
  process.exit(1);
}

const port = Number(process.env.PORT || 3001);
app.listen(port, () => console.log(`API ready on http://localhost:${port}/api/health`));
