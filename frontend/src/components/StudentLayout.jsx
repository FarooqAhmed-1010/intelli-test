import { LayoutDashboard, ClipboardList, TrendingUp, MessageSquare, User } from 'lucide-react';
import PortalLayout from './PortalLayout';

const NAV = [
  { to: '/student', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/student/exams', label: 'My Exams', icon: ClipboardList },
  { to: '/student/results', label: 'Results', icon: TrendingUp },
  { to: '/student/feedback', label: 'Feedback', icon: MessageSquare },
  { to: '/student/profile', label: 'Profile', icon: User },
];

const QUICK = [
  { to: '/student/exams', label: 'My Exams', icon: ClipboardList },
  { to: '/student/profile', label: 'Profile', icon: User },
];

export default function StudentLayout() {
  return <PortalLayout nav={NAV} quick={QUICK} roleLabel="Student" />;
}