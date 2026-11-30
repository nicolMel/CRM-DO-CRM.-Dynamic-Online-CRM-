import { useEffect,useId,useLayoutEffect,useMemo,useRef,useState } from 'react'
import { DndContext, PointerSensor, closestCenter, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import { LayoutDashboard,Users,Kanban,Clock3,Receipt,ChartNoAxesCombined,Search, Pencil, Archive, Contact, X,FileDown,ChevronDown,Check,Wallet,BriefcaseBusiness,CheckCircle2,CircleAlert,Settings,LogOut,Menu as MenuIcon } from 'lucide-react'
import DashboardOverview, { BillingChart } from './DashboardOverview.jsx'
import AccountSettings from './AccountSettings.jsx'
import GlobalSearch from './GlobalSearch.jsx'
import ClientForm from './ClientForm.jsx'
import ClientRow from './ClientRow.jsx'
import MilestoneScheduleForm from './MilestoneScheduleForm.jsx'
import DealDrawer from './DealDrawer.jsx'
import WorkspaceAnalytics from './WorkspaceAnalytics.jsx'
import { buildWorkspaceAnalytics, formatWinRate, recordsStatus } from './workspaceAnalytics.js'
import { isOverdueInvoice, useWorkspaceDay } from './workspaceDates.js'
import { formatDate as date, invoiceAmount, manilaToday, money } from '../lib/format.js'
import * as billing from '../services/billing.js'
import * as clientService from '../services/clients.js'
import * as dealService from '../services/deals.js'
import { STAGES } from '../services/deals.js'
import { EDITABLE_STATUSES, changeMilestoneStatus, createSchedule } from '../services/milestones.js'
import { subscribeToWorkspace } from '../services/workspace.js'
import { dealsReport, invoicesReport, reportCsv } from '../lib/reports.js'
import { buildReport } from '../lib/xlsx.js'
import { contactSearchText, contactsOf } from '../lib/contacts.js'
import { PageHeader, EmptyState, SkeletonRows, SkeletonBlock, SplitBar, DueChip, InitialsBadge, ConfirmDialog, Pager } from './ui.jsx'
import usePagination from './usePagination.js'
import { scheduleProblems } from '../lib/milestoneSchedule.js'

const nav=[['Overview',LayoutDashboard],['Clients & Contacts',Users],['Sales Pipeline',Kanban],['Milestones',Clock3],['Billing & Invoices',Receipt],['Reports',ChartNoAxesCombined],['Account settings',Settings]]
const navGroups=[['Main menu',['Overview','Clients & Contacts','Sales Pipeline']],['Billing',['Milestones','Billing & Invoices','Reports']]]
const stages=STAGES
const reportTotalsCollections = ['deals', 'invoices']
const overviewCollections = ['clients', 'milestones', ...reportTotalsCollections]
// Closed stages get a server timestamp the first time; reopening clears it.
const clean=(o)=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,typeof v==='string'?v.trim():v]))
const editableMilestoneStatuses = EDITABLE_STATUSES
const invoiceStatuses = ['All', 'Draft', 'Sent', 'Overdue', 'Paid', 'Void']

const initialsOf = name => name.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase()
function accountLabel(name, role) {
 const trimmed = String(name ?? '').trim()
 // The old shared administrator account was named after its office; show it as Admin.
 if (/^(?:BU\s+Polangui\s+)?CSD$/i.test(trimmed)) return 'Admin'
 return trimmed || (role === 'admin' ? 'Admin' : '')
}

function Field({label,children}){return <label className="field"><span>{label}</span>{children}</label>}
function Modal({title,onClose,children}){return <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><section className="modal"><header><h3>{title}</h3><button className="icon-btn" onClick={onClose}><X size={18}/></button></header>{children}</section></div>}
const OPEN_STAGES = ['Lead', 'Qualified', 'Proposal Sent']

function DraggableDeal({ deal, today, onEdit, onOpen, onMove }) {
 const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: deal.id })
 const owner = accountLabel(deal.assignee_name) || 'Unassigned'
 const probability = Math.min(100, Math.max(0, Number(deal.probability) || 0))
 return (
  <article ref={setNodeRef} {...listeners} {...attributes} className={'deal-card ' + (isDragging ? 'dragging' : '')}
   aria-label={`${deal.title}: open details`}
   onClick={() => onOpen(deal)} onKeyDown={event => { if (event.key === 'Enter') onOpen(deal) }}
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
   <div className="deal-card-actions" onPointerDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
    <button type="button" className="small-action deal-edit" aria-label={`Edit ${deal.title}`} onClick={() => onEdit(deal)}><Pencil size={13} /> Edit</button>
    {/* Touch screens: move without dragging. */}
    <select className="deal-move" aria-label={`Move ${deal.title} to another stage`} value="" onChange={e => e.target.value && onMove(deal.id, e.target.value)}>
     <option value="">Move to…</option>
     {stages.filter(s => s !== deal.stage).map(s => <option key={s} value={s}>{s}</option>)}
    </select>
   </div>
  </article>
 )
}

function StageColumn({ stage, deals, today, onEdit, onOpen, onMove, active }) {
 const { setNodeRef, isOver } = useDroppable({ id: stage })
 const total = deals.reduce((sum, deal) => sum + (Number(deal.value) || 0), 0)
 return (
  <section ref={setNodeRef} className={isOver ? 'stage-column drop-over' : 'stage-column'} data-stage={stage} data-active={active || undefined}>
   <div className="stage-heading"><b>{stage}</b><span>{deals.length}</span><small className="stage-total">{money(total)}</small></div>
   {deals.map(deal => <DraggableDeal key={deal.id} deal={deal} today={today} onEdit={onEdit} onOpen={onOpen} onMove={onMove} />)}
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
 const [noticeAction, setNoticeAction] = useState(null)
 const [drawerDealId, setDrawerDealId] = useState(null)
 const [schedulePreset, setSchedulePreset] = useState('')
 const [invoicePreset, setInvoicePreset] = useState('')
 const [boardStage, setBoardStage] = useState('Lead')
 // A short drag distance lets a plain click open the deal instead of starting a drag.
 const dragSensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
 const [confirmAsk, setConfirmAsk] = useState(null)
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
 useEffect(() => {
  const setters = { clients: setClients, deals: setDeals, milestones: setMilestones, invoices: setInvoices, users: setUsers }
  const recordSourceState = (name, state) => {
   if (!overviewCollections.includes(name)) return
   setSourceStates(previous => previous[name] === state ? previous : { ...previous, [name]: state })
  }
  return subscribeToWorkspace({
   isAdmin: admin,
   uid: profile.uid,
   onRecords: (name, records) => { setters[name](records); recordSourceState(name, 'ready') },
   onError: (name, error) => { recordSourceState(name, 'error'); setNoticeTone('error'); setNotice(name + ': ' + error.message) },
  })
 }, [admin, profile.uid])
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
 // A message may carry one action (for example Undo); messages with an action stay a little longer.
 const notify=(t,tone='ok',action=null)=>{setNoticeTone(tone);setNoticeAction(action);setNotice(t);clearTimeout(noticeTimer.current);noticeTimer.current=setTimeout(()=>setNotice(''),tone==='error'||action?8000:5000)}
 // Styled replacement for window.confirm: resolves true when confirmed.
 const askConfirm = options => new Promise(resolve => setConfirmAsk({ ...options, resolve }))
 function answerConfirm(value) { confirmAsk?.resolve(value); setConfirmAsk(null) }
 const warn=t=>notify(t,'error')
 async function saveClient(fields, contacts) {
  try {
   await clientService.saveClient({ id: editing?.id, fields, contacts, ownerUid: profile.uid })
   setModal('')
   setEditing(null)
   notify('Client saved successfully.')
  } catch (error) {
   warn(error.message)
  }
 }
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
  })
  if (!Number.isFinite(data.value) || data.value < 0) { warn('Enter a valid deal value.'); return }
  if (!(data.probability >= 0 && data.probability <= 100)) { warn('Probability must be between 0 and 100.'); return }
  try {
   await dealService.saveDeal({ id: editing?.id, existing: editing, data })
   setModal('')
   setEditing(null)
   notify('Deal saved successfully.')
  } catch (error) {
   warn(error.message)
  }
 }
 async function moveDeal(id, stage) {
  const deal = visibleDeals.find(d => d.id === id)
  if (!deal || deal.stage === stage) return
  try {
   await dealService.moveDeal(deal, stage)
   // Undo puts the deal back exactly as it was: stage, probability, and closed date.
   notify(`${deal.title} moved to ${stage}.`, 'ok', {
    label: 'Undo',
    run: async () => {
     await dealService.restoreStage(deal)
     notify(`${deal.title} moved back to ${deal.stage}.`)
    },
   })
  } catch (error) {
   warn(error.message)
  }
 }
 function openDeal(deal) { setDrawerDealId(deal.id) }
 const drawerDeal = drawerDealId ? visibleDeals.find(d => d.id === drawerDealId) : null

 function openBillingModal(name) {
  setBillingError('')
  setModal(name)
 }

 function closeBillingModal() {
  if (billingPending.current) return
  setSchedulePreset('')
  setInvoicePreset('')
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
   await createSchedule(deal, rows)
   setModal('')
   notify(rows.length === 1 ? 'Milestone created.' : `${rows.length} milestones created for ${deal.title}.`)
  }, setBillingError)
 }

 async function changeMilestone(milestone, status) {
  if (milestone.invoice_id || !editableMilestoneStatuses.includes(milestone.status) || !editableMilestoneStatuses.includes(status)) return
  await runBillingAction(async () => {
   await changeMilestoneStatus(milestone.id, status)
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
  if (!admin || billingPending.current) return
  const confirmed = await askConfirm({
   title: `Void invoice ${invoice.invoice_number}?`,
   body: 'The invoice is kept for the record but can no longer be paid, and its milestone returns to Ready to Invoice. This cannot be undone.',
   confirmLabel: 'Void invoice',
   danger: true,
  })
  if (!confirmed) return
  await runBillingAction(async () => {
   await billing.voidInvoice({ invoice })
   notify(`Invoice ${invoice.invoice_number} voided.`)
  })
 }

 async function archiveClient(client) {
  if (!admin) return
  const confirmed = await askConfirm({
   title: `Archive ${client.company_name}?`,
   body: 'The client is hidden from the directory and the deal form. Its deals, milestones, and invoices stay, and you can undo this right after.',
   confirmLabel: 'Archive client',
  })
  if (!confirmed) return
  try {
   await clientService.archiveClient(client.id)
   notify(`${client.company_name} archived.`, 'ok', {
    label: 'Undo',
    run: async () => {
     await clientService.restoreClient(client.id)
     notify(`${client.company_name} restored.`)
    },
   })
  } catch (error) {
   warn(error.message)
  }
 }

 function invoiceStatus(invoice) {
  return isOverdueInvoice(invoice, today) ? 'Overdue' : invoice.status
 }

 async function downloadInvoice(inv){
  try{
   const { downloadInvoicePdf } = await import('../lib/invoicePdf.js')
   downloadInvoicePdf(inv, invoiceStatus(inv))
  }catch(error){warn('Could not create the PDF: '+error.message)}
 }
 // Reports: top clients by billed total, and each rep's pipeline (administrators).
 const topClients = visibleClients.filter(c => !c.archived && Number(c.total_billed_php) > 0)
  .sort((a, b) => Number(b.total_billed_php) - Number(a.total_billed_php)).slice(0, 5)
 const teamStats = Object.values(visibleDeals.reduce((groups, deal) => {
  const key = deal.assigned_to || 'unassigned'
  const row = groups[key] ??= { key, name: accountLabel(deal.assignee_name) || 'Unassigned', open: 0, openValue: 0, won: 0, wonValue: 0, lost: 0 }
  const value = Number(deal.value) || 0
  if (deal.stage === 'Closed Won') { row.won += 1; row.wonValue += value }
  else if (deal.stage === 'Closed Lost') row.lost += 1
  else { row.open += 1; row.openValue += value }
  return groups
 }, {})).sort((a, b) => (b.wonValue + b.openValue) - (a.wonValue + a.openValue))
 const activeFilteredClients = filtered.filter(c => !c.archived)
 const clientPager = usePagination(activeFilteredClients, 15)
 const milestonePager = usePagination(visibleMilestones, 15)
 const shownInvoices = invoiceFilter === 'All' ? visibleInvoices : visibleInvoices.filter(inv => invoiceStatus(inv) === invoiceFilter)
 const invoicePager = usePagination(shownInvoices, 15)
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
    onDeal={deal => openDeal(deal)}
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
   {noticeAction && <button type="button" className="toast-action" onClick={() => { const { run } = noticeAction; clearTimeout(noticeTimer.current); setNotice(''); run().catch(error => warn(error.message)) }}>{noticeAction.label}</button>}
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
    milestones: visibleMilestones,
   }}
   analytics={analytics}
   sourceStatus={overviewSourceStatus}
   sourceStates={sourceStates}
   formatMoney={money}
   formatDate={date}
   todayLabel={new Date(today * 86400000).toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}
   onNavigate={navigateTo}
   onAddDeal={openNewDeal}
   onOpenDeal={openDeal}
  />
 )}
 {page==='Clients & Contacts'&&<><PageHeader title="Clients & Contacts" sub="Company records and the people you work with." figures={clientFigures} action={()=>{setEditing(null);setModal('client')}} actionLabel="Add client"/><div className="toolbar"><div className="search"><Search size={16}/><input aria-label="Search clients" placeholder="Search clients, contacts, email…" value={search} onChange={e=>setSearch(e.target.value)}/></div></div><div className="table-wrap"><table><thead><tr><th>Company</th><th>Industry</th><th>Primary contact</th><th>Email / Phone</th><th>Contacts</th><th>Total billed</th><th>Status</th><th>Actions</th></tr></thead><tbody>{sourceStates.clients!=='ready'?<SkeletonRows rows={4} columns={8}/>:clientPager.items.map(c=><ClientRow key={c.id} client={c} columns={8} formatMoney={money} canArchive={admin} status={<Status value="Active"/>} onEdit={()=>{setEditing(c);setModal('client')}} onArchive={()=>archiveClient(c)}/>)}</tbody></table><Pager pager={clientPager} label="clients"/>{sourceStates.clients==='ready'&&!filtered.filter(c=>!c.archived).length&&(search
 ?<EmptyState icon={Search} title="No clients match your search" text={`Nothing matches “${search}”. Try a company name, contact, or email.`}/>
 :<EmptyState icon={Users} title="No clients yet" text="Add your first client to start tracking contacts, deals, and billing." actionLabel="Add client" onAction={()=>{setEditing(null);setModal('client')}}/>)}</div></>}
 {page==='Sales Pipeline'&&<><PageHeader title="Sales Pipeline" sub="Drag deals between stages; changes sync live for everyone." figures={pipelineFigures} action={openNewDeal} actionLabel="Add deal"/><div className="stage-tabs" role="tablist" aria-label="Pipeline stage">{stages.map(s=><button key={s} type="button" role="tab" aria-selected={boardStage===s} onClick={()=>setBoardStage(s)}>{s}<span>{visibleDeals.filter(d=>d.stage===s).length}</span></button>)}</div><DndContext sensors={dragSensors} collisionDetection={closestCenter} onDragEnd={({active,over})=>{if(over&&stages.includes(String(over.id))){const d=visibleDeals.find(x=>x.id===active.id);if(d&&d.stage!==over.id)moveDeal(d.id,String(over.id))}}}><div className="kanban">{stages.map(s=><StageColumn key={s} stage={s} today={today} active={boardStage===s} deals={visibleDeals.filter(d=>d.stage===s)} onEdit={d=>{setEditing(d);setModal('deal')}} onOpen={openDeal} onMove={moveDeal}/>)}</div></DndContext><p className="hint">Click a deal to see its billing and next step. Drag a card to another column to change its stage.</p></>}
 {page==='Milestones'&&<><PageHeader title="Milestones" sub="Payment schedules for closed-won deals, from pending to paid." action={()=>openBillingModal('milestone')} actionLabel="Schedule milestones"/><div className="stats compact"><Stat label="Scheduled" value={visibleMilestones.length} icon={<Clock3/>}/><Stat label="Ready to invoice" value={visibleMilestones.filter(m=>m.status==='Ready to Invoice').length} icon={<Receipt/>}/><Stat label="Invoiced" value={visibleMilestones.filter(m=>m.status==='Invoiced').length} icon={<FileDown/>}/><Stat label="Paid" value={visibleMilestones.filter(m=>m.status==='Paid').length} icon={<CheckCircle2/>}/></div>{dealProgress.length>0&&<section className="panel progress-panel"><header><div><b>Payment progress by deal</b><small>Share of each deal's schedule that is paid, invoiced, or still open</small></div></header><ul className="deal-progress">{dealProgress.map(g=><li key={g.id}><span className="deal-progress-name"><b>{g.title}</b><small>{g.client}</small></span><SplitBar label={`${g.title}: ${g.paid}% paid, ${g.invoiced}% invoiced, ${g.open}% open`} format={v=>`${Math.round(v*100)/100}%`} segments={[{label:'Paid',value:g.paid,color:'var(--green)'},{label:'Invoiced',value:g.invoiced,color:'var(--stage-qualified)'},{label:'Open',value:g.open,color:'#dfe5e0'}]}/></li>)}</ul></section>}<div className="table-wrap"><table><thead><tr><th>Milestone</th><th>Client / Deal</th><th>Share</th><th>Amount</th><th>Due date</th><th>Status</th></tr></thead><tbody>{milestonePager.items.map(m=><tr key={m.id}><td data-label="Milestone"><b>{m.name}</b></td><td data-label="Client / Deal">{m.client_name}<small>{m.deal_title}</small></td><td data-label="Share" className="num">{m.percentage}%</td><td data-label="Amount" className="num">{money(m.amount)}</td><td data-label="Due date">{date(m.due_date)}</td><td data-label="Status">{/* Editable rows change status in place; the rest just show it. */}{editableMilestoneStatuses.includes(m.status)&&!m.invoice_id
   ? <select className="status-select" data-tone={m.status==='Ready to Invoice'?'positive':'neutral'} aria-label={`Status for ${m.name}`} value={m.status} disabled={billingBusy} onChange={event=>changeMilestone(m,event.target.value)}>
      {editableMilestoneStatuses.map(status => <option key={status}>{status}</option>)}
     </select>
   : <Status value={m.status}/>}</td></tr>)}</tbody></table><Pager pager={milestonePager} label="milestones"/>{!visibleMilestones.length&&<EmptyState icon={Clock3} title="No milestones scheduled" text="When a deal is closed won, schedule its payments here (for example 30 / 40 / 30)." actionLabel="Schedule milestones" onAction={()=>openBillingModal('milestone')}/>}</div></>}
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
      {invoicePager.items.map(invoice => (
       <tr key={invoice.id}>
        <td data-label="Invoice"><b>{invoice.invoice_number}</b></td>
        <td data-label="Client / Project">{invoice.client_name}<small>{invoice.deal_title ?? invoice.project}</small></td>
        <td data-label="Issue date">{date(invoice.issue_date)}</td>
        <td data-label="Due date">{date(invoice.due_date)}{invoice.status === 'Sent' && <small><DueChip value={invoice.due_date} today={today} /></small>}</td>
        <td data-label="Amount">{money(invoiceAmount(invoice))}</td>
        <td data-label="Status"><Status value={invoiceStatus(invoice)} /></td>
        <td data-label="Actions" className="row-actions">
         <button className="icon-btn" type="button" title="Download PDF" aria-label={`Download PDF for ${invoice.invoice_number}`} onClick={() => downloadInvoice(invoice)}><FileDown size={16} /></button>
         {invoice.status === 'Draft' && <button className="small-action" type="button" disabled={billingBusy} onClick={() => sendInvoice(invoice)}>Mark sent</button>}
         {admin && invoice.status === 'Sent' && <button className="small-action" type="button" disabled={billingBusy} onClick={() => { setPaymentInvoice(invoice); openBillingModal('payment') }}>Mark paid</button>}
         {admin && ['Draft', 'Sent'].includes(invoice.status) && <button className="small-action" type="button" disabled={billingBusy} onClick={() => voidInvoice(invoice)}>Void</button>}
        </td>
       </tr>
      ))}
     </tbody>
    </table>
    <Pager pager={invoicePager} label="invoices" />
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
   <div className="report-grid report-grid-even">
    <BillingChart invoices={visibleInvoices} formatMoney={money} />
    <div className="report-stack">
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
   </div>
   <div className="report-grid report-grid-even">
    <Panel title="Top clients" sub="By total billed, all time">
     {topClients.length === 0 ? <p className="report-state">No payments recorded yet. Clients appear here once an invoice is paid.</p> : (
      <ol className="rank-list">
       {topClients.map((client, index) => {
        const top = Number(topClients[0].total_billed_php) || 1
        return (
         <li key={client.id}>
          <span className="rank-no">{index + 1}</span>
          <InitialsBadge name={client.company_name} size={30} />
          <span className="rank-name"><b>{client.company_name}</b><small>{client.industry || 'No industry set'}</small></span>
          <span className="rank-value"><b>{money(client.total_billed_php)}</b><i style={{ width: `${100 * Number(client.total_billed_php) / top}%` }} aria-hidden="true" /></span>
         </li>
        )
       })}
      </ol>
     )}
    </Panel>
    {admin ? (
     <Panel title="Team performance" sub="Open pipeline and closed deals per owner (closed in the last 60 days)">
      {teamStats.length === 0 ? <p className="report-state">No deals yet.</p> : (
       <div className="table-scroll">
        <table className="team-table">
         <thead><tr><th>Owner</th><th>Open</th><th>Pipeline</th><th>Won</th><th>Win rate</th></tr></thead>
         <tbody>
          {teamStats.map(row => (
           <tr key={row.key}>
            <td><span className="company-cell"><InitialsBadge name={row.name} size={26} round /><b>{row.name}</b></span></td>
            <td>{row.open}</td>
            <td>{money(row.openValue)}</td>
            <td>{row.won}<small>{money(row.wonValue)}</small></td>
            <td>{row.won + row.lost ? formatWinRate(row.won / (row.won + row.lost)) : '—'}</td>
           </tr>
          ))}
         </tbody>
        </table>
       </div>
      )}
     </Panel>
    ) : (
     <Panel title="Your pipeline" sub="Your open and recently closed deals">
      <div className="report-mini">
       <div><span>Open deals</span><b>{analytics.pipeline.openCount}</b></div>
       <div><span>Won</span><b>{analytics.pipeline.wonCount}</b></div>
       <div><span>Lost</span><b>{analytics.pipeline.lostCount}</b></div>
       <div><span>Win rate</span><b>{analytics.pipeline.winRate === null ? '—' : formatWinRate(analytics.pipeline.winRate)}</b></div>
      </div>
     </Panel>
    )}
   </div>
   <WorkspaceAnalytics analytics={analytics} sourceStates={sourceStates} formatMoney={money} wide />
  </>
 )}
 {page === 'Account settings' && (
  <AccountSettings displayName={displayName} email={profile.email} roleLabel={roleLabel}
   photo={profilePhoto} onPhotoChange={changeProfilePhoto} />
 )}
 </div></main>
 {drawerDeal && (
  <DealDrawer
   deal={drawerDeal}
   milestones={milestonesForDeal(drawerDeal.id)}
   invoices={visibleInvoices.filter(invoice => invoice.deal_id === drawerDeal.id)}
   ownerName={accountLabel(drawerDeal.assignee_name) || 'Unassigned'}
   today={today}
   isAdmin={admin}
   busy={billingBusy}
   formatMoney={money}
   formatDate={date}
   statusFor={invoiceStatus}
   onClose={() => setDrawerDealId(null)}
   onEdit={() => { setEditing(drawerDeal); setModal('deal') }}
   onMoveStage={stage => moveDeal(drawerDeal.id, stage)}
   onSchedule={() => { setSchedulePreset(drawerDeal.id); openBillingModal('milestone') }}
   onMilestoneStatus={changeMilestone}
   onCreateInvoice={milestone => { setInvoicePreset(milestone.id); openBillingModal('invoice') }}
   onMarkSent={sendInvoice}
   onRecordPayment={invoice => { setPaymentInvoice(invoice); openBillingModal('payment') }}
   onDownload={downloadInvoice}
  />
 )}
 {confirmAsk && <ConfirmDialog {...confirmAsk} onAnswer={answerConfirm} />}
 {modal==='client'&&<Modal title={editing?'Edit client':'Add client'} onClose={()=>setModal('')}><ClientForm key={editing?.id||'new'} client={editing} onSave={saveClient} onCancel={()=>setModal('')}/></Modal>}
 {modal==='deal'&&<Modal title={editing?'Edit deal':'Add deal'} onClose={()=>setModal('')}><form onSubmit={saveDeal} className="form-grid"><Field label="Deal title"><input name="title" required defaultValue={editing?.title}/></Field><Field label="Client"><select name="client_id" required defaultValue={editing?.client_id||''}><option value="">Select client</option>{visibleClients.filter(c=>!c.archived).map(c=><option key={c.id} value={c.id}>{c.company_name}</option>)}</select></Field><Field label="Value (PHP)"><input name="value" type="number" min="0" required defaultValue={editing?.value}/></Field><Field label="Stage"><select name="stage" defaultValue={editing?.stage||'Lead'}>{stages.map(s=><option key={s}>{s}</option>)}</select></Field><Field label="Probability (%)"><input name="probability" type="number" min="0" max="100" defaultValue={editing?.probability??20}/></Field><Field label="Expected close"><input name="expected_close" type="date" defaultValue={editing?.expected_close}/></Field>{admin&&<Field label="Assign to"><select name="assigned_to" defaultValue={editing?.assigned_to||profile.uid}><option value={profile.uid}>{displayName} (me)</option>{users.filter(u=>u.role==='sales_rep'&&u.is_active).map(u=><option key={u.id} value={u.id}>{accountLabel(u.full_name, u.role)}</option>)}</select></Field>}<div className="form-actions"><button type="button" className="outline" onClick={()=>setModal('')}>Cancel</button><button className="primary">Save deal</button></div></form></Modal>}
 {modal==='milestone'&&<Modal title="Milestone schedule" onClose={closeBillingModal}><MilestoneScheduleForm initialDealId={schedulePreset} deals={visibleDeals.filter(d=>d.stage==='Closed Won')} milestonesFor={milestonesForDeal} formatMoney={money} formatDate={date} busy={billingBusy} error={billingError} onSave={saveSchedule} onCancel={closeBillingModal}/></Modal>}
 {modal==='invoice'&&<Modal title="Create invoice from milestone" onClose={closeBillingModal}><form onSubmit={createInvoice} className="form-grid"><Field label="Ready milestone"><select name="milestone_id" required defaultValue={invoicePreset}><option value="">Select milestone</option>{visibleMilestones.filter(m=>m.status==='Ready to Invoice'&&!m.invoice_id).map(m=><option key={m.id} value={m.id}>{m.name} — {m.client_name} ({money(m.amount)})</option>)}</select></Field><Field label="Due date"><input name="due_date" type="date" min={manilaToday()} required/></Field><p className="form-note">The invoice is saved as a draft with an automatically assigned number.</p>{billingError && <p className="form-note" role="alert">{billingError}</p>}<div className="form-actions"><button type="button" className="outline" onClick={closeBillingModal}>Cancel</button><button className="primary" disabled={billingBusy}>Create invoice</button></div></form></Modal>}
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
