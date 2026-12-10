// The CRM's main sections, shared by the welcome screen's shortcuts (CrmWelcomeSection.jsx).
// Exports crmNavigation; plain data, no logic.
import { ChartNoAxesCombined, Clock3, Kanban, LayoutDashboard, Receipt, Users } from 'lucide-react'

/** Sections as [label, icon component, optional one-line description]; only described ones become shortcuts. */
export const crmNavigation = [
  ['Overview', LayoutDashboard],
  ['Clients & Contacts', Users, 'Find companies and their primary contacts.'],
  ['Sales Pipeline', Kanban, 'Move deals through each sales stage.'],
  ['Milestones', Clock3],
  ['Billing Statements', Receipt, 'Issue billing statements and track payments.'],
  ['Reports', ChartNoAxesCombined],
]
