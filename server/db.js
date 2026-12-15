import dns from 'node:dns';
import mongoose from 'mongoose';
import { config } from './config.js';

// Optional: some networks (and Node on Windows) can't do the DNS "SRV" lookup that mongodb+srv:// strings need,
// which fails with "querySrv ECONNREFUSED". Setting DNS_SERVERS=8.8.8.8,1.1.1.1 in .env uses public DNS instead.
// Leave it unset on Vercel.
if (process.env.DNS_SERVERS) {
  dns.setServers(process.env.DNS_SERVERS.split(',').map((s) => s.trim()));
}

// NoSQL-injection defence: routes never put request data into a query as-is. str() in http.js turns any
// non-string input (such as {"$ne": null}) into '', and ids go through objectId(). strictQuery drops unknown fields.
mongoose.set('strictQuery', true);

let connecting = null;

export async function connectDB() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!connecting) {
    connecting = mongoose
      .connect(config.mongoUri, { serverSelectionTimeoutMS: 8000 })
      .catch((err) => {
        connecting = null; // allow a retry on the next request
        throw err;
      });
  }
  await connecting;
  return mongoose.connection;
}

export async function disconnectDB() {
  await mongoose.disconnect();
  connecting = null;
}
