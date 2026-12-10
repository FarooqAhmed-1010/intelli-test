import { useEffect, useState } from 'react';
import api from '../../services/api';
import { PROGRAMS, SEMESTERS } from '../../constants';

export default function StudentProfile() {
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ program: '', semester: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = () =>
    api
      .get('/student/profile')
      .then((res) => setProfile(res.data))
      .catch((err) => setError(err.response?.data?.message || 'Could not load your profile'))
      .finally(() => setLoading(false));

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');

    const ok = window.confirm(
      `Save ${form.program}, semester ${form.semester}? You cannot change this later without the Admin.`
    );
    if (!ok) return;

    setSaving(true);
    try {
      await api.put('/student/profile', form);
      setMessage('Profile saved');
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save your profile');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p>Loading...</p>;
  if (!profile) return <div className="error">{error || 'Profile not found'}</div>;

  return (
    <>
      <h2 className="tl-title">My Profile</h2>

      <div className="profile-card">
        {message && <div className="success">{message}</div>}
        {error && <div className="error">{error}</div>}

        <div className="profile-row"><span>Name</span><b>{profile.full_name}</b></div>
        <div className="profile-row"><span>Email</span><b>{profile.email}</b></div>
        <div className="profile-row"><span>Registration No.</span><b>{profile.registration_no || '-'}</b></div>

        {profile.profile_complete ? (
          <>
            <div className="profile-row"><span>Program</span><b>{profile.program}</b></div>
            <div className="profile-row"><span>Semester</span><b>{profile.semester}</b></div>
            <p className="profile-note">
              Your program and semester are saved and locked. To change them, ask the Admin.
            </p>
          </>
        ) : (
          <form onSubmit={handleSave} style={{ marginTop: 20 }}>
            <div className="notice">
              Choose your program and semester. You can do this only once, and you cannot see
              any exam until it is saved.
            </div>

            <div className="two-col">
              <div className="field">
                <label>Program</label>
                <select
                  value={form.program}
                  onChange={(e) => setForm({ ...form, program: e.target.value })}
                  required
                >
                  <option value="">Select program</option>
                  {PROGRAMS.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>Semester</label>
                <select
                  value={form.semester}
                  onChange={(e) => setForm({ ...form, semester: e.target.value })}
                  required
                >
                  <option value="">Select semester</option>
                  {SEMESTERS.map((s) => (
                    <option key={s} value={s}>Semester {s}</option>
                  ))}
                </select>
              </div>
            </div>

            <button className="btn" type="submit" disabled={saving} style={{ width: 'auto', padding: '11px 26px' }}>
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        )}
      </div>
    </>
  );
}