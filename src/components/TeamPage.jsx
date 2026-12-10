// Team page (UI component, administrators only): lists accounts and pending invites, and adds,
// renames, re-roles, deactivates and removes people through services/team.js.
// Exports the TeamPage component.
import { useEffect, useState } from 'react'
import { UserPlus, Users, Trash2, Pencil, Check, X } from 'lucide-react'
import { PageHeader, InitialsBadge, EmptyState, CopyButton } from './ui.jsx'
import { ROLES, inviteUser, removeInvite, removeMember, renameMember, updateMember, watchInvites } from '../services/team.js'

const roleName = role => ROLES.find(([value]) => value === role)?.[1] ?? role

/**
 * Administrators: everyone with access, plus people added who have not signed in yet.
 * A new person is added by email and role, then signs in with Google using that address.
 * @param {object} props
 * @param {Array<object & { id: string }>} props.users  Every users/{uid} profile.
 * @param {{ uid: string }} props.profile  The signed-in administrator.
 * @param {(value: any) => string} props.formatDate
 * @param {(message: string, tone?: 'error') => void} props.notify  Shows a toast.
 * @param {(question: { title: string, body?: string, confirmLabel?: string, danger?: boolean }) => Promise<boolean>} props.askConfirm
 *        Opens the confirmation dialog and resolves to the answer.
 */
export default function TeamPage({ users, profile, formatDate, notify, askConfirm }) {
  const [invites, setInvites] = useState([])
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [renaming, setRenaming] = useState({ id: '', name: '' })

  const [inviteError, setInviteError] = useState('')
  // One listener for the page's lifetime (no dependencies, so it never re-subscribes).
  useEffect(() => watchInvites(list => { setInvites(list); setInviteError('') }, failure => setInviteError(failure.message)), [])

  const members = [...users].sort((a, b) => Number(b.is_active) - Number(a.is_active) || String(a.full_name).localeCompare(String(b.full_name)))
  const activeCount = users.filter(u => u.is_active).length
  // You may change your own role only while another active administrator remains.
  const otherAdmins = users.filter(u => u.is_active && u.role === 'admin' && u.id !== profile.uid).length

  async function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      await inviteUser({
        fullName: form.get('full_name'), email: form.get('email'), role: form.get('role'),
        invitedBy: profile.uid, existingEmails: users.map(u => u.email),
      })
      setAdding(false)
      notify(`${form.get('full_name')} added. They can now sign in with Google using ${String(form.get('email')).trim().toLowerCase()}.`)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  async function change(member, changes, message) {
    try {
      await updateMember(member.id, changes)
      notify(message)
    } catch (failure) {
      notify(failure.message, 'error')
    }
  }

  async function saveName(event, member) {
    event.preventDefault()
    try {
      const name = await renameMember(member.id, renaming.name)
      setRenaming({ id: '', name: '' })
      notify(member.id === profile.uid ? `Your name is now ${name}. It shows everywhere after you reload the page.` : `Name changed to ${name}.`)
    } catch (failure) {
      notify(failure.message, 'error')
    }
  }

  async function changeRole(member, role) {
    const self = member.id === profile.uid
    if (self) {
      const ok = await askConfirm({
        title: `Make yourself ${roleName(role).toLowerCase()}?`,
        body: "You lose administrator access: the Team page, marking statements Paid, and seeing everyone's deals. Another administrator can change it back. Sign in again to see the change.",
        confirmLabel: 'Change my role', danger: true,
      })
      if (!ok) return
    }
    change(member, { role }, self ? 'Your role was changed. Sign in again to see it.' : `${member.full_name} is now ${roleName(role).toLowerCase()}.`)
  }

  async function toggleActive(member) {
    if (member.is_active) {
      const ok = await askConfirm({
        title: `Turn off ${member.full_name}'s access?`,
        body: 'They are signed out and cannot sign in until an administrator turns access back on. Their deals and records stay.',
        confirmLabel: 'Turn off access', danger: true,
      })
      if (!ok) return
    }
    change(member, { is_active: !member.is_active }, member.is_active ? `${member.full_name} can no longer sign in.` : `${member.full_name} can sign in again.`)
  }

  async function remove(member) {
    const ok = await askConfirm({
      title: `Remove ${member.full_name || member.email}?`,
      body: 'They are signed out and can no longer sign in. The clients, deals, and billing statements they worked on stay. To give them access again later, add them again.',
      confirmLabel: 'Remove', danger: true,
    })
    if (!ok) return
    try {
      await removeMember(member.id)
      notify(`${member.full_name || member.email} removed from the CRM.`)
    } catch (failure) {
      notify(failure.message, 'error')
    }
  }

  async function cancelInvite(invite) {
    const ok = await askConfirm({ title: `Remove ${invite.email}?`, body: 'They will not be able to sign in with this address.', confirmLabel: 'Remove', danger: true })
    if (!ok) return
    try {
      await removeInvite(invite.email)
      notify(`${invite.email} removed.`)
    } catch (failure) {
      notify(failure.message, 'error')
    }
  }

  return (
    <>
      <PageHeader title="Team" sub={`Who can sign in, and what they can do · ${activeCount} active ${activeCount === 1 ? 'user' : 'users'}`} action={() => { setError(''); setAdding(true) }} actionLabel="Add user" />

      {adding && (
        <section className="panel team-add">
          <header><div><b>Add a user</b><small>They sign in with Google using this address.</small></div></header>
          <form className="team-form" onSubmit={submit}>
            <label className="field"><span>Full name</span><input name="full_name" required autoComplete="off" /></label>
            <label className="field"><span>Gmail address</span><input name="email" type="email" required autoComplete="off" placeholder="name@gmail.com" /></label>
            <label className="field"><span>Role</span>
              <select name="role" defaultValue="sales_rep">{ROLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
            </label>
            <div className="form-actions">
              <button type="button" className="outline" onClick={() => setAdding(false)}>Cancel</button>
              <button className="primary" disabled={busy}><UserPlus size={15} aria-hidden="true" /> {busy ? 'Adding…' : 'Add user'}</button>
            </div>
            {error && <p className="form-note" role="alert">{error}</p>}
          </form>
        </section>
      )}

      {inviteError && <p className="form-note" role="alert">Could not load people waiting to sign in: {inviteError}</p>}
      {invites.length > 0 && (
        <section className="panel">
          <header><div><b>Waiting to sign in</b><small>Added, but they have not signed in with Google yet</small></div></header>
          <div className="table-scroll">
            <table className="team-table">
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Added</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {invites.map(invite => (
                  <tr key={invite.id}>
                    <td data-label="Name"><span className="company-cell"><InitialsBadge name={invite.full_name} size={28} round /><b>{invite.full_name}</b></span></td>
                    <td data-label="Email"><span className="copy-line">{invite.email}<CopyButton value={invite.email} label={`Copy ${invite.email}`} /></span></td>
                    <td data-label="Role">{roleName(invite.role)}</td>
                    <td data-label="Added">{formatDate(invite.created_at)}</td>
                    <td data-label="Actions" className="row-actions"><button type="button" className="icon-btn" onClick={() => cancelInvite(invite)} aria-label={`Remove ${invite.email}`} title="Remove"><Trash2 size={15} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div className="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Last sign-in</th><th>Access</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {members.map(member => {
              const self = member.id === profile.uid
              return (
                <tr key={member.id} data-inactive={!member.is_active || undefined}>
                  <td data-label="Name">
                    {renaming.id === member.id ? (
                      <form className="rename-form" onSubmit={event => saveName(event, member)}>
                        <input aria-label={`New name for ${member.full_name || member.email}`} value={renaming.name} maxLength={80} autoFocus
                          onChange={event => setRenaming({ id: member.id, name: event.target.value })}
                          onKeyDown={event => { if (event.key === 'Escape') setRenaming({ id: '', name: '' }) }} />
                        <button className="icon-btn" aria-label="Save name" title="Save"><Check size={15} /></button>
                        <button type="button" className="icon-btn" aria-label="Cancel" title="Cancel" onClick={() => setRenaming({ id: '', name: '' })}><X size={15} /></button>
                      </form>
                    ) : (
                      <span className="company-cell">
                        <InitialsBadge name={member.full_name || member.email} size={30} round />
                        <span><b>{member.full_name || '—'}</b>{self && <small>You</small>}</span>
                        <button type="button" className="icon-btn rename-btn" onClick={() => setRenaming({ id: member.id, name: member.full_name || '' })}
                          aria-label={`Edit name of ${member.full_name || member.email}`} title="Edit name"><Pencil size={14} /></button>
                      </span>
                    )}
                  </td>
                  <td data-label="Email"><span className="copy-line"><a href={`mailto:${member.email}`}>{member.email}</a><CopyButton value={member.email} label={`Copy ${member.email}`} /></span></td>
                  <td data-label="Role">
                    {self && !otherAdmins ? <span title="Add another administrator before changing your own role.">{roleName(member.role)}</span> : (
                      <select className="status-select" aria-label={`Role for ${member.full_name}`} value={member.role}
                        onChange={e => changeRole(member, e.target.value)}>
                        {ROLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    )}
                  </td>
                  <td data-label="Last sign-in">{member.last_login_at ? formatDate(member.last_login_at) : 'Never'}</td>
                  <td data-label="Access">
                    {self ? <span className="pill" data-tone="positive">Active</span> : (
                      <button type="button" className="small-action" data-tone={member.is_active ? undefined : 'positive'} onClick={() => toggleActive(member)}>
                        {member.is_active ? 'Turn off' : 'Turn on'}
                      </button>
                    )}
                  </td>
                  <td data-label="Actions" className="row-actions">
                    {!self && <button type="button" className="icon-btn" onClick={() => remove(member)} aria-label={`Remove ${member.full_name || member.email}`} title="Remove"><Trash2 size={15} /></button>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!members.length && <EmptyState icon={Users} title="No users yet" text="Add the first person to give them access." />}
      </div>
    </>
  )
}
