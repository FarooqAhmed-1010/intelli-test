import { useEffect, useState } from 'react';
import { Link, useLocation, useOutletContext } from 'react-router-dom';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import api from '../../services/api';

const STYLE_LABEL = { short: 'Short', long: 'Long', coding: 'Coding' };

const shorten = (text, max = 110) => (text.length > max ? `${text.slice(0, max)}...` : text);

export default function QuestionBank() {
  const { search } = useOutletContext();
  const location = useLocation();
  const [questions, setQuestions] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [filters, setFilters] = useState({ type: '', style: '', subject: '' });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(location.state?.message || '');
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const params = {};
      if (filters.type) params.type = filters.type;
      if (filters.type === 'descriptive' && filters.style) params.style = filters.style;
      if (filters.subject) params.subject = filters.subject;

      const [list, subs] = await Promise.all([
        api.get('/questions', { params }),
        api.get('/questions/subjects'),
      ]);
      setQuestions(list.data);
      setSubjects(subs.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load the questions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [filters]);

  const handleFilter = (e) => {
    const { name, value } = e.target;
    setFilters((f) => ({
      ...f,
      [name]: value,
      ...(name === 'type' ? { style: '' } : {}),
    }));
  };

  const remove = async (q) => {
    if (!window.confirm('Delete this question? This cannot be undone.')) return;
    setError('');
    setMessage('');
    try {
      await api.delete(`/questions/${q.id}`);
      setMessage('Question deleted');
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Delete failed');
    }
  };

  const text = search.trim().toLowerCase();
  const shown = text
    ? questions.filter(
        (q) =>
          q.question_text.toLowerCase().includes(text) ||
          q.subject.toLowerCase().includes(text)
      )
    : questions;

  return (
    <>
      <div className="page-head">
        <h2 className="tl-title">Question Bank</h2>
        <Link to="/teacher/question-bank/new" className="btn-link">
          <Plus size={18} /> Add Question
        </Link>
      </div>

      <div className="filters">
        <select name="type" value={filters.type} onChange={handleFilter}>
          <option value="">All types</option>
          <option value="objective">Objective</option>
          <option value="descriptive">Descriptive</option>
        </select>

        {filters.type === 'descriptive' && (
          <select name="style" value={filters.style} onChange={handleFilter}>
            <option value="">All styles</option>
            <option value="short">Short</option>
            <option value="long">Long</option>
            <option value="coding">Coding</option>
          </select>
        )}

        <select name="subject" value={filters.subject} onChange={handleFilter}>
          <option value="">All subjects</option>
          {subjects.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {message && <div className="success">{message}</div>}
      {error && <div className="error">{error}</div>}

      {loading ? (
        <p>Loading...</p>
      ) : shown.length === 0 ? (
        <div className="empty-box">
          {questions.length === 0
            ? 'No questions yet. Click Add Question to create your first one.'
            : 'No question matches your search.'}
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table tl-table">
            <thead>
              <tr>
                <th>Sr#</th>
                <th>Question</th>
                <th>Type</th>
                <th>Subject</th>
                <th>Marks</th>
                <th>Used in</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((q, i) => {
                const usedInPublished = Number(q.used_in_published) > 0;
                const usedInExams = Number(q.used_in_exams);
                return (
                  <tr key={q.id}>
                    <td>{i + 1}</td>
                    <td className="q-text">{shorten(q.question_text)}</td>
                    <td>
                      <span className={`tag tag-${q.type}`}>{q.type}</span>
                      {q.descriptive_style && (
                        <span className="tag tag-style">{STYLE_LABEL[q.descriptive_style]}</span>
                      )}
                    </td>
                    <td>{q.subject}</td>
                    <td>{q.default_marks}</td>
                    <td>{usedInExams === 0 ? '-' : `${usedInExams} exam(s)`}</td>
                    <td>
                      <div className="row-actions">
                        {usedInPublished ? (
                          <button
                            className="icon-btn"
                            disabled
                            title="Used in a published exam. Unpublish that exam first."
                          >
                            <Pencil size={14} /> Edit
                          </button>
                        ) : (
                          <Link to={`/teacher/question-bank/${q.id}/edit`} className="icon-btn">
                            <Pencil size={14} /> Edit
                          </Link>
                        )}
                        <button
                          className="icon-btn danger"
                          disabled={usedInExams > 0}
                          title={usedInExams > 0 ? 'Remove it from its exams first' : ''}
                          onClick={() => remove(q)}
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