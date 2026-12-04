import { useEffect, useRef, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { auth, db } from './firebase/config'
import {
  confirmSignInCode, hasVerifiedCode, loginUser, loginWithGoogle, logoutUser, requestSignInCode, resetPassword, wakeCodeServer,
} from './firebase/auth'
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

export default function App() {
  const [profile,setProfile]=useState(null), [checking,setChecking]=useState(true)
  const [verified,setVerified]=useState(false), [codeSent,setCodeSent]=useState(false), [sending,setSending]=useState(false)
  const [email,setEmail]=useState(''), [password,setPassword]=useState(''), [error,setError]=useState(''), [info,setInfo]=useState(''), [busy,setBusy]=useState(false)
  // Holds a profile-check failure so the sign-out that follows does not wipe the message.
  const rejection = useRef('')
  // Set by a sign-in on this page, so the code is emailed once, right after it.
  const freshSignIn = useRef(false)

  useEffect(()=>onAuthStateChanged(auth,async user=>{
    if(!user){
      setProfile(null)
      setVerified(false)
      setCodeSent(false)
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
      const done=await hasVerifiedCode(user)
      setVerified(done)
      if(!done&&freshSignIn.current){
        freshSignIn.current=false
        setSending(true)
        requestSignInCode().then(()=>setCodeSent(true)).catch(e=>setError(friendly(e))).finally(()=>setSending(false))
      }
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

  // Render's free plan sleeps when idle: wake the code server while the person is still typing.
  useEffect(()=>{ wakeCodeServer() },[])

  useEffect(()=>{
    if(profile&&verified) updateDoc(doc(db,'users',profile.uid),{last_login_at:serverTimestamp()}).catch(()=>{})
  },[profile,verified])

  async function submit(e){
    e.preventDefault();setBusy(true);setError('');setInfo('')
    freshSignIn.current=true
    try{await loginUser(email.trim(),password)}catch(err){freshSignIn.current=false;setError(friendly(err))}finally{setBusy(false)}
  }
  async function google(){
    setBusy(true);setError('');setInfo('')
    freshSignIn.current=true
    try{await loginWithGoogle()}catch(err){freshSignIn.current=false;if(!quietCodes.includes(err?.code))setError(friendly(err))}finally{setBusy(false)}
  }
  async function resend(){
    if(!profile) return
    setBusy(true);setSending(true);setError('');setInfo('')
    try{await requestSignInCode();setCodeSent(true);setInfo('A new code is on its way.')}
    catch(err){setError(friendly(err))}
    finally{setBusy(false);setSending(false)}
  }
  async function confirm(code){
    setBusy(true);setError('');setInfo('')
    try{await confirmSignInCode(code);setVerified(true)}
    catch(err){setError(friendly(err))}
    finally{setBusy(false)}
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
  async function startOver(){ setInfo(''); setError(''); await logoutUser().catch(()=>{}) }

  if(checking)return <div className="screen-center">Checking account…</div>
  if(profile&&verified)return <Dashboard key={profile.uid} profile={profile} onLogout={logoutUser}/>
  return <LoginPage email={email} setEmail={setEmail} password={password} setPassword={setPassword} error={error} info={info} busy={busy}
    onSubmit={submit} onForgot={forgot} onGoogle={google}
    verifyStep={profile?{email:auth.currentUser?.email||profile.email,sent:codeSent,sending,onResend:resend,onConfirm:confirm,onCancel:startOver}:null}/>
}
