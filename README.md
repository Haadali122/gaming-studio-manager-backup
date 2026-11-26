# Gaming Studio Manager

A mobile-first Progressive Web App (PWA) for managing gaming studios, built with vanilla HTML, CSS, JavaScript, and IndexedDB — 100% offline-capable with zero external databases, APIs, or logins.

## Features

- **Dashboard**: Live studio overview, active sessions, available consoles, daily/weekly/monthly earnings, quick actions, and recent activity feed.
- **Console Management**: Add, edit, and delete unlimited consoles (`PS5`, `PS4`, `PS3`, `Xbox Series X`, `Xbox 360`, `Gaming PC`, `Nintendo Switch`, `VR`, `Arcade`, `Other`) with custom hourly rates, statuses, search, and filters.
- **Bookings & Individual Timers**: Timed countdowns and open sessions per console, live bill calculation, `+Time` extension, and one-tap session close & billing.
- **Customer Management**: Track customer profiles, phone numbers, total sessions, and total spend.
- **Hourly Pricing**: Per-console and bulk hourly rate updates.
- **Billing & Revenue**: Daily, weekly, monthly, and all-time revenue totals, 7-day revenue bar chart, itemized invoices, and CSV export.
- **Booking History**: Filterable session history by customer, console, and date range (`Today`, `This Week`, `This Month`, `All Time`).
- **Settings**: Studio name, currency symbol, timer expiry warning threshold, auto-refresh toggle, accent color picker, and data reset.
- **Backup & Restore**: Export and import full IndexedDB state as a `.json` file.

## Run Locally

PWAs (Service Workers & install prompts) require serving over `http://localhost` (or HTTPS) rather than opening `index.html` directly via `file://`.

### Option 1: Using Python (built-in)
```powershell
cd "e:\gamestudio app"
python -m http.server 3000
```
Open `http://localhost:3000` in your browser.

### Option 2: Using Node.js
```powershell
cd "e:\gamestudio app"
node serve.js
```
Open `http://localhost:3000` in your browser.

## Install as a PWA

- **Android (Chrome)**: Open the URL on your local network or `localhost`, tap the `⋮` menu, and select **Add to Home screen** / **Install app**.
- **iPhone / iPad (Safari)**: Open in Safari, tap the **Share** button, and select **Add to Home Screen**.
- **Windows Desktop (Chrome / Edge)**: Click the **Install** icon in the browser address bar (or the download button in the app header).
