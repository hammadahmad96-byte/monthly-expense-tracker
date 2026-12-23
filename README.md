# Monthly Expenses — iPhone PWA (with Google Sheets Sync)

Self-contained, offline-ready Progressive Web App for tracking day-to-day monthly expenses across **Personal**, **Mama** (budget with remaining or owed calculation), and **Shanza** (running balance with repayments), with optional two-way **Google Sheets Sync & Backup**.

## 1. Host over HTTPS (Required for iPhone Home Screen install)

iOS Safari requires an HTTPS link to install a PWA with offline support.

- **Option A — GitHub Pages (Free)**: Push this folder to a GitHub repository, open **Settings → Pages → Deploy from branch (`main`, `/root`)**, and open the generated `https://<username>.github.io/<repo>/` URL on your iPhone.
- **Option B — Netlify Drop (30 seconds, no Git needed)**: Drag and drop the `expense-tracker-pwa` folder onto [app.netlify.com/drop](https://app.netlify.com/drop).

## 2. Install on iPhone

1. Open your live HTTPS URL in **Safari** (not Chrome or an in-app browser).
2. Tap the **Share** button (square with upward arrow).
3. Scroll down and tap **Add to Home Screen**.
4. Tap **Add**.

The app now launches full-screen from your Home Screen with its own icon, adapts to Light/Dark mode, respects the iPhone notch/Dynamic Island & home bar, and works offline.

## 3. Set up Google Sheets Sync & Backup (Free, ~2 minutes)

1. Create a new Google Sheet in your Google Drive (e.g., `Monthly Expenses`).
2. Open **Extensions → Apps Script** (easiest from a laptop/desktop browser).
3. Replace the contents of `Code.gs` with `google-sheets-script.gs` (or tap **Copy Script** inside the app).
4. *(Optional)* Set a secret passphrase in `const SYNC_TOKEN = 'your-secret';`.
5. Click **Deploy → New deployment → Select type: Web app**:
   - **Execute as:** Me
   - **Who has access:** Anyone
6. Authorize access and copy the **Web app URL** (`https://script.google.com/macros/s/.../exec`).
7. Inside the app on your iPhone, tap **Sheets** → paste the URL (and passphrase if set) → tap **Save & Test**, then **Backup to Sheet**.

Your Google Sheet automatically maintains 3 tabs:
- **`Expenses`** — Every transaction sorted by date (Date, Tab, Type, Title, Category, Amount, Signed Amount, Currency, Note, ID)
- **`Monthly Summary`** — Personal spent, Mama budget/spent/repaid/left-or-owed, and Shanza spent/repaid/running owed balance
- **`_AppBackup`** — Full JSON snapshot used for instant **Merge** or **Restore** across devices

> Note: Keep your Web app URL private (and set `SYNC_TOKEN` for an extra layer of protection).
