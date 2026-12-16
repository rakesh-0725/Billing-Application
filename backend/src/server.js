import { app } from './app.js';
import { config } from './config.js';
import { pool } from './db.js';

try {
  await pool.query('SELECT 1');
} catch (err) {
  console.error(`Cannot connect to MySQL: ${err.message}\nCheck backend/.env and that MySQL is running.`);
  process.exit(1);
}
app.listen(config.port, () => console.log(`Server running on http://localhost:${config.port}`));
