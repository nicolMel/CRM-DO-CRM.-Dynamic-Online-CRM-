import { useEffect,useId,useLayoutEffect,useMemo,useRef,useState } from 'react'
import { collection,addDoc,updateDoc,doc,onSnapshot,query,runTransaction,serverTimestamp,where,writeBatch } from 'firebase/firestore'
import { DndContext, closestCenter, useDraggable, useDroppable } from '@dnd-kit/core'
import { LayoutDashboard,Users,Kanban,Clock3,Receipt,ChartNoAxesCombined,Search, Pencil, Archive, Contact, X,FileDown,ChevronDown,Check,Wallet,BriefcaseBusiness,CheckCircle2,CircleAlert,Settings,LogOut,Menu as MenuIcon } from 'lucide-react'
import { db } from '../firebase/config'
import DashboardOverview from './DashboardOverview.jsx'
import AccountSettings from './AccountSettings.jsx'
import GlobalSearch from './GlobalSearch.jsx'
import ClientForm from './ClientForm.jsx'
import ClientRow from './ClientRow.jsx'
import MilestoneScheduleForm from './MilestoneScheduleForm.jsx'
import WorkspaceAnalytics from './WorkspaceAnalytics.jsx'
import { buildWorkspaceAnalytics, formatWinRate, recordsStatus } from './workspaceAnalytics.js'
import { isOverdueInvoice, useWorkspaceDay } from './workspaceDates.js'
import { formatDate as date, invoiceAmount, manilaToday, money } from '../lib/format.js'
import * as billing from '../services/billing.js'
import { dealsReport, invoicesReport, reportCsv } from '../lib/reports.js'
import { buildReport } from '../lib/xlsx.js'
import { contactSearchText, contactsOf } from '../lib/contacts.js'
import { PageHeader, EmptyState, SkeletonRows, SkeletonBlock, SplitBar, DueChip, InitialsBadge } from './ui.jsx'
import { scheduleProblems } from '../lib/milestoneSchedule.js'

const nav=[['Overview',LayoutDashboard],['Clients & Contacts',Users],['Sales Pipeline',Kanban],['Milestones',Clock3],['Billing & Invoices',Receipt],['Reports',ChartNoAxesCombined],['Account settings',Settings]]
const navGroups=[['Main menu',['Overview','Clients & Contacts','Sales Pipeline']],['Billing',['Milestones','Billing & Invoices','Reports']]]
const stages=['Lead','Qualified','Proposal Sent','Closed Won','Closed Lost']
const reportTotalsCollections = ['deals', 'invoices']
const overviewCollections = ['clients', 'milestones', ...reportTotalsCollections]
// Closed stages get a server timestamp the first time; reopening clears it.
const stageClosedAt=(stage,existing)=>['Closed Won','Closed Lost'].includes(stage)?(existing?.stage===stage&&existing?.closed_at?existing.closed_at:serverTimestamp()):null
const clean=(o)=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,typeof v==='string'?v.trim():v]))
const editableMilestoneStatuses = ['Pending', 'Ready to Invoice']
const invoiceStatuses = ['All', 'Draft', 'Sent', 'Overdue', 'Paid', 'Void']

const initialsOf = name => name.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase()
function accountLabel(name, role) {
 const legacyAdminName = /^\s*(?:BU\s+Polangui\s+)?CSD\s*$/i.test(name ?? '')
 return role === 'admin' || legacyAdminName ? 'Admin' : name
}

function Field({label,children}){return <label className="field"><span>{label}</span>{children}</label>}
function Modal({title,onClose,children}){return <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><section className="modal"><header><h3>{title}</h3><button className="icon-btn" onClick={onClose}><X size={18}/></button></header>{children}</section></div>}
const OPEN_STAGES = ['Lead', 'Qualified', 'Proposal Sent']

function DraggableDeal({ deal, today, onEdit }) {
 const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: deal.id })
 const owner = accountLabel(deal.assignee_name) || 'Unassigned'
 const probability = Math.min(100, Math.max(0, Number(deal.probability) || 0))
 return (
  <article ref={setNodeRef} {...listeners} {...attributes} className={'deal-card ' + (isDragging ? 'dragging' : '')}
   style={transform ? { transform: `translate3d(${transform.x}px,${transform.y}px,0)` } : undefined}>
   <b>{deal.title}</b>
   <small>{deal.client_name || 'No client linked'}</small>
   <strong>{money(deal.value)}</strong>
   <div className="deal-probability" title={`${probability}% probability`}>
    <span className="deal-probability-track"><span style={{ width: `${probability}%` }} /></span>
    <small>{probability}%</small>
   </div>
   <div className="deal-meta">
    <span className="deal-owner"><InitialsBadge name={owner} size={22} round />{owner}</span>
    {OPEN_STAGES.includes(deal.stage) && deal.expected_close
     ? <DueChip value={deal.expected_close} today={today} label="Closes" lateLabel="past close date" />
     : <small>{deal.expected_close ? `Close ${date(deal.expected_close)}` : 'No close date'}</small>}
   </div>
   <button type="button" className="small-action deal-edit" aria-label={`Edit ${deal.title}`} onPointerDown={e => e.stopPropagation()} onClick={() => onEdit(deal)}><Pencil size={13} /> Edit</button>
  </article>
 )
}

function StageColumn({ stage, deals, today, onEdit }) {
 const { setNodeRef, isOver } = useDroppable({ id: stage })
 const total = deals.reduce((sum, deal) => sum + (Number(deal.value) || 0), 0)
 return (
  <section ref={setNodeRef} className={isOver ? 'stage-column drop-over' : 'stage-column'} data-stage={stage}>
   <div className="stage-heading"><b>{stage}</b><span>{deals.length}</span><small className="stage-total">{money(total)}</small></div>
   {deals.map(deal => <DraggableDeal key={deal.id} deal={deal} today={today} onEdit={onEdit} />)}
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

function ExportMenu({ label = 'Export', onExcel, onCsv, onPdf, alignEnd }) {
 return <DashboardDropdown label={label} icon={FileDown} alignEnd={alignEnd} options={[
  { label: 'Excel workbook (.xlsx)', select: onExcel },
  { label: 'CSV (plain data)', select: onCsv },
  { label: 'PDF', select: onPdf },
 ]} />
}

function downloadBlob(blob, filename) {
 const url = URL.createObjectURL(blob)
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
 const [search,setSearch]=useState(''),[modal,setModal]=useState(''),[editing,setEditing]=useState(null),[notice,setNotice]=useState(''),[noticeTone,setNoticeTone]=useState('ok'),[mobileNav,setMobileNav]=useState(false)
 const [collapsed, setCollapsed] = useState(() => { try { return window.localStorage.getItem('eacomm-crm:sidebar') === 'collapsed' } catch { return false } })
 const [signingOut, setSigningOut] = useState(false)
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
    setNoticeTone('error')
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
 const { outstanding, overdueCount: overdueInvoices, overdueValue, paidValue } = analytics.billing
 const activeClients = visibleClients.filter(c => !c.archived)
 const clientFigures = [
  { label: 'Active clients', icon: Users, value: activeClients.length },
  { label: 'Archived', icon: Archive, value: visibleClients.length - activeClients.length },
  { label: 'Contacts', icon: Contact, value: activeClients.reduce((sum, c) => sum + contactsOf(c).length, 0) },
  { label: 'Total billed', icon: Wallet, value: money(activeClients.reduce((sum, c) => sum + (Number(c.total_billed_php) || 0), 0)) },
 ]
 const pipelineFigures = [
  { label: 'Open pipeline', icon: Wallet, value: money(analytics.pipeline.openValue) },
  { label: 'Open deals', icon: BriefcaseBusiness, value: analytics.pipeline.openCount },
  { label: 'Weighted forecast', icon: ChartNoAxesCombined, value: money(analytics.pipeline.weightedValue) },
  { label: 'Win rate', icon: CheckCircle2, value: analytics.pipeline.winRate === null ? '—' : formatWinRate(analytics.pipeline.winRate), tone: 'good' },
 ]
 // Per-deal payment progress for the Milestones page.
 const dealProgress = Object.values(visibleMilestones.reduce((groups, m) => {
  const group = groups[m.deal_id] ??= { id: m.deal_id, title: m.deal_title || 'Untitled deal', client: m.client_name || '', paid: 0, invoiced: 0, open: 0 }
  const share = Number(m.percentage) || 0
  if (m.status === 'Paid') group.paid += share
  else if (m.status === 'Invoiced') group.invoiced += share
  else group.open += share
  return groups
 }, {})).sort((a, b) => (a.paid + a.invoiced) - (b.paid + b.invoiced))
 const filtered=useMemo(()=>visibleClients.filter(c=>`${c.company_name} ${c.industry} ${contactSearchText(c)}`.toLowerCase().includes(search.toLowerCase())),[visibleClients,search])
 const noticeTimer=useRef(null)
 useEffect(()=>()=>clearTimeout(noticeTimer.current),[])
 const notify=(t,tone='ok')=>{setNoticeTone(tone);setNotice(t);clearTimeout(noticeTimer.current);noticeTimer.current=setTimeout(()=>setNotice(''),tone==='error'?8000:5000)}
 const warn=t=>notify(t,'error')
 // Contacts are saved as a list; the primary one is also copied into the older
 // primary_contact / email / phone fields so existing screens and records keep working.
 async function saveClient(fields, contacts){const primary=contacts.find(c=>c.is_primary);const data=clean({...fields,contacts,primary_contact:primary?.name||'',email:primary?.email||'',phone:primary?.phone||'',updated_at:serverTimestamp()});try{if(editing)await updateDoc(doc(db,'clients',editing.id),data);else await addDoc(collection(db,'clients'),{...data,owner_uid:profile.uid,archived:false,total_billed_php:0,created_at:serverTimestamp()});setModal('');setEditing(null);notify('Client saved successfully.')}catch(e){warn(e.message)}}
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
  if (!Number.isFinite(data.value) || data.value < 0) { warn('Enter a valid deal value.'); return }
  if (!(data.probability >= 0 && data.probability <= 100)) { warn('Probability must be between 0 and 100.'); return }
  try {
   if (editing) await updateDoc(doc(db, 'deals', editing.id), data)
   else await addDoc(collection(db, 'deals'), { ...data, created_at: serverTimestamp() })
   setModal('')
   setEditing(null)
   notify('Deal saved successfully.')
  } catch (error) {
   warn(error.message)
  }
 }
 async function moveDeal(id,stage){try{const current=visibleDeals.find(d=>d.id===id);await updateDoc(doc(db,'deals',id),{stage,probability:stage==='Closed Won'?100:stage==='Closed Lost'?0:(current?.probability??20),closed_at:stageClosedAt(stage,current),updated_at:serverTimestamp()});notify(`Deal moved to ${stage}.`)}catch(e){warn(e.message)}}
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

 const milestonesForDeal = dealId => visibleMilestones.filter(record => record.deal_id === dealId)

 // Saves a deal's whole schedule in one batch, so either every milestone is created or none are.
 async function saveSchedule(deal, rows) {
  if (!deal?.assigned_to || deal.stage !== 'Closed Won') {
   setBillingError('Select a closed-won deal with an assignee.')
   return
  }
  if (sourceStates.milestones !== 'ready') {
   setBillingError('Wait for existing milestones to load before scheduling.')
   return
  }
  const problems = scheduleProblems(milestonesForDeal(deal.id), rows.map(row => ({ ...row, percentage: String(row.percentage) })))
  if (problems.length) {
   setBillingError(problems[0])
   return
  }
  await runBillingAction(async () => {
   const batch = writeBatch(db)
   for (const row of rows) {
    batch.set(doc(collection(db, 'milestones')), {
     deal_id: deal.id,
     deal_title: deal.title,
     client_id: deal.client_id,
     client_name: deal.client_name,
     assigned_to: deal.assigned_to,
     name: row.name,
     percentage: row.percentage,
     amount: row.amount,
     due_date: row.due_date,
     status: row.status,
     invoice_id: null,
     created_at: serverTimestamp(),
     updated_at: serverTimestamp(),
    })
   }
   await batch.commit()
   setModal('')
   notify(rows.length === 1 ? 'Milestone created.' : `${rows.length} milestones created for ${deal.title}.`)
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

 async function archiveClient(c){if(!admin||!confirm(`Archive ${c.company_name}?`))return;try{await updateDoc(doc(db,'clients',c.id),{archived:true,updated_at:serverTimestamp()});notify('Client archived.')}catch(e){warn(e.message)}}

 function invoiceStatus(invoice) {
  return isOverdueInvoice(invoice, today) ? 'Overdue' : invoice.status
 }

 async function downloadInvoice(inv){
  try{
   const { downloadInvoicePdf } = await import('../lib/invoicePdf.js')
   downloadInvoicePdf(inv, invoiceStatus(inv))
  }catch(error){warn('Could not create the PDF: '+error.message)}
 }
 const shownInvoices = invoiceFilter === 'All' ? visibleInvoices : visibleInvoices.filter(inv => invoiceStatus(inv) === invoiceFilter)
 const overviewSourceStatus = recordsStatus(overviewCollections, sourceStates)
 const reportTotalsReady = recordsStatus(reportTotalsCollections, sourceStates) === 'ready'

 const invoicesDefinition = () => invoicesReport(shownInvoices, { statusFor: invoiceStatus, filter: invoiceFilter })
 const dealsDefinition = () => dealsReport(visibleDeals, deal => accountLabel(deal.assignee_name))

 function exportExcel(definition) {
  try {
   downloadBlob(buildReport(definition), definition.filename + '.xlsx')
  } catch (error) {
   warn('Could not create the Excel file: ' + error.message)
  }
 }
 const exportCsv = definition => downloadBlob(reportCsv(definition), definition.filename + '.csv')
 const exportInvoicesCsv = () => exportCsv(invoicesDefinition())
 const exportInvoicesExcel = () => exportExcel(invoicesDefinition())

 async function exportInvoicesPdf() {
  try {
   const { downloadInvoicesPdf } = await import('../lib/invoicePdf.js')
   downloadInvoicesPdf(shownInvoices, { filter: invoiceFilter, statusFor: invoiceStatus })
  } catch (error) {
   warn('Could not export the PDF: ' + error.message)
  }
 }

 const exportDealsCsv = () => exportCsv(dealsDefinition())
 const exportDealsExcel = () => exportExcel(dealsDefinition())

 async function exportDealsPdf() {
  try {
   const { downloadDealsPdf } = await import('../lib/invoicePdf.js')
   downloadDealsPdf(visibleDeals)
  } catch (error) {
   warn('Could not export the PDF: ' + error.message)
  }
 }

 function openNewDeal() {
  setEditing(null)
  setModal('deal')
 }
 // Wide screens collapse the sidebar to icons and remember the choice; phones use the drawer instead.
 function toggleSidebar() {
  const next = !collapsed
  setCollapsed(next)
  try { window.localStorage.setItem('eacomm-crm:sidebar', next ? 'collapsed' : 'expanded') } catch { /* storage unavailable */ }
 }
 async function signOut() {
  setSigningOut(true)
  try {
   await onLogout()
  } catch {
   setSigningOut(false)
   warn('Could not sign out. Try again.')
  }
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

 const navLink = ([name, Icon]) => (
  <button key={name} type="button" onClick={() => navigateTo(name)} aria-current={page === name ? 'page' : undefined} data-label={name}>
   <Icon size={19} aria-hidden="true" />
   <span className="nav-text">{name}</span>
  </button>
 )

 return <div className="app-shell" data-sidebar={collapsed ? 'collapsed' : 'expanded'}>
  <aside className={'sidebar ' + (mobileNav ? 'open' : '')}>
   <div className="brand-area">
    <img className="brand-mark" src={`${import.meta.env.BASE_URL}eacomm-mark.png`} alt="" width="36" height="36" />
    <div className="brand-label">
     <span className="brand">EACOMM</span>
     <span className="brand-product">CRM</span>
    </div>
    {/* One toggle: collapses the sidebar on wide screens, closes the drawer on phones. */}
    <button className="icon-btn sidebar-toggle" type="button"
     onClick={() => (window.matchMedia('(max-width: 900px)').matches ? setMobileNav(false) : toggleSidebar())}
     aria-controls="workspace-navigation" aria-expanded={!collapsed}
     aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
     <MenuIcon size={20} aria-hidden="true" />
    </button>
   </div>
   <nav id="workspace-navigation" aria-label="Workspace">
    {navGroups.map(([group, names]) => (
     <div className="nav-group" key={group}>
      <span className="nav-heading">{group}</span>
      {nav.filter(([name]) => names.includes(name)).map(navLink)}
     </div>
    ))}
    <div className="nav-group nav-bottom">
     {nav.filter(([name]) => name === 'Account settings').map(navLink)}
     <button type="button" className="nav-signout" onClick={signOut} disabled={signingOut} data-label="Sign out">
      <LogOut size={19} aria-hidden="true" />
      <span className="nav-text">{signingOut ? 'Signing out…' : 'Sign out'}</span>
     </button>
    </div>
   </nav>
  </aside>
  {mobileNav && <button type="button" className="sidebar-scrim" aria-label="Close menu" onClick={() => setMobileNav(false)} />}
 <main className="main-area">
  <header className="topbar">
   <button className="icon-btn mobile-menu" type="button" aria-label="Open menu" aria-controls="workspace-navigation" aria-expanded={mobileNav} onClick={() => setMobileNav(true)}><MenuIcon size={20} /></button>
   <GlobalSearch clients={visibleClients.filter(c => !c.archived)} deals={visibleDeals} invoices={visibleInvoices} formatMoney={money}
    onClient={client => { setSearch(client.company_name || ''); navigateTo('Clients & Contacts') }}
    onDeal={deal => { navigateTo('Sales Pipeline'); setEditing(deal); setModal('deal') }}
    onInvoice={() => { setInvoiceFilter('All'); navigateTo('Billing & Invoices') }} />
   <button type="button" className="topbar-user" onClick={() => navigateTo('Account settings')} aria-label={`Account settings for ${displayName}`}>
    <span className="topbar-avatar" aria-hidden="true">{profilePhoto ? <img src={profilePhoto} alt="" /> : initialsOf(displayName)}</span>
    <span className="topbar-who"><b>{displayName}</b><small>{roleLabel}</small></span>
    <ChevronDown size={16} aria-hidden="true" />
   </button>
  </header>
 {/* Floats above the page, so the content never shifts when a message appears. */}
 <div className="toast-region" role="status" aria-live="polite">
  {notice && <div className="toast" key={notice} data-tone={noticeTone}>
   {noticeTone === "error" ? <CircleAlert size={18} aria-hidden="true" /> : <CheckCircle2 size={18} aria-hidden="true" />}
   <span>{notice}</span>
   <button type="button" className="icon-btn" aria-label="Dismiss message" onClick={() => { clearTimeout(noticeTimer.current); setNotice('') }}><X size={16} /></button>
  </div>}
 </div>
 {/* Keyed by page so each page plays a short entrance when you switch. */}
 <div className="content page-enter" key={page}>
 {page === 'Overview' && (
  <DashboardOverview
   displayName={displayName}
   photo={profilePhoto}
   roleLabel={roleLabel}
   stages={stages}
   data={{
    clientCount: visibleClients.filter(client => !client.archived).length,
    invoices: visibleInvoices,
    deals: visibleDeals,
   }}
   analytics={analytics}
   sourceStatus={overviewSourceStatus}
   sourceStates={sourceStates}
   formatMoney={money}
   formatDate={date}
   todayLabel={new Date(today * 86400000).toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}
   onNavigate={navigateTo}
   onAddDeal={openNewDeal}
  />
 )}
 {page==='Clients & Contacts'&&<><PageHeader title="Clients & Contacts" sub="Company records and the people you work with." figures={clientFigures} action={()=>{setEditing(null);setModal('client')}} actionLabel="Add client"/><div className="toolbar"><div className="search"><Search size={16}/><input aria-label="Search clients" placeholder="Search clients, contacts, email…" value={search} onChange={e=>setSearch(e.target.value)}/></div></div><div className="table-wrap"><table><thead><tr><th>Company</th><th>Industry</th><th>Primary contact</th><th>Email / Phone</th><th>Contacts</th><th>Total billed</th><th>Status</th><th>Actions</th></tr></thead><tbody>{sourceStates.clients!=='ready'?<SkeletonRows rows={4} columns={8}/>:filtered.filter(c=>!c.archived).map(c=><ClientRow key={c.id} client={c} columns={8} formatMoney={money} canArchive={admin} status={<Status value="Active"/>} onEdit={()=>{setEditing(c);setModal('client')}} onArchive={()=>archiveClient(c)}/>)}</tbody></table>{sourceStates.clients==='ready'&&!filtered.filter(c=>!c.archived).length&&(search
 ?<EmptyState icon={Search} title="No clients match your search" text={`Nothing matches “${search}”. Try a company name, contact, or email.`}/>
 :<EmptyState icon={Users} title="No clients yet" text="Add your first client to start tracking contacts, deals, and billing." actionLabel="Add client" onAction={()=>{setEditing(null);setModal('client')}}/>)}</div></>}
 {page==='Sales Pipeline'&&<><PageHeader title="Sales Pipeline" sub="Drag deals between stages; changes sync live for everyone." figures={pipelineFigures} action={openNewDeal} actionLabel="Add deal"/><DndContext collisionDetection={closestCenter} onDragEnd={({active,over})=>{if(over&&stages.includes(String(over.id))){const d=visibleDeals.find(x=>x.id===active.id);if(d&&d.stage!==over.id)moveDeal(d.id,String(over.id))}}}><div className="kanban">{stages.map(s=><StageColumn key={s} stage={s} today={today} deals={visibleDeals.filter(d=>d.stage===s)} onEdit={d=>{setEditing(d);setModal('deal')}}/>)}</div></DndContext><p className="hint">Drag a deal card into another column to update its stage.</p></>}
 {page==='Milestones'&&<><PageHeader title="Milestones" sub="Payment schedules for closed-won deals, from pending to paid." action={()=>openBillingModal('milestone')} actionLabel="Schedule milestones"/><div className="stats compact"><Stat label="Scheduled" value={visibleMilestones.length} icon={<Clock3/>}/><Stat label="Ready to invoice" value={visibleMilestones.filter(m=>m.status==='Ready to Invoice').length} icon={<Receipt/>}/><Stat label="Invoiced" value={visibleMilestones.filter(m=>m.status==='Invoiced').length} icon={<FileDown/>}/><Stat label="Paid" value={visibleMilestones.filter(m=>m.status==='Paid').length} icon={<CheckCircle2/>}/></div>{dealProgress.length>0&&<section className="panel progress-panel"><header><div><b>Payment progress by deal</b><small>Share of each deal's schedule that is paid, invoiced, or still open</small></div></header><ul className="deal-progress">{dealProgress.map(g=><li key={g.id}><span className="deal-progress-name"><b>{g.title}</b><small>{g.client}</small></span><SplitBar label={`${g.title}: ${g.paid}% paid, ${g.invoiced}% invoiced, ${g.open}% open`} format={v=>`${Math.round(v*100)/100}%`} segments={[{label:'Paid',value:g.paid,color:'var(--green)'},{label:'Invoiced',value:g.invoiced,color:'var(--stage-qualified)'},{label:'Open',value:g.open,color:'#dfe5e0'}]}/></li>)}</ul></section>}<div className="table-wrap"><table><thead><tr><th>Milestone</th><th>Client / Deal</th><th>Share</th><th>Amount</th><th>Due date</th><th>Status</th></tr></thead><tbody>{visibleMilestones.map(m=><tr key={m.id}><td><b>{m.name}</b></td><td>{m.client_name}<small>{m.deal_title}</small></td><td className="num">{m.percentage}%</td><td className="num">{money(m.amount)}</td><td>{date(m.due_date)}</td><td>{/* Editable rows change status in place; the rest just show it. */}{editableMilestoneStatuses.includes(m.status)&&!m.invoice_id
   ? <select className="status-select" data-tone={m.status==='Ready to Invoice'?'positive':'neutral'} aria-label={`Status for ${m.name}`} value={m.status} disabled={billingBusy} onChange={event=>changeMilestone(m,event.target.value)}>
      {editableMilestoneStatuses.map(status => <option key={status}>{status}</option>)}
     </select>
   : <Status value={m.status}/>}</td></tr>)}</tbody></table>{!visibleMilestones.length&&<EmptyState icon={Clock3} title="No milestones scheduled" text="When a deal is closed won, schedule its payments here (for example 30 / 40 / 30)." actionLabel="Schedule milestones" onAction={()=>openBillingModal('milestone')}/>}</div></>}
 {page === 'Billing & Invoices' && (
  <>
   <PageHeader title="Billing & Invoices" sub="Invoices, collections, and what is still owed." action={() => openBillingModal('invoice')} actionLabel="Create invoice" />
   <div className="stats compact">
    <Stat label="Collected revenue" value={money(paidValue)} icon={<Wallet />} />
    <Stat label="Outstanding" value={money(outstanding)} icon={<Receipt />} />
    <Stat label="Overdue invoices" value={overdueInvoices} icon={<Clock3 />} />
    <Stat label="Total invoices" value={visibleInvoices.length} icon={<FileDown />} />
   </div>
   {(paidValue + outstanding) > 0 && (
    <section className="panel receivables-panel">
     <header><div><b>Collections</b><small>Collected revenue against what is still owed</small></div></header>
     <SplitBar format={money} segments={[
      { label: 'Collected', value: paidValue, color: 'var(--green)' },
      { label: 'Outstanding, not yet due', value: Math.max(0, outstanding - overdueValue), color: 'var(--stage-qualified)' },
      { label: 'Overdue', value: overdueValue, color: 'var(--red)' },
     ]} />
    </section>
   )}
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
    <ExportMenu alignEnd onExcel={exportInvoicesExcel} onCsv={exportInvoicesCsv} onPdf={exportInvoicesPdf} />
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
        <td>{date(invoice.due_date)}{invoice.status === 'Sent' && <small><DueChip value={invoice.due_date} today={today} /></small>}</td>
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
    {!shownInvoices.length && (visibleInvoices.length
     ? <EmptyState icon={Receipt} title={`No ${invoiceFilter.toLowerCase()} invoices`} text="Try another status filter." />
     : <EmptyState icon={Receipt} title="No invoices yet" text="Create an invoice from a milestone that is ready to invoice." actionLabel="Create invoice" onAction={() => openBillingModal('invoice')} />)}
   </div>
  </>
 )}
 {page === 'Reports' && (
  <>
   <PageHeader title="Reports & Analytics" sub="Pipeline and revenue performance at a glance." />
   {reportTotalsReady && (
    <div className="stats">
     <Stat label="Revenue collected" value={money(paidValue)} icon={<Wallet />} />
     <Stat label="Closed-deal win rate" value={analytics.pipeline.winRate === null ? '—' : formatWinRate(analytics.pipeline.winRate)} icon={<ChartNoAxesCombined />} />
     <Stat label="Pipeline value" value={money(analytics.pipeline.openValue)} icon={<BriefcaseBusiness />} />
     <Stat label="Weighted forecast" value={money(analytics.pipeline.weightedValue)} icon={<BriefcaseBusiness />} />
    </div>
   )}
   <div className="report-grid">
    <div>
     <Panel title="Sales by stage" sub="Deal value in each stage, with its share of the total">
      {sourceStates.deals === 'ready' ? (
       <div className="report-bars">
        {stages.map((stage, index) => {
         const records = visibleDeals.filter(deal => deal.stage === stage)
         const value = records.reduce((sum, deal) => sum + (Number(deal.value) || 0), 0)
         const totalValue = visibleDeals.reduce((sum, deal) => sum + (Number(deal.value) || 0), 0)
         const share = totalValue ? 100 * value / totalValue : 0
         return (
          <div key={stage}>
           <span>{stage}<small>{records.length} {records.length === 1 ? 'deal' : 'deals'}</small></span>
           <div><i style={{ width: `${share}%` }} className={`bar-${index}`} /></div>
           <b>{money(value)}<small>{Math.round(share)}%</small></b>
          </div>
         )
        })}
       </div>
      ) : (
       sourceStates.deals === 'error'
        ? <p className="report-state" role="status">Could not load deals.</p>
        : <div className="report-bars"><SkeletonBlock height={180} /></div>
      )}
     </Panel>
     {sourceStates.deals === 'ready' && (
      <div className="deals-export">
       <ExportMenu label="Export deals" onExcel={exportDealsExcel} onCsv={exportDealsCsv} onPdf={exportDealsPdf} />
      </div>
     )}
    </div>
    <WorkspaceAnalytics analytics={analytics} sourceStates={sourceStates} formatMoney={money} />
   </div>
  </>
 )}
 {page === 'Account settings' && (
  <AccountSettings displayName={displayName} email={profile.email} roleLabel={roleLabel}
   photo={profilePhoto} onPhotoChange={changeProfilePhoto} />
 )}
 </div></main>
 {modal==='client'&&<Modal title={editing?'Edit client':'Add client'} onClose={()=>setModal('')}><ClientForm key={editing?.id||'new'} client={editing} onSave={saveClient} onCancel={()=>setModal('')}/></Modal>}
 {modal==='deal'&&<Modal title={editing?'Edit deal':'Add deal'} onClose={()=>setModal('')}><form onSubmit={saveDeal} className="form-grid"><Field label="Deal title"><input name="title" required defaultValue={editing?.title}/></Field><Field label="Client"><select name="client_id" required defaultValue={editing?.client_id||''}><option value="">Select client</option>{visibleClients.filter(c=>!c.archived).map(c=><option key={c.id} value={c.id}>{c.company_name}</option>)}</select></Field><Field label="Value (PHP)"><input name="value" type="number" min="0" required defaultValue={editing?.value}/></Field><Field label="Stage"><select name="stage" defaultValue={editing?.stage||'Lead'}>{stages.map(s=><option key={s}>{s}</option>)}</select></Field><Field label="Probability (%)"><input name="probability" type="number" min="0" max="100" defaultValue={editing?.probability??20}/></Field><Field label="Expected close"><input name="expected_close" type="date" defaultValue={editing?.expected_close}/></Field>{admin&&<Field label="Assign to"><select name="assigned_to" defaultValue={editing?.assigned_to||profile.uid}><option value={profile.uid}>{displayName} (me)</option>{users.filter(u=>u.role==='sales_rep'&&u.is_active).map(u=><option key={u.id} value={u.id}>{accountLabel(u.full_name, u.role)}</option>)}</select></Field>}<div className="form-actions"><button type="button" className="outline" onClick={()=>setModal('')}>Cancel</button><button className="primary">Save deal</button></div></form></Modal>}
 {modal==='milestone'&&<Modal title="Milestone schedule" onClose={closeBillingModal}><MilestoneScheduleForm deals={visibleDeals.filter(d=>d.stage==='Closed Won')} milestonesFor={milestonesForDeal} formatMoney={money} formatDate={date} busy={billingBusy} error={billingError} onSave={saveSchedule} onCancel={closeBillingModal}/></Modal>}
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
function Status({value}) {
  const label = value || 'Pending'
  const tone = label === 'Paid' ? 'complete' :
    ['Active', 'Ready to Invoice'].includes(label) ? 'positive' :
    ['Void', 'Overdue'].includes(label) ? 'alert' : 'neutral'
  return <span className="pill" data-tone={tone}>{label}</span>
}
