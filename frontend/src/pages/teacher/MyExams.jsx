import { useEffect, useState } from 'react';
import { Link, useLocation, useOutletContext } from 'react-router-dom';
import { Plus, Pencil, Trash2, Send, Undo2, ListChecks, ClipboardCheck, Clock } from 'lucide-react';
import api from '../../services/api';

const formatDateTime = (value) =>
  value
    ? new Date(value).toLocaleString('en-GB', {
        day: 'numeric', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
      })
    : '-';

const PHASE_LABEL = {
  draft: 'Draft',
  published: 'Published',
  running: 'Running',
  closed: 'Closed',
};

export default function MyExams() {
  const { search } = useOutletContext();
  const location = useLocation();
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(location.state?.message || '');
  const [error, setError] = useState('');

  const [extending, setExtending] = useState(null); // the exam being extended
  const [extend, setExtend] = useState({ mode: 'minutes', extra: '', close: '' });
  const [extendError, setExtendError] = useState('');
  const [extendBusy, setExtendBusy] = useState(false);

  const load = async () => {
    try {
      const res = await api.get('/exams');
      setExams(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load exams');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const act = async (request, okMessage) => {
    setError('');
    setMessage('');
    try {
      await request();
      setMessage(okMessage);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Action failed');
    }
  };

  const publish = (id) => act(() => api.patch(`/exams/${id}/publish`), 'Exam published');
  const unpublish = (id) => act(() => api.patch(`/exams/${id}/unpublish`), 'Exam unpublished');
  const remove = (exam) => {
    if (!window.confirm(`Delete "${exam.title}"? This cannot be undone.`)) return;
    act(() => api.delete(`/exams/${exam.id}`), 'Exam deleted');
  };

  const openExtend = (exam) => {
    setExtending(exam);
    setExtend({ mode: 'minutes', extra: '', close: '' });
    setExtendError('');
  };

  const submitExtend = async (e) => {
    e.preventDefault();
    setExtendError('');
    const body = {};
    if (extend.mode === 'minutes') {
      if (extend.extra === '' || Number(extend.extra) < 1) {
        setExtendError('Enter the extra minutes (at least 1)');
        return;
      }
      body.extra_minutes = Number(extend.extra);
    } else {
      if (!extend.close) {
        setExtendError('Choose the new closing time');
        return;
      }
      body.close_time = extend.close;
    }

    setExtendBusy(true);
    try {
      await api.patch(`/exams/${extending.id}/extend`, body);
      setExtending(null);
      setMessage('The exam time was extended');
      load();
    } catch (err) {
      setExtendError(err.response?.data?.message || 'Could not extend the time');
    } finally {
      setExtendBusy(false);
    }
  };

  const q = search.trim().toLowerCase();
  const shown = q
    ? exams.filter(
        (e) => e.title.toLowerCase().includes(q) || e.subject.toLowerCase().includes(q)
      )
    : exams;

  return (
    <>
      <div className="page-head">
        <h2 className="tl-title">My Exams</h2>
        <Link to="/teacher/create-exam" className="btn-link">
          <Plus size={18} /> Create Exam
        </Link>
      </div>

      {message && <div className="success">{message}</div>}
      {error && <div className="error">{error}</div>}

      {loading ? (
        <p>Loading...</p>
      ) : shown.length === 0 ? (
        <div className="empty-box">
          {exams.length === 0 ? 'No exams yet. Click Create Exam to add one.' : 'No exam matches your search.'}
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table tl-table">
            <thead>
              <tr>
                <th>Sr#</th>
                <th>Title</th>
                <th>Subject</th>
                <th>Class</th>
                <th>Starts</th>
                <th>Closes</th>
                <th>Duration</th>
                <th>Marks</th>
                <th>Questions</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((e, i) => {
                const phase = e.phase;
                const published = phase === 'published';
                return (
                  <tr key={e.id}>
                    <td>{i + 1}</td>
                    <td>{e.title}</td>
                    <td>{e.subject}</td>
                    <td>{e.program ? `${e.program} - Sem ${e.semester}` : '-'}</td>
                    <td>{formatDateTime(e.start_time)}</td>
                    <td>{formatDateTime(e.close_time)}</td>
                    <td>{e.duration_minutes} min</td>
                    <td>{e.total_marks} (pass {e.passing_marks})</td>
                    <td>
                      {e.question_count} ({Number(e.questions_marks)}/{e.total_marks})
                    </td>
                    <td>
                      <span className={`tag phase-${phase}`}>{PHASE_LABEL[phase]}</span>
                      {(phase === 'running' || phase === 'closed') && (
                        <div className="phase-note">
                          {e.submitted_count}/{e.paper_count} submitted
                          {phase === 'closed' && `, ${e.graded_count} marked`}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="row-actions">
                        <Link to={`/teacher/exams/${e.id}/questions`} className="icon-btn">
                          <ListChecks size={14} /> {phase === 'draft' ? 'Questions' : 'View Questions'}
                        </Link>

                        {phase === 'closed' && (
                          <Link to={`/teacher/exams/${e.id}/submissions`} className="check-btn">
                            <ClipboardCheck size={16} /> Check Papers
                          </Link>
                        )}

                        {phase === 'running' && (
                          <button className="icon-btn" onClick={() => openExtend(e)}>
                            <Clock size={14} /> Extend Time
                          </button>
                        )}

                        {phase === 'draft' && (
                          <>
                            <button className="icon-btn" onClick={() => publish(e.id)}>
                              <Send size={14} /> Publish
                            </button>
                            <Link to={`/teacher/exams/${e.id}/edit`} className="icon-btn">
                              <Pencil size={14} /> Edit
                            </Link>
                            <button className="icon-btn danger" onClick={() => remove(e)}>
                              <Trash2 size={14} /> Delete
                            </button>
                          </>
                        )}

                        {published && (
                          <>
                            <button className="icon-btn" onClick={() => unpublish(e.id)}>
                              <Undo2 size={14} /> Unpublish
                            </button>
                            <button className="icon-btn" disabled title="Unpublish the exam first">
                              <Pencil size={14} /> Edit
                            </button>
                            <button className="icon-btn danger" disabled title="Unpublish the exam first">
                              <Trash2 size={14} /> Delete
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

            {extending && (
        <div className="modal-backdrop" onClick={() => setExtending(null)}>
          <div className="modal-box" onClick={(ev) => ev.stopPropagation()}>
            <h3>Extend time: {extending.title}</h3>
            <p className="modal-note">
              Students are taking this exam now. Current closing time: {formatDateTime(extending.close_time)}
            </p>

            <form onSubmit={submitExtend}>
              {extendError && <div className="error">{extendError}</div>}

              <label className={`mode-option ${extend.mode === 'minutes' ? 'chosen' : ''}`}>
                <input
                  type="radio"
                  name="extend-mode"
                  checked={extend.mode === 'minutes'}
                  onChange={() => setExtend({ ...extend, mode: 'minutes' })}
                />
                <span>
                  <b>Add extra minutes for everyone</b>
                  <small>
                    Adds to the duration, the closing time, and the deadline of every student who is still working.
                  </small>
                </span>
              </label>
              {extend.mode === 'minutes' && (
                <div className="field mode-field">
                  <input
                    type="number"
                    min="1"
                    max="180"
                    placeholder="Extra minutes, for example 15"
                    value={extend.extra}
                    onChange={(ev) => setExtend({ ...extend, extra: ev.target.value })}
                  />
                </div>
              )}

              <label className={`mode-option ${extend.mode === 'close' ? 'chosen' : ''}`}>
                <input
                  type="radio"
                  name="extend-mode"
                  checked={extend.mode === 'close'}
                  onChange={() => setExtend({ ...extend, mode: 'close' })}
                />
                <span>
                  <b>Set a later closing time</b>
                  <small>
                    The duration stays the same. Students who were cut short by the old closing time get more time.
                  </small>
                </span>
              </label>
              {extend.mode === 'close' && (
                <div className="field mode-field">
                  <input
                    type="datetime-local"
                    min={extending.close_time}
                    value={extend.close}
                    onChange={(ev) => setExtend({ ...extend, close: ev.target.value })}
                  />
                </div>
              )}

              <div className="form-actions">
                <button className="btn" type="submit" disabled={extendBusy}>
                  {extendBusy ? 'Saving...' : 'Extend'}
                </button>
                <button type="button" className="btn-secondary" onClick={() => setExtending(null)}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}