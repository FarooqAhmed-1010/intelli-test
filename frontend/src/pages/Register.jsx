import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Upload } from 'lucide-react';
import api from '../services/api';
import AuthLayout from '../components/AuthLayout';
import PasswordInput from '../components/PasswordInput';

const emptyForm = {
  full_name: '',
  email: '',
  password: '',
  role: 'student',
  registration_no: '',
};

export default function Register() {
  const [form, setForm] = useState(emptyForm);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [idCard, setIdCard] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!idCard) {
      setError('Please upload your institution ID card');
      return;
    }
    if (form.password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    const data = new FormData();
    Object.entries(form).forEach(([key, value]) => data.append(key, value));
    data.append('id_card', idCard);

    setLoading(true);
    try {
      const res = await api.post('/auth/register', data);
      setSuccess(res.data.message);
      setForm(emptyForm);
      setConfirmPassword('');
      setIdCard(null);
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot reach the server');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Register with your institution details. An Admin will verify your ID card."
    >
      <form onSubmit={handleSubmit}>
        {error && <div className="error">{error}</div>}
        {success && <div className="success">{success}</div>}

        <div className="field">
          <label>Full Name</label>
          <input
            name="full_name"
            placeholder="Your full name"
            value={form.full_name}
            onChange={handleChange}
            required
          />
        </div>

        <div className="field">
          <label>Institution Email</label>
          <input
            type="email"
            name="email"
            placeholder="you@example.com"
            value={form.email}
            onChange={handleChange}
            required
          />
        </div>

        <div className="field">
          <label>Password</label>
          <PasswordInput
            name="password"
            placeholder="At least 6 characters"
            value={form.password}
            onChange={handleChange}
            required
            minLength={6}
          />
        </div>

        <div className="field">
          <label>Confirm Password</label>
          <PasswordInput
            placeholder="Re-enter your password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            minLength={6}
          />
        </div>

        <div className="two-col">
          <div className="field">
            <label>I am a</label>
            <select name="role" value={form.role} onChange={handleChange}>
              <option value="student">Student</option>
              <option value="teacher">Teacher</option>
            </select>
          </div>
          <div className="field">
            <label>Registration No.</label>
            <input
              name="registration_no"
              placeholder="e.g. MTF25000001"
              value={form.registration_no}
              onChange={handleChange}
              required
            />
          </div>
        </div>

        <div className="field">
          <label>Institution ID Card</label>
          <label className="file-drop">
            <Upload size={20} />
            {idCard ? idCard.name : 'Click to upload (JPG, PNG or PDF, max 2 MB)'}
            <input
              type="file"
              hidden
              accept=".jpg,.jpeg,.png,.pdf"
              onChange={(e) => setIdCard(e.target.files[0] || null)}
            />
          </label>
        </div>

        <button className="btn" type="submit" disabled={loading}>
          {loading ? 'Submitting...' : 'Create account'}
        </button>

        <p className="link-text">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </form>
    </AuthLayout>
  );
}