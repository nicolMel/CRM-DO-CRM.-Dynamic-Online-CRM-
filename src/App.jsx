import { useEffect, useRef, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { auth, db } from './firebase/config'
import { loginUser, logoutUser, resetPassword } from './firebase/auth'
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
}
const friendly = e => authMessages[e?.code] || e?.message || 'Something went wrong. Try again.'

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
      if(!snap.exists()) throw new Error('User profile not found. Ask an administrator to create your profile.')
      const data=snap.data()
      if(data.is_active!==true) throw new Error('Your account is inactive. Contact an administrator.')
      if(!['admin','sales_rep'].includes(data.role)) throw new Error('Your account has an invalid role.')
      setProfile({...data,uid:user.uid,email:data.email||user.email})
      updateDoc(doc(db,'users',user.uid),{last_login_at:serverTimestamp()}).catch(()=>{})
    }catch(e){
      rejection.current=friendly(e)
      setProfile(null)
      await logoutUser().catch(()=>{})
      // If sign-out produced no auth change, still surface the message.
      setError(rejection.current)
    }
    finally{setChecking(false)}
  }),[])
  async function submit(e){e.preventDefault();setBusy(true);setError('');setInfo('');try{await loginUser(email.trim(),password)}catch(err){setError(friendly(err))}finally{setBusy(false)}}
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
  return <LoginPage email={email} setEmail={setEmail} password={password} setPassword={setPassword} error={error} info={info} busy={busy} onSubmit={submit} onForgot={forgot}/>
}
