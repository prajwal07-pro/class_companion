# Class Companion student dashboard

Independent React/Vite student app for profile registration, timetable, live class status, attendance, assignments, buses, gate passes, announcements, career events, complaints, focus sessions, quizzes, and campus AI. It connects directly to the shared Firebase Authentication and Cloud Firestore project. The teacher and personnel websites do not need to run for this app to connect.

## Setup

1. Create or use the common Firebase Spark project. Enable Email/Password Authentication and Cloud Firestore. Apply the rules and indexes from the teacher repository; see its `DATABASE_SCHEMA.md` for the exact shared contract. Do not enable any other Firebase service.
2. Register a Firebase web app, copy `.env.example` to `.env`, and set `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, and `VITE_FIREBASE_APP_ID`. The project ID must match both other apps. Optionally set `VITE_COLLEGE_NAME`, `VITE_COLLEGE_TIMEZONE`, and campus map center (`VITE_CAMPUS_LATITUDE`, `VITE_CAMPUS_LONGITUDE`).
3. For AI, set `VITE_GROQ_API_KEY` and `VITE_GROQ_MODEL` to a model available in your Groq account. AI stays unavailable until both are set; all other pages continue working. The browser sends requests directly to [Groq Chat Completions](https://console.groq.com/docs/api-reference), so a Vite key is visible to site visitors. Use a restricted demonstration key and monitor its usage.
4. Run `npm ci`, `npm run dev` (port 8080), `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` as needed.

Student sign up creates a Firebase Auth account and `users/{uid}` profile. The face descriptor is optional and stored separately with consent; the client-side match is only prototype verification after password authentication. Refreshing the page clears the in-memory Auth session and requires sign in again. Legacy Firestore-only users must create Auth accounts and reconcile their UID in the Firebase Console; never migrate passwords.

Deploy this directory alone to Vercel with Vite, `npm ci`, `npm run build`, and `dist`. Add the deployed domain to Firebase Authentication authorized domains if needed. SPA rewrites are in `vercel.json`. Use this app's own environment variables in Vercel. Browser camera and screen sharing need HTTPS and permission. If reads fail, check Firestore rules, indexes, and that all three apps point to the same project.
