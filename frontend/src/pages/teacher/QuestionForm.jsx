import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../../services/api';

const LETTERS = ['A', 'B', 'C', 'D'];

const empty = {
  type: 'objective',
  descriptive_style: 'short',
  subject: '',
  question_text: '',
  option_a: '',
  option_b: '',
  option_c: '',
  option_d: '',
  correct_option: '',
  default_marks: '1',
};

export default function QuestionForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const [form, setForm] = useState(empty);
  const [subjects, setSubjects] = useState([]);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get('/questions/subjects')
      .then((res) => setSubjects(res.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!editing) return;
    api
      .get(`/questions/${id}`)
      .then((res) => {
        const q = res.data;
        setForm({
          type: q.type,
          descriptive_style: q.descriptive_style || 'short',
          subject: q.subject,
          question_text: q.question_text,
          option_a: q.option_a || '',
          option_b: q.option_b || '',
          option_c: q.option_c || '',
          option_d: q.option_d || '',
          correct_option: q.correct_option || '',
          default_marks: String(q.default_marks),
        });
        setLocked(Number(q.used_in_published) > 0);
      })
      .catch((err) => setError(err.response?.data?.message || 'Could not load the question'))
      .finally(() => setLoading(false));
  }, [id, editing]);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const payload = {
      type: form.type,
      subject: form.subject,
      question_text: form.question_text,
      default_marks: form.default_marks,
    };

    if (form.type === 'objective') {
      const options = LETTERS.map((L) => form[`option_${L.toLowerCase()}`].trim());
      if (options.some((o) => !o)) {
        setError('All four options are required');
        return;
      }
      if (new Set(options.map((o) => o.toLowerCase())).size !== 4) {
        setError('The four options must be different from each other');
        return;
      }
      if (!form.correct_option) {
        setError('Choose the correct option');
        return;
      }
      payload.option_a = form.option_a;
      payload.option_b = form.option_b;
      payload.option_c = form.option_c;
      payload.option_d = form.option_d;
      payload.correct_option = form.correct_option;
    } else {
      payload.descriptive_style = form.descriptive_style;
    }

    setSaving(true);
    try {
      if (editing) {
        await api.put(`/questions/${id}`, payload);
      } else {
        await api.post('/questions', payload);
      }
      navigate('/teacher/question-bank', {
        state: { message: editing ? 'Question updated' : 'Question added to the bank' },
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot reach the server');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p>Loading...</p>;

  return (
    <>
      <h2 className="tl-title">{editing ? 'Edit Question' : 'Add Question'}</h2>

      <form className="form-card" onSubmit={handleSubmit}>
        {error && <div className="error">{error}</div>}
        {locked && (
          <div className="notice">
            This question is used in a published exam. Unpublish that exam before editing it.
          </div>
        )}

        <fieldset disabled={locked}>
          <div className="type-switch">
            <button
              type="button"
              className={`type-option ${form.type === 'objective' ? 'active' : ''}`}
              onClick={() => setForm({ ...form, type: 'objective' })}
              disabled={editing}
            >
              <b>Objective</b>
              <span>Four options and one correct answer</span>
            </button>
            <button
              type="button"
              className={`type-option ${form.type === 'descriptive' ? 'active' : ''}`}
              onClick={() => setForm({ ...form, type: 'descriptive' })}
              disabled={editing}
            >
              <b>Descriptive</b>
              <span>Question only: short, long or coding answer</span>
            </button>
          </div>

          <div className="form-grid">
            <div className="field">
              <label>Subject</label>
              <input
                name="subject"
                list="subject-list"
                placeholder="e.g. Databases"
                value={form.subject}
                onChange={handleChange}
                required
              />
              <datalist id="subject-list">
                {subjects.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <div className="field">
              <label>Default Marks</label>
              <input
                type="number"
                name="default_marks"
                min="1"
                max="100"
                value={form.default_marks}
                onChange={handleChange}
                required
              />
              <small>A suggestion. You set the real marks when you add the question to an exam.</small>
            </div>

            <div className="field full">
              <label>Question</label>
              <textarea
                name="question_text"
                rows="4"
                placeholder="Type the question here"
                value={form.question_text}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          {form.type === 'objective' ? (
            <div className="options-block">
              <div className="options-title">Options (select the correct one)</div>
              {LETTERS.map((L) => {
                const key = `option_${L.toLowerCase()}`;
                return (
                  <div className="option-row" key={L}>
                    <span className="option-letter">{L}</span>
                    <input
                      className="opt-input"
                      name={key}
                      placeholder={`Option ${L}`}
                      value={form[key]}
                      onChange={handleChange}
                      required
                    />
                    <label className="correct-label">
                      <input
                        type="radio"
                        name="correct_option"
                        value={L}
                        checked={form.correct_option === L}
                        onChange={handleChange}
                        required
                      />
                      Correct
                    </label>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="field">
              <label>Answer Style</label>
              <select name="descriptive_style" value={form.descriptive_style} onChange={handleChange}>
                <option value="short">Short answer</option>
                <option value="long">Long answer</option>
                <option value="coding">Coding</option>
              </select>
            </div>
          )}
        </fieldset>

        <div className="form-actions">
          <button className="btn" type="submit" disabled={saving || locked}>
            {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Question'}
          </button>
          <Link to="/teacher/question-bank" className="btn-secondary">Cancel</Link>
        </div>
      </form>
    </>
  );
}