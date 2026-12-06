import { useEffect, useState } from 'react';
import axios from 'axios';

function App() {
  const [health, setHealth] = useState('Checking...');

  useEffect(() => {
    axios
      .get('http://localhost:5000/api/health')
      .then((res) => setHealth(`Backend: ${res.data.status}, Database: ${res.data.database}`))
      .catch(() => setHealth('Cannot reach backend'));
  }, []);

  return (
    <div style={{ padding: 40, fontFamily: 'sans-serif' }}>
      <h1>Intelli Test</h1>
      <p>{health}</p>
    </div>
  );
}

export default App;