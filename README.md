# Take Your Meds — Vercel Demo Website

A responsive, interactive student-project demonstration website for **Take Your Meds – Smart Medication Reminder and Tracking System**.

## Features in this demo

- Dashboard with daily dose counts and adherence snapshot
- Create, edit and delete medication courses
- Add, edit, search, filter and delete medicines
- Multiple daily reminder times per medicine
- Taken, Skip and Snooze (10 minutes) actions
- In-app reminder alerts while the page is open
- Optional browser notification test
- Searchable medication activity history
- Weekly adherence summary and visual activity chart
- Demo data persists in the current browser using `localStorage`
- Responsive layout for laptop, tablet and mobile

## Deploy to Vercel

This is a static front-end demo. A small `package.json` is included so npm-based tools and Vercel can recognize the project. It has no npm dependencies and does not need a frontend framework.

### Option 1 — Deploy with GitHub (recommended)

1. Extract this project folder.
2. Create a new GitHub repository and upload all files, keeping the folder structure:
   - `index.html`
   - `assets/css/styles.css`
   - `assets/js/app.js`
   - `vercel.json`
3. Sign in to [Vercel](https://vercel.com/) and choose **Add New → Project**.
4. Import the GitHub repository.
5. In project configuration, select **Other** as the framework preset.
6. Use the included Vercel settings: Build Command `npm run build` and Output Directory `.`. The included build script intentionally performs no compilation because this is a plain HTML/CSS/JavaScript site.
7. Click **Deploy**. Vercel will provide a public URL.

### Option 2 — Deploy with Vercel CLI

Install Node.js, then run these commands from the folder that contains `package.json`:

```bash
npm install -g vercel
cd take-your-meds-vercel
vercel
```

Do **not** run `npm install` to add application dependencies; this project has none. If you do run it, it should complete without installing packages.

Follow the prompts. For a production deployment, run:

```bash
vercel --prod
```

## Run locally

You can double-click `index.html`, or run the included npm script from the project folder:

```bash
npm run dev
```

Alternatively, use `python -m http.server 8000`.

Then open `http://localhost:8000` in your browser.

## Important project limitations

This is a **presentation-ready front-end demo**, not a production medical-record system. Demo information is stored in the visitor's browser using `localStorage`; it is not shared between users or devices, and it is not protected by server-side authentication. Browser reminders work only while the page is open. Browser notifications require permission and browser support. A deployed Vercel static site does not provide a persistent SQLite database by itself.

For a real multi-user version, connect the interface to a backend API and a hosted database such as Supabase or Neon. Do not use a local SQLite file as persistent storage for a Vercel serverless deployment. Never enter real patient or sensitive medical information into this demo.

## Technology note

The requested Python/Tkinter/SQLite stack is suited to a desktop application. This Vercel-deployable demo uses HTML, CSS and JavaScript for the browser interface. The original Python/SQLite implementation can be developed separately or connected through a hosted API and database.

## Suggested live demonstration sequence

1. Open the dashboard and explain the daily overview.
2. Open **My medicines** and add a sample medicine with two reminder times.
3. Add a medication course, then edit a medicine.
4. Open **Reminders** and demonstrate **Taken**, **Skip** and **+10 min**.
5. Click **Test reminder** to show the simulated reminder and optionally allow a browser notification.
6. Open **Medication history** to show recorded actions.
7. Open **Reports & insights** to explain the weekly adherence visualisation.
8. Use the reset icon near the demo user to restore the sample data before another presentation.

**Safety:** This software is for academic demonstration only. It does not prescribe medicines, calculate doses or replace advice from a qualified healthcare professional.
