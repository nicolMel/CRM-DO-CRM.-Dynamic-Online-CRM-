import { useEffect,useId,useLayoutEffect,useMemo,useRef,useState } from 'react'
import { collection,addDoc,updateDoc,doc,onSnapshot,query,runTransaction,serverTimestamp,where } from 'firebase/firestore'
import { DndContext, closestCenter, useDraggable, useDroppable } from '@dnd-kit/core'
import { LayoutDashboard,Users,Kanban,Clock3,Receipt,ChartNoAxesCombined,Plus,Search, Pencil,Archive, X,FileDown,ChevronDown,Check,Wallet,BriefcaseBusiness,CheckCircle2,Settings,Menu as MenuIcon } from 'lucide-react'
import { db } from '../firebase/config'
import DashboardOverview from './DashboardOverview.jsx'
import AccountSettings from './AccountSettings.jsx'
import WorkspaceAnalytics from './WorkspaceAnalytics.jsx'
import { buildWorkspaceAnalytics, formatWinRate, recordsStatus } from './workspaceAnalytics.js'
import { isOverdueInvoice, useWorkspaceDay } from './workspaceDates.js'
import { formatDate as date, invoiceAmount, manilaToday, money } from '../lib/format.js'
import * as billing from '../services/billing.js'

const nav=[['Overview',LayoutDashboard],['Clients & Contacts',Users],['Sales Pipeline',Kanban],['Milestones',Clock3],['Billing & Invoices',Receipt],['Reports',ChartNoAxesCombined],['Account settings',Settings]]
const stages=['Lead','Qualified','Proposal Sent','Closed Won','Closed Lost']
const reportTotalsCollections = ['deals', 'invoices']
const overviewCollections = ['clients', 'milestones', ...reportTotalsCollections]
// Closed stages get a server timestamp the first time; reopening clears it.
const stageClosedAt=(stage,existing)=>['Closed Won','Closed Lost'].includes(stage)?(existing?.stage===stage&&existing?.closed_at?existing.closed_at:serverTimestamp()):null
const clean=(o)=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,typeof v==='string'?v.trim():v]))
const editableMilestoneStatuses = ['Pending', 'Ready to Invoice']
const invoiceStatuses = ['All', 'Draft', 'Sent', 'Overdue', 'Paid', 'Void']

function accountLabel(name, role) {
 const legacyAdminName = /^\s*(?:BU\s+Polangui\s+)?CSD\s*$/i.test(name ?? '')
 return role === 'admin' || legacyAdminName ? 'Admin' : name
}

function Field({label,children}){return <label className="field"><span>{label}</span>{children}</label>}
function Modal({title,onClose,children}){return <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><section className="modal"><header><h3>{title}</h3><button className="icon-btn" onClick={onClose}><X size={18}/></button></header>{children}</section></div>}
function Empty({text}){return <div className="empty"><span>✎</span><b>{text}</b><small>Records you add will appear here.</small></div>}
function DraggableDeal({deal,onEdit}){const {attributes,listeners,setNodeRef,transform,isDragging}=useDraggable({id:deal.id});return <article ref={setNodeRef} {...listeners} {...attributes} className={'deal-card '+(isDragging?'dragging':'')} style={transform?{transform:`translate3d(${transform.x}px,${transform.y}px,0)`}:undefined}><b>{deal.title}</b><small>{deal.client_name||'No client linked'}</small><strong>{money(deal.value)}</strong><small>{accountLabel(deal.assignee_name) || 'Unassigned'} · {deal.probability||0}%</small><small>Close: {date(deal.expected_close)}</small><button type="button" className="small-action deal-edit" aria-label={`Edit ${deal.title}`} onPointerDown={e=>e.stopPropagation()} onClick={()=>onEdit(deal)}><Pencil size={13}/> Edit</button></article>}
function StageColumn({ stage, deals, onEdit }) {
 const { setNodeRef, isOver } = useDroppable({ id: stage })
 return (
  <section ref={setNodeRef} className={isOver ? 'stage-column drop-over' : 'stage-column'} data-stage={stage}>
   <div className="stage-heading"><b>{stage}</b><span>{deals.length}</span></div>
   {deals.map(deal => <DraggableDeal key={deal.id} deal={deal} onEdit={onEdit} />)}
   {!deals.length && <div className="drop-hint">Drop deal here</div>}
  </section>
 )
}

function DashboardDropdown({ label, accessibleLabel, icon: Icon, options, alignEnd = false }) {
 const menuId = useId()
 const menuRef = useRef(null)
 const triggerRef = useRef(null)
 const panelRef = useRef(null)
 const [firstItem, setFirstItem] = useState(null)
 const open = firstItem !== null

 useLayoutEffect(() => {
  if (firstItem !== null) panelRef.current.children[firstItem].focus()
 }, [firstItem])

 useEffect(() => {
  if (!open) return

  function dismissOutside(event) {
   if (!menuRef.current.contains(event.target)) setFirstItem(null)
  }
  document.addEventListener('pointerdown', dismissOutside)
  return () => document.removeEventListener('pointerdown', dismissOutside)
 }, [open])

 function closeMenu() {
  setFirstItem(null)
  triggerRef.current.focus()
 }

 function handleMenuKeys(event) {
  if (event.key === 'Escape') {
   event.stopPropagation()
   closeMenu()
   return
  }
  if (event.key === 'Tab') {
   // Continue tabbing from the trigger, since menu items are outside the tab order.
   closeMenu()
   return
  }

  const items = Array.from(event.currentTarget.children)
  const current = items.indexOf(event.target)
  const last = items.length - 1
  let next
  switch (event.key) {
   case 'ArrowDown': next = current === last ? 0 : current + 1; break
   case 'ArrowUp': next = current <= 0 ? last : current - 1; break
   case 'Home': next = 0; break
   case 'End': next = last; break
   default: return
  }
  event.preventDefault()
  items[next].focus()
 }

 return (
  <div className={alignEnd ? 'dashboard-dropdown dashboard-dropdown-end' : 'dashboard-dropdown'} ref={menuRef}
   onBlur={event => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setFirstItem(null)
   }}>
   <button type="button" className="outline dashboard-dropdown-trigger" ref={triggerRef}
    id={`${menuId}-trigger`} aria-label={accessibleLabel}
    aria-haspopup="menu" aria-expanded={open} aria-controls={menuId}
    onClick={() => setFirstItem(open ? null : Math.max(0, options.findIndex(option => option.checked)))}
    onKeyDown={event => {
     if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setFirstItem(event.key === 'ArrowDown' ? 0 : options.length - 1)
     }
    }}>
    <span>{Icon && <Icon size={16} aria-hidden="true" />}{label}</span>
    <ChevronDown size={16} aria-hidden="true" />
   </button>
   <div className="dashboard-dropdown-options" ref={panelRef} id={menuId}
    role="menu" aria-labelledby={`${menuId}-trigger`} hidden={!open} onKeyDown={handleMenuKeys}>
    {options.map(({ label: optionLabel, checked, select }) => (
     <button type="button" key={optionLabel} tabIndex={-1}
      role={checked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={checked}
      onClick={() => {
       closeMenu()
       select()
      }}>
      {optionLabel}
      {checked && <Check size={16} aria-hidden="true" />}
     </button>
    ))}
   </div>
  </div>
 )
}

function ExportMenu({ label = 'Export', onCsv, onPdf, alignEnd }) {
 return <DashboardDropdown label={label} icon={FileDown} alignEnd={alignEnd} options={[
  { label: 'Download CSV', select: onCsv },
  { label: 'Download PDF', select: onPdf },
 ]} />
}

function downloadCsv(rows, filename) {
 const csv = rows.map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\n')
 const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
 const link = document.createElement('a')
 link.href = url
 link.download = filename
 document.body.append(link)
 link.click()
 link.remove()
 window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function Dashboard({profile,onLogout}){
 const profilePhotoKey = `eacomm-crm:profile-photo:${profile.uid}`
 const [profilePhoto, setProfilePhoto] = useState(() => {
  try {
   const saved = window.localStorage.getItem(profilePhotoKey)
   return saved?.startsWith('data:image/jpeg;base64,') ? saved : ''
  } catch {
   return ''
  }
 })
 const [page,setPage]=useState('Overview'),[clients,setClients]=useState([]),[deals,setDeals]=useState([]),[milestones,setMilestones]=useState([]),[invoices,setInvoices]=useState([]),[users,setUsers]=useState([])
 const [search,setSearch]=useState(''),[modal,setModal]=useState(''),[editing,setEditing]=useState(null),[notice,setNotice]=useState(''),[mobileNav,setMobileNav]=useState(false)
 const [sourceStates, setSourceStates] = useState({})
 const [billingBusy, setBillingBusy] = useState(false)
 const [billingError, setBillingError] = useState('')
 const [paymentInvoice, setPaymentInvoice] = useState(null)
 const [invoiceFilter, setInvoiceFilter] = useState('All')
 const billingPending = useRef(false)
 const today = useWorkspaceDay()
 const admin=profile.role==='admin'
 const displayName = accountLabel(profile.full_name, profile.role)
 const roleLabel = admin ? 'Administrator' : 'Sales representative'
 useEffect(()=>{
  function assignedRecords(name) {
   const ref = collection(db, name)
   return admin ? ref : query(ref, where('assigned_to', '==', profile.uid))
  }
  const sources = [
   ['clients', setClients, collection(db, 'clients')],
   ['deals', setDeals, assignedRecords('deals')],
   ['milestones', setMilestones, assignedRecords('milestones')],
   ['invoices', setInvoices, assignedRecords('invoices')],
  ]
  if(admin)sources.push(['users',setUsers,collection(db,'users')])
  function recordSourceState(name, state) {
   if (!overviewCollections.includes(name)) return
   setSourceStates(previous => previous[name] === state ? previous : { ...previous, [name]: state })
  }
  let unsubscribeOwnedClients
  const unsubs = sources.map(([name, setter, ref]) => {
   const receive = snapshot => {
    setter(snapshot.docs.map(record => ({...record.data(), id: record.id})))
    recordSourceState(name, 'ready')
   }
   const fail = error => {
    recordSourceState(name, 'error')
    setNotice(name + ': ' + error.message)
   }
   return onSnapshot(ref, receive, error => {
    // Older published rules still limit reps to their own clients.
    if (name === 'clients' && !admin && error.code === 'permission-denied') {
     unsubscribeOwnedClients = onSnapshot(query(ref, where('owner_uid', '==', profile.uid)), receive, fail)
    } else {
     fail(error)
    }
   })
  })
  return () => {
   unsubs.forEach(unsubscribe => unsubscribe())
   unsubscribeOwnedClients?.()
  }
 },[admin,profile.uid])
 const visibleDeals=admin?deals:deals.filter(d=>d.assigned_to===profile.uid)
 const visibleClients=clients
 const visibleMilestones=admin?milestones:milestones.filter(m=>m.assigned_to===profile.uid)
 const visibleInvoices=admin?invoices:invoices.filter(i=>i.assigned_to===profile.uid)
 const analytics = buildWorkspaceAnalytics({ deals: visibleDeals, invoices: visibleInvoices, milestones: visibleMilestones, today })
 const { outstanding, overdueCount: overdueInvoices, paidValue } = analytics.billing
 const filtered=useMemo(()=>visibleClients.filter(c=>`${c.company_name} ${c.industry} ${c.primary_contact} ${c.email}`.toLowerCase().includes(search.toLowerCase())),[visibleClients,search])
 const noticeTimer=useRef(null)
 useEffect(()=>()=>clearTimeout(noticeTimer.current),[])
 const notify=t=>{setNotice(t);clearTimeout(noticeTimer.current);noticeTimer.current=setTimeout(()=>setNotice(''),5000)}
 async function saveClient(e){e.preventDefault();const f=new FormData(e.currentTarget);const data=clean({company_name:f.get('company_name'),industry:f.get('industry'),address:f.get('address'),tin:f.get('tin'),primary_contact:f.get('primary_contact'),email:f.get('email'),phone:f.get('phone'),updated_at:serverTimestamp()});try{if(editing)await updateDoc(doc(db,'clients',editing.id),data);else await addDoc(collection(db,'clients'),{...data,owner_uid:profile.uid,archived:false,total_billed_php:0,created_at:serverTimestamp()});setModal('');setEditing(null);notify('Client saved successfully.')}catch(e){notify(e.message)}}
 async function saveDeal(event) {
  event.preventDefault()
  const form = new FormData(event.currentTarget)
  const clientId = form.get('client_id')
  const client = clients.find(record => record.id === clientId)
  const assignedTo = admin ? form.get('assigned_to') || profile.uid : profile.uid
  const assignee = assignedTo === profile.uid ? profile : users.find(user => user.id === assignedTo)
  const data = clean({
   title: form.get('title'),
   client_id: clientId,
   client_name: client?.company_name || '',
   value: Number(form.get('value')),
   stage: form.get('stage'),
   probability: Number(form.get('probability')),
   expected_close: form.get('expected_close'),
   assigned_to: assignedTo,
   assignee_name: accountLabel(assignee?.full_name, assignee?.role) || displayName || '',
   closed_at: stageClosedAt(form.get('stage'), editing),
   updated_at: serverTimestamp(),
  })
  if (!Number.isFinite(data.value) || data.value < 0) { notify('Enter a valid deal value.'); return }
  if (!(data.probability >= 0 && data.probability <= 100)) { notify('Probability must be between 0 and 100.'); return }
  try {
   if (editing) await updateDoc(doc(db, 'deals', editing.id), data)
   else await addDoc(collection(db, 'deals'), { ...data, created_at: serverTimestamp() })
   setModal('')
   setEditing(null)
   notify('Deal saved successfully.')
  } catch (error) {
   notify(error.message)
  }
 }
 async function moveDeal(id,stage){try{const current=visibleDeals.find(d=>d.id===id);await updateDoc(doc(db,'deals',id),{stage,probability:stage==='Closed Won'?100:stage==='Closed Lost'?0:(current?.probability??20),closed_at:stageClosedAt(stage,current),updated_at:serverTimestamp()});notify(`Deal moved to ${stage}.`)}catch(e){notify(e.message)}}
 function openBillingModal(name) {
  setBillingError('')
  setModal(name)
 }

 function closeBillingModal() {
  if (billingPending.current) return
  setModal('')
  setPaymentInvoice(null)
 }

 async function runBillingAction(action, reportError = notify) {
  if (billingPending.current) return
  billingPending.current = true
  setBillingBusy(true)
  setBillingError('')
  try {
   await action()
  } catch (error) {
   reportError(error.message)
  } finally {
   billingPending.current = false
   setBillingBusy(false)
  }
 }

 async function saveMilestone(event) {
  event.preventDefault()
  const form = new FormData(event.currentTarget)
  const deal = visibleDeals.find(record => record.id === form.get('deal_id'))
  if (!deal?.assigned_to || deal.stage !== 'Closed Won') {
   setBillingError('Select a closed-won deal with an assignee.')
   return
  }
  if (sourceStates.milestones !== 'ready') {
   setBillingError('Wait for existing milestones to load before adding one.')
   return
  }
  const percentage = Number(form.get('percentage'))
  const used = visibleMilestones.filter(record => record.deal_id === deal.id)
   .reduce((total, record) => total + Number(record.percentage || 0), 0)
  if (!Number.isFinite(percentage) || percentage <= 0 || used + percentage > 100) {
   setBillingError(`Schedule cannot exceed 100%. ${Math.max(0, 100 - used)}% remaining for this deal.`)
   return
  }
  await runBillingAction(async () => {
   await addDoc(collection(db, 'milestones'), {
    deal_id: deal.id,
    deal_title: deal.title,
    client_id: deal.client_id,
    client_name: deal.client_name,
    assigned_to: deal.assigned_to,
    name: form.get('name').trim(),
    percentage,
    amount: Math.round(Number(deal.value || 0) * percentage) / 100,
    due_date: form.get('due_date'),
    status: form.get('status'),
    invoice_id: null,
    created_at: serverTimestamp(),
    updated_at: serverTimestamp(),
   })
   setModal('')
   notify('Milestone created.')
  }, setBillingError)
 }

 async function changeMilestone(milestone, status) {
  if (milestone.invoice_id || !editableMilestoneStatuses.includes(milestone.status) || !editableMilestoneStatuses.includes(status)) return
  await runBillingAction(async () => {
   await runTransaction(db, async transaction => {
    const ref = doc(db, 'milestones', milestone.id)
    const record = (await transaction.get(ref)).data()
    if (!record || record.invoice_id || !editableMilestoneStatuses.includes(record.status)) {
     throw new Error('This milestone is already linked to an invoice or is closed.')
    }
    transaction.update(ref, { status, updated_at: serverTimestamp() })
   })
   notify('Milestone updated.')
  })
 }

 async function createInvoice(event) {
  event.preventDefault()
  const form = new FormData(event.currentTarget)
  await runBillingAction(async () => {
   const result = await billing.createInvoice({
    milestoneId: form.get('milestone_id'),
    dueDate: form.get('due_date'),
    user: profile,
   })
   setModal('')
   notify(`Invoice ${result.number} created as Draft.`)
  }, setBillingError)
 }

 async function sendInvoice(invoice) {
  await runBillingAction(async () => {
   await billing.markSent(invoice)
   notify(`${invoice.invoice_number} marked as sent.`)
  })
 }

 async function submitPayment(event) {
  event.preventDefault()
  if (!admin || !paymentInvoice) return
  const form = new FormData(event.currentTarget)
  await runBillingAction(async () => {
   await billing.markPaid({ invoice: paymentInvoice, paymentReference: form.get('payment_reference'), user: profile })
   setModal('')
   setPaymentInvoice(null)
   notify('Invoice marked as paid.')
  }, setBillingError)
 }

 async function voidInvoice(invoice) {
  if (!admin || billingPending.current || !confirm(`Void invoice ${invoice.invoice_number}? Its milestone will return to Ready to Invoice.`)) return
  await runBillingAction(async () => {
   await billing.voidInvoice({ invoice })
   notify(`Invoice ${invoice.invoice_number} voided.`)
  })
 }

 async function archiveClient(c){if(!admin||!confirm(`Archive ${c.company_name}?`))return;try{await updateDoc(doc(db,'clients',c.id),{archived:true,updated_at:serverTimestamp()});notify('Client archived.')}catch(e){notify(e.message)}}

 function invoiceStatus(invoice) {
  return isOverdueInvoice(invoice, today) ? 'Overdue' : invoice.status
 }

 async function downloadInvoice(inv){
  try{
   const { downloadInvoicePdf } = await import('../lib/invoicePdf.js')
   downloadInvoicePdf(inv, invoiceStatus(inv))
  }catch(error){notify('Could not create the PDF: '+error.message)}
 }
 const shownInvoices = invoiceFilter === 'All' ? visibleInvoices : visibleInvoices.filter(inv => invoiceStatus(inv) === invoiceFilter)
 const overviewSourceStatus = recordsStatus(overviewCollections, sourceStates)
 const reportTotalsReady = recordsStatus(reportTotalsCollections, sourceStates) === 'ready'

 function exportInvoicesCsv() {
  const rows = [
   ['Invoice', 'Client', 'Project', 'Issue date', 'Due date', 'Amount (PHP)', 'Status', 'Payment reference'],
   ...shownInvoices.map(inv => [inv.invoice_number, inv.client_name, inv.deal_title ?? inv.project ?? '', inv.issue_date, inv.due_date, invoiceAmount(inv), invoiceStatus(inv), inv.payment_reference ?? '']),
  ]
  downloadCsv(rows, 'eacomm-invoices.csv')
 }

 async function exportInvoicesPdf() {
  try {
   const { downloadInvoicesPdf } = await import('../lib/invoicePdf.js')
   downloadInvoicesPdf(shownInvoices, { filter: invoiceFilter, statusFor: invoiceStatus })
  } catch (error) {
   notify('Could not export the PDF: ' + error.message)
  }
 }

 function exportDealsCsv() {
  const rows = [
   ['Deal', 'Client', 'Stage', 'Value'],
   ...visibleDeals.map(deal => [deal.title, deal.client_name, deal.stage, deal.value]),
  ]
  downloadCsv(rows, 'eacomm-sales-report.csv')
 }

 async function exportDealsPdf() {
  try {
   const { downloadDealsPdf } = await import('../lib/invoicePdf.js')
   downloadDealsPdf(visibleDeals)
  } catch (error) {
   notify('Could not export the PDF: ' + error.message)
  }
 }

 function openNewDeal() {
  setEditing(null)
  setModal('deal')
 }
 function navigateTo(pageName) {
  setPage(pageName)
  setMobileNav(false)
  window.scrollTo(0, 0)
 }

 function changeProfilePhoto(photo) {
  if (photo) window.localStorage.setItem(profilePhotoKey, photo)
  else window.localStorage.removeItem(profilePhotoKey)
  setProfilePhoto(photo)
 }

 return <div className="app-shell">
  <aside className={'sidebar ' + (mobileNav ? 'open' : '')}>
   <div className="brand-area">
    <img className="brand-mark" src={`${import.meta.env.BASE_URL}eacomm-mark.png`} alt="" width="42" height="42" />
    <div className="brand-label">
     <span className="brand">EACOMM</span>
     <span className="brand-product">CRM</span>
    </div>
   </div>
   <nav id="workspace-navigation" aria-label="Workspace">
    {nav.map(([name, Icon]) => (
     <button key={name} type="button" onClick={() => navigateTo(name)}
      aria-current={page === name ? 'page' : undefined}>
      <span className="nav-cutout" aria-hidden="true" />
      <Icon size={18} aria-hidden="true" />
      <span>{name}</span>
     </button>
    ))}
   </nav>
   <div className="side-foot">© EACOMM Corporation</div>
  </aside>
 <main className="main-area">
  <header className="topbar">
   <button className="mobile-menu icon-btn" aria-label="Workspace menu" aria-controls="workspace-navigation" aria-expanded={mobileNav} onClick={()=>setMobileNav(!mobileNav)}><MenuIcon/></button>
  </header>
 <div className="content">{notice&&<div className="notice">{notice}</div>}
 {page === 'Overview' && (
  <DashboardOverview
   displayName={displayName}
   photo={profilePhoto}
   roleLabel={roleLabel}
   stages={stages}
   data={{
    clientCount: visibleClients.filter(client => !client.archived).length,
    deals: visibleDeals,
   }}
   analytics={analytics}
   sourceStatus={overviewSourceStatus}
   sourceStates={sourceStates}
   formatMoney={money}
   formatDate={date}
   onNavigate={navigateTo}
  />
 )}
 {page==='Clients & Contacts'&&<><PageHead title="Clients & Contacts" sub="Manage company records and their contacts." action={()=>{setEditing(null);setModal('client')}}/><div className="toolbar"><div className="search"><Search size={16}/><input aria-label="Search clients" placeholder="Search clients, contacts, email…" value={search} onChange={e=>setSearch(e.target.value)}/></div><span>{filtered.filter(c=>!c.archived).length} active clients</span></div><div className="table-wrap"><table><thead><tr><th>Company</th><th>Industry</th><th>Primary contact</th><th>Email / Phone</th><th>Total billed</th><th>Status</th><th>Actions</th></tr></thead><tbody>{filtered.filter(c=>!c.archived).map(c=><tr key={c.id}><td><b>{c.company_name}</b><small>{c.address||'—'}</small></td><td>{c.industry||'—'}</td><td>{c.primary_contact||'—'}</td><td>{c.email||'—'}<small>{c.phone||''}</small></td><td>{money(c.total_billed_php)}</td><td><Status value="Active"/></td><td><button className="icon-btn" title="Edit" onClick={()=>{setEditing(c);setModal('client')}}><Pencil size={15}/></button>{admin&&<button className="icon-btn" title="Archive" onClick={()=>archiveClient(c)}><Archive size={15}/></button>}</td></tr>)}</tbody></table>{!filtered.filter(c=>!c.archived).length&&<Empty text="No clients found"/>}</div></>}
 {page==='Sales Pipeline'&&<><PageHead title="Sales Pipeline" sub="Move opportunities through each stage." action={openNewDeal}/><DndContext collisionDetection={closestCenter} onDragEnd={({active,over})=>{if(over&&stages.includes(String(over.id))){const d=visibleDeals.find(x=>x.id===active.id);if(d&&d.stage!==over.id)moveDeal(d.id,String(over.id))}}}><div className="kanban">{stages.map(s=><StageColumn key={s} stage={s} deals={visibleDeals.filter(d=>d.stage===s)} onEdit={d=>{setEditing(d);setModal('deal')}}/>)}</div></DndContext><p className="hint">Drag a deal card into another column to update its stage.</p></>}
 {page==='Milestones'&&<><PageHead title="Milestones" sub="Track project payment schedules and invoice readiness." action={()=>openBillingModal('milestone')}/><div className="stats compact"><Stat label="Scheduled" value={visibleMilestones.length} icon={<Clock3/>}/><Stat label="Ready to invoice" value={visibleMilestones.filter(m=>m.status==='Ready to Invoice').length} icon={<Receipt/>}/><Stat label="Invoiced" value={visibleMilestones.filter(m=>m.status==='Invoiced').length} icon={<FileDown/>}/><Stat label="Paid" value={visibleMilestones.filter(m=>m.status==='Paid').length} icon={<CheckCircle2/>}/></div><div className="table-wrap"><table><thead><tr><th>Milestone</th><th>Client / Deal</th><th>Share</th><th>Amount</th><th>Due date</th><th>Status</th><th>Update</th></tr></thead><tbody>{visibleMilestones.map(m=><tr key={m.id}><td><b>{m.name}</b></td><td>{m.client_name}<small>{m.deal_title}</small></td><td>{m.percentage}%</td><td>{money(m.amount)}</td><td>{date(m.due_date)}</td><td><Status value={m.status}/></td><td>{editableMilestoneStatuses.includes(m.status)&&!m.invoice_id
   ? <select aria-label={`Status for ${m.name}`} value={m.status} disabled={billingBusy} onChange={event=>changeMilestone(m,event.target.value)}>
      {editableMilestoneStatuses.map(status => <option key={status}>{status}</option>)}
     </select>
   : <select aria-label={`Status for ${m.name}`} value={m.status || 'Pending'} disabled><option>{m.status || 'Pending'}</option></select>}</td></tr>)}</tbody></table>{!visibleMilestones.length&&<Empty text="No milestones created"/>}</div></>}
 {page === 'Billing & Invoices' && (
  <>
   <PageHead title="Billing & Invoices" sub="Monitor invoices, collections, and receivables." action={() => openBillingModal('invoice')} />
   <div className="stats compact">
    <Stat label="Collected revenue" value={money(paidValue)} icon={<Wallet />} />
    <Stat label="Outstanding" value={money(outstanding)} icon={<Receipt />} />
    <Stat label="Overdue invoices" value={overdueInvoices} icon={<Clock3 />} />
    <Stat label="Total invoices" value={visibleInvoices.length} icon={<FileDown />} />
   </div>
   <div className="toolbar invoice-toolbar">
    <div className="invoice-status-filter">
     <span>Status</span>
     <DashboardDropdown label={invoiceFilter} accessibleLabel={`Filter invoices by status, ${invoiceFilter}`}
      options={invoiceStatuses.map(status => ({
       label: status,
       checked: status === invoiceFilter,
       select: () => setInvoiceFilter(status),
      }))} />
    </div>
    <ExportMenu alignEnd onCsv={exportInvoicesCsv} onPdf={exportInvoicesPdf} />
   </div>
   <div className="table-wrap">
    <table>
     <thead><tr><th>Invoice</th><th>Client / Project</th><th>Issue date</th><th>Due date</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead>
     <tbody>
      {shownInvoices.map(invoice => (
       <tr key={invoice.id}>
        <td><b>{invoice.invoice_number}</b></td>
        <td>{invoice.client_name}<small>{invoice.deal_title ?? invoice.project}</small></td>
        <td>{date(invoice.issue_date)}</td>
        <td>{date(invoice.due_date)}</td>
        <td>{money(invoiceAmount(invoice))}</td>
        <td><Status value={invoiceStatus(invoice)} /></td>
        <td>
         <button className="icon-btn" type="button" title="Download PDF" aria-label={`Download PDF for ${invoice.invoice_number}`} onClick={() => downloadInvoice(invoice)}><FileDown size={16} /></button>
         {invoice.status === 'Draft' && <button className="small-action" type="button" disabled={billingBusy} onClick={() => sendInvoice(invoice)}>Mark sent</button>}
         {admin && invoice.status === 'Sent' && <button className="small-action" type="button" disabled={billingBusy} onClick={() => { setPaymentInvoice(invoice); openBillingModal('payment') }}>Mark paid</button>}
         {admin && ['Draft', 'Sent'].includes(invoice.status) && <button className="small-action" type="button" disabled={billingBusy} onClick={() => voidInvoice(invoice)}>Void</button>}
        </td>
       </tr>
      ))}
     </tbody>
    </table>
    {!shownInvoices.length && <Empty text={visibleInvoices.length ? 'No invoices match this filter' : 'No invoices created'} />}
   </div>
  </>
 )}
 {page === 'Reports' && (
  <>
   <PageHead title="Reports & Analytics" sub="A summary of your business performance." />
   {reportTotalsReady && (
    <div className="stats">
     <Stat label="Revenue collected" value={money(paidValue)} icon={<Wallet />} />
     <Stat label="Closed-deal win rate" value={analytics.pipeline.winRate === null ? '—' : formatWinRate(analytics.pipeline.winRate)} icon={<ChartNoAxesCombined />} />
     <Stat label="Pipeline value" value={money(analytics.pipeline.openValue)} icon={<BriefcaseBusiness />} />
     <Stat label="Weighted forecast" value={money(analytics.pipeline.weightedValue)} icon={<BriefcaseBusiness />} />
     <Stat label="Outstanding" value={money(outstanding)} icon={<Receipt />} />
    </div>
   )}
   <div className="report-grid">
    <div>
     <Panel title="Sales by stage" sub="Current deal distribution">
      {sourceStates.deals === 'ready' ? (
       <div className="report-bars">
        {stages.map((stage, index) => {
         const count = visibleDeals.filter(deal => deal.stage === stage).length
         const share = visibleDeals.length ? 100 * count / visibleDeals.length : 0
         return (
          <div key={stage}>
           <span>{stage}</span>
           <div><i style={{ width: `${share}%` }} className={`bar-${index}`} /></div>
           <b>{count}</b>
          </div>
         )
        })}
       </div>
      ) : (
       <p className="report-state" role="status">
        {sourceStates.deals === 'error' ? 'Could not load deals.' : 'Loading deals…'}
       </p>
      )}
     </Panel>
     {sourceStates.deals === 'ready' && (
      <div className="deals-export">
       <ExportMenu label="Export deals" onCsv={exportDealsCsv} onPdf={exportDealsPdf} />
      </div>
     )}
    </div>
    <WorkspaceAnalytics analytics={analytics} sourceStates={sourceStates} formatMoney={money} />
   </div>
  </>
 )}
 {page === 'Account settings' && (
  <AccountSettings displayName={displayName} email={profile.email} roleLabel={roleLabel}
   photo={profilePhoto} onPhotoChange={changeProfilePhoto} onLogout={onLogout} />
 )}
 </div></main>
 {modal==='client'&&<Modal title={editing?'Edit client':'Add client'} onClose={()=>setModal('')}><form onSubmit={saveClient} className="form-grid"><Field label="Company name"><input name="company_name" required defaultValue={editing?.company_name}/></Field><Field label="Industry"><input name="industry" defaultValue={editing?.industry}/></Field><Field label="Primary contact"><input name="primary_contact" defaultValue={editing?.primary_contact}/></Field><Field label="Email"><input type="email" name="email" defaultValue={editing?.email}/></Field><Field label="Phone"><input name="phone" defaultValue={editing?.phone}/></Field><Field label="TIN"><input name="tin" defaultValue={editing?.tin}/></Field><Field label="Business address"><input name="address" defaultValue={editing?.address}/></Field><div className="form-actions"><button type="button" className="outline" onClick={()=>setModal('')}>Cancel</button><button className="primary">Save client</button></div></form></Modal>}
 {modal==='deal'&&<Modal title={editing?'Edit deal':'Add deal'} onClose={()=>setModal('')}><form onSubmit={saveDeal} className="form-grid"><Field label="Deal title"><input name="title" required defaultValue={editing?.title}/></Field><Field label="Client"><select name="client_id" required defaultValue={editing?.client_id||''}><option value="">Select client</option>{visibleClients.filter(c=>!c.archived).map(c=><option key={c.id} value={c.id}>{c.company_name}</option>)}</select></Field><Field label="Value (PHP)"><input name="value" type="number" min="0" required defaultValue={editing?.value}/></Field><Field label="Stage"><select name="stage" defaultValue={editing?.stage||'Lead'}>{stages.map(s=><option key={s}>{s}</option>)}</select></Field><Field label="Probability (%)"><input name="probability" type="number" min="0" max="100" defaultValue={editing?.probability??20}/></Field><Field label="Expected close"><input name="expected_close" type="date" defaultValue={editing?.expected_close}/></Field>{admin&&<Field label="Assign to"><select name="assigned_to" defaultValue={editing?.assigned_to||profile.uid}><option value={profile.uid}>{displayName} (me)</option>{users.filter(u=>u.role==='sales_rep'&&u.is_active).map(u=><option key={u.id} value={u.id}>{accountLabel(u.full_name, u.role)}</option>)}</select></Field>}<div className="form-actions"><button type="button" className="outline" onClick={()=>setModal('')}>Cancel</button><button className="primary">Save deal</button></div></form></Modal>}
 {modal==='milestone'&&<Modal title="Create milestone" onClose={closeBillingModal}><form onSubmit={saveMilestone} className="form-grid"><Field label="Deal"><select name="deal_id" required defaultValue=""><option value="">Select closed-won deal</option>{visibleDeals.filter(d=>d.stage==='Closed Won').map(d=><option key={d.id} value={d.id}>{d.title} — {d.client_name}</option>)}</select></Field><Field label="Milestone name"><input name="name" required placeholder="e.g. Initial payment"/></Field><Field label="Percentage (%)"><input name="percentage" type="number" min="1" max="100" required/></Field><Field label="Due date"><input name="due_date" type="date" required/></Field><Field label="Status"><select name="status"><option>Pending</option><option>Ready to Invoice</option></select></Field>{billingError && <p className="form-note" role="alert">{billingError}</p>}<div className="form-actions"><button type="button" className="outline" onClick={closeBillingModal}>Cancel</button><button className="primary" disabled={billingBusy}>Create milestone</button></div></form></Modal>}
 {modal==='invoice'&&<Modal title="Create invoice from milestone" onClose={closeBillingModal}><form onSubmit={createInvoice} className="form-grid"><Field label="Ready milestone"><select name="milestone_id" required defaultValue=""><option value="">Select milestone</option>{visibleMilestones.filter(m=>m.status==='Ready to Invoice'&&!m.invoice_id).map(m=><option key={m.id} value={m.id}>{m.name} — {m.client_name} ({money(m.amount)})</option>)}</select></Field><Field label="Due date"><input name="due_date" type="date" min={manilaToday()} required/></Field><p className="form-note">The invoice is saved as a draft with an automatically assigned number.</p>{billingError && <p className="form-note" role="alert">{billingError}</p>}<div className="form-actions"><button type="button" className="outline" onClick={closeBillingModal}>Cancel</button><button className="primary" disabled={billingBusy}>Create invoice</button></div></form></Modal>}
 {modal === 'payment' && admin && paymentInvoice && (
  <Modal title="Record invoice payment" onClose={closeBillingModal}>
   <form onSubmit={submitPayment} className="form-grid">
    <p className="form-note">{paymentInvoice.invoice_number} · {money(invoiceAmount(paymentInvoice))}</p>
    <Field label="Payment reference">
     <input name="payment_reference" required />
    </Field>
    {billingError && <p className="form-note" role="alert">{billingError}</p>}
    <div className="form-actions">
     <button type="button" className="outline" onClick={closeBillingModal}>Cancel</button>
     <button className="primary" disabled={billingBusy}>Mark paid</button>
    </div>
   </form>
  </Modal>
 )}
 </div>
}
function Stat({label,value,icon}){return <section className="stat"><div className="stat-top"><span>{label}</span><i aria-hidden="true">{icon}</i></div><b>{value}</b></section>}
function Panel({title,sub,children}){return <section className="panel"><header><div><b>{title}</b><small>{sub}</small></div></header>{children}</section>}
function PageHead({title,sub,action}){return <div className="page-head"><div><h1>{title}</h1><p>{sub}</p></div>{action&&<button className="primary" onClick={action}><Plus size={16}/> Add new</button>}</div>}
function Status({value}) {
  const label = value || 'Pending'
  const tone = label === 'Paid' ? 'complete' :
    ['Active', 'Ready to Invoice'].includes(label) ? 'positive' :
    ['Void', 'Overdue'].includes(label) ? 'alert' : 'neutral'
  return <span className="pill" data-tone={tone}>{label}</span>
}
