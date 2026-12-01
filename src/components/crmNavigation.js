import { ChartNoAxesCombined, Clock3, Kanban, LayoutDashboard, Receipt, Users } from 'lucide-react'

export const crmNavigation = [
  ['Overview', LayoutDashboard],
  ['Clients & Contacts', Users, 'Find companies and their primary contacts.'],
  ['Sales Pipeline', Kanban, 'Move deals through each sales stage.'],
  ['Milestones', Clock3],
  ['Billing Statements', Receipt, 'Issue billing statements and track payments.'],
  ['Reports', ChartNoAxesCombined],
]
