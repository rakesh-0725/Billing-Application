# StoreBill: Department Store Billing

React + Tailwind · Node + Express · MySQL · REST API

## Requirements
- Node.js 20 or newer
- MySQL 8 (MariaDB 10.5+ also works)
- Chrome or Edge for direct thermal printing

## Install and run
```bash
npm run setup                      # install backend and frontend packages
cp backend/.env.example backend/.env    # Windows: copy backend\.env.example backend\.env
# edit backend/.env: set DB_PASSWORD and JWT_SECRET
npm run db:setup                   # create database, tables and sample data
npm run build
npm start                          # open http://localhost:5000
```
The MySQL user needs permission to create the database. To erase everything and reseed:
`npm run db:setup -- -- --reset`

### Development (auto reload)
Run `npm run dev:api` and `npm run dev:web` in two terminals, then open http://localhost:5173.

### Tests
`npm test` rebuilds a separate `<DB_NAME>_test` database and runs the API tests against it.

## Sample logins (change these before real use)
| Role | Username | Password | Access |
|---|---|---|---|
| Admin | admin | Admin@123 | Everything, including users and store details |
| Manager | manager | Manager@123 | Products, inventory, reports, cancel bills |
| Cashier | cashier | Cashier@123 | Billing, own bills, customers, view products |

The sample data has 26 products, 6 customers and about 45 days of sales.

## Billing rules
- **Selling price includes GST** (MRP style). GST is extracted from the discounted amount and split equally into CGST and SGST. Inter-state IGST is not handled.
- **Purchase price excludes GST**, so profit = taxable value − purchase cost.
- A bill-level discount is spread across items in proportion, so each GST rate stays correct.
- Totals are rounded to the nearest rupee. Stock is whole units (no loose weight selling).
- Sample GST rates are placeholders. Confirm the correct rate for each product.
- Times and "today" use Indian Standard Time.

## Barcode scanning
- **USB / Bluetooth scanner:** works as a keyboard. Keep the cursor in the Billing search box (F2); the scanner's Enter adds the item.
- **Camera:** the camera button on Billing. Needs `localhost` or HTTPS.
- Products can generate an in-store barcode and print labels.

Shortcuts: **F2** search, **Enter** add, **F9** complete sale.

## Printing
| Method | Use it for |
|---|---|
| Print A4 / Print 80mm | Any printer installed in the operating system. **Most reliable.** |
| USB thermal | ESC/POS printers through WebUSB (Chrome/Edge) |
| Serial / paired Bluetooth | USB-serial printers, or classic Bluetooth printers paired as a COM port |
| Bluetooth LE | BLE printers only |

- Direct buttons appear only where the browser supports them, and need `localhost` or HTTPS.
- On Windows the installed printer driver usually holds the USB port, so WebUSB cannot open it. Use **Print 80mm** (choose margins "None") in that case.
- Thermal receipts print "Rs." because printer character sets lack ₹.
- Serial printing uses 9600 baud (change it in `frontend/src/lib/printers.js`).

## Project structure
```
database/schema.sql        tables and relationships
backend/src/
  app.js, server.js        Express setup
  middleware/auth.js       JWT and role checks
  routes/                  one file per REST resource
  services/                pricing, billing, stock, reports, exports
backend/scripts/setup-db.js   schema + sample data
backend/tests/             API tests
frontend/src/
  pages/                   one file per screen
  components/              layout, shared UI, invoice, camera scanner
  lib/                     API client, formatting, ESC/POS, printers
```

## Database relationships
`categories → products → invoice_items ← invoices ← users / customers`, with
`stock_movements` linking every stock change to a product and a user.
Deleted products are only hidden, so old invoices stay intact.

## REST API (all under `/api`, `Authorization: Bearer <token>`)
| Endpoint | Purpose |
|---|---|
| `POST /auth/login`, `GET /auth/me`, `PUT /auth/password` | Sign in |
| `GET /dashboard` | Totals, charts, alerts |
| `GET/POST /products`, `PUT/DELETE /products/:id`, `GET /products/barcode/:code` | Products |
| `GET/POST /categories`, `PUT/DELETE /categories/:id` | Categories |
| `GET/POST /invoices`, `GET /invoices/:id`, `POST /invoices/:id/cancel` | Billing |
| `POST /inventory/adjust`, `GET /inventory/history` | Stock |
| `GET/POST /customers`, `PUT/DELETE /customers/:id`, `GET /customers/:id/history` | Customers |
| `GET /reports/{sales,profit,inventory}?from&to&group&format=xlsx\|pdf` | Reports |
| `GET/POST /users`, `PUT /users/:id`, `GET/PUT /settings` | Admin |

## Notes for the security audit phase
In place already: bcrypt password hashes, JWT with role checks on the server, parameterised SQL,
server-side validation and pricing, login rate limit, Helmet headers.

Still to review:
- The token is kept in `localStorage`, lasts 12 hours and has no server-side revocation (disabling a user does block it).
- No HTTPS/HSTS setup, audit log, account lockout or forced change of sample passwords.
- The backend's Excel library pulls in packages that `npm audit` flags (`unzipper`, `uuid`, `glob`). The app only writes Excel files and never unzips uploads; recheck with `npm audit`.
