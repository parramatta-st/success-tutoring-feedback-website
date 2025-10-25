
import { useEffect, useState } from 'react';
import { getPublicEnv, parseCampuses } from '../lib/env';
import { parseCSV } from '../lib/csv';

export default function Login() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [tutors, setTutors] = useState([]);
  const [tutorName, setTutorName] = useState('');
  const [tutorMode, setTutorMode] = useState('select');

  const [campusMap, setCampusMap] = useState({});
  const [campusKey, setCampusKey] = useState('');
  const [campusName, setCampusName] = useState('');
  const [campusLogo, setCampusLogo] = useState('');

  useEffect(() => {
    (async () => {
      const env = await getPublicEnv();
      const map = parseCampuses(env.NEXT_PUBLIC_CAMPUSES_JSON);
      setCampusMap(map);

      let key = localStorage.getItem('campus_key') || '';
      if (!map[key] && Object.keys(map).length === 1) {
        key = Object.keys(map)[0];
        localStorage.setItem('campus_key', key);
      }
      setCampusKey(key);
      setCampusName((map[key]?.name) || env.NEXT_PUBLIC_CAMPUS_NAME || 'Lesson Feedback');
      setCampusLogo((map[key]?.logo) || env.NEXT_PUBLIC_CAMPUS_LOGO_URL || '');

      const savedTutor = localStorage.getItem('tutor_name');
      if (savedTutor) setTutorName(savedTutor);

      const tUrl = (key && map[key]?.tutors) ? map[key].tutors : env.NEXT_PUBLIC_TUTORS_CSV_URL;
      if (tUrl) {
        try {
          const res = await fetch(tUrl + (tUrl.includes('?') ? '&' : '?') + 'cb=' + Date.now());
          const text = await res.text();
          const rows = parseCSV(text);
          const names = rows.map(r => (r.name || r.Name || r.tutor || r.Tutor || [r.firstName, r.lastName].filter(Boolean).join(' '))).filter(Boolean);
          names.sort((a,b)=>a.localeCompare(b));
          setTutors(names);
        } catch {}
      }
    })();
  }, []);

  async function onCampusChange(nextKey) {
    setCampusKey(nextKey);
    localStorage.setItem('campus_key', nextKey);
    const conf = campusMap[nextKey];
    setCampusName(conf?.name || 'Lesson Feedback');
    setCampusLogo(conf?.logo || '');
    setTutors([]);
    setTutorName('');
    const tUrl = conf?.tutors;
    if (tUrl) {
      try {
        const res = await fetch(tUrl + (tUrl.includes('?') ? '&' : '?') + 'cb=' + Date.now());
        const text = await res.text();
        const rows = parseCSV(text);
        const names = rows.map(r => (r.name || r.Name || r.tutor || r.Tutor || [r.firstName, r.lastName].filter(Boolean).join(' '))).filter(Boolean);
        names.sort((a,b)=>a.localeCompare(b));
        setTutors(names);
      } catch {}
    }
  }

  async function onSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password, tutorName, campusKey }) });
      if (res.ok) {
        localStorage.setItem('tutor_name', tutorName || '');
        window.location.href = '/';
      } else {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'Login failed');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container" style={{ maxWidth: 560 }}>
      <div className="header" style={{ justifyContent: 'center' }}>
        <div className="brand">
          {(campusLogo && <img src={campusLogo} alt="Logo" onError={(e)=>{e.currentTarget.src='/logo.svg'}}/>) || (<img src="/logo.svg" alt="Logo"/>)}
          <div>
            <h1 className="pageTitle" style={{marginTop:4}}>{campusName || 'Lesson Feedback'}</h1>
            <div className="kicker">Pick campus and your name to continue.</div>
          </div>
        </div>
      </div>
      <div className="card">
        <h3>Login</h3>
        <form onSubmit={onSubmit}>
          {Object.keys(campusMap).length > 0 && (
            <>
              <label>Campus</label>
              <select value={campusKey} onChange={e=>onCampusChange(e.target.value)} required>
                <option value="">Select campus…</option>
                {Object.entries(campusMap).map(([key, c]) => <option key={key} value={key}>{c.name || key}</option>)}
              </select>
              <div style={{height:8}}/>
            </>
          )}
          <label>Tutor</label>
          {tutors.length > 0 && (
            <div style={{display:'flex', gap:8}}>
              <select value={tutorName} onChange={e=>setTutorName(e.target.value)} required style={{flex:1}}>
                <option value="">Select your name…</option>
                {tutors.map(n => <option key={n} value={n}>{n}</option>)}
              </select>
              <button type="button" onClick={()=>setTutorMode(tutorMode==='select'?'manual':'select')}>{tutorMode==='select'?'Type':'Pick'}</button>
            </div>
          )}
          {tutorMode==='manual' && (
            <div style={{display:'flex', gap:8, marginTop:8}}>
              <input value={tutorName} onChange={e=>setTutorName(e.target.value)} placeholder="Your full name" required />
            </div>
          )}
          <div style={{height:8}}/>
          <label>Password</label>
          <input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="••••••••" required />
          <div style={{ height: 8 }} />
          <button className="primary" disabled={loading}>{loading ? 'Checking…' : 'Login'}</button>
        </form>
        {error && <div className="error" style={{ marginTop: 10 }}>{error}</div>}
      </div>
    </div>
  );
}
