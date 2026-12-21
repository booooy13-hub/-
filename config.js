/* ใส่ค่าจาก Supabase: Project Settings > API
   ใส่ได้เฉพาะ "Project URL" และ "anon public key" เท่านั้น
   ห้ามใส่ service_role key ลงในไฟล์นี้เด็ดขาด (ไฟล์นี้เปิดดูได้โดยทุกคน) */
window.CLASSGAME_CONFIG = {
  SUPABASE_URL: 'https://YOUR-PROJECT-ID.supabase.co',
  SUPABASE_ANON_KEY: 'YOUR-ANON-PUBLIC-KEY',
  // โดเมนสมมติที่ใช้ต่อท้ายชื่อผู้ใช้ (นักเรียนไม่ต้องมีอีเมลจริง)
  // ถ้าสมัครแล้วขึ้นว่าอีเมลไม่ถูกต้อง ให้เปลี่ยนเป็นโดเมนอื่น
  EMAIL_DOMAIN: 'classgame.school'
};
