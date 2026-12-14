import { useEffect, useState } from 'react';
import { Link, useLocation, useOutletContext, useParams } from 'react-router-dom';
import { Users, CheckCircle2, Clock, UserX, ClipboardCheck } from 'lucide-react';
import api from '../../services/api';

const formatDateTime = (value) =>
  value
    ? new Date(value).toLocaleString('en-GB', {
        day: 'numeric', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
      })
    : '-';

const STATE_LABEL = {
  not_attempted: 'Not attempted',
  working: 'Still working',
  pending: 'Waiting to be marked',
  marked: 'Marked',
};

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

export default function Submissions() {
  const { id } = useParams();
  const { search } = useOutletContext();
  const location = useLocation();
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');
  const message = location.state?.message || '';

  useEffect(() => {
    api
      .get(`/submissions/exam/${id}`)
      .then((res) => setData(res.data))
      .catch((err) => setError(err.response?.data?.message || 'Could not load the papers'));
  }, [id]);

  if (error) {
    return (
      <>
        <div className="error">{error}</div>
        <p><Link to="/teacher/exams">Back to My Exams</Link></p>
      </>
    );
  }
  if (!data) return <p>Loading...</p>;

  const { exam, stats, students } = data;
  const text = search.trim().toLowerCase();
  const shown = students.filter(
    (s) =>
      (!filter || s.state === filter) &&
      (!text ||
        s.full_name.toLowerCase().includes(text) ||
        (s.registration_no || '').toLowerCase().includes(text))
  );
  const progress = stats.attempted === 0 ? 0 : Math.round((stats.marked / stats.attempted) * 100);

  return (
    <>
      <div className="page-head">
        <div>
          <h2 className="tl-title" style={{ marginBottom: 4 }}>Check Papers</h2>
          <div className="sq-exam">
            {exam.title} <span>({exam.subject}, {exam.program} semester {exam.semester}, {exam.total_marks} marks, pass {exam.passing_marks})</span>
          </div>
        </div>
        <Link to="/teacher/exams" className="btn-secondary">Back to My Exams</Link>
      </div>

      {message && <div className="success">{message}</div>}

      <div className="stats-grid">
        <StatCard icon={<Users size={24} />} label="Students in class" value={stats.students} color="blue" />
        <StatCard icon={<CheckCircle2 size={24} />} label="Submitted" value={stats.attempted} color="green" />
        <StatCard icon={<ClipboardCheck size={24} />} label="Marked" value={stats.marked} color="purple" />
        <StatCard icon={<Clock size={24} />} label="Waiting to be marked" value={stats.pending} color="orange" />
        <StatCard icon={<UserX size={24} />} label="Not attempted" value={stats.not_attempted} color="red" />
      </div>

      <div className="progress-card">
        <div className="progress-top">
          <span>Marking progress</span>
          <b>{stats.marked} of {stats.attempted} papers marked ({progress}%)</b>
        </div>
        <div className="progress-track"><div className="progress-fill" style={{ width: `${progress}%` }} /></div>
      </div>

      <div className="filters">
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All students</option>
          <option value="pending">Waiting to be marked</option>
          <option value="marked">Marked</option>
          <option value="not_attempted">Not attempted</option>
        </select>
      </div>

      {shown.length === 0 ? (
        <div className="empty-box">No student matches.</div>
      ) : (
        <div className="table-wrap">
          <table className="data-table tl-table">
            <thead>
              <tr>
                <th>Sr#</th>
                <th>Student</th>
                <th>Reg. No.</th>
                <th>Student No.</th>
                <th>Submitted</th>
                <th>Status</th>
                <th>Marks</th>
                <th>Result</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((s, i) => (
                <tr key={s.student_id}>
                  <td>{i + 1}</td>
                  <td>{s.full_name}</td>
                  <td>{s.registration_no || '-'}</td>
                  <td>{s.seat_number ?? '-'}</td>
                  <td>{formatDateTime(s.submitted_at)}</td>
                  <td><span className={`tag sub-${s.state}`}>{STATE_LABEL[s.state]}</span></td>
                  <td>
                    {s.state === 'marked'
                      ? <><b>{s.marks_obtained}</b> / {exam.total_marks} <span className="muted-text">({s.percentage}%)</span></>
                      : '-'}
                  </td>
                  <td>
                    {s.state === 'marked' && (
                      <span className={`tag ${s.passed ? 'result-pass' : 'result-fail'}`}>
                        {s.passed ? 'Pass' : 'Fail'}
                      </span>
                    )}
                  </td>
                  <td>
                    {s.state === 'pending' && (
                      <Link to={`/teacher/exams/${id}/submissions/${s.paper_id}`} className="check-btn">
                        <ClipboardCheck size={16} /> Check Paper
                      </Link>
                    )}
                    {s.state === 'marked' && (
                      <Link to={`/teacher/exams/${id}/submissions/${s.paper_id}`} className="icon-btn">
                        Edit Marks
                      </Link>
                    )}
                    {s.state === 'not_attempted' && <span className="muted-text">No paper</span>}
                    {s.state === 'working' && <span className="muted-text">Not submitted yet</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}