import { useEffect, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { doc, getDoc } from 'firebase/firestore'
import { auth, db } from './firebase/config'
import { loginUser, logoutUser } from './firebase/auth'
import Dashboard from './components/Dashboard'

export default function App() {
  const [profile,setProfile]=useState(null), [checking,setChecking]=useState(true)
  const [email,setEmail]=useState(''), [password,setPassword]=useState(''), [error,setError]=useState(''), [busy,setBusy]=useState(false)
  useEffect(()=>onAuthStateChanged(auth,async user=>{
    setChecking(true); setError('')
    if(!user){setProfile(null);setChecking(false);return}
    try{
      const snap=await getDoc(doc(db,'users',user.uid))
      if(!snap.exists()) throw new Error('User profile not found. Ask an administrator to create your profile.')
      const data=snap.data()
      if(data.is_active!==true) throw new Error('Your account is inactive. Contact an administrator.')
      if(!['admin','sales_rep'].includes(data.role)) throw new Error('Your account has an invalid role.')
      setProfile({...data,uid:user.uid,email:data.email||user.email})
    }catch(e){setError(e.message);setProfile(null);await logoutUser().catch(()=>{})}
    finally{setChecking(false)}
  }),[])
  async function submit(e){e.preventDefault();setBusy(true);setError('');try{await loginUser(email,password)}catch(e){setError(e.message)}finally{setBusy(false)}}
  if(checking)return <div className="screen-center">Checking account…</div>
  if(profile)return <Dashboard profile={profile} onLogout={logoutUser}/>
  return <div className="login-wrap"><form className="login-card" onSubmit={submit}><div className="brand">EACOMM<span>.</span></div><p className="eyebrow">BUSINESS MANAGEMENT</p><h1>Welcome back</h1><p className="muted">Sign in to your workspace.</p><label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="name@company.com"/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required placeholder="Enter your password"/></label>{error&&<p className="error">{error}</p>}<button className="primary full" disabled={busy}>{busy?'Signing in…':'Sign in'}</button></form></div>
}
