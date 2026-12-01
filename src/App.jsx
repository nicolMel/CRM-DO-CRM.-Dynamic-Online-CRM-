import { useEffect, useRef, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { auth, db } from './firebase/config'
import {
  VERIFIED_STORAGE_KEY, completeVerification, isVerified, loginUser, loginWithGoogle, logoutUser,
  openedFromVerificationLink, resetPassword, sendVerificationLink,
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
  'auth/invalid-action-code': 'This sign-in link has expired or was already used. Send a new one.',
  'auth/expired-action-code': 'This sign-in link has expired. Send a new one.',
  'permission-denied': 'Your account does not have access to the CRM. Ask an administrator.',
  'auth/unauthorized-continue-uri': 'This site is not allowed to send sign-in links yet. Ask an administrator.',
}
const quietCodes = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request']
// The emailed link's code works once; development mode runs effects twice, so handle it once per page load.
let linkHandled = false
const friendly = e => authMessages[e?.code] || e?.message || 'Something went wrong. Try again.'

export default function App() {
  const [profile,setProfile]=useState(null), [checking,setChecking]=useState(true)
  const [verified,setVerified]=useState(false), [linkSentTo,setLinkSentTo]=useState('')
  const [email,setEmail]=useState(''), [password,setPassword]=useState(''), [error,setError]=useState(''), [info,setInfo]=useState(''), [busy,setBusy]=useState(false)
  // Holds a profile-check failure so the sign-out that follows does not wipe the message.
  const rejection = useRef('')
  // Set by a sign-in on this page, so the emailed link goes out once, right after it.
  const freshSignIn = useRef(false)

  useEffect(()=>onAuthStateChanged(auth,async user=>{
    if(!user){
      setProfile(null)
      setVerified(false)
      setLinkSentTo('')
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
      const done=isVerified(user.uid)
      setVerified(done)
      if(!done&&freshSignIn.current){
        freshSignIn.current=false
        sendVerificationLink(user.email).then(()=>setLinkSentTo(user.email)).catch(e=>setError(friendly(e)))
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

  // Opened from the emailed link: finish the second step, but only on top of a sign-in made in
  // this browser, so the link alone is never enough to get in.
  useEffect(()=>{
    if(linkHandled||!openedFromVerificationLink()) return
    linkHandled=true
    ;(async()=>{
      await auth.authStateReady()
      const current=auth.currentUser
      if(!current){
        window.history.replaceState(null,'',window.location.pathname)
        setError('Sign in first, then open the newest link from your email in this same browser.')
        return
      }
      try{
        const user=await completeVerification(current.email)
        if(user.uid!==current.uid){ rejection.current='That link belongs to a different account. Sign in again.'; await logoutUser(); return }
        setVerified(true)
      }catch(e){
        window.history.replaceState(null,'',window.location.pathname)
        setError(friendly(e))
      }
    })()
  },[])

  // The link is often opened in a new tab: this tab moves on as soon as that tab finishes.
  useEffect(()=>{
    if(!profile||verified) return
    const onStorage=event=>{ if(event.key===VERIFIED_STORAGE_KEY&&isVerified(profile.uid)) setVerified(true) }
    window.addEventListener('storage',onStorage)
    return ()=>window.removeEventListener('storage',onStorage)
  },[profile,verified])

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
    setBusy(true);setError('')
    try{await sendVerificationLink(auth.currentUser?.email||profile.email);setLinkSentTo(auth.currentUser?.email||profile.email);setInfo('A new sign-in link is on its way.')}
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
    verifyStep={profile?{email:auth.currentUser?.email||profile.email,sent:!!linkSentTo,onResend:resend,onCancel:startOver}:null}/>
}
