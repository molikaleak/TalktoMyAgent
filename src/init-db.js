import { initDb, getHubStats } from './db.js';

await initDb();
const stats = await getHubStats();
console.log('Database initialized & verified:', JSON.stringify(stats, null, 2));
process.exit(0);
