# Run in 2 minutes

**JalReport Udaipur** is a mobile-first community prototype for the Local Impact hackathon track. Residents can report local water issues, receive a unique reference number, and view which Udaipur localities are receiving multiple complaints.

Out of the box, `npm run dev` starts both:
- **Express Backend API** (`http://localhost:3001`) — validates reports, generates unique reference numbers, saves reports persistently in `server/data/reports.json`, and keeps optional descriptions private (never returned by `GET /api/reports`).
- **React + Vite Frontend** (`http://localhost:5173`) — proxies `/api` requests to the backend. If the backend is unavailable, you can also explicitly switch to **Demo mode** (browser `localStorage`).

## 1. Install and start locally

Run these commands from the project folder:

```bash
npm install
npm run dev
```

Open this URL in your browser:

- **Local URL:** `http://localhost:5173`

## 2. Submit a report, track it, and view the dashboard

1. Make sure the **Report Issue** tab is selected (it opens by default).
2. Use **Search your locality** (for example, type `Chetak` and select `Chetak Circle`, or select `Other` to enter your own area).
3. *(Optional)* Fill in **Add a nearby landmark**.
4. Choose an **Issue Type** (`No Water Supply`, `Low Water Pressure`, `Pipe Leak`, or `Other`).
5. *(Optional)* Enter a **Short Description**. Optional descriptions are stored privately and never shown on the public dashboard or tracking responses.
6. *(Optional)* Under **Attach a photo (optional)**, click **Take Photo** or **Choose from Gallery** to attach one JPG, PNG, or WebP photo (up to 5 MB). Uploaded photos are saved privately on the server (`server/private_uploads/`) and never exposed publicly.
7. Click **Submit Report**.
8. You will see the **“Report saved”** confirmation screen with your unique **Reference Number** (such as `JWU-4K9M-2P7X`) and a **Copy** button.
9. Click **Track this report** to jump to **Dashboard** and automatically look up that report's live status, or paste any reference number into **Track a report** at the top of the dashboard.

## Backend API Endpoints

- `GET /api/health` — checks backend health (`{ ok: true }`)
- `GET /api/reports` — returns read-only public report summaries (newest first, optional `?locality=`, `?issueType=`, and `?status=` filters; descriptions and photos omitted)
- `GET /api/reports/:referenceNumber` — looks up a single public report summary by reference number (case-insensitive, trimmed; descriptions and photos omitted)
- `POST /api/reports` — validates JSON or `multipart/form-data` (with optional `photo` up to 5 MB JPG/PNG/WebP), creates a new `Open` report, and saves any photo in private storage (`server/private_uploads/`)
- `PUT / PATCH / DELETE /api/reports*` — returns `405 Method Not Allowed` to keep public reports read-only
- **Protected Reviewer Endpoints** (require `REVIEWER_API_TOKEN` set on the server + `Authorization: Bearer <token>`):
  - `GET /api/reviewer/reports/:referenceNumber` — authorized report detail including private description & `hasPhoto`
  - `GET /api/reviewer/reports/:referenceNumber/photo` — streams the private uploaded photo (`Cache-Control: private, no-store`)
  - `PATCH /api/reviewer/reports/:referenceNumber/status` — updates status (`Open`, `In Progress`, `Resolved`) and records `statusUpdatedAt`

---

# Connect Firestore

When you are ready to save reports in Firebase Cloud Firestore instead of the local backend JSON store:

## Step 1: Create a Firebase project and Firestore database

1. Go to the [Firebase Console](https://console.firebase.google.com/) and create a new project (or select an existing one).
2. In the left sidebar, open **Build → Firestore Database** and click **Create database**.
3. Choose a region (for example, `asia-south1 (Mumbai)`) and start in **production mode** (you will publish the exact rules below in Step 3).

## Step 2: Register a Web App and create `.env`

1. In Firebase Console, open **Project Settings** (gear icon) → **General** → **Your apps**, and click the **Web (`</>`)** icon to register a web app.
2. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
   *(On Windows PowerShell: `Copy-Item .env.example .env`)*
3. Paste your Firebase Web App credentials into `.env`:
   ```env
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_STORAGE_BUCKET=...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   ```
4. Restart `npm run dev` so Vite picks up the new `.env` values. The status pill at the top will switch to **Connected · Cloud Firestore**. If Firestore returns an error (such as missing rules or offline network), the app surfaces the error clearly and lets you retry or explicitly click **Switch to Demo mode**.

## Step 3: Publish Firestore security rules

In Firebase Console, open **Firestore Database → Rules**, paste the rules below (also saved in `firestore.rules`), and click **Publish**. These rules allow anyone to read the public dashboard and submit new `Open` reports while preventing public updates and deletes:

```javascript
rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {
    match /water_reports/{reportId} {
      // Public dashboard is read-only
      allow read: if true;

      // Allow residents to create new Open water reports with valid fields
      allow create: if request.resource.data.keys().hasAll([
          'referenceNumber',
          'locality',
          'issueType',
          'status',
          'timestamp'
        ])
        && request.resource.data.referenceNumber is string
        && request.resource.data.referenceNumber.size() >= 6
        && request.resource.data.locality is string
        && request.resource.data.locality.size() > 0
        && request.resource.data.locality.size() <= 100
        && (!('nearbyLandmark' in request.resource.data)
          || (request.resource.data.nearbyLandmark is string
            && request.resource.data.nearbyLandmark.size() <= 120))
        && request.resource.data.issueType in [
          'No Water Supply',
          'Low Water Pressure',
          'Pipe Leak',
          'Other'
        ]
        && request.resource.data.status == 'Open'
        && (!('description' in request.resource.data)
          || (request.resource.data.description is string
            && request.resource.data.description.size() <= 300))
        && request.resource.data.timestamp == request.time;

      // Prevent public edits and deletions
      allow update, delete: if false;
    }
  }
}
```
