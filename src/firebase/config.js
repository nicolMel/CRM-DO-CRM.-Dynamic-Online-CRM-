
// Firebase setup shared by the whole app: initializes the Firebase app and exports the Auth
// instance (`auth`), the Firestore instance (`db`), and the app itself (default export).
// The web config below is public by design; access is controlled by firestore.rules.
// In emulator mode it connects to the local Auth and Firestore emulators instead.
import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'

const firebaseConfig = {
  apiKey: "AIzaSyBHE5Y2p7i-ZltYmHlu7Aj4G06rgWnTA9g",
  authDomain: "crm-eacomm.firebaseapp.com",
  projectId: "crm-eacomm",
  storageBucket: "crm-eacomm.firebasestorage.app",
  messagingSenderId: "448257547582",
  appId: "1:448257547582:web:15d7eb7a1088501e01a06f"
}

// `npm run dev:local` starts Vite in "emulator" mode: the app then talks to the local
// Firebase emulators under the demo-crm project, so nothing touches the live database.
// Node test runs set CRM_EMULATOR=1 to use the same emulators (see tests/lifecycle.test.mjs).
const useEmulators = import.meta.env?.MODE === 'emulator' || globalThis.process?.env?.CRM_EMULATOR === '1'

const app = initializeApp(useEmulators ? { ...firebaseConfig, projectId: 'demo-crm' } : firebaseConfig)

export const auth = getAuth(app)
export const db = getFirestore(app)

if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8085)
}

export default app
