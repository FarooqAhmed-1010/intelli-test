import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { Save, Send } from 'lucide-react';
import api from '../../services/api';

const STYLE_LABEL = { short: 'Short', long: 'Long', coding: 'Coding' };

const shorten = (text, max = 160) => (text.length > max ? `${text.slice(0, max)}...` : text);

const FIELDS = [
  'type', 'descriptive_style', 'question_text',
  'option_a', 'option_b', 'option_c', 'option_d', 'correct_option',
];

// True when the exam's copy is the same as the bank version
const sameContent = (copy, bank) => FIELDS.every((k) => (copy[k] || null) === (bank[k] || null));

export default function SelectQuestions() {
  const { id } = useParams();
  const { search } = useOutletContext();
  const navigate = useNavigate();
  const location = useLocation();

  const [exam, setExam] = useState(null);
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState({}); // bank question id -> marks
  const [filters, setFilters] = useState({ type: '', subject: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(location.state?.message || '');
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api.get(`/exams/${id}`),
      api.get(`/exams/${id}/questions`),
      api.get('/questions'),
    ])
      .then(([examRes, chosenRes, bankRes]) => {
        const chosen = chosenRes.data.questions; // the exam's own copies
        const bank = bankRes.data;
        const chosenById = new Map(chosen.map((c) => [c.question_id, c]));
        const bankIds = new Set(bank.map((q) => q.id));

        // For a question that is already in the exam, show the exam's copy, not the bank version
        const list = bank.map((q) => {
          const c = chosenById.get(q.id);
          if (!c) return { ...q, inExam: false };
          return { ...q, ...c, id: q.id, default_marks: q.default_marks, inExam: true, bankChanged: !sameContent(c, q) };
        });
        // Copies whose bank question was deleted or hidden
        chosen
          .filter((c) => !bankIds.has(c.question_id))
          .forEach((c) => list.push({ ...c, id: c.question_id, default_marks: c.marks, inExam: true, removedFromBank: true }));

        const initial = {};
        chosen.forEach((c) => {
          initial[c.question_id] = String(c.marks);
        });

        setExam(examRes.data);
        setItems(list);
        setSelected(initial);
      })
      .catch((err) => setError(err.response?.data?.message || 'Could not load the exam'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <p>Loading...</p>;
  if (!exam) return <div className="error">{error || 'Exam not found'}</div>;

  const locked = exam.status === 'published';
  // A published exam shows only its own questions
  const base = locked ? items.filter((q) => q.inExam) : items;
  const subjects = [...new Set(base.map((q) => q.subject))].sort();

  const text = search.trim().toLowerCase();
  const shown = base.filter(
    (q) =>
      (!filters.type || q.type === filters.type) &&
      (!filters.subject || q.subject === filters.subject) &&
      (!text || q.question_text.toLowerCase().includes(text))
  );

  const ids = Object.keys(selected);
  const total = ids.reduce((sum, k) => sum + (Number(selected[k]) || 0), 0);
  const target = Number(exam.total_marks);
  const matches = total === target;

  const handleFilter = (e) => setFilters({ ...filters, [e.target.name]: e.target.value });

  const toggle = (q) => {
    if (locked) return;
    setSelected((s) => {
      const next = { ...s };
      if (next[q.id] !== undefined) delete next[q.id];
      else next[q.id] = String(q.default_marks);
      return next;
    });
  };

  const setMarks = (questionId, value) =>
    setSelected((s) => ({ ...s, [questionId]: value }));

  const selectAllShown = () =>
    setSelected((s) => {
      const next = { ...s };
      shown.forEach((q) => {
        if (next[q.id] === undefined) next[q.id] = String(q.default_marks);
      });
      return next;
    });

  const clearAll = () => setSelected({});

  // Saves the selection. Returns true when it worked.
  const save = async () => {
    setError('');
    setMessage('');
    const list = Object.keys(selected).map((k) => ({
      question_id: Number(k),
      marks: Number(selected[k]),
    }));
    if (list.some((i) => !Number.isInteger(i.marks) || i.marks < 1 || i.marks > 100)) {
      setError('Marks for each selected question must be a whole number from 1 to 100');
      return false;
    }
    try {
      await api.put(`/exams/${id}/questions`, { questions: list });
      return true;
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save the questions');
      return false;
    }
  };

  const handleSave = async () => {
    setSaving(true);
    if (await save()) setMessage('Questions saved');
    setSaving(false);
  };

  const handleSaveAndPublish = async () => {
    setSaving(true);
    if (await save()) {
      try {
        await api.patch(`/exams/${id}/publish`);
        navigate('/teacher/exams', { state: { message: 'Exam published' } });
        return;
      } catch (err) {
        setError(
          `The questions were saved, but the exam was not published. ${err.response?.data?.message || ''}`
        );
      }
    }
    setSaving(false);
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h2 className="tl-title" style={{ marginBottom: 4 }}>Select Questions</h2>
          <div className="sq-exam">
            {exam.title} <span>({exam.subject})</span>
          </div>
        </div>
        <Link to="/teacher/exams" className="btn-secondary">Back to My Exams</Link>
      </div>

      {locked ? (
        <div className="notice">
          This exam is published, so its questions are fixed. They are the exam's own copies.
        </div>
      ) : (
        <div className="notice">
          Each question you tick is copied into this exam. Changing the question in the bank later does
          not change the exam. To use a newer bank version, untick the question, save, then tick it again.
        </div>
      )}
      {message && <div className="success">{message}</div>}
      {error && <div className="error">{error}</div>}

      <div className={`sq-summary ${matches ? 'ok' : 'warn'}`}>
        <div><b>{ids.length}</b> question(s) selected</div>
        <div>Marks selected: <b>{total}</b> of <b>{target}</b> (exam total)</div>
        <div className="sq-status">
          {matches
            ? 'Ready to publish'
            : total < target
            ? `${target - total} more marks needed`
            : `${total - target} marks over`}
        </div>
      </div>

      {base.length === 0 ? (
        <div className="empty-box">
          Your question bank is empty.{' '}
          <Link to="/teacher/question-bank/new">Add your first question</Link>
        </div>
      ) : (
        <>
          <div className="filters">
            <select name="type" value={filters.type} onChange={handleFilter}>
              <option value="">All types</option>
              <option value="objective">Objective</option>
              <option value="descriptive">Descriptive</option>
            </select>
            <select name="subject" value={filters.subject} onChange={handleFilter}>
              <option value="">All subjects</option>
              {subjects.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            {!locked && (
              <>
                <button type="button" className="link-btn-sm" onClick={selectAllShown}>
                  Select all shown
                </button>
                <button type="button" className="link-btn-sm" onClick={clearAll}>
                  Clear all
                </button>
              </>
            )}
          </div>

          {shown.length === 0 ? (
            <div className="empty-box">No question matches the filters.</div>
          ) : (
            <div className="sq-list">
              {shown.map((q) => {
                const isSelected = selected[q.id] !== undefined;
                return (
                  <div key={q.id} className={`sq-row ${isSelected ? 'selected' : ''}`}>
                    <label className="sq-check">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={locked}
                        onChange={() => toggle(q)}
                      />
                    </label>

                    <div className="sq-body">
                      <div className="sq-text">{shorten(q.question_text)}</div>
                      <div className="sq-meta">
                        <span className={`tag tag-${q.type}`}>{q.type}</span>
                        {q.descriptive_style && (
                          <span className="tag tag-style">{STYLE_LABEL[q.descriptive_style]}</span>
                        )}
                        <span>{q.subject}</span>
                        <span>Default marks: {q.default_marks}</span>
                        {q.bankChanged && !locked && (
                          <span className="tag tag-warn" title="The bank question was edited after it was added to this exam">
                            Bank version changed
                          </span>
                        )}
                        {q.removedFromBank && (
                          <span className="tag tag-warn" title="This question was deleted from the bank. The exam keeps its copy.">
                            Removed from bank
                          </span>
                        )}
                      </div>
                    </div>

                    {isSelected && (
                      <div className="sq-marks">
                        <label>Marks</label>
                        <input
                          type="number"
                          min="1"
                          max="100"
                          value={selected[q.id]}
                          disabled={locked}
                          onChange={(e) => setMarks(q.id, e.target.value)}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {!locked && (
        <div className="sq-actions">
          <button className="btn" onClick={handleSave} disabled={saving}>
            <Save size={16} /> Save Selection
          </button>
          <button className="btn btn-publish" onClick={handleSaveAndPublish} disabled={saving}>
            <Send size={16} /> Save and Publish
          </button>
        </div>
      )}
    </>
  );
}