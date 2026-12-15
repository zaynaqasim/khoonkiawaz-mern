// Run the daily availability reminders by hand: npm run reminders (FR-7)
import { connectDB, disconnectDB } from '../server/db.js';
import { runReminders } from '../server/reminders.js';

await connectDB();
const result = await runReminders();
console.log(`${result.remindersSent} reminder(s) sent, ${result.markedUnavailable} donor(s) marked unavailable.`);
await disconnectDB();
