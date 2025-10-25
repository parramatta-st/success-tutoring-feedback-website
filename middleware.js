
import { NextResponse } from 'next/server';

function hash(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return String(h >>> 0);
}

export function middleware(req) {
  try {
    const url = req.nextUrl.clone();
    const pathname = url.pathname || '/';

    if (
      pathname.startsWith('/login') ||
      pathname.startsWith('/api') ||
      pathname.startsWith('/_next') ||
      pathname.startsWith('/favicon') ||
      pathname.startsWith('/logo') ||
      pathname === '/styles.css'
    ) return NextResponse.next();

    const campusKey = req.cookies.get('campusKey')?.value || '';
    const auth = req.cookies.get('auth')?.value || '';

    let expected = '';
    const mapJson = process.env.TUTOR_PASSWORDS_JSON;
    if (mapJson) { try { const map = JSON.parse(mapJson); if (campusKey && map[campusKey]) expected = map[campusKey]; } catch {} }
    if (!expected) expected = process.env.TUTOR_PASSWORD || '';

    const expectedHash = expected ? hash(expected) : '';
    const ok = expectedHash && auth && auth === expectedHash;
    if (!ok) { url.pathname = '/login'; return NextResponse.redirect(url); }
    return NextResponse.next();
  } catch {
    return NextResponse.next();
  }
}

export const config = { matcher: ['/((?!_next/|favicon.ico|favicon.png|logo.svg|logo.png).*)'] };
