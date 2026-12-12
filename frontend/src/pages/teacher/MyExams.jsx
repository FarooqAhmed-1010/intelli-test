import { useEffect, useState } from 'react';
import { Link, useLocation, useOutletContext } from 'react-router-dom';
import { Plus, Pencil, Trash2, Send, Undo2, ListChecks } from 'lucide-react';
import api from '../../services/api';

const formatDateTime = (value) =>
  value
    ? new Date(value).toLocaleString('en-GB', {
        day: 'numeric', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
      })
    : '-';

export default function MyExams() {
  const { search } = useOutletContext();
  const location = useLocation();
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(location.state?.message || '');
  const [error, setError] = useState('');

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
                const published = e.status === 'published';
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
                    <td><span className={`tag tag-${e.status}`}>{e.status}</span></td>
                    <td>
                      <div className="row-actions">
                        <Link to={`/teacher/exams/${e.id}/questions`} className="icon-btn">
                          <ListChecks size={14} /> {published ? 'View Questions' : 'Questions'}
                        </Link>
                        {published ? (
                          <button className="icon-btn" onClick={() => unpublish(e.id)}>
                            <Undo2 size={14} /> Unpublish
                          </button>
                        ) : (
                          <button className="icon-btn" onClick={() => publish(e.id)}>
                            <Send size={14} /> Publish
                          </button>
                        )}
                        {published ? (
                          <button className="icon-btn" disabled title="Unpublish the exam first">
                            <Pencil size={14} /> Edit
                          </button>
                        ) : (
                          <Link to={`/teacher/exams/${e.id}/edit`} className="icon-btn">
                            <Pencil size={14} /> Edit
                          </Link>
                        )}
                        <button
                          className="icon-btn danger"
                          disabled={published}
                          title={published ? 'Unpublish the exam first' : ''}
                          onClick={() => remove(e)}
                        >
                          <Trash2 size={14} /> Delete
                        </button>
                      </div>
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