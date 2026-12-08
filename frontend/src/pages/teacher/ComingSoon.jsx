import { Link, useParams } from 'react-router-dom';
import { Wrench } from 'lucide-react';

const NOTES = {
  exams: 'The full exam list with edit, publish and delete is the next step of FR-02.',
  'create-exam': 'The create and edit exam form is the next step of FR-02.',
  'question-bank': 'The question bank is FR-03.',
  randomization: 'Randomized papers are FR-04.',
  monitoring: 'Live monitoring is FR-05.',
};

export default function ComingSoon() {
  const { section } = useParams();
  const title = section.replace(/-/g, ' ');

  return (
    <div className="empty-box" style={{ marginTop: 40 }}>
      <Wrench size={40} color="#8e68c0" />
      <h2 className="tl-title" style={{ textTransform: 'capitalize', marginTop: 12 }}>{title}</h2>
      <p>{NOTES[section] || 'This page will be built in a later phase of the project.'}</p>
      <p style={{ marginTop: 14 }}><Link to="/teacher">Back to dashboard</Link></p>
    </div>
  );
}
