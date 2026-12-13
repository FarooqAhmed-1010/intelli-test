import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';

const LABEL = {
  upcoming: 'Upcoming',
  open: 'Open now',
  in_progress: 'In progress',
  submitted: 'Submitted',
  closed: 'Closed',
};

const formatDateTime = (value) =>
  new Date(value).toLocaleString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });

export default function StudentHome() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [exams, setExams] = useState([]);

  useEffect(() => {
    api.get('/student/profile').then((res) => setProfile(res.data)).catch(() => {});
    api.get('/student/exams').then((res) => setExams(res.data.exams || [])).catch(() => {});
  }, []);

  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  });

  const active = exams.filter((e) => ['open', 'in_progress', 'upcoming'].includes(e.state)).slice(0, 5);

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

      <h3 className="tl-subtitle">Exams for you</h3>
      {active.length === 0 ? (
        <div className="empty-box">No exam is open or coming up right now.</div>
      ) : (
        <div className="table-wrap">
          <table className="data-table tl-table">
            <thead>
              <tr>
                <th>Exam</th>
                <th>Subject</th>
                <th>Starts</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {active.map((e) => (
                <tr key={e.id}>
                  <td>{e.title}</td>
                  <td>{e.subject}</td>
                  <td>{formatDateTime(e.start_time)}</td>
                  <td><span className={`tag state-${e.state}`}>{LABEL[e.state]}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p style={{ marginTop: 14 }}>
        <Link to="/student/exams">Go to My Exams</Link>
      </p>
    </>
  );
}