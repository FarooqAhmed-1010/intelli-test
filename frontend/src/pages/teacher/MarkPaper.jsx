import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Save, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import api from '../../services/api';

const SECTIONS = [
  { key: 'objective', title: 'Section A: Multiple Choice Questions', match: (q) => q.type === 'objective' },
  { key: 'short', title: 'Section B: Short Questions', match: (q) => q.descriptive_style === 'short' },
  { key: 'long', title: 'Section C: Long Questions', match: (q) => q.descriptive_style === 'long' },
  { key: 'coding', title: 'Section D: Coding Questions', match: (q) => q.descriptive_style === 'coding' },
];

const formatDateTime = (value) =>
  value
    ? new Date(value).toLocaleString('en-GB', {
        day: 'numeric', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
      })
    : '-';

export default function MarkPaper() {
  const { id, paperId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [data, setData] = useState(null);
  const [marks, setMarks] = useState({}); // pq_id -> text typed in the box
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    setData(null);
    setMessage(location.state?.message || '');
    api
      .get(`/submissions/paper/${paperId}`)
      .then((res) => {
        const initial = {};
        res.data.questions.forEach((q) => {
          initial[q.pq_id] = q.marks_awarded === null ? '' : String(q.marks_awarded);
        });
        setMarks(initial);
        setData(res.data);
      })
      .catch((err) => setError(err.response?.data?.message || 'Could not load the paper'))
      .finally(() => setLoading(false));
  }, [paperId]);

  if (loading) return <p>Loading...</p>;
  if (!data) {
    return (
      <>
        <div className="error">{error || 'Paper not found'}</div>
        <p><Link to={`/teacher/exams/${id}/submissions`}>Back to the list</Link></p>
      </>
    );
  }

  const { exam, student, questions } = data;
  const total = questions.reduce((sum, q) => sum + (Number(marks[q.pq_id]) || 0), 0);
  const allFilled = questions.every((q) => marks[q.pq_id] !== '' && marks[q.pq_id] !== undefined);
  const percent = exam.total_marks ? Math.round((total / exam.total_marks) * 1000) / 10 : 0;
  const passes = total >= exam.passing_marks;

  const setMark = (pqId, value) => setMarks((m) => ({ ...m, [pqId]: value }));

  // Multiple-choice questions get full marks when correct, otherwise 0. Empty written answers get 0.
  // The teacher still checks and marks the written answers.
  const autoFill = () => {
    const next = { ...marks };
    questions.forEach((q) => {
      if (q.type === 'objective') next[q.pq_id] = String(q.is_correct ? q.marks : 0);
      else if (!q.answered) next[q.pq_id] = '0';
    });
    setMarks(next);
    setMessage('Filled in. Now mark the written answers.');
  };

  // Checks and saves the marks. Returns true when it worked.
  const save = async () => {
    setError('');
    setMessage('');
    for (const q of questions) {
      const raw = marks[q.pq_id];
      if (raw === '' || raw === undefined) {
        setError(`Enter the marks for Q${q.position} (use 0 for a wrong or empty answer)`);
        return false;
      }
      const v = Number(raw);
      if (Number.isNaN(v) || v < 0 || v > q.marks) {
        setError(`Q${q.position}: the marks must be between 0 and ${q.marks}`);
        return false;
      }
      if ((v * 4) % 1 !== 0) {
        setError(`Q${q.position}: marks can be given in steps of 0.25`);
        return false;
      }
    }

    setSaving(true);
    try {
      await api.put(`/submissions/paper/${paperId}/marks`, {
        marks: questions.map((q) => ({ pq_id: q.pq_id, marks_awarded: Number(marks[q.pq_id]) })),
      });
      return true;
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save the marks');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (await save()) {
      setData({ ...data, graded_at: new Date().toISOString() });
      setMessage('Marks saved');
    }
  };

  const handleSaveNext = async () => {
    if (!(await save())) return;
    if (data.next_paper_id) {
      navigate(`/teacher/exams/${id}/submissions/${data.next_paper_id}`, {
        state: { message: 'Marks saved. This is the next paper.' },
      });
    } else {
      navigate(`/teacher/exams/${id}/submissions`, {
        state: { message: 'Marks saved. That was the last paper.' },
      });
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h2 className="tl-title" style={{ marginBottom: 4 }}>{student.full_name}</h2>
          <div className="sq-exam">
            {student.registration_no || 'No registration number'} &middot; Student No. {student.seat_number} &middot;
            Submitted {formatDateTime(data.submitted_at)}
            {data.graded_at ? <span className="tag result-pass" style={{ marginLeft: 8 }}>Marked</span> : null}
          </div>
          <div className="sq-exam">{exam.title} ({exam.subject})</div>
        </div>
        <div className="page-nav">
          {data.prev_paper_id && (
            <Link to={`/teacher/exams/${id}/submissions/${data.prev_paper_id}`} className="btn-secondary">
              <ChevronLeft size={16} /> Previous
            </Link>
          )}
          {data.next_paper_id && (
            <Link to={`/teacher/exams/${id}/submissions/${data.next_paper_id}`} className="btn-secondary">
              Next <ChevronRight size={16} />
            </Link>
          )}
          <Link to={`/teacher/exams/${id}/submissions`} className="btn-secondary">Student list</Link>
        </div>
      </div>

      {message && <div className="success">{message}</div>}
      {error && <div className="error">{error}</div>}

      <div className={`mark-bar ${allFilled ? 'ok' : 'warn'}`}>
        <div className="mark-total">
          <b>{total}</b> / {exam.total_marks} <span>({percent}%)</span>
        </div>
        <div className={`mark-result ${passes ? 'pass' : 'fail'}`}>
          {passes ? 'Pass' : 'Fail'} <span>(pass marks {exam.passing_marks})</span>
        </div>
        <div className="mark-status">{allFilled ? 'All questions have marks' : 'Some questions have no marks yet'}</div>
        <div className="mark-actions">
          <button className="icon-btn" onClick={autoFill} type="button">
            <Sparkles size={14} /> Fill MCQ and empty answers
          </button>
          <button className="btn exam-submit" onClick={handleSave} disabled={saving}>
            <Save size={16} /> Save Marks
          </button>
          <button className="btn btn-publish exam-submit" onClick={handleSaveNext} disabled={saving}>
            Save and Next
          </button>
        </div>
      </div>

      {SECTIONS.map((section) => {
        const list = questions.filter(section.match);
        if (list.length === 0) return null;
        const sectionMarks = list.reduce((sum, q) => sum + q.marks, 0);

        return (
          <div key={section.key}>
            <div className="section-head">
              <h3>{section.title}</h3>
              <span>{sectionMarks} marks</span>
            </div>

            {list.map((q) => (
              <div className="q-card" key={q.pq_id}>
                <div className="q-head">
                  <span className="q-num">Q{q.position}</span>
                  <span className="q-marks">{q.marks} mark{q.marks === 1 ? '' : 's'}</span>
                </div>
                <div className="q-body-text">{q.question_text}</div>

                {q.type === 'objective' ? (
                  <div className="q-options">
                    {q.options.map((o, i) => {
                      const chosen = q.selected_option === o.key;
                      const correct = q.correct_option === o.key;
                      const cls = `ans-option ${chosen ? 'chosen' : ''} ${correct ? 'correct' : ''} ${chosen && !correct ? 'wrong' : ''}`;
                      return (
                        <div key={o.key} className={cls}>
                          <span className="q-letter">{'ABCD'[i]}</span>
                          <span className="ans-text">{o.text}</span>
                          {chosen && <span className="ans-badge">Student's answer</span>}
                          {correct && <span className="ans-badge good">Correct answer</span>}
                        </div>
                      );
                    })}
                    <div className={`verdict ${!q.answered ? 'none' : q.is_correct ? 'ok' : 'bad'}`}>
                      {!q.answered ? 'No answer given' : q.is_correct ? 'Correct' : 'Wrong'}
                    </div>
                  </div>
                ) : (
                  <div className={`ans-box ${q.descriptive_style === 'coding' ? 'code' : ''}`}>
                    {q.answered ? q.answer_text : <i>No answer given</i>}
                  </div>
                )}

                <div className="mark-row">
                  <label>Marks (out of {q.marks})</label>
                  <input
                    type="number"
                    min="0"
                    max={q.marks}
                    step="0.25"
                    value={marks[q.pq_id] ?? ''}
                    onChange={(e) => setMark(q.pq_id, e.target.value)}
                  />
                </div>
              </div>
            ))}
          </div>
        );
      })}

      <div className="sq-actions">
        <button className="btn exam-submit" onClick={handleSave} disabled={saving}>
          <Save size={16} /> Save Marks
        </button>
        <button className="btn btn-publish exam-submit" onClick={handleSaveNext} disabled={saving}>
          Save and Next
        </button>
      </div>
    </>
  );
}