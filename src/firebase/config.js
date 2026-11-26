
import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'

const firebaseConfig = {
  apiKey: "AIzaSyBHE5Y2p7i-ZltYmHlu7Aj4G06rgWnTA9g",
  authDomain: "crm-eacomm.firebaseapp.com",
  projectId: "crm-eacomm",
  storageBucket: "crm-eacomm.firebasestorage.app",
  messagingSenderId: "448257547582",
  appId: "1:448257547582:web:15d7eb7a1088501e01a06f"
}

const app = initializeApp(firebaseConfig)

export const auth = getAuth(app)
export const db = getFirestore(app)

export default app
