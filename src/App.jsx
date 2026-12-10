// Root component: the sign-in gate. Listens to Firebase Auth, loads the signed-in person's
// users/{uid} profile (creating it from an invite on their first Google sign-in), and shows
// either the LoginPage or the Dashboard. Inactive or unknown accounts are signed out again
// with a message. Exports the App component (rendered by main.jsx).
import { useEffect, useRef, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { auth, db } from './firebase/config'
import { loginUser, loginWithGoogle, logoutUser, resetPassword } from './firebase/auth'
import { acceptInvite } from './services/team'
import Dashboard from './components/Dashboard'
import LoginPage from './components/LoginPage'

const authMessages = {
  'auth/invalid-credential': 'Incorrect email or password.',
  'auth/wrong-password': 'Incorrect email or password.',
  'auth/user-not-found': 'Incorrect email or password.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/user-disabled': 'This account has been disabled. Contact an administrator.',
  'auth/too-many-requests': 'Too many attempts. Wait a moment and try again.',
  'auth/network-request-failed': 'Check your internet connection and try again.',
  'auth/popup-blocked': 'Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.',
  'auth/operation-not-allowed': 'This sign-in method is not turned on yet. Ask an administrator.',
  'permission-denied': 'Your account does not have access to the CRM. Ask an administrator.',
}
const quietCodes = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request']
const friendly = e => authMessages[e?.code] || e?.message || 'Something went wrong. Try again.'

/**
 * The whole application. While the account is being checked it shows a short message; once a
 * valid, active profile is loaded it renders the Dashboard, otherwise the LoginPage (email and
 * password, Google sign-in, and password reset).
 * @returns {JSX.Element}
 */
export default function App() {
  const [profile,setProfile]=useState(null), [checking,setChecking]=useState(true)
  const [email,setEmail]=useState(''), [password,setPassword]=useState(''), [error,setError]=useState(''), [info,setInfo]=useState(''), [busy,setBusy]=useState(false)
  // Holds a profile-check failure so the sign-out that follows does not wipe the message.
  const rejection = useRef('')

  useEffect(()=>onAuthStateChanged(auth,async user=>{
    if(!user){
      setProfile(null)
      setError(rejection.current)
      rejection.current=''
      setChecking(false)
      return
    }
    setChecking(true); setError('')
    try{
      const snap=await getDoc(doc(db,'users',user.uid))
      // First Google sign-in of someone an administrator added: create their profile from the invite.
      const data=snap.exists()?snap.data():await acceptInvite(user)
      if(!data) throw new Error('This account has not been added to the CRM. Ask an administrator to add your email address.')
      if(data.is_active!==true) throw new Error('Your account is inactive. Contact an administrator.')
      if(!['admin','sales_rep'].includes(data.role)) throw new Error('Your account has an invalid role.')
      setProfile({...data,uid:user.uid,email:data.email||user.email})
    }catch(e){
      const message=friendly(e)
      rejection.current=message
      setProfile(null)
      await logoutUser().catch(()=>{})
      // If sign-out produced no auth change, still surface the message (the sign-out handler clears the ref).
      setError(message)
    }
    finally{setChecking(false)}
  }),[])

  useEffect(()=>{
    if(profile) updateDoc(doc(db,'users',profile.uid),{last_login_at:serverTimestamp()}).catch(()=>{})
  },[profile])

  async function submit(e){
    e.preventDefault();setBusy(true);setError('');setInfo('')
    try{await loginUser(email.trim(),password)}catch(err){setError(friendly(err))}finally{setBusy(false)}
  }
  async function google(){
    setBusy(true);setError('');setInfo('')
    try{await loginWithGoogle()}catch(err){if(!quietCodes.includes(err?.code))setError(friendly(err))}finally{setBusy(false)}
  }
  async function forgot(){
    setInfo('');setError('')
    if(!/^\S+@\S+\.\S+$/.test(email)){setError('Enter your email address above, then choose “Forgot password?”.');return}
    setBusy(true)
    try{await resetPassword(email.trim());setInfo('If that email has an account, a password reset link is on its way.')}
    catch(err){
      // Do not reveal whether an account exists.
      if(err?.code==='auth/user-not-found')setInfo('If that email has an account, a password reset link is on its way.')
      else setError(friendly(err))
    }finally{setBusy(false)}
  }
  if(checking)return <div className="screen-center">Checking account…</div>
  if(profile)return <Dashboard key={profile.uid} profile={profile} onLogout={logoutUser}/>
  return <LoginPage email={email} setEmail={setEmail} password={password} setPassword={setPassword} error={error} info={info} busy={busy}
    onSubmit={submit} onForgot={forgot} onGoogle={google}/>
}
