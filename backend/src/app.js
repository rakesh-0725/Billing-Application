import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { config } from './config.js';
import { authenticate, allow, managers } from './middleware/auth.js';
import auth from './routes/auth.js';
import products from './routes/products.js';
import categories from './routes/categories.js';
import customers from './routes/customers.js';
import invoices from './routes/invoices.js';
import inventory from './routes/inventory.js';
import dashboard from './routes/dashboard.js';
import reports from './routes/reports.js';
import users from './routes/users.js';
import settings from './routes/settings.js';

export const app = express();

// HTTPS-only headers are off so the app works on a shop LAN over plain HTTP.
app.use(helmet({
  contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
  hsts: false,
}));
app.use(cors({ origin: config.corsOrigin, exposedHeaders: ['Content-Disposition'] }));
app.use(express.json({ limit: '200kb' }));
app.use((req, _res, next) => { req.body ??= {}; next(); });

app.use('/api/auth', auth);
app.use('/api/dashboard', authenticate, dashboard);
app.use('/api/products', authenticate, products);
app.use('/api/categories', authenticate, categories);
app.use('/api/customers', authenticate, customers);
app.use('/api/invoices', authenticate, invoices);
app.use('/api/inventory', authenticate, managers, inventory);
app.use('/api/reports', authenticate, managers, reports);
app.use('/api/users', authenticate, allow('admin'), users);
app.use('/api/settings', authenticate, settings);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

// Serve the built React app when present (production).
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/dist');
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err, _req, res, _next) => {
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ error: 'That value already exists (barcode, phone, username and category names must be unique)' });
  }
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong on the server' : err.message });
});
