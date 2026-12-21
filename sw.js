/* ล้าง service worker และแคชของเวอร์ชันเก่า (เวอร์ชันนี้ไม่ใช้โหมดออฟไลน์ เพราะต้องต่อฐานข้อมูลตลอด) */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) await caches.delete(k);
    await self.registration.unregister();
    const cs = await self.clients.matchAll({ type: 'window' });
    cs.forEach(c => { try { c.navigate(c.url); } catch (e) { /* ignore */ } });
  })());
});
