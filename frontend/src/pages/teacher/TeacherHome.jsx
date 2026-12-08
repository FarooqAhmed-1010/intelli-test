import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { ClipboardList, Send, Pencil, Clock } from 'lucide-react';
import api from '../../services/api';

const formatDateTime = (value) =>
  new Date(value).toLocaleString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });

function StatCard({ icon, label, value, color }) {
  return (
    <div className="stat-card">
      <div className={`stat-icon ${color}`}>{icon}</div>
      <div>
        <div className="stat-value">{value}</div>
        <div className="stat-label">{label}</div>
      </div>
    </div>
  );
}

export default function TeacherHome() {
  const { search } = useOutletContext();
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/exams')
      .then((res) => setExams(res.data))
      .catch((err) => setError(err.response?.data?.message || 'Could not load exams'))
      .finally(() => setLoading(false));
  }, []);

  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  });

  const published = exams.filter((e) => e.status === 'published').length;
  const drafts = exams.length - published;
  const upcoming = exams.filter(
    (e) => e.status === 'published' && new Date(e.start_time) > new Date()
  ).length;

  const q = search.trim().toLowerCase();
  const shown = q
    ? exams.filter(
        (e) => e.title.toLowerCase().includes(q) || e.subject.toLowerCase().includes(q)
      )
    : exams;

  return (
    <>
      <div className="tl-date">{today}</div>
      <h2 className="tl-title">Teacher Dashboard</h2>

      <div className="stats-grid">
        <StatCard icon={<ClipboardList size={24} />} label="Total Exams" value={exams.length} color="blue" />
        <StatCard icon={<Send size={24} />} label="Published" value={published} color="green" />
        <StatCard icon={<Pencil size={24} />} label="Drafts" value={drafts} color="orange" />
        <StatCard icon={<Clock size={24} />} label="Upcoming" value={upcoming} color="purple" />
      </div>

      {error && <div className="error">{error}</div>}

      <h3 className="tl-subtitle">My Exams</h3>
      {loading ? (
        <p>Loading...</p>
      ) : shown.length === 0 ? (
        <div className="empty-box">
          {exams.length === 0 ? (
            <>No exams yet. <Link to="/teacher/create-exam">Create your first exam</Link></>
          ) : (
            'No exam matches your search.'
          )}
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table tl-table">
            <thead>
              <tr>
                <th>Sr#</th>
                <th>Title</th>
                <th>Subject</th>
                <th>Starts</th>
                <th>Duration</th>
                <th>Marks</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((e, i) => (
                <tr key={e.id}>
                  <td>{i + 1}</td>
                  <td>{e.title}</td>
                  <td>{e.subject}</td>
                  <td>{formatDateTime(e.start_time)}</td>
                  <td>{e.duration_minutes} min</td>
                  <td>{e.total_marks} (pass {e.passing_marks})</td>
                  <td><span className={`tag tag-${e.status}`}>{e.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}