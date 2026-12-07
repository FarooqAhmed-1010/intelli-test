import {
  GraduationCap,
  ShieldCheck,
  Shuffle,
  Timer,
  ClipboardCheck,
} from 'lucide-react';

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="auth-page">
      <div className="auth-form-side">
        <div className="auth-form-box">
          <div className="auth-brand">
            <GraduationCap size={30} />
            <span>Intelli Test</span>
          </div>
          <h1 className="auth-title">{title}</h1>
          <p className="auth-subtitle">{subtitle}</p>
          {children}
        </div>
      </div>

      <div className="auth-art-side">
        <span className="shape shape-1" />
        <span className="shape shape-2" />
        <span className="shape shape-3" />
        <span className="shape shape-4" />

        <div className="art-content">
          <h2>Smart, secure online examinations</h2>
          <p>
            Create, schedule and take exams with verified users, randomized
            papers and instant results.
          </p>

          <div className="exam-stage">
            <div className="exam-card">
              <div className="exam-card-head">
                <ClipboardCheck size={20} />
                Midterm Exam
                <span className="pill">Live</span>
              </div>
              <div className="q-row">
                <span className="q-dot ok" />
                <div className="q-bar" style={{ width: '85%' }} />
              </div>
              <div className="q-row">
                <span className="q-dot ok" />
                <div className="q-bar" style={{ width: '70%' }} />
              </div>
              <div className="q-row">
                <span className="q-dot" />
                <div className="q-bar" style={{ width: '78%' }} />
              </div>
              <div className="progress"><div /></div>
              <div className="exam-card-foot">
                <Timer size={16} /> 45:00 minutes left
              </div>
            </div>

            <div className="float-badge badge-1">
              <ShieldCheck size={18} /> ID Verified
            </div>
            <div className="float-badge badge-2">
              <Shuffle size={18} /> Randomized Paper
            </div>
          </div>

          <ul className="art-features">
            <li><ShieldCheck size={20} /> Admin-verified student and teacher accounts</li>
            <li><Shuffle size={20} /> A different question order for every student</li>
            <li><Timer size={20} /> Timed exams with automatic submission</li>
          </ul>
        </div>
      </div>
    </div>
  );
}