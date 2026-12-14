import { getDb, getHubStats } from './db.js';

getDb();
const stats = getHubStats();
console.log('SQLite database initialized & verified inside project:', JSON.stringify(stats, null, 2));
