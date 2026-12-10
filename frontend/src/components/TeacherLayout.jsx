import {
  LayoutDashboard, ClipboardList, FilePlus, BookOpen, Shuffle,
  Eye, TrendingUp, MessageSquare, Users, User,
} from 'lucide-react';
import PortalLayout from './PortalLayout';

const NAV = [
  { to: '/teacher', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/teacher/exams', label: 'My Exams', icon: ClipboardList },
  { to: '/teacher/create-exam', label: 'Create Exam', icon: FilePlus },
  { to: '/teacher/question-bank', label: 'Question Bank', icon: BookOpen },
  { to: '/teacher/randomization', label: 'Randomization', icon: Shuffle },
  { to: '/teacher/monitoring', label: 'Live Monitoring', icon: Eye },
  { to: '/teacher/results', label: 'Results', icon: TrendingUp },
  { to: '/teacher/feedback', label: 'Student Feedback', icon: MessageSquare },
  { to: '/teacher/students', label: 'Students', icon: Users },
  { to: '/teacher/profile', label: 'Profile', icon: User },
];

const QUICK = [
  { to: '/teacher/create-exam', label: 'Create Exam', icon: FilePlus },
  { to: '/teacher/exams', label: 'My Exams', icon: ClipboardList },
  { to: '/teacher/question-bank', label: 'Question Bank', icon: BookOpen },
];

export default function TeacherLayout() {
  return <PortalLayout nav={NAV} quick={QUICK} roleLabel="Teacher" />;
}