
import nodemailer from 'nodemailer';

const recent = new Map();
const WINDOW_MS = parseInt(process.env.DUPLICATE_WINDOW_MS || '60000', 10);

function parseCookie(header) {
  const out = {}; if (!header) return out;
  header.split(';').forEach(p => { const i=p.indexOf('='); if (i>-1) out[p.slice(0,i).trim()] = decodeURIComponent(p.slice(i+1).trim()); });
  return out;
}
function getCampusKey(req, bodyKey) {
  const c = (req.cookies && (req.cookies.campusKey || req.cookies['campusKey'])) || parseCookie(req.headers?.cookie||'')['campusKey'];
  return bodyKey || c || '';
}
function getCampusMailer(key) {
  const raw = process.env.CAMPUS_MAIL_JSON || process.env.CAMPUS_MAILERS_JSON || '';
  if (!raw) return null;
  try {
    const map = JSON.parse(raw);
    const rec = map[key];
    if (!rec) return null;
    const user = rec.user || rec.MAIL_USER || rec.email;
    const pass = rec.pass || rec.MAIL_PASS || rec.appPassword;
    const replyTo = rec.replyTo || rec.REPLY_TO || user;
    if (user && pass) return { user, pass, replyTo };
  } catch {}
  return null;
}

function resolvePronounSet(pronounsRaw, genderRaw) {
  const norm = (s) => (s || '').trim().toLowerCase();
  let p = norm(pronounsRaw);
  const g = norm(genderRaw);
  if (!p) {
    if (g === 'male' || g === 'm' || g === 'boy' || g === 'man') p = 'he/him';
    else if (g === 'female' || g === 'f' || g === 'girl' || g === 'woman' || g === 'lady') p = 'she/her';
  }
  if (!p) p = 'they/them';
  const parts = p.split(/[\s,;/]+/).filter(Boolean);
  let primary = parts[0];
  if (primary === 'she') return { subject:'she', object:'her', possAdj:'her', poss:'hers', refl:'herself', be:'is', have:'has', do:'does' };
  if (primary === 'he') return { subject:'he', object:'him', possAdj:'his', poss:'his', refl:'himself', be:'is', have:'has', do:'does' };
  return { subject:'they', object:'them', possAdj:'their', poss:'theirs', refl:'themselves', be:'are', have:'have', do:'do' };
}
function capFirst(s){ return s? s.charAt(0).toUpperCase()+s.slice(1):s; }
function replaceTokenAll(text, token, value){
  return (text||'').replaceAll(`{${token}}`, value).replaceAll(`{${capFirst(token)}}`, capFirst(value));
}
function applySubstitutions(template, { name, topic, p }) {
  let out = template || '';
  if (!out) return out;
  out = replaceTokenAll(out, 'name', name || '');
  out = replaceTokenAll(out, 'topic', topic || '');
  out = replaceTokenAll(out, 'they', p.subject);
  out = replaceTokenAll(out, 'them', p.object);
  out = replaceTokenAll(out, 'their', p.possAdj);
  out = replaceTokenAll(out, 'theirs', p.poss);
  out = replaceTokenAll(out, 'themself', p.refl);
  out = replaceTokenAll(out, 'is_are', p.be);
  out = replaceTokenAll(out, 'has_have', p.have);
  out = replaceTokenAll(out, 'does_do', p.do);
  return out;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { to, studentFirstName, subjectName, strandName, lesson, body, year, topic, tutorName, contactPhone, pronouns, gender, campusName, campusKey, subjectLine } = req.body || {};
  if (!to || !studentFirstName || !subjectName || !strandName || !lesson || !body) {
    return res.status(400).json({ error: 'Missing fields' });
  }

  const dupKey = `${to}__${subjectName}__${strandName}__${lesson}`;
  const now = Date.now();
  if (recent.has(dupKey) && now - recent.get(dupKey) < WINDOW_MS) {
    return res.status(429).json({ error: 'Duplicate send detected. Please wait a moment.' });
  }
  recent.set(dupKey, now);
  setTimeout(() => { recent.delete(dupKey); }, WINDOW_MS);

  const key = getCampusKey(req, campusKey);
  const campusMailer = getCampusMailer(key);
  const user = campusMailer?.user || process.env.MAIL_USER;
  const pass = campusMailer?.pass || process.env.MAIL_PASS;
  const replyTo = (campusMailer?.replyTo) || (process.env.REPLY_TO || user);
  if (!user || !pass) return res.status(500).json({ error: 'MAIL_USER/MAIL_PASS not configured (or campus creds missing)' });

  const num = String(lesson).replace(/[^0-9]/g, '') || String(lesson);
  const subject = subjectLine || `${studentFirstName} – ${subjectName} • ${strandName} • Lesson ${num}`;

  const p = resolvePronounSet(pronouns, gender);
  const substituted = applySubstitutions(body || '', { name: studentFirstName, topic, p });
  const lines = substituted.split(/\r?\n/);
  const ensureLine = (label, value) => { if (!value) return; const present = lines.some(l => l.toLowerCase().includes(label.toLowerCase())); if (!present) lines.splice(lines.length, 0, `${label}: ${value}`); };
  if (year) ensureLine('Year focus', year);
  if (tutorName) ensureLine('Tutor', tutorName);
  const campus = campusName || process.env.NEXT_PUBLIC_CAMPUS_NAME || 'Success Tutoring';
  const hasKindRegards = lines.some(l => l.toLowerCase().includes('kind regards'));
  if (!hasKindRegards) { lines.push('', 'Kind regards,', campus); }
  else { const idx = lines.findIndex(l => l.toLowerCase().includes('kind regards')); if (idx >= 0 && (idx+1>=lines.length || !new RegExp(campus,'i').test(lines[idx+1]))) lines.splice(idx+1, 0, campus); }
  if (contactPhone) { const phoneLine = `If you have any queries, feel free to contact us on ${contactPhone}.`; if (!lines.some(l => l.includes(contactPhone))) lines.push(phoneLine); }
  const finalBody = lines.join('\n');

  try {
    const transporter = nodemailer.createTransport({ service: 'gmail', auth: { user, pass } });
    const fromName = campus || 'Success Tutoring';
    const result = await transporter.sendMail({ from: `${fromName} <${user}>`, to, replyTo, subject, text: finalBody });

    const webhook = process.env.SENT_LOG_WEBHOOK_URL;
    if (webhook) {
      try {
        const payload = {
          timestamp: new Date().toISOString(),
          campusKey: key, campusName: campus,
          tutorName, studentFirstName, parentEmail: to,
          year, subject: subjectName, strand: strandName, lesson, topic, subjectLine: subject,
          messageId: result.messageId,
        };
        await fetch(webhook, { method: 'POST', headers: { 'Content-Type':'application/json' }, body: JSON.stringify(payload) });
      } catch (e) { console.error('Webhook failed', e); }
    }

    res.status(200).json({ ok: true, id: result.messageId });
  } catch (e) {
    console.error('Mailer error', e);
    res.status(500).json({ error: 'Failed to send email' });
  }
}
