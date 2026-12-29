# Monthly Expenses — iPhone PWA (with Google Sheets Sync)

Self-contained, offline-ready Progressive Web App for tracking day-to-day monthly expenses across **Personal**, **Mama** (budget with remaining or owed calculation), **Shanza** (running balance with repayments), and **any new custom tabs you open** (`+` / `+ New`), with automatic categorization (editable right in the expense list) and two-way **Google Sheets Sync & Backup**.

## 1. Host over HTTPS (Required for iPhone Home Screen install)

iOS Safari requires an HTTPS link to install a PWA with offline support.

- **Option A — GitHub Pages (Free)**: Push this folder to a GitHub repository, open **Settings → Pages → Deploy from branch (`main`, `/root`)**, and open the generated `https://<username>.github.io/<repo>/` URL on your iPhone.
- **Option B — Netlify Drop (30 seconds, no Git needed)**: Drag and drop the `expense-tracker-pwa` folder onto [app.netlify.com/drop](https://app.netlify.com/drop).

## 2. Install on iPhone

1. Open your live HTTPS URL in **Safari** (not Chrome or an in-app browser).
2. Tap the **Share** button (square with upward arrow).
3. Scroll down and tap **Add to Home Screen**.
4. Tap **Add**.

The app launches full-screen from your Home Screen with its own icon, adapts to Light/Dark mode, respects the iPhone notch/Dynamic Island & home bar, and works offline.

## 3. Custom Tabs & Editable Categories

- **Open New Tabs**: Tap **`+`** (iPhone) or **`+ New`** (desktop) in the tab bar to create additional tabs (e.g., `Baba`, `Car`, `Home`, `Office`) using any mode: **Track spending**, **Monthly budget**, or **Always owed**. Custom tabs can be renamed, edited, or deleted from their header.
- **Auto Categories + Edit Anytime**: Expenses are automatically categorized from their description/note. Tap any **category badge** in the expense list to pick a preset, type a custom category name, rename it across all matching entries in that tab, or reset back to auto.

## 4. Set up Google Sheets Sync & Backup (Free, ~2 minutes)

1. Create a new Google Sheet in your Google Drive (e.g., `Monthly Expenses`).
2. Open **Extensions → Apps Script** (easiest from a laptop/desktop browser).
3. Replace the contents of `Code.gs` with `google-sheets-script.gs` (or tap **Copy Script** inside the app).
4. *(Optional)* Set a secret passphrase in `const SYNC_TOKEN = 'your-secret';`.
5. Click **Deploy → New deployment → Select type: Web app**:
   - **Execute as:** Me
   - **Who has access:** Anyone
   - *Updating an existing deployment?* Click **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy**.
6. Copy the **Web app URL** (`https://script.google.com/macros/s/.../exec`).
7. Inside the app on your iPhone, tap **Sheets** → paste the URL (and passphrase if set) → tap **Save & Test**, then **Backup to Sheet**.

Your Google Sheet automatically maintains:
- **`Personal`**, **`Mama`**, **`Shanza`** — Separate expense tabs (plus one separate tab for **every custom tab** you create in the app!)
- **`Monthly Summary`** — Monthly totals for every tab (budgets, left/owed, running owed balances)
- **`_AppBackup`** — Full JSON snapshot used for instant **Merge** or **Restore** across devices (preserves custom tabs, custom categories, and budgets)

> Note: Keep your Web app URL private (and set `SYNC_TOKEN` for an extra layer of protection).
