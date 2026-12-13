import { useState } from 'react';
import { NavLink, Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import { GraduationCap, LogOut, Menu, Search, ChevronDown, LayoutGrid } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const initials = (name = '') =>
  name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

export default function PortalLayout({ nav, quick, roleLabel }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(() => window.innerWidth < 900);
  const [search, setSearch] = useState('');
  const [quickOpen, setQuickOpen] = useState(false);

  // While a student is taking an exam, the menus are hidden so there is nowhere to go
  const focus = /^\/student\/exams\/\d+\/take$/.test(location.pathname);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const closeOnMobile = () => {
    if (window.innerWidth < 900) setCollapsed(true);
  };

  return (
    <div className={`tl ${collapsed ? 'collapsed' : ''} ${focus ? 'focus' : ''}`}>
      <aside className="tl-sidebar">
        <div className="tl-brand">
          <GraduationCap size={30} />
          <span>Intelli Test</span>
          <ChevronDown size={16} />
        </div>

        <nav className="tl-nav">
          {nav.map(({ to, label, icon: Icon, end }) => (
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
              <small>{roleLabel}</small>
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
            {quick.map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} onClick={() => setQuickOpen(false)}>
                <Icon size={16} /> {label}
              </Link>
            ))}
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