/* يصل التطبيق بخادم Google بدل الخادم المحلي، دون تغيير في app.js: يعترض طلبات /api فقط.
   مفتاح الجهاز يُحفظ كمفتاح لا يمكن استخراجه، ورمز الجلسة لا يعمل دون توقيعه. لا تُحفظ أي بيانات أطباء أو مناوبات على الجهاز. */
(() => {
  if (top !== self) { document.documentElement.hidden = true; throw new Error('frame'); }
  const real = window.fetch.bind(window), URL_ = 'https://script.google.com/macros/s/' + window.ROTA_SERVER + '/exec', enc = new TextEncoder(); let skew = 0, seen = 0; const base = new Map(); // رقم نسخة آخر عرض لكل صفحة، لكشف تعارض الحفظ
  const shown = p => { let q = p.split('?')[0], n = null; while (q.length > 4) { if (base.has(q)) { n = base.get(q); break; } q = q.replace(/\/[^/]*$/, ''); } return n ?? base.get('/api/bootstrap') ?? 0; };
  const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  /* ---------- مخزن الجهاز ---------- */
  let dbp; const db = () => dbp ||= new Promise((ok, no) => { const r = indexedDB.open('rota-guide-google-test', 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onsuccess = () => ok(r.result); r.onerror = () => { dbp = null; no(r.error); }; }), mem = {};
  const get = async k => { try { const d = await db(); return await new Promise((ok, no) => { const r = d.transaction('k').objectStore('k').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); } catch { return mem[k]; } };
  const put = async (k, v) => { mem[k] = v; try { const d = await db(); await new Promise((ok, no) => { const t = d.transaction('k', 'readwrite'); v == null ? t.objectStore('k').delete(k) : t.objectStore('k').put(v, k); t.oncomplete = ok; t.onerror = () => no(t.error); }); } catch { /* تصفح خاص: يبقى في الذاكرة حتى الإغلاق */ } };
  /* ---------- إرسال موقّع ---------- */
  async function send(m, p, b, wait, s) {
    const dev = await get('dev'), k = await get('tok'), r = { v: 1, m, p, b: b ?? null, ua: navigator.userAgent, t: Date.now() + skew };
    if (dev) { r.d = dev.id; r.n = b64(crypto.getRandomValues(new Uint8Array(16))); r.k = k || null; r.s = m === 'GET' ? 0 : s; r.g = b64(await crypto.subtle.sign('HMAC', dev.key, enc.encode([1, r.t, r.n, m, p, r.k || '', r.s || 0, hex(await crypto.subtle.digest('SHA-256', enc.encode(r.b || '')))].join('\n')))); }
    const a = await real(URL_, { method: 'POST', body: JSON.stringify(r), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, credentials: 'omit', cache: 'no-store', redirect: 'follow', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(wait) });
    return { o: JSON.parse(await a.text()), k };
  }
  const nap = ms => new Promise(r => setTimeout(r, ms));
  async function ask(m, p, b) {
    let o, k, err; const s = shown(p), wait = m === 'GET' ? 30000 : 60000;
    // يعاد الإرسال فقط حين لم يُنفذ شيء: قراءة تعذرت، أو خادم مشغول، أو ساعة جهاز غير مضبوطة. الحفظ الذي انقطع رده لا يُكرر تلقائيًا
    for (let i = 0; i < 4; i++) {
      try { ({ o, k } = await send(m, p, b, wait, s)); err = null; } catch (e) { err = e; if (m !== 'GET' || i > 1 || !navigator.onLine) throw e; await nap(700 * (i + 1)); continue; }
      if (o.e === 'clock' && i < 2) { skew = o.now - Date.now(); continue; } if (o.e === 'busy') { await nap(800 * (i + 1) + Math.random() * 600); continue; } break;
    }
    if (err) throw err;
    if (o.dev) await put('dev', { id: o.dev.id, key: await crypto.subtle.importKey('raw', enc.encode(o.dev.key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']) });
    // رد متأخر برمز قديم لا يمسح رمزًا أحدث
    if ('tok' in o && (o.tok || (await get('tok')) === k)) await put('tok', o.tok || null);
    return o;
  }
  const MSG = { busy: [503, 'الخادم مشغول الآن. حاول بعد لحظات'], setup: [503, 'لم يكتمل إعداد الخادم بعد'], engine: [503, 'تعذر تشغيل الخادم. حاول بعد قليل'], clock: [400, 'وقت الجهاز غير صحيح. اضبط الساعة ثم أعد المحاولة'], replay: [409, 'سبق تنفيذ هذا الطلب'], conflict: [409, 'عدّل مستخدم آخر هذا السجل بعد فتحك له، فلم يُحفظ تعديلك. حُدّثت البيانات، راجعها ثم أعد التعديل'] };
  const json = (st, o) => new Response(typeof o === 'string' ? o : JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json' } });
  window.fetch = async (u, opt = {}) => {
    if (typeof u !== 'string' || !u.startsWith('/api/')) return real(u, opt);
    if (!window.ROTA_SERVER) return json(503, { error: 'لم يُربط الموقع بالخادم بعد' });
    const m = opt.method || 'GET'; let b = opt.body;
    if (u.startsWith('/api/import')) { try { if (b.size > 15 * 2 ** 20) return json(413, { error: 'حجم الملف أكبر من المسموح (15 م.ب)' }); b = await (await import('./pdf-reader.js')).read(await b.arrayBuffer()); } catch (e) { if (/fetch|import|load/i.test(e.message)) throw e; return json(422, { error: e.message }); } }
    if (u === '/api/device-status') { const d = seen + Math.min(6000, EVERY * 6) - Date.now(); if (d > 0) await nap(d); seen = Date.now(); }
    const o = await ask(m, u, b);
    // عند التعارض تُغلق النافذة لتظهر الرسالة والبيانات الأحدث
    if (o.e === 'conflict') setTimeout(() => { document.querySelector('dialog[open]')?.close(); live?.onmessage?.({ data: '9e15' }); }, 50);
    if (o.e) { const [st, t] = MSG[o.e] || [500, 'حدث خطأ في الخادم']; return json(st, { error: t }); }
    if (m === 'GET' && o.st === 200) base.set(u.split('?')[0], o.ep); if (o.b64) return new Response(Uint8Array.from(atob(o.b64), c => c.charCodeAt(0)), { headers: { 'Content-Type': o.type, 'X-Name': o.name || '' } });
    return json(o.st, o.b);
  };
  /* ---------- التحديث بين الأجهزة: سؤال خفيف بدل البث المباشر ---------- */
  let live = null; const EVERY = window.ROTA_PING || 20000;
  window.EventSource = class {
    constructor() { live?.close(); live = this; this.readyState = 1; this.l = {}; this.used = Date.now(); this.pend = null; this.vis = () => { this.used = Date.now(); if (!document.hidden) this.go(); }; this.act = () => { const idle = Date.now() - this.used > 6e5; this.used = Date.now(); if (idle) this.go(); }; document.addEventListener('visibilitychange', this.vis); addEventListener('pointerdown', this.act); this.plan(); }
    addEventListener(n, f) { this.l[n] = f; }
    plan() { clearTimeout(this.t); if (this.readyState === 1) this.t = setTimeout(() => this.go(), Date.now() - this.used > 6e5 ? EVERY * 6 : EVERY); } // بعد 10 دقائق دون لمس يقل السؤال
    async go() {
      if (this.busy || this.readyState !== 1) return; clearTimeout(this.t); if (document.hidden) return this.plan(); this.busy = true;
      try { const o = await ask('GET', '/api/ping'); if (this.readyState !== 1) return; if (o.st === 401) { this.l.bye?.({ data: '0' }); return; } if (o.st === 200) { this.onmessage?.({ data: String(o.rev) }); if (this.pend != null && o.pend > this.pend) this.l.device?.({ data: '1' }); this.pend = o.pend; } } catch { /* انقطاع عابر: السؤال التالي يعيد المحاولة */ } finally { this.busy = false; this.plan(); }
    }
    close() { this.readyState = 2; clearTimeout(this.t); document.removeEventListener('visibilitychange', this.vis); removeEventListener('pointerdown', this.act); }
  };
})();
