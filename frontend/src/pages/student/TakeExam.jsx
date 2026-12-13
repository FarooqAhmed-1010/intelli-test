import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Clock, Send } from 'lucide-react';
import api from '../../services/api';

const pad = (n) => String(n).padStart(2, '0');

const formatTime = (ms) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
};

const SECTIONS = [
  { key: 'objective', title: 'Section A: Multiple Choice Questions', match: (q) => q.type === 'objective' },
  { key: 'short', title: 'Section B: Short Questions', match: (q) => q.descriptive_style === 'short' },
  { key: 'long', title: 'Section C: Long Questions', match: (q) => q.descriptive_style === 'long' },
  { key: 'coding', title: 'Section D: Coding Questions', match: (q) => q.descriptive_style === 'coding' },
];

const ROWS = { short: 4, long: 10, coding: 14 };

const SAVE_TEXT = {
  saved: 'All answers saved',
  saving: 'Saving...',
  unsaved: 'Not saved yet',
  failed: 'Could not save. Trying again...',
};

const toList = (answers) =>
  Object.entries(answers).map(([pqId, v]) => ({
    pq_id: Number(pqId),
    selected_option: v.selected_option || null,
    answer_text: v.answer_text || '',
  }));

const isEmpty = (q, a) =>
  q.type === 'objective' ? !a?.selected_option : !(a?.answer_text || '').trim();

export default function TakeExam() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [paper, setPaper] = useState(null);
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saveState, setSaveState] = useState('saved');
  const [remaining, setRemaining] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const offset = useRef(0); // server time minus this computer's time
  const deadlineMs = useRef(0);
  const answersRef = useRef({});
  const dirty = useRef(false);
  const finished = useRef(false);

  // Open the exam. The first time, the server makes this student's own paper.
  useEffect(() => {
    let cancelled = false;
    api
      .post(`/student/exams/${id}/start`)
      .then((res) => {
        if (cancelled) return;
        const p = res.data;
        offset.current = new Date(p.server_now).getTime() - Date.now();
        deadlineMs.current = new Date(p.deadline).getTime();

        const initial = {};
        p.questions.forEach((q) => {
          initial[q.pq_id] = {
            selected_option: q.selected_option,
            answer_text: q.answer_text || '',
          };
        });
        answersRef.current = initial;
        setAnswers(initial);
        setRemaining(Math.max(0, deadlineMs.current - (Date.now() + offset.current)));
        setPaper(p);
      })
      .catch((err) => {
        if (!cancelled) setError(err.response?.data?.message || 'Could not open the exam');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const save = useCallback(async () => {
    if (finished.current || !dirty.current) return;
    dirty.current = false;
    setSaveState('saving');
    try {
      await api.put(`/student/exams/${id}/answers`, { answers: toList(answersRef.current) });
      setSaveState(dirty.current ? 'unsaved' : 'saved');
    } catch (err) {
      if (err.response?.status === 409) {
        finished.current = true;
        navigate('/student/exams', {
          state: { message: 'The time is over. Your exam was submitted.' },
        });
        return;
      }
      dirty.current = true;
      setSaveState('failed');
    }
  }, [id, navigate]);

  const submit = useCallback(
    async (auto) => {
      if (finished.current) return;
      finished.current = true;
      setSubmitting(true);
      setError('');
      try {
        await api.post(`/student/exams/${id}/submit`, { answers: toList(answersRef.current) });
        navigate('/student/exams', {
          state: {
            message: auto
              ? 'The time is over. Your exam was submitted automatically.'
              : 'Your exam was submitted.',
          },
        });
      } catch (err) {
        if (err.response?.status === 409) {
          navigate('/student/exams', { state: { message: 'This exam is already submitted.' } });
          return;
        }
        finished.current = false;
        setSubmitting(false);
        setError(err.response?.data?.message || 'Could not submit. Check your connection and try again.');
      }
    },
    [id, navigate]
  );

  // The countdown. When it reaches zero, the exam is submitted automatically.
  useEffect(() => {
    if (!paper || paper.status === 'submitted') return undefined;
    const timer = setInterval(() => {
      const left = deadlineMs.current - (Date.now() + offset.current);
      setRemaining(Math.max(0, left));
      if (left <= 0) submit(true);
    }, 1000);
    return () => clearInterval(timer);
  }, [paper, submit]);

  // Save the answers every few seconds, and when leaving the page
  useEffect(() => {
    const saver = setInterval(save, 4000);
    return () => {
      clearInterval(saver);
      save();
    };
  }, [save]);

  // Warn before closing the browser tab in the middle of the exam
  useEffect(() => {
    const warn = (e) => {
      if (!finished.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

    // No going back during the exam: the Back button only shows a reminder
  useEffect(() => {
    if (!paper || paper.status === 'submitted') return undefined;
    window.history.pushState(null, '', window.location.href);
    const onBack = () => {
      window.history.pushState(null, '', window.location.href);
      window.alert('You cannot go back during the exam. Use Submit when you are finished.');
    };
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, [paper]);
  
  const setAnswer = (pqId, patch) => {
    const next = { ...answersRef.current, [pqId]: { ...answersRef.current[pqId], ...patch } };
    answersRef.current = next;
    setAnswers(next);
    dirty.current = true;
    setSaveState('unsaved');
  };

  const handleSubmit = () => {
    const unanswered = paper.questions.filter((q) => isEmpty(q, answers[q.pq_id])).length;
    const text =
      unanswered > 0
        ? `You have ${unanswered} unanswered question(s).\n\nSubmit anyway? You cannot change your answers after submitting.`
        : 'Submit your exam?\n\nYou cannot change your answers after submitting.';
    if (window.confirm(text)) submit(false);
  };

  if (loading) return <p>Opening your exam...</p>;

  if (!paper) {
    return (
      <div className="empty-box" style={{ marginTop: 30 }}>
        <div className="error" style={{ display: 'inline-block' }}>{error}</div>
        <p style={{ marginTop: 14 }}>
          <Link to="/student/exams">Back to My Exams</Link>
        </p>
      </div>
    );
  }

  if (paper.status === 'submitted') {
    return (
      <div className="empty-box" style={{ marginTop: 30 }}>
        <h2 className="tl-title">{paper.exam.title}</h2>
        <p>You have already submitted this exam. You cannot open it again.</p>
        <p style={{ marginTop: 14 }}>
          <Link to="/student/exams">Back to My Exams</Link>
        </p>
      </div>
    );
  }

  const low = remaining !== null && remaining < 5 * 60 * 1000;

  return (
    <>
      <div className="exam-bar">
        <div className="exam-bar-title">
          <b>{paper.exam.title}</b>
          <span>{paper.exam.subject} &middot; {paper.exam.total_marks} marks</span>
        </div>
        <div className={`exam-timer ${low ? 'low' : ''}`}>
          <Clock size={18} /> {formatTime(remaining ?? 0)}
        </div>
        <div className={`save-state ${saveState}`}>{SAVE_TEXT[saveState]}</div>
        <button className="btn btn-publish exam-submit" onClick={handleSubmit} disabled={submitting}>
          <Send size={16} /> {submitting ? 'Submitting...' : 'Submit'}
        </button>
      </div>

      {error && <div className="error">{error}</div>}
      {paper.exam.description && <div className="notice">{paper.exam.description}</div>}

      {SECTIONS.map((section) => {
        const list = paper.questions.filter(section.match);
        if (list.length === 0) return null;
        const sectionMarks = list.reduce((sum, q) => sum + q.marks, 0);

        return (
          <div key={section.key}>
            <div className="section-head">
              <h3>{section.title}</h3>
              <span>{sectionMarks} marks</span>
            </div>

            {list.map((q) => {
              const a = answers[q.pq_id] || {};
              return (
                <div className="q-card" key={q.pq_id}>
                  <div className="q-head">
                    <span className="q-num">Q{q.position}</span>
                    <span className="q-marks">{q.marks} mark{q.marks === 1 ? '' : 's'}</span>
                  </div>
                  <div className="q-body-text">{q.question_text}</div>

                  {q.type === 'objective' ? (
                    <div className="q-options">
                      {q.options.map((o, i) => (
                        <label
                          key={o.key}
                          className={`q-option ${a.selected_option === o.key ? 'chosen' : ''}`}
                        >
                          <input
                            type="radio"
                            name={`q${q.pq_id}`}
                            checked={a.selected_option === o.key}
                            onChange={() => setAnswer(q.pq_id, { selected_option: o.key })}
                          />
                          <span className="q-letter">{'ABCD'[i]}</span>
                          <span>{o.text}</span>
                        </label>
                      ))}
                      {a.selected_option && (
                        <button
                          type="button"
                          className="link-btn-sm"
                          onClick={() => setAnswer(q.pq_id, { selected_option: null })}
                        >
                          Clear answer
                        </button>
                      )}
                    </div>
                  ) : (
                    <textarea
                      className={`q-answer ${q.descriptive_style === 'coding' ? 'code' : ''}`}
                      rows={ROWS[q.descriptive_style] || 6}
                      placeholder={
                        q.descriptive_style === 'coding' ? 'Write your code here' : 'Write your answer here'
                      }
                      spellCheck={q.descriptive_style !== 'coding'}
                      value={a.answer_text || ''}
                      onChange={(e) => setAnswer(q.pq_id, { answer_text: e.target.value })}
                    />
                  )}
                </div>
              );
            })}
          </div>
        );
      })}

      <div className="sq-actions">
        <button className="btn btn-publish" onClick={handleSubmit} disabled={submitting}>
          <Send size={16} /> {submitting ? 'Submitting...' : 'Submit Exam'}
        </button>
      </div>
    </>
  );
}