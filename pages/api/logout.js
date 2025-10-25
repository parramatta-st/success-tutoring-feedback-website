
export default function handler(req, res) {
  const isProd = process.env.NODE_ENV === 'production' || !!process.env.VERCEL;
  res.setHeader('Set-Cookie', [
    `auth=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isProd?'; Secure':''}`,
    `tutorName=; Path=/; SameSite=Lax; Max-Age=0${isProd?'; Secure':''}`,
    `campusKey=; Path=/; SameSite=Lax; Max-Age=0${isProd?'; Secure':''}`,
  ]);
  res.status(200).json({ ok: true });
}
