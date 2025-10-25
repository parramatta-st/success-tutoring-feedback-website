
import { useEffect, useMemo, useState } from 'react';
import { useData, substitute } from '../lib/data-context';
import { resolvePronounSet } from '../lib/csv';

function LogoTitle() {
  const { campusName, campusLogo } = useData();
  return (
    <div className="brand">
      {(campusLogo && <img src={campusLogo} alt="Logo" onError={(e)=>{e.currentTarget.src='/logo.svg'}}/>) || (<img src="/logo.svg" alt="Logo"/>)}
      <div>
        <h1 className="pageTitle">{campusName || 'Lesson Feedback'}</h1>
        <div className="kicker">Lesson Feedback</div>
      </div>
    </div>
  );
}

export default function Home() {
  const [tab, setTab] = useState('feedback');
  const [showTop, setShowTop] = useState(false);
  const [theme, setTheme] = useState('');

  useEffect(() => {
    const saved = localStorage.getItem('theme');
    const current = saved || (document.documentElement.classList.contains('dark') ? 'dark':'light');
    setTheme(current);
  }, []);

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 300);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  function toggleTheme() {
    const next = (theme === 'dark') ? 'light' : 'dark';
    setTheme(next);
    localStorage.setItem('theme', next);
    const root = document.documentElement;
    const body = document.body;
    root.classList.toggle('dark', next === 'dark');
    body.classList.toggle('dark', next === 'dark');
  }

  return (
    <div className="container">
      <div className="header">
        <LogoTitle/>
        <div className="tabs">
          <button className={tab==='feedback'?'primary':''} onClick={()=>setTab('feedback')}>Feedback</button>
          <button className={tab==='contacts'?'primary':''} onClick={()=>setTab('contacts')}>Contacts</button>
          <button onClick={toggleTheme}>{theme==='dark'?'Light mode':'Dark mode'}</button>
          <button onClick={async()=>{ try{ await fetch('/api/logout', { method:'POST', credentials:'include' }); }catch{} window.location.href='/login'; }} className="secondary">Logout</button>
        </div>
      </div>

      {tab === 'feedback' ? <FeedbackFlow /> : <ContactsAdmin />}

      <button className={`toTop ${showTop?'show':''}`} onClick={()=>window.scrollTo({top:0, behavior:'smooth'})}>↑ Top</button>

      <footer><div className="hr"></div><div>© <CampusFooter/></div></footer>
    </div>
  );
}

function CampusFooter() {
  const { campusName } = useData();
  return <>{campusName || 'Success Tutoring'} • Feedback tool by Kevin John Abu</>;
}

function FeedbackFlow() {
  const { loading, contacts, curriculum, tutorName, contactPhone, sentLog, setSentLog, undoMs, campusName, campusKey } = useData();
  const [studentId, setStudentId] = useState('');
  const [studentQuery, setStudentQuery] = useState('');
  const [year, setYear] = useState('');
  const [subject, setSubject] = useState('');
  const [strand, setStrand] = useState('');
  const [lesson, setLesson] = useState('');
  const [draft, setDraft] = useState('');
  const [sendState, setSendState] = useState({ status: 'idle', message: '' });

  const [pending, setPending] = useState(null);
  const [countdown, setCountdown] = useState(0);

  const students = useMemo(() => {
    const arr = [...contacts].sort((a,b)=> (a.firstName||'').localeCompare(b.firstName||''));
    if (!studentQuery) return arr;
    const q = studentQuery.toLowerCase();
    return arr.filter(s =>
      (s.firstName && s.firstName.toLowerCase().includes(q)) ||
      (s.lastName && s.lastName.toLowerCase().includes(q)) ||
      (s.parentEmail && s.parentEmail.toLowerCase().includes(q))
    );
  }, [contacts, studentQuery]);

  const selectedStudent = useMemo(() => students.find(s => (s.id || `${s.firstName}|${s.parentEmail}`).toString() === studentId), [students, studentId]);
  const pronounSet = useMemo(() => resolvePronounSet(selectedStudent?.pronouns, selectedStudent?.gender), [selectedStudent]);

  const yearOptions = useMemo(() => Array.from(new Set(curriculum.map(r => r.year))).sort(), [curriculum]);
  const subjects = useMemo(() => Array.from(new Set(curriculum.filter(r => !year || r.year === year).map(r => r.subject))).sort(), [curriculum, year]);
  const strands = useMemo(() => Array.from(new Set(curriculum.filter(r => (!year || r.year === year) && (!subject || r.subject === subject)).map(r => r.strand))).sort(), [curriculum, year, subject]);
  const lessons = useMemo(() => curriculum.filter(r => (!year || r.year === year) && (!subject || r.subject === subject) && (!strand || r.strand === strand)).map(r => r.lesson), [curriculum, year, subject, strand]);
  const selectedRow = useMemo(() => curriculum.find(r => r.year === year && r.subject === subject && r.strand === strand && r.lesson === lesson), [curriculum, year, subject, strand, lesson]);

  // Autosave per student
  useEffect(() => {
    if (!studentId) return;
    const key = `draft:${studentId}`;
    const payload = { year, subject, strand, lesson, draft };
    try { localStorage.setItem(key, JSON.stringify(payload)); } catch {}
  }, [studentId, year, subject, strand, lesson, draft]);

  useEffect(() => {
    if (!studentId) return;
    const key = `draft:${studentId}`;
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const p = JSON.parse(raw);
        if (p.year) setYear(p.year);
        if (p.subject) setSubject(p.subject);
        if (p.strand) setStrand(p.strand);
        if (p.lesson) setLesson(p.lesson);
        if (p.draft) setDraft(p.draft);
      }
    } catch {}
  }, [studentId]);

  useEffect(() => { setSubject(''); setStrand(''); setLesson(''); setDraft(''); }, [year]);
  useEffect(() => { setStrand(''); setLesson(''); setDraft(''); }, [subject]);
  useEffect(() => { setLesson(''); setDraft(''); }, [strand]);

  const templates = [
    { id: 't1', label: 'Template 1', value: selectedRow?.template1 || '' },
    { id: 't2', label: 'Template 2', value: selectedRow?.template2 || '' },
    { id: 't3', label: 'Template 3', value: selectedRow?.template3 || '' },
  ];
  const topic = selectedRow?.topic || '';
  const substitutedTemplates = templates.map(t => ({ ...t, rendered: substitute(t.value, { name: selectedStudent?.firstName, topic, pronounSet }) }));

  const subjectLine = useMemo(() => {
    const firstName = selectedStudent?.firstName || 'Student';
    const lessonNum = (lesson || '').toString();
    const num = lessonNum.replace(/[^0-9]/g, '') || lessonNum;
    if (!subject || !strand || !lesson) return '';
    return `${firstName} – ${subject} • ${strand} • Lesson ${num}`;
  }, [selectedStudent, subject, strand, lesson]);

  const previewBody = useMemo(() => {
    const greetingName = selectedStudent?.parentName?.trim() || 'Parent';
    const lines = [];
    lines.push(`Hi ${greetingName},`);
    lines.push('');
    if (draft) lines.push(substitute(draft.trim(), { name: selectedStudent?.firstName, topic, pronounSet }));
    lines.push('');
    if (year) lines.push(`Year focus: ${year}`);
    if (tutorName) lines.push(`Tutor: ${tutorName}`);
    lines.push('');
    lines.push('Kind regards,');
    lines.push((campusName || 'Success Tutoring'));
    if (contactPhone) lines.push(`If you have any queries, feel free to contact us on ${contactPhone}.`);
    return lines.join('\n');
  }, [draft, selectedStudent, year, tutorName, contactPhone, pronounSet, topic, campusName]);

  function clearForm() {
    setStudentId('');
    setStudentQuery('');
    setYear('');
    setSubject('');
    setStrand('');
    setLesson('');
    setDraft('');
    setSendState({ status: 'idle', message: '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function doSend() {
    if (!selectedStudent || !subject || !strand || !lesson) return;
    setSendState({ status: 'sending', message: '' });
    try {
      const res = await fetch('/api/send-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: selectedStudent.parentEmail,
          parentName: selectedStudent.parentName,
          studentFirstName: selectedStudent.firstName,
          subjectName: subject,
          strandName: strand,
          lesson: lesson,
          topic,
          year,
          tutorName,
          contactPhone,
          body: previewBody,
          pronouns: selectedStudent?.pronouns,
          gender: selectedStudent?.gender,
          campusName,
          campusKey,
          subjectLine,
        })
      });
      const data = await res.json();
      if (res.ok) {
        setSendState({ status: 'sent', message: 'Email sent successfully.' });
        setSentLog((log)=> [{
          at: new Date().toISOString(),
          tutorName,
          studentFirstName: selectedStudent.firstName,
          parentEmail: selectedStudent.parentEmail,
          year, subject, strand, lesson, topic,
          subjectLine,
        }, ...log]);
      } else {
        setSendState({ status: 'error', message: data.error || 'Failed to send email' });
      }
    } catch (e) {
      setSendState({ status: 'error', message: e.message });
    }
  }

  function queueSend() {
    if (!draft || !selectedStudent || !subject || !strand || !lesson) return;
    if (undoMs <= 0) return doSend();
    setPending({});
    setCountdown(Math.ceil(undoMs/1000));
    const started = Date.now();
    const tick = setInterval(() => {
      const left = Math.max(0, undoMs - (Date.now() - started));
      setCountdown(Math.ceil(left/1000));
      if (left <= 0) {
        clearInterval(tick);
        setPending(null);
        doSend();
      }
    }, 200);
    (queueSend._timers = queueSend._timers || []).push(tick);
  }

  function undoSend() {
    if (!pending) return;
    (queueSend._timers || []).forEach(clearInterval);
    queueSend._timers = [];
    setPending(null);
    setCountdown(0);
    setSendState({ status: 'idle', message: 'Send cancelled.' });
  }

  const canSend = !!draft && !!selectedStudent && !!subject && !!strand && !!lesson;

  return (
    <div>
      {(loading.contacts || loading.curriculum) ? (<div className="card"><div>Loading data…</div></div>) : null}

      <div className="card">
        <h3>Feedback Flow</h3>
        <div className="grid-3">
          <div>
            <label>Student</label>
            <input placeholder="Search name or email…" value={studentQuery} onChange={e=>setStudentQuery(e.target.value)} />
            <div style={{height:6}}/>
            <select value={studentId} onChange={e=>setStudentId(e.target.value)}>
              <option value="">Select student…</option>
              {students.map(s => {
                const id = (s.id || `${s.firstName}|${s.parentEmail}`).toString();
                return <option key={id} value={id}>{s.firstName} {s.lastName ? s.lastName : ''} ({s.parentEmail})</option>
              })}
            </select>
          </div>
          <div>
            <label>Year</label>
            <select value={year} onChange={e=>setYear(e.target.value)} disabled={!studentId}>
              <option value="">Select year…</option>
              {yearOptions.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <div>
            <label>Subject</label>
            <select value={subject} onChange={e=>setSubject(e.target.value)} disabled={!year}>
              <option value="">Select subject…</option>
              {subjects.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label>Strand</label>
            <select value={strand} onChange={e=>setStrand(e.target.value)} disabled={!subject}>
              <option value="">Select strand…</option>
              {strands.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label>Lesson</label>
            <select value={lesson} onChange={e=>setLesson(e.target.value)} disabled={!strand}>
              <option value="">Select lesson…</option>
              {lessons.map(l => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>
          <div>
            <label>Topic</label>
            <input value={topic} readOnly placeholder="Will load from curriculum CSV"/>
          </div>
        </div>
      </div>

      <div style={{ height: 12 }}/>

      <div className="grid-3">
        {['Template 1','Template 2','Template 3'].map((label, idx) => (
          <div className="card" key={label}>
            <h3>{label}</h3>
            <textarea value={(idx===0? (selectedRow?.template1||'') : idx===1? (selectedRow?.template2||'') : (selectedRow?.template3||''))} readOnly placeholder="Will load from curriculum CSV"/>
            <div style={{ height: 8 }}/>
            <button className="secondary" disabled={!selectedStudent || !selectedRow} onClick={()=>setDraft(substitutedTemplates[idx].rendered)}>Use this</button>
          </div>
        ))}
        <div className="card">
          <h3>Custom message</h3>
          <textarea value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Write a custom message… Use {they}/{their}/{is_are} tokens if needed."/>
          <div className="small">Tokens: {"{name} {topic} {they} {them} {their} {theirs} {themself} {is_are} {has_have} {does_do}"} (capitalized forms supported)</div>
        </div>
      </div>

      <div style={{ height: 12 }}/>

      <div className="card">
        <h3>Email Preview</h3>
        <div className="grid-3">
          <div><label>To</label><input readOnly value={selectedStudent?.parentEmail || ''} /></div>
          <div><label>Subject</label><input readOnly value={subjectLine} placeholder="Will auto-fill when you select Year/Subject/Strand/Lesson"/></div>
        </div>
        <div style={{ height: 8 }}/>
        <div className="preview"><pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{previewBody}</pre></div>
        <div style={{ height: 8 }}/>
        {/* Inline Clear/Send hidden on mobile to prevent duplicates with sticky bar */}
        <div className="flex right hide-on-mobile">
          <button onClick={clearForm}>Clear</button>
          <button className="primary" disabled={!canSend} onClick={queueSend}>
            {sendState.status === 'sending' ? 'Sending…' : (pending ? `Sending in ${countdown}s…` : 'Send to Parent')}
          </button>
        </div>
        <div className="flex right">
          <button onClick={() => {
            const rows = sentLog;
            const header = ['at','tutorName','studentFirstName','parentEmail','year','subject','strand','lesson','topic','subjectLine'];
            const lines = [header.join(',')];
            for (const r of rows) {
              const vals = header.map(h => (r[h] ?? ''));
              const esc = vals.map(v => {
                const s = String(v).replace(/\"/g,'\"\"');
                return /[\",\n]/.test(s) ? `\"${s}\"` : s;
              });
              lines.push(esc.join(','));
            }
            const blob = new Blob([lines.join('\n')], {type:'text/csv'});
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url; a.download = 'sent-emails.csv'; a.click();
            setTimeout(()=>URL.revokeObjectURL(url), 1000);
          }}>Export Sent Emails (CSV)</button>
        </div>
        {pending && <div className="info" style={{marginTop:8}}>Sending in {countdown}s… <button onClick={undoSend}>Undo</button></div>}
        {sendState.status === 'sent' && <div className="success" style={{ marginTop: 8 }}>{sendState.message}</div>}
        {sendState.status === 'error' && <div className="error" style={{ marginTop: 8 }}>{sendState.message}</div>}
      </div>

      {/* Sticky action bar for mobile only */}
      <div className="actionbar">
        <button onClick={clearForm}>Clear</button>
        {pending ? <button onClick={undoSend}>Undo</button> : null}
        <button className="primary" disabled={!canSend} onClick={queueSend}>{pending ? `Sending in ${countdown}s…` : 'Send to Parent'}</button>
      </div>
    </div>
  );
}

function ContactsAdmin() {
  const { contacts, setContacts, contactsUrl, curriculumUrl, loadContacts, mergeContactsFrom, replaceContactsFrom } = useData();
  const [sheetUrl, setSheetUrl] = useState(contactsUrl || '');
  const [currUrl, setCurrUrl] = useState(curriculumUrl || '');
  const [remember, setRemember] = useState(false);
  const [q, setQ] = useState('');

  function updateCell(idx, key, value) {
    setContacts((rows) => { const next = rows.slice(); next[idx] = { ...next[idx], [key]: value }; return next; });
  }
  function deleteRow(idx) { setContacts((rows) => rows.filter((_, i) => i !== idx)); }
  function addContact(e) {
    e.preventDefault();
    const form = new FormData(e.target);
    const firstName = form.get('firstName')?.toString().trim();
    const parentEmail = form.get('parentEmail')?.toString().trim();
    if (!firstName || !parentEmail) return;
    const lastName = form.get('lastName')?.toString().trim();
    const parentName = form.get('parentName')?.toString().trim();
    const years = (form.get('years')?.toString() || '').split(/\s*[|,]\s*/).filter(Boolean);
    const pronouns = form.get('pronouns')?.toString().trim() || '';
    const gender = form.get('gender')?.toString().trim() || '';
    setContacts((rows) => [{ id:'', firstName, lastName, parentName, parentEmail, years, pronouns, gender }, ...rows ]);
    (e.target).reset();
  }
  async function onMerge() { if (!sheetUrl) return; await mergeContactsFrom(sheetUrl); if (remember && typeof window !== 'undefined') localStorage.setItem('contacts_csv_url', sheetUrl); }
  async function onReplace() { if (!sheetUrl) return; await replaceContactsFrom(sheetUrl); if (remember && typeof window !== 'undefined') localStorage.setItem('contacts_csv_url', sheetUrl); }
  useEffect(() => { if (typeof window !== 'undefined') { const remembered = localStorage.getItem('contacts_csv_url'); if (remembered) { setRemember(true); setSheetUrl(remembered); } } }, []);

  const filtered = useMemo(()=>{
    if (!q) return contacts;
    const needle = q.toLowerCase();
    return contacts.filter(c => (`${c.firstName} ${c.lastName} ${c.parentEmail}`).toLowerCase().includes(needle));
  }, [contacts, q]);

  return (
    <div>
      <div className="card">
        <h3>Google Sheets Import</h3>
        <div className="row">
          <div className="col" style={{ minWidth: 360 }}>
            <label>Published CSV URL (Contacts)</label>
            <input value={sheetUrl} onChange={e=>setSheetUrl(e.target.value)} placeholder="https://docs.google.com/.../export?format=csv&gid=0" />
            <div style={{ marginTop: 8 }}>
              <label style={{ display:'inline-flex', gap:8, alignItems:'center' }}>
                <input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)} /> Remember contacts link on this device
              </label>
            </div>
          </div>
          <div className="col" style={{ minWidth: 360 }}>
            <label>Published CSV URL (Curriculum)</label>
            <input value={currUrl} onChange={e=>setCurrUrl(e.target.value)} placeholder="https://docs.google.com/.../export?format=csv&gid=0" />
          </div>
        </div>
        <div style={{ height: 8 }}/>
        <div className="flex">
          <button onClick={onMerge}>Merge Contacts</button>
          <button onClick={onReplace}>Replace Contacts</button>
          <button className="secondary" onClick={()=>loadContacts(sheetUrl)}>Load Contacts (one-off)</button>
        </div>
      </div>

      <div style={{ height: 12 }}/>

      <div className="card">
        <h3>Contacts</h3>
        <div style={{margin:'8px 0'}}><input placeholder="Search contacts…" value={q} onChange={e=>setQ(e.target.value)} /></div>
        <table className="table">
          <thead><tr><th>First</th><th>Last</th><th>Parent</th><th>Parent Email</th><th>Pronouns</th><th>Gender</th><th>Years</th><th></th></tr></thead>
          <tbody>
            {filtered.map((c, idx) => (
              <tr key={(c.id || idx)}>
                <td><input value={c.firstName} onChange={e=>updateCell(idx,'firstName', e.target.value)} /></td>
                <td><input value={c.lastName||''} onChange={e=>updateCell(idx,'lastName', e.target.value)} /></td>
                <td><input value={c.parentName||''} onChange={e=>updateCell(idx,'parentName', e.target.value)} /></td>
                <td><input value={c.parentEmail} onChange={e=>updateCell(idx,'parentEmail', e.target.value)} /></td>
                <td><input value={c.pronouns||''} onChange={e=>updateCell(idx,'pronouns', e.target.value)} placeholder="she/her | he/him | they/them" /></td>
                <td><input value={c.gender||''} onChange={e=>updateCell(idx,'gender', e.target.value)} placeholder="female/male (optional)" /></td>
                <td><input value={(c.years||[]).join(', ')} onChange={e=>updateCell(idx,'years', e.target.value.split(/\s*[|,]\s*/).filter(Boolean))} /></td>
                <td><button onClick={()=>deleteRow(idx)}>Delete</button></td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="hr"></div>
        <form onSubmit={addContact} className="grid-3">
          <div><label>First name *</label><input name="firstName" required /></div>
          <div><label>Last name</label><input name="lastName" /></div>
          <div><label>Parent name</label><input name="parentName" /></div>
          <div><label>Parent email *</label><input name="parentEmail" type="email" required /></div>
          <div><label>Pronouns</label><input name="pronouns" placeholder="she/her or he/him or they/them" /></div>
          <div><label>Gender</label><input name="gender" placeholder="female/male (optional)" /></div>
          <div><label>Years (comma or |)</label><input name="years" placeholder="Year 3, Year 4" /></div>
          <div className="flex right" style={{ alignItems:'end' }}><button className="primary" type="submit">Add contact</button></div>
        </form>
      </div>
    </div>
  );
}
