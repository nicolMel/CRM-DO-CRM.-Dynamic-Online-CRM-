// Runs the code server against the local Firebase emulators (`npm run code-server:local` in the
// main app). Codes are printed in this terminal instead of being emailed, unless GMAIL_USER and
// GMAIL_APP_PASSWORD are set.
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8085'
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099'
process.env.GCLOUD_PROJECT ??= 'demo-crm'
await import('./index.mjs')
