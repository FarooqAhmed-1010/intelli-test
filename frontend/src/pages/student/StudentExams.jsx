import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { Play, Clock, CheckCircle2 } from 'lucide-react';
import api from '../../services/api';

const pad = (n) => String(n).padStart(2, '0');

const formatCountdown = (ms) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
};

const formatDateTime = (value) =>
  new Date(value).toLocaleString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });

const LABEL = {
  upcoming: 'Upcoming',
  open: 'Open now',
  in_progress: 'In progress',
  submitted: 'Submitted',
  closed: 'Closed',
};

// The state is worked out again every second, from the server's clock
function currentState(exam, now) {
  if (exam.state === 'submitted') return 'submitted';
  if (exam.state === 'in_progress') {
    return exam.deadline && now >= new Date(exam.deadline).getTime() ? 'submitted' : 'in_progress';
  }
  if (now < new Date(exam.start_time).getTime()) return 'upcoming';
  if (now >= new Date(exam.close_time).getTime()) return 'closed';
  return 'open';
}

export default function StudentExams() {
  const { search } = useOutletContext();
  const location = useLocation();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [, setTick] = useState(0);
  const offset = useRef(0); // server time minus this computer's time
  const message = location.state?.message || '';

  const load = () =>
    api
      .get('/student/exams')
      .then((res) => {
        offset.current = res.data.server_now
          ? new Date(res.data.server_now).getTime() - Date.now()
          : 0;
        setData(res.data);
      })
      .catch((err) => setError(err.response?.data?.message || 'Could not load your exams'));

  useEffect(() => {
    load();
    const clock = setInterval(() => setTick((t) => t + 1), 1000);
    const refresh = setInterval(load, 30000);
    return () => {
      clearInterval(clock);
      clearInterval(refresh);
    };
  }, []);

  const startExam = (exam) => {
    const ok = window.confirm(
      `Start "${exam.title}"?\n\nThe timer starts now (${exam.duration_minutes} minutes) and cannot be paused.`
    );
    if (ok) navigate(`/student/exams/${exam.id}/take`);
  };

  if (error && !data) return <div className="error">{error}</div>;
  if (!data) return <p>Loading...</p>;

  const now = Date.now() + offset.current;
  const q = search.trim().toLowerCase();
  const shown = q
    ? data.exams.filter(
        (e) => e.title.toLowerCase().includes(q) || e.subject.toLowerCase().includes(q)
      )
    : data.exams;

  return (
    <>
      <h2 className="tl-title">My Exams</h2>

      {message && <div className="success">{message}</div>}
      {error && <div className="error">{error}</div>}

      {!data.profile_complete ? (
        <div className="notice">
          Choose your program and semester first. You cannot see any exam until then.{' '}
          <Link to="/student/profile">Open Profile</Link>
        </div>
      ) : shown.length === 0 ? (
        <div className="empty-box">
          {data.exams.length === 0
            ? 'There are no exams for your class yet.'
            : 'No exam matches your search.'}
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table tl-table">
            <thead>
              <tr>
                <th>Sr#</th>
                <th>Exam</th>
                <th>Subject</th>
                <th>Starts</th>
                <th>Closes</th>
                <th>Duration</th>
                <th>Marks</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((e, i) => {
                const state = currentState(e, now);
                const startMs = new Date(e.start_time).getTime();
                const closeMs = new Date(e.close_time).getTime();
                const deadlineMs = e.deadline ? new Date(e.deadline).getTime() : 0;

                return (
                  <tr key={e.id}>
                    <td>{i + 1}</td>
                    <td>{e.title}</td>
                    <td>{e.subject}</td>
                    <td>{formatDateTime(e.start_time)}</td>
                    <td>{formatDateTime(e.close_time)}</td>
                    <td>{e.duration_minutes} min</td>
                    <td>{e.total_marks}</td>
                    <td>
                      <span className={`tag state-${state}`}>{LABEL[state]}</span>
                      {state === 'submitted' && e.graded && (
                        <div className="result-line">
                          Marks: <b>{e.marks_obtained}</b> / {e.total_marks}{' '}
                          {e.marks_obtained >= e.passing_marks ? '(Passed)' : '(Failed)'}
                        </div>
                      )}
                      {state === 'submitted' && !e.graded && (
                        <div className="result-line muted">Waiting for results</div>
                      )}
                    </td>
                    <td>
                      {state === 'upcoming' && (
                        <button className="icon-btn" disabled>
                          <Clock size={14} /> Starts in {formatCountdown(startMs - now)}
                        </button>
                      )}
                      {state === 'open' && (
                        <>
                          <button className="icon-btn go" onClick={() => startExam(e)}>
                            <Play size={14} /> Start Exam
                          </button>
                          <div className="result-line muted">
                            Closes in {formatCountdown(closeMs - now)}
                          </div>
                        </>
                      )}
                      {state === 'in_progress' && (
                        <>
                          <Link to={`/student/exams/${e.id}/take`} className="icon-btn go">
                            <Play size={14} /> Continue
                          </Link>
                          <div className="result-line muted">
                            Time left {formatCountdown(deadlineMs - now)}
                          </div>
                        </>
                      )}
                      {state === 'submitted' && (
                        <span className="done-text">
                          <CheckCircle2 size={14} /> Done
                        </span>
                      )}
                      {state === 'closed' && <span className="muted-text">Not attempted</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}