import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';

export default function StudentHome() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    api
      .get('/student/profile')
      .then((res) => setProfile(res.data))
      .catch(() => {});
  }, []);

  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  });

  return (
    <>
      <div className="tl-date">{today}</div>
      <h2 className="tl-title">Welcome, {user?.full_name}</h2>

      {profile && !profile.profile_complete && (
        <div className="notice">
          Please complete your profile by choosing your program and semester. You cannot see
          any exam until then. <Link to="/student/profile">Open Profile</Link>
        </div>
      )}

      {profile?.profile_complete && (
        <div className="success">
          Your class: {profile.program}, semester {profile.semester}
        </div>
      )}

      <div className="empty-box">Your exams will appear here.</div>
    </>
  );
}