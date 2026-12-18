import type { LucideIcon } from 'lucide-react';
import {
  Award,
  Bell,
  BookOpen,
  Calendar,
  CalendarOff,
  CheckSquare,
  Clock,
  Compass,
  FileBarChart,
  FileText,
  FolderKanban,
  GraduationCap,
  HelpCircle,
  KeyRound,
  Laptop,
  LayoutDashboard,
  LogOut,
  Megaphone,
  MessageSquare,
  MessageSquareHeart,
  NotebookPen,
  Plane,
  Receipt,
  Repeat,
  Settings,
  Target,
  Timer,
  User,
  Users,
  Video,
  Wallet,
} from 'lucide-react';
import type { EmployeeModuleId } from '../types/employee';

export interface SidebarNavItem {
  id: EmployeeModuleId | 'logout';
  label: string;
  icon: LucideIcon;
  group: string;
  subtitle?: string;
}

export interface SidebarNavGroup {
  id: string;
  title: string;
  items: SidebarNavItem[];
}

export const SIDEBAR_GROUPS: SidebarNavGroup[] = [
  {
    id: 'workspace',
    title: 'WORKSPACE',
    items: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        icon: LayoutDashboard,
        group: 'Workspace',
        subtitle: 'Daily overview, priorities, and attendance status',
      },
      {
        id: 'tasks',
        label: 'My Tasks',
        icon: CheckSquare,
        group: 'Workspace',
        subtitle: 'Assigned tasks, progress updates, and deliverables',
      },
      {
        id: 'projects',
        label: 'My Projects',
        icon: FolderKanban,
        group: 'Workspace',
        subtitle: 'Active project milestones, members, and discussions',
      },
      {
        id: 'planner',
        label: 'Daily Planner',
        icon: NotebookPen,
        group: 'Workspace',
        subtitle: 'Personal schedule notes and daily focus checklist',
      },
      {
        id: 'work-reports',
        label: 'Work Reports',
        icon: FileBarChart,
        group: 'Workspace',
        subtitle: 'Daily, weekly, and monthly work submissions',
      },
    ],
  },
  {
    id: 'time-attendance',
    title: 'TIME & ATTENDANCE',
    items: [
      {
        id: 'attendance',
        label: 'Attendance',
        icon: Clock,
        group: 'Time & Attendance',
        subtitle: 'Track your daily attendance, monthly presence and attendance history',
      },
      {
        id: 'working-hours',
        label: 'Working Hours',
        icon: Timer,
        group: 'Time & Attendance',
        subtitle: 'Weekly and monthly logged hours and overtime summaries',
      },
      {
        id: 'shifts',
        label: 'Shifts',
        icon: Repeat,
        group: 'Time & Attendance',
        subtitle: 'Assigned shift roster and schedule change requests',
      },
    ],
  },
  {
    id: 'leave-benefits',
    title: 'LEAVE & BENEFITS',
    items: [
      {
        id: 'leaves',
        label: 'Leave Management',
        icon: CalendarOff,
        group: 'Leave & Benefits',
        subtitle: 'Leave balances, time-off applications, and approval history',
      },
      {
        id: 'payroll',
        label: 'Salary & Payslips',
        icon: Wallet,
        group: 'Leave & Benefits',
        subtitle: 'Verified monthly payslips, tax declarations, and payroll queries',
      },
    ],
  },
  {
    id: 'employee-services',
    title: 'EMPLOYEE SERVICES',
    items: [
      {
        id: 'profile',
        label: 'My Profile',
        icon: User,
        group: 'Employee Services',
        subtitle: 'Personal contact details, emergency contacts, and privacy controls',
      },
      {
        id: 'expenses',
        label: 'Expenses & Reimbursements',
        icon: Receipt,
        group: 'Employee Services',
        subtitle: 'Expense drafts, claim submissions, and reimbursement status',
      },
      {
        id: 'travel',
        label: 'Business Travel',
        icon: Plane,
        group: 'Employee Services',
        subtitle: 'Travel itineraries, approvals, and reimbursement tracking',
      },
      {
        id: 'documents',
        label: 'My Documents',
        icon: FileText,
        group: 'Employee Services',
        subtitle: 'Employment letters, compliance policies, and verified records',
      },
      {
        id: 'assets',
        label: 'Company Assets',
        icon: Laptop,
        group: 'Employee Services',
        subtitle: 'Assigned hardware inventory and asset service requests',
      },
      {
        id: 'it-requests',
        label: 'IT & Access Requests',
        icon: KeyRound,
        group: 'Employee Services',
        subtitle: 'Software access, VPN, and IT support tickets',
      },
      {
        id: 'onboarding',
        label: 'Onboarding & Offboarding',
        icon: Compass,
        group: 'Employee Services',
        subtitle: 'Checklists, orientation milestones, and clearance tasks',
      },
    ],
  },
  {
    id: 'communication',
    title: 'COMMUNICATION',
    items: [
      {
        id: 'announcements',
        label: 'Announcements',
        icon: Megaphone,
        group: 'Communication',
        subtitle: 'Company-wide and department notices',
      },
      {
        id: 'calendar',
        label: 'Company Calendar',
        icon: Calendar,
        group: 'Communication',
        subtitle: 'Company holidays, team events, and milestone schedules',
      },
      {
        id: 'meetings',
        label: 'Meetings',
        icon: Video,
        group: 'Communication',
        subtitle: 'Scheduled meetings, RSVPs, and agenda notes',
      },
      {
        id: 'messages',
        label: 'Messages',
        icon: MessageSquare,
        group: 'Communication',
        subtitle: 'Direct workspace messages with colleagues and leads',
      },
      {
        id: 'directory',
        label: 'Employee Directory',
        icon: Users,
        group: 'Communication',
        subtitle: 'Colleague contacts and organization chart',
      },
      {
        id: 'notifications',
        label: 'Notifications',
        icon: Bell,
        group: 'Communication',
        subtitle: 'Alerts, approvals, and notification preferences',
      },
    ],
  },
  {
    id: 'growth',
    title: 'GROWTH & DEVELOPMENT',
    items: [
      {
        id: 'performance',
        label: 'Performance & Goals',
        icon: Target,
        group: 'Growth & Development',
        subtitle: 'OKRs, goal progress, and performance appraisals',
      },
      {
        id: 'learning',
        label: 'Training & Learning',
        icon: BookOpen,
        group: 'Growth & Development',
        subtitle: 'Assigned courses, skills, and mentorship requests',
      },
      {
        id: 'career',
        label: 'Career Development',
        icon: GraduationCap,
        group: 'Growth & Development',
        subtitle: 'Internal mobility paths and growth milestones',
      },
      {
        id: 'recognition',
        label: 'Recognition & Rewards',
        icon: Award,
        group: 'Growth & Development',
        subtitle: 'Peer appreciation and company recognition badges',
      },
    ],
  },
  {
    id: 'support',
    title: 'SUPPORT',
    items: [
      {
        id: 'support',
        label: 'Help & Support',
        icon: HelpCircle,
        group: 'Support',
        subtitle: 'HR & operations helpdesk tickets and FAQs',
      },
      {
        id: 'feedback',
        label: 'Employee Feedback',
        icon: MessageSquareHeart,
        group: 'Support',
        subtitle: 'Workplace suggestions and pulse feedback',
      },
      {
        id: 'settings',
        label: 'Settings',
        icon: Settings,
        group: 'Support',
        subtitle: 'Account security, password updates, and active sessions',
      },
      {
        id: 'logout',
        label: 'Logout',
        icon: LogOut,
        group: 'Support',
      },
    ],
  },
];

export const ALL_NAV_ITEMS: SidebarNavItem[] = SIDEBAR_GROUPS.flatMap((g) => g.items);

export function getModuleMeta(id: EmployeeModuleId): SidebarNavItem {
  return (
    ALL_NAV_ITEMS.find((item) => item.id === id) ?? {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      group: 'Workspace',
      subtitle: 'Daily overview, priorities, and attendance status',
    }
  );
}
