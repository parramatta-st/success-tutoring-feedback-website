
function hash(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return String(h >>> 0);
}

export default function handler(req, res) {
  const isProd = process.env.NODE_ENV === 'production' || !!process.env.VERCEL;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { password, tutorName, campusKey } = req.body || {};

  let expected = '';
  const mapJson = process.env.TUTOR_PASSWORDS_JSON || '';
  if (mapJson) { try { const map = JSON.parse(mapJson); expected = map[campusKey] || ''; } catch {} }
  if (!expected) expected = process.env.TUTOR_PASSWORD || '';

  if (!expected) return res.status(500).json({ error: 'TUTOR_PASSWORD or TUTOR_PASSWORDS_JSON not configured' });
  if (password !== expected) return res.status(401).json({ error: 'Invalid password' });

  const val = hash(expected);
  res.setHeader('Set-Cookie', [
    `auth=${val}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${isProd?'; Secure':''}`,
    `tutorName=${encodeURIComponent(tutorName||'')}; Path=/; SameSite=Lax; Max-Age=31536000${isProd?'; Secure':''}`,
    `campusKey=${encodeURIComponent(campusKey||'')}; Path=/; SameSite=Lax; Max-Age=31536000${isProd?'; Secure':''}`,
  ]);
  res.status(200).json({ ok: true });
}
