import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="center-page">
      <div className="card">
        <h2>Welcome, {user?.full_name}</h2>
        <p style={{ marginBottom: 20 }}>Your role: <b>{user?.role}</b></p>
        <button className="btn" onClick={handleLogout}>Logout</button>
      </div>
    </div>
  );
}