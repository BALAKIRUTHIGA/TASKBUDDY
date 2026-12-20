require('dotenv').config();
const app = require('./app');
const pool = require('./config/db');

for (const key of ['JWT_SECRET', 'DB_USER', 'DB_PASSWORD']) {
  if (!process.env[key]) { console.error(`Missing ${key} in server/.env. Copy .env.example to .env and fill it in.`); process.exit(1); }
}
const port = Number(process.env.PORT || 3001);
pool.query('SELECT 1')
  .then(() => app.listen(port, () => console.log(`Task Buddy API running on http://localhost:${port}`)))
  .catch((e) => { console.error('Cannot connect to MySQL:', e.message); process.exit(1); });
