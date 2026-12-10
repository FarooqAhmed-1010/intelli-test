import { Link, useParams } from 'react-router-dom';
import { Wrench } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function ComingSoon() {
  const { section } = useParams();
  const { user } = useAuth();
  const title = section.replace(/-/g, ' ');

  return (
    <div className="empty-box" style={{ marginTop: 40 }}>
      <Wrench size={40} color="#8e68c0" />
      <h2 className="tl-title" style={{ textTransform: 'capitalize', marginTop: 12 }}>{title}</h2>
      <p>This page will be built in a later phase of the project.</p>
      <p style={{ marginTop: 14 }}><Link to={`/${user.role}`}>Back to dashboard</Link></p>
    </div>
  );
}