import { useState } from 'react';
import { NavLink, Outlet, Link, useNavigate } from 'react-router-dom';
import {
  GraduationCap, LayoutDashboard, ClipboardList, FilePlus, BookOpen, Shuffle,
  Eye, TrendingUp, MessageSquare, Users, User, LogOut, Menu, Search,
  ChevronDown, LayoutGrid,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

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

const initials = (name = '') =>
  name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

export default function TeacherLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(() => window.innerWidth < 900);
  const [search, setSearch] = useState('');
  const [quickOpen, setQuickOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const closeOnMobile = () => {
    if (window.innerWidth < 900) setCollapsed(true);
  };

  return (
    <div className={`tl ${collapsed ? 'collapsed' : ''}`}>
      <aside className="tl-sidebar">
        <div className="tl-brand">
          <GraduationCap size={30} />
          <span>Intelli Test</span>
          <ChevronDown size={16} />
        </div>

        <nav className="tl-nav">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={closeOnMobile}
              className={({ isActive }) => `tl-item ${isActive ? 'active' : ''}`}
            >
              <Icon size={20} />
              <span>{label}</span>
            </NavLink>
          ))}
          <button className="tl-item" onClick={handleLogout}>
            <LogOut size={20} />
            <span>Sign Out</span>
          </button>
        </nav>
      </aside>

      {!collapsed && <div className="tl-backdrop" onClick={() => setCollapsed(true)} />}

      <div className="tl-main">
        <header className="tl-topbar">
          <button
            className="tl-burger"
            onClick={() => setCollapsed(!collapsed)}
            aria-label="Show or hide the menu"
          >
            <Menu size={20} />
          </button>

          <div className="tl-search">
            <Search size={18} />
            <input
              placeholder="Search for anything"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="tl-user">
            <div className="tl-user-text">
              <b>{user?.full_name}</b>
              <small>Teacher</small>
            </div>
            <span className="tl-avatar">{initials(user?.full_name)}</span>
          </div>
        </header>

        <main className="tl-content">
          <Outlet context={{ search }} />
        </main>

        <footer className="tl-footer">
          2026 &copy; Intelli Test by <span>University of Education</span>
        </footer>
      </div>

      <div className="quick">
        {quickOpen && (
          <div className="quick-menu">
            <Link to="/teacher/create-exam" onClick={() => setQuickOpen(false)}>
              <FilePlus size={16} /> Create Exam
            </Link>
            <Link to="/teacher/exams" onClick={() => setQuickOpen(false)}>
              <ClipboardList size={16} /> My Exams
            </Link>
            <Link to="/teacher/question-bank" onClick={() => setQuickOpen(false)}>
              <BookOpen size={16} /> Question Bank
            </Link>
          </div>
        )}
        <button
          className="quick-btn"
          onClick={() => setQuickOpen(!quickOpen)}
          aria-label="Quick links"
        >
          <LayoutGrid size={24} />
        </button>
      </div>
    </div>
  );
}