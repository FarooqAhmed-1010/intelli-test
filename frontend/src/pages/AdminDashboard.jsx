import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  GraduationCap, LogOut, Check, X, FileText,
  Users, Clock, UserCheck, BookOpen, UserX,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

const TABS = [
  { key: 'pending', label: 'Waiting for Approval', query: 'status=pending' },
  { key: 'teacher', label: 'Teachers', query: 'status=approved&role=teacher' },
  { key: 'student', label: 'Students', query: 'status=approved&role=student' },
  { key: 'rejected', label: 'Rejected', query: 'status=rejected' },
];

const initials = (name) =>
  name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

const formatDate = (value) =>
  new Date(value).toLocaleString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });

function StatCard({ icon, label, value, color, onClick }) {
  return (
    <div className={`stat-card ${onClick ? 'clickable' : ''}`} onClick={onClick}>
      <div className={`stat-icon ${color}`}>{icon}</div>
      <div>
        <div className="stat-value">{value}</div>
        <div className="stat-label">{label}</div>
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [tab, setTab] = useState('pending');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadStats = async () => {
    try {
      const res = await api.get('/admin/stats');
      setStats(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load statistics');
    }
  };

  const loadUsers = async (tabKey) => {
    setLoading(true);
    try {
      const current = TABS.find((t) => t.key === tabKey);
      const res = await api.get(`/admin/users?${current.query}`);
      setUsers(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  useEffect(() => {
    loadUsers(tab);
  }, [tab]);

  const refresh = () => {
    loadStats();
    loadUsers(tab);
  };

  const viewIdCard = async (filename) => {
    try {
      const res = await api.get(`/admin/id-card/${filename}`, { responseType: 'blob' });
      window.open(URL.createObjectURL(res.data), '_blank');
    } catch {
      setError('Could not open the ID card');
    }
  };

  const approve = async (id) => {
    setError('');
    try {
      await api.patch(`/admin/users/${id}/approve`);
      setMessage('User approved');
      refresh();
    } catch (err) {
      setError(err.response?.data?.message || 'Approve failed');
    }
  };

  const reject = async (id) => {
    const reason = window.prompt('Reason for rejection:', 'Details did not match the ID card');
    if (reason === null) return;
    setError('');
    try {
      await api.patch(`/admin/users/${id}/reject`, { reason });
      setMessage('User rejected');
      refresh();
    } catch (err) {
      setError(err.response?.data?.message || 'Reject failed');
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="dash-page">
      <header className="dash-header">
        <div className="auth-brand" style={{ margin: 0 }}>
          <GraduationCap size={28} />
          <span>Intelli Test</span>
        </div>
        <div className="dash-user">
          <span>{user?.full_name} (Admin)</span>
          <button className="btn btn-small" onClick={handleLogout}>
            <LogOut size={14} style={{ verticalAlign: 'middle' }} /> Logout
          </button>
        </div>
      </header>

      <main className="dash-main">
        <h2>Admin Dashboard</h2>
        <p className="auth-subtitle">Overview of all registered users on the platform.</p>

        {stats && (
          <div className="stats-grid">
            <StatCard icon={<Users size={24} />} label="Total Users" value={stats.total_users} color="blue" />
            <StatCard
              icon={<Clock size={24} />} label="Waiting for Approval" value={stats.pending} color="orange"
              onClick={() => setTab('pending')}
            />
            <StatCard icon={<UserCheck size={24} />} label="Approved Users" value={stats.approved} color="green" />
            <StatCard
              icon={<BookOpen size={24} />} label="Total Teachers" value={stats.teachers} color="purple"
              onClick={() => setTab('teacher')}
            />
            <StatCard
              icon={<GraduationCap size={24} />} label="Total Students" value={stats.students} color="teal"
              onClick={() => setTab('student')}
            />
            <StatCard
              icon={<UserX size={24} />} label="Rejected" value={stats.rejected} color="red"
              onClick={() => setTab('rejected')}
            />
          </div>
        )}

        {message && <div className="success">{message}</div>}
        {error && <div className="error">{error}</div>}

        <div className="tabs">
          {TABS.map((t) => (
            <button
              key={t.key}
              className={`tab ${tab === t.key ? 'active' : ''}`}
              onClick={() => { setTab(t.key); setMessage(''); }}
            >
              {t.label}
              {stats && t.key === 'pending' && stats.pending > 0 && (
                <span className="tab-count">{stats.pending}</span>
              )}
            </button>
          ))}
        </div>

        {loading ? (
          <p>Loading...</p>
        ) : users.length === 0 ? (
          <div className="empty-box">No users in this list.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Reg. No.</th>
                  <th>Joined</th>
                  <th>ID Card</th>
                  <th>{tab === 'pending' ? 'Action' : tab === 'rejected' ? 'Reason' : 'Status'}</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className="user-cell">
                        <span className={`avatar ${u.role}`}>{initials(u.full_name)}</span>
                        <div>
                          <div className="u-name">{u.full_name}</div>
                          <div className="u-email">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td><span className={`role-pill ${u.role}`}>{u.role}</span></td>
                    <td>{u.registration_no || '-'}</td>
                    <td>{formatDate(u.created_at)}</td>
                    <td>
                      <button className="link-btn" onClick={() => viewIdCard(u.id_card_path)}>
                        <FileText size={16} /> View
                      </button>
                    </td>
                    <td>
                      {tab === 'pending' && (
                        <>
                          <button className="btn btn-small btn-ok" onClick={() => approve(u.id)}>
                            <Check size={14} style={{ verticalAlign: 'middle' }} /> Approve
                          </button>
                          <button className="btn btn-small btn-danger" onClick={() => reject(u.id)}>
                            <X size={14} style={{ verticalAlign: 'middle' }} /> Reject
                          </button>
                        </>
                      )}
                      {tab === 'rejected' && (u.rejection_reason || '-')}
                      {(tab === 'teacher' || tab === 'student') && (
                        <span className="status-pill">Approved</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}