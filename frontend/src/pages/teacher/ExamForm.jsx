import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../../services/api';

const empty = {
  title: '',
  subject: '',
  description: '',
  start_time: '',
  duration_minutes: '',
  total_marks: '',
  passing_marks: '',
  negative_marking: '0',
};

export default function ExamForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const [form, setForm] = useState(empty);
  const [status, setStatus] = useState('draft');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editing) return;
    api
      .get(`/exams/${id}`)
      .then((res) => {
        const e = res.data;
        setForm({
          title: e.title,
          subject: e.subject,
          description: e.description || '',
          start_time: e.start_time,
          duration_minutes: String(e.duration_minutes),
          total_marks: String(e.total_marks),
          passing_marks: String(e.passing_marks),
          negative_marking: String(e.negative_marking),
        });
        setStatus(e.status);
      })
      .catch((err) => setError(err.response?.data?.message || 'Could not load the exam'))
      .finally(() => setLoading(false));
  }, [id, editing]);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (Number(form.passing_marks) > Number(form.total_marks)) {
      setError('Passing marks cannot be more than total marks');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await api.put(`/exams/${id}`, form);
        navigate('/teacher/exams', { state: { message: 'Exam updated' } });
      } else {
        const res = await api.post('/exams', form);
        navigate(`/teacher/exams/${res.data.id}/questions`, {
          state: { message: 'Exam created. Now choose its questions.' },
        });
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot reach the server');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p>Loading...</p>;

  const locked = status === 'published';

  return (
    <>
      <h2 className="tl-title">{editing ? 'Edit Exam' : 'Create Exam'}</h2>

      <form className="form-card" onSubmit={handleSubmit}>
        {error && <div className="error">{error}</div>}
        {locked && (
          <div className="notice">
            This exam is published. Unpublish it from My Exams before editing.
          </div>
        )}

        <fieldset disabled={locked}>
          <div className="form-grid">
            <div className="field">
              <label>Exam Title</label>
              <input name="title" placeholder="e.g. Database Midterm" value={form.title} onChange={handleChange} required />
            </div>

            <div className="field">
              <label>Subject</label>
              <input name="subject" placeholder="e.g. Databases" value={form.subject} onChange={handleChange} required />
            </div>

            <div className="field full">
              <label>Description (optional)</label>
              <textarea name="description" rows="3" placeholder="Instructions or notes for students" value={form.description} onChange={handleChange} />
            </div>

            <div className="field">
              <label>Start Date and Time</label>
              <input type="datetime-local" name="start_time" value={form.start_time} onChange={handleChange} required />
            </div>

            <div className="field">
              <label>Duration (minutes)</label>
              <input type="number" name="duration_minutes" min="1" max="600" placeholder="e.g. 60" value={form.duration_minutes} onChange={handleChange} required />
            </div>

            <div className="field">
              <label>Total Marks</label>
              <input type="number" name="total_marks" min="1" placeholder="e.g. 50" value={form.total_marks} onChange={handleChange} required />
            </div>

            <div className="field">
              <label>Passing Marks</label>
              <input type="number" name="passing_marks" min="0" placeholder="e.g. 25" value={form.passing_marks} onChange={handleChange} required />
            </div>

            <div className="field">
              <label>Negative Marking</label>
              <input type="number" name="negative_marking" min="0" step="0.25" value={form.negative_marking} onChange={handleChange} required />
              <small>Marks removed for each wrong multiple-choice answer. Use 0 for none.</small>
            </div>
          </div>
        </fieldset>

        <div className="form-actions">
          <button className="btn" type="submit" disabled={saving || locked}>
            {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Exam'}
          </button>
          <Link to="/teacher/exams" className="btn-secondary">Cancel</Link>
        </div>
      </form>
    </>
  );
}