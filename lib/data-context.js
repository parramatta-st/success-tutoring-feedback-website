
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { parseCSV, mapContacts, mapCurriculum, mapTutors, resolvePronounSet, applySubstitutions } from './csv';
import { getPublicEnv, parseCampuses } from './env';

const DataContext = createContext(null);

export function DataProvider({ children }) {
  const [contacts, setContacts] = useState([]);
  const [curriculum, setCurriculum] = useState([]);
  const [tutors, setTutors] = useState([]);
  const [tutorName, setTutorName] = useState('');
  const [contactPhone, setContactPhone] = useState('0401 051 838');

  const [contactsUrl, setContactsUrl] = useState('');
  const [curriculumUrl, setCurriculumUrl] = useState('');
  const [tutorsUrl, setTutorsUrl] = useState('');

  const [refreshMs, setRefreshMs] = useState(0);
  const [loading, setLoading] = useState({ contacts: false, curriculum: false, tutors: false });

  const [campuses, setCampuses] = useState({});
  const [campusKey, setCampusKey] = useState('');
  const [campusName, setCampusName] = useState('Lesson Feedback');
  const [campusLogo, setCampusLogo] = useState('');

  const [undoMs, setUndoMs] = useState(10000);
  const [sentLog, setSentLog] = useState([]);

  const lastContactsJson = useRef('');
  const lastCurriculumJson = useRef('');
  const lastTutorsJson = useRef('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const env = await getPublicEnv();
      const cmap = parseCampuses(env.NEXT_PUBLIC_CAMPUSES_JSON);
      setCampuses(cmap);

      let key = ''; if (typeof window !== 'undefined') key = localStorage.getItem('campus_key') || '';
      if (!key && cmap && Object.keys(cmap).length === 1) {
        key = Object.keys(cmap)[0];
        try { localStorage.setItem('campus_key', key); } catch {}
      }
      const conf = cmap[key] || null;

      const cUrl = conf?.contacts || env.NEXT_PUBLIC_CONTACTS_CSV_URL || '';
      const kUrl = conf?.curriculum || env.NEXT_PUBLIC_CURRICULUM_CSV_URL || '';
      const tUrl = conf?.tutors || env.NEXT_PUBLIC_TUTORS_CSV_URL || '';
      const phone = conf?.phone || env.NEXT_PUBLIC_CONTACT_PHONE || '0401 051 838';
      const name = conf?.name || env.NEXT_PUBLIC_CAMPUS_NAME || 'Lesson Feedback';
      const logo = conf?.logo || env.NEXT_PUBLIC_CAMPUS_LOGO_URL || '';

      setCampusKey(key); setCampusName(name); setCampusLogo(logo);
      setContactsUrl(cUrl); setCurriculumUrl(kUrl); setTutorsUrl(tUrl); setContactPhone(phone);
      setRefreshMs(parseInt(env.NEXT_PUBLIC_SHEET_REFRESH_MS || '0', 10) || 0);
      setUndoMs(parseInt(env.NEXT_PUBLIC_UNDO_WINDOW_MS || '10000', 10) || 0);

      if (typeof window !== 'undefined') {
        const savedTutor = localStorage.getItem('tutor_name'); if (savedTutor) setTutorName(savedTutor);
        const persistedLog = localStorage.getItem('sent_log'); if (persistedLog) { try { setSentLog(JSON.parse(persistedLog)); } catch {} }
      }

      setLoading({ contacts: !!cUrl, curriculum: !!kUrl, tutors: !!tUrl });

      await Promise.all([
        cUrl ? loadContacts(cUrl, cancelled) : Promise.resolve(),
        kUrl ? loadCurriculum(kUrl, cancelled) : Promise.resolve(),
        tUrl ? loadTutors(tUrl, cancelled) : Promise.resolve(),
      ]);
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!refreshMs || refreshMs <= 0) return;
    let cancelled = false;
    const tick = async () => {
      if (contactsUrl) await loadContacts(contactsUrl, cancelled, true);
      if (curriculumUrl) await loadCurriculum(curriculumUrl, cancelled, true);
      if (tutorsUrl) await loadTutors(tutorsUrl, cancelled, true);
    };
    const id = setInterval(tick, refreshMs);
    return () => { cancelled = true; clearInterval(id); };
  }, [refreshMs, contactsUrl, curriculumUrl, tutorsUrl]);

  const withCB = (url) => url ? url + (url.includes('?')?'&':'?') + 'cb=' + Date.now() : url;

  async function loadContacts(url, cancelled=false, isRefresh=false) {
    if (!url) return; if (!isRefresh) setLoading(s=>({...s,contacts:true}));
    try { const res = await fetch(withCB(url)); const text = await res.text(); if (cancelled) return;
      const rows = parseCSV(text); const mapped = mapContacts(rows);
      const json = JSON.stringify(mapped); if (json !== lastContactsJson.current) { lastContactsJson.current = json; setContacts(mapped); }
    } catch (e) { console.error('Failed to load contacts', e); } finally { if (!cancelled) setLoading(s=>({...s,contacts:false})); }
  }
  async function loadCurriculum(url, cancelled=false, isRefresh=false) {
    if (!url) return; if (!isRefresh) setLoading(s=>({...s,curriculum:true}));
    try { const res = await fetch(withCB(url)); const text = await res.text(); if (cancelled) return;
      const rows = parseCSV(text); const mapped = mapCurriculum(rows);
      const json = JSON.stringify(mapped); if (json !== lastCurriculumJson.current) { lastCurriculumJson.current = json; setCurriculum(mapped); }
    } catch (e) { console.error('Failed to load curriculum', e); } finally { if (!cancelled) setLoading(s=>({...s,curriculum:false})); }
  }
  async function loadTutors(url, cancelled=false, isRefresh=false) {
    if (!url) return; if (!isRefresh) setLoading(s=>({...s,tutors:true}));
    try { const res = await fetch(withCB(url)); const text = await res.text(); if (cancelled) return;
      const rows = parseCSV(text); const mapped = mapTutors(rows);
      const json = JSON.stringify(mapped); if (json !== lastTutorsJson.current) { lastTutorsJson.current = json; setTutors(mapped); }
    } catch (e) { console.error('Failed to load tutors', e); } finally { if (!cancelled) setLoading(s=>({...s,tutors:false})); }
  }

  useEffect(() => { if (typeof window !== 'undefined') { try { localStorage.setItem('sent_log', JSON.stringify(sentLog)); } catch {} } }, [sentLog]);

  const value = useMemo(() => ({
    contacts, setContacts,
    curriculum, setCurriculum,
    tutors, setTutors,
    tutorName, setTutorName,
    contactPhone, setContactPhone,
    sentLog, setSentLog,
    contactsUrl, setContactsUrl,
    curriculumUrl, setCurriculumUrl,
    tutorsUrl, setTutorsUrl,
    refreshMs, setRefreshMs,
    loading,
    campusKey, setCampusKey,
    campusName, setCampusName,
    campusLogo, setCampusLogo,
    campuses,
    undoMs,
    // expose loaders + utilities for Admin
    loadContacts, loadCurriculum, loadTutors,
    async mergeContactsFrom(url){ await loadContacts(url, false); },
    async replaceContactsFrom(url){ await loadContacts(url, false); },
  }), [contacts, curriculum, tutors, tutorName, contactPhone, sentLog, contactsUrl, curriculumUrl, tutorsUrl, refreshMs, loading, campusKey, campusName, campusLogo, campuses, undoMs]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(){ const ctx = useContext(DataContext); if(!ctx) throw new Error('useData must be used within a DataProvider'); return ctx; }
export function substitute(template,{name,topic,pronounSet}){ return applySubstitutions(template,{name,topic,pronounSet}); }
