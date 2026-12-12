/* rides_screen_pro.js — v8 «Заявки и брони»: счётчик откликов на кнопке «Отклики».
   Заменяет предыдущую версию файла целиком.
   Подключение в index.html (после ride_detail_pro.js):
     <script src="rides_screen_pro.js?v=20261212h"></script>
   Новое: на каждой моей заявке кнопка «Отклики» показывает живое количество
   (ожидают / ждут подтверждения / подтверждены). Есть новые отклики — янтарный
   пульсирующий бейдж; ноль — приглушённый. Счётчики обновляются без перерисовки списка. */
(function () {
    'use strict';

    const CSS = `
    :root{
      --rm-ink:#081a26; --rm-asphalt:#0d2434; --rm-surface:#ffffff; --rm-paper:#f1f6f9;
      --rm-route:#0b6bcb; --rm-deep:#084a8a; --rm-teal:#0e7c86; --rm-green:#16a34a;
      --rm-amber:#f59e0b; --rm-red:#dc2626; --rm-magenta:#d63384; --rm-line:#d7e3ea; --rm-muted:#5b7183;
    }
    #rmProRoot{ font-family:inherit; color:var(--rm-ink); }
    #rmProRoot *{ box-sizing:border-box; }
    .rm-scroll{ scrollbar-width:thin; scrollbar-color:var(--rm-route) #e6eef2; }
    .rm-scroll::-webkit-scrollbar{ width:9px; height:9px; }
    .rm-scroll::-webkit-scrollbar-track{ background:#e6eef2; border-radius:8px; }
    .rm-scroll::-webkit-scrollbar-thumb{ background:linear-gradient(180deg,var(--rm-route),var(--rm-teal)); border-radius:8px; border:2px solid #e6eef2; }
    .rm-scroll::-webkit-scrollbar-thumb:hover{ background:linear-gradient(180deg,var(--rm-deep),var(--rm-teal)); }
    .rm-ocnt{ display:inline-block; min-width:20px; padding:1px 7px; margin-left:7px; border-radius:999px;
      font-size:11.5px; font-weight:800; background:linear-gradient(90deg,var(--rm-route),var(--rm-teal)); color:#fff; vertical-align:middle; }
    .rm-toolbar{ display:flex; flex-wrap:wrap; gap:8px; align-items:center; background:var(--rm-surface);
      border:1px solid var(--rm-line); border-radius:14px; padding:10px; margin:0 0 12px; }
    .rm-search{ flex:1 1 160px; display:flex; align-items:center; gap:6px; background:var(--rm-paper); border:1px solid var(--rm-line);
      border-radius:10px; padding:7px 10px; }
    .rm-search input{ border:0; outline:0; background:transparent; width:100%; font-size:13.5px; color:var(--rm-ink); }
    .rm-chips{ display:flex; gap:6px; flex-wrap:wrap; }
    .rm-chip{ border:1px solid var(--rm-line); background:var(--rm-paper); color:var(--rm-muted); border-radius:999px;
      padding:6px 12px; font-size:12.5px; font-weight:600; cursor:pointer; transition:all .18s; }
    .rm-chip.active{ background:linear-gradient(90deg,var(--rm-route),var(--rm-teal)); border-color:transparent; color:#fff;
      box-shadow:0 2px 8px rgba(11,107,203,.3); }
    .rm-select{ border:1px solid var(--rm-line); background:var(--rm-paper); border-radius:10px; padding:7px 8px; font-size:12.5px;
      color:var(--rm-ink); outline:0; cursor:pointer; }
    .rm-iconbtn{ border:1px solid var(--rm-line); background:var(--rm-paper); border-radius:10px; width:34px; height:34px;
      display:inline-flex; align-items:center; justify-content:center; cursor:pointer; font-size:15px; transition:all .18s; color:var(--rm-deep); }
    .rm-iconbtn:hover{ background:#e2ecf3; transform:translateY(-1px); }
    .rm-iconbtn.on{ background:linear-gradient(135deg,var(--rm-route),var(--rm-teal)); color:#fff; border-color:transparent; }
    .rm-iconbtn.spin .ic{ display:inline-block; animation:rmSpin .7s linear infinite; }
    @keyframes rmSpin{ to{ transform:rotate(360deg); } }
    .rm-week{ margin:16px 2px 8px; font-size:13px; font-weight:700; color:var(--rm-muted); display:flex; align-items:center; gap:8px; }
    .rm-week::after{ content:""; flex:1; height:1px; background:linear-gradient(90deg,var(--rm-line),transparent); }
    .rm-card{ background:var(--rm-surface); border:1px solid var(--rm-line); border-left:5px solid var(--rm-route);
      border-radius:14px; padding:12px 13px; margin-bottom:10px; cursor:pointer;
      transition:box-shadow .18s, transform .18s, opacity .18s; }
    .rm-card:hover{ box-shadow:0 6px 18px rgba(8,74,138,.14); transform:translateY(-1px); }
    .rm-card.rm-in{ animation:rmIn .34s cubic-bezier(.2,.7,.3,1) both; }
    .rm-card.rm-out{ opacity:0; transform:translateY(-6px) scale(.98); }
    @keyframes rmIn{ from{ opacity:0; transform:translateY(9px);} to{ opacity:1; transform:none;} }
    #rmProRoot.compact .rm-card{ padding:9px 11px; margin-bottom:7px; }
    #rmProRoot.compact .rm-note, #rmProRoot.compact .rm-sub{ display:none; }
    .rm-top{ display:flex; align-items:center; gap:10px; }
    .rm-ava{ width:42px; height:42px; border-radius:50%; flex-shrink:0; background:linear-gradient(135deg,var(--rm-deep),var(--rm-teal));
      color:#fff; display:flex; align-items:center; justify-content:center; font-weight:800; font-size:17px;
      background-size:cover; background-position:center; border:2px solid #fff; box-shadow:0 2px 8px rgba(8,26,38,.18); }
    .rm-who{ flex:1; min-width:0; }
    .rm-name{ font-weight:800; font-size:14px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .rm-sub{ font-size:11.5px; color:var(--rm-muted); margin-top:2px; display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
    .rm-stars{ color:var(--rm-amber); letter-spacing:.5px; }
    .rm-badge{ font-size:10px; font-weight:800; letter-spacing:.3px; padding:4px 9px; border-radius:999px; color:#fff; white-space:nowrap; }
    .rm-route{ margin:8px 0 0; font-size:12.5px; font-weight:600; display:grid; gap:3px; }
    .rm-route .k{ font-weight:800; margin-right:5px; }
    .rm-route .a{ color:var(--rm-teal); } .rm-route .b{ color:var(--rm-magenta); }
    .rm-meta{ margin-top:7px; font-size:11.5px; color:var(--rm-muted); display:flex; flex-wrap:wrap; gap:4px 10px; }
    .rm-note{ margin-top:6px; font-size:12px; color:var(--rm-muted); background:var(--rm-paper);
      border-left:3px solid var(--rm-teal); border-radius:8px; padding:5px 8px; }
    .rm-warn{ margin-top:7px; font-size:11.5px; font-weight:700; color:var(--rm-red); }
    .rm-wait{ margin-top:7px; font-size:11.5px; font-weight:700; color:#b45309; background:#fff7e6;
      border:1px solid #f5d9a8; border-radius:8px; padding:5px 8px; }
    .rm-actions{ display:flex; flex-wrap:wrap; gap:7px; margin-top:9px; }
    .rm-btn{ border:0; border-radius:10px; padding:8px 12px; font-size:12px; font-weight:800; cursor:pointer;
      background:linear-gradient(90deg,var(--rm-route),var(--rm-teal)); color:#fff; flex:1;
      box-shadow:0 3px 10px rgba(11,107,203,.28); transition:transform .15s, filter .15s;
      display:inline-flex; align-items:center; justify-content:center; gap:7px; }
    .rm-btn:hover{ transform:translateY(-1px); filter:brightness(1.07); }
    .rm-btn:disabled{ opacity:.55; cursor:not-allowed; transform:none; box-shadow:none; }
    .rm-btn.ghost{ background:var(--rm-paper); color:var(--rm-deep); border:1px solid var(--rm-line); box-shadow:none; }
    .rm-btn.icon{ flex:0 0 36px; padding:8px 0; text-align:center; }
    .rm-btn.danger{ background:linear-gradient(90deg,#b91c1c,var(--rm-red)); }
    .rm-btn.amber{ background:linear-gradient(90deg,#d97706,var(--rm-amber)); }
    .rm-btn.green{ background:linear-gradient(90deg,#15803d,var(--rm-green)); }
    .rm-done{ font-size:12px; font-weight:700; color:var(--rm-green); align-self:center; }
    /* счётчик откликов на кнопке */
    .rm-cnt{ min-width:20px; padding:1px 7px; border-radius:999px; font-size:11px; font-weight:800; line-height:1.5;
      background:#dceaf5; color:var(--rm-deep); transition:all .2s; }
    .rm-cnt.zero{ background:#eef1f4; color:var(--rm-muted); }
    .rm-cnt.hot{ background:linear-gradient(90deg,#d97706,var(--rm-amber)); color:#fff;
      box-shadow:0 0 0 3px rgba(245,158,11,.22); animation:rmPulse 1.6s ease-in-out infinite; }
    @keyframes rmPulse{ 0%,100%{ box-shadow:0 0 0 3px rgba(245,158,11,.22);} 50%{ box-shadow:0 0 0 6px rgba(245,158,11,.10);} }
    .rm-resp-btn.has-new{ border-color:#f5d9a8; background:#fff7e6; color:#b45309; }
    .rm-skel{ height:92px; border-radius:14px; margin-bottom:10px;
      background:linear-gradient(100deg,#e8eef2 40%,#f8fbfd 50%,#e8eef2 60%); background-size:200% 100%; animation:rmSh 1.1s linear infinite; }
    @keyframes rmSh{ to{ background-position:-200% 0; } }
    .rm-empty{ text-align:center; padding:26px 14px; color:var(--rm-muted); }
    .rm-empty .big{ font-size:36px; margin-bottom:8px; }
    .rm-empty h3{ margin:0 0 6px; color:var(--rm-ink); font-size:15px; }
    .rm-empty p{ margin:0 0 12px; font-size:12.5px; line-height:1.5; }
    .rm-err{ background:#fdecec; border:1px solid #f5c2c2; color:#8f1d1d; border-radius:12px; padding:10px 12px; font-size:12.5px;
      display:flex; gap:10px; align-items:center; margin-bottom:10px; }
    .rm-scrim{ position:fixed; inset:0; background:rgba(8,26,38,.55); backdrop-filter:blur(3px);
      opacity:0; pointer-events:none; transition:opacity .25s; z-index:4300; }
    .rm-scrim.open{ opacity:1; pointer-events:auto; }
    .rm-sheet{ position:fixed; left:0; right:0; bottom:0; top:0; background:var(--rm-paper); z-index:4301;
      transform:translateY(102%); transition:transform .32s cubic-bezier(.2,.75,.25,1); display:flex; flex-direction:column; }
    .rm-sheet.open{ transform:none; }
    @media (min-width:820px){ .rm-sheet{ left:auto; width:460px; transform:translateX(102%); box-shadow:-16px 0 50px rgba(8,26,38,.35); } .rm-sheet.open{ transform:none; } }
    .rm-shead{ padding:14px 16px; background:linear-gradient(120deg,var(--rm-asphalt),var(--rm-deep) 45%,var(--rm-teal));
      color:#fff; display:flex; gap:12px; align-items:center; }
    .rm-shead .rm-ava{ width:50px; height:50px; font-size:20px; }
    .rm-shead .nm{ font-size:16px; font-weight:800; }
    .rm-shead .sub{ font-size:12px; opacity:.92; margin-top:3px; }
    .rm-close{ margin-left:auto; border:0; background:rgba(255,255,255,.18); color:#fff; width:33px; height:33px; border-radius:10px; cursor:pointer; }
    .rm-sbody{ flex:1; overflow-y:auto; padding:14px 16px 20px; }
    .rm-sec{ background:#fff; border:1px solid var(--rm-line); border-radius:13px; padding:12px 13px; margin-bottom:11px; }
    .rm-sec h4{ margin:0 0 8px; font-size:12px; letter-spacing:.3px; text-transform:uppercase; color:var(--rm-muted); }
    .rm-kv{ display:flex; gap:10px; padding:6px 0; border-bottom:1px dashed var(--rm-line); font-size:13px; }
    .rm-kv:last-child{ border-bottom:0; }
    .rm-kv .k{ width:110px; flex-shrink:0; color:var(--rm-muted); }
    .rm-kv .v{ flex:1; font-weight:600; word-break:break-word; }
    .rm-sactions{ padding:12px 16px calc(12px + env(safe-area-inset-bottom)); background:#fff; border-top:1px solid var(--rm-line); display:flex; gap:8px; flex-wrap:wrap; }
    .rm-banner{ border-radius:11px; padding:9px 12px; font-size:12.5px; font-weight:700; margin-bottom:11px; }
    .rm-banner.ok{ background:#e9f8ef; border:1px solid #bfe8cd; color:#15803d; }
    .rm-banner.warn{ background:#fff7e6; border:1px solid #f5d9a8; color:#b45309; }
    .rm-banner.info{ background:#e8f2ff; border:1px solid #bcd8f7; color:var(--rm-deep); }
    .rm-stepper{ display:flex; align-items:center; gap:8px; }
    .rm-stepper button{ width:30px; height:30px; border-radius:9px; border:1px solid var(--rm-line); background:#fff; color:var(--rm-deep); font-weight:800; cursor:pointer; }
    .rm-stepper b{ min-width:22px; text-align:center; }
    .rm-toasts{ position:fixed; left:50%; transform:translateX(-50%); bottom:calc(var(--nav-height,64px) + 14px); z-index:4400;
      display:flex; flex-direction:column; gap:8px; width:min(420px,92%); pointer-events:none; }
    .rm-toast{ pointer-events:auto; display:flex; align-items:center; gap:10px; color:#fff; border-radius:12px; padding:11px 14px;
      font-size:13px; font-weight:600; box-shadow:0 8px 26px rgba(8,26,38,.35); animation:rmIn .25s both; }
    .rm-toast.ok{ background:linear-gradient(90deg,#15803d,var(--rm-green)); }
    .rm-toast.info{ background:linear-gradient(90deg,var(--rm-deep),var(--rm-route)); }
    .rm-toast.warn{ background:linear-gradient(90deg,#b45309,var(--rm-amber)); }
    .rm-toast.err{ background:linear-gradient(90deg,#991b1b,var(--rm-red)); }
    .rm-toast button{ margin-left:auto; border:0; background:rgba(255,255,255,.22); color:#fff; font-weight:800; font-size:12px;
      padding:6px 10px; border-radius:8px; cursor:pointer; }
    `;
    const stEl = document.createElement('style'); stEl.textContent = CSS; document.head.appendChild(stEl);

    /* ================= состояние ================= */
    const S = {
        view: localStorage.getItem('rmRidesView') === 'history' ? 'history' : 'now',
        filter: 'all', sort: 'date_desc', q: '', compact: false, grouped: true,
        rides: [], matches: [], me: null, responded: new Set(), resp: new Map(),
        firstLoad: true, error: null, initData: '', sheetKey: null, seats: 1, busy: false,
        interval: null, loadTimer: null, loading: false
    };
    const RESP_TTL = 20000;
    const FINAL = ['COMPLETED', 'NO_SHOW_PASSENGER', 'NO_SHOW_DRIVER'];
    const LIVE_MATCH = ['PENDING', 'CONFIRMING', 'CONFIRMED', 'DISPUTED'];
    const $ = id => document.getElementById(id);
    const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const now = () => new Date();
    const fmtDT = d => d ? new Date(d).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
    const roleEmoji = r => r === 'DRIVER' ? '🚗' : '🚶';
    const roleRu = r => r === 'DRIVER' ? 'водитель' : 'пассажир';
    const opposite = r => r === 'DRIVER' ? 'PASSENGER' : 'DRIVER';
    const stars = r => '★'.repeat(Math.round(r || 0)) + '☆'.repeat(5 - Math.round(r || 0));
    function relTime(d) { if (!d) return 'время не указано';
        const ms = new Date(d) - Date.now(), abs = Math.abs(ms), h = Math.floor(abs / 3600e3), m = Math.round((abs % 3600e3) / 60e3);
        const t = h > 0 ? `${h} ч ${m} мин` : `${m} мин`;
        return ms > 0 ? 'через ' + t : t + ' назад'; }
    const departurePassed = d => d && d.departureTime &&
        now() > new Date(new Date(d.departureTime).getTime() + (d.timeFlexibilityMinutes != null ? d.timeFlexibilityMinutes : 30) * 60000);
    const STATUS = {
        ACTIVE: { t: 'АКТИВНА', c: 'linear-gradient(90deg,#15803d,#16a34a)', e: '#16a34a' },
        MATCHED: { t: 'ЕСТЬ БРОНЬ', c: 'linear-gradient(90deg,#084a8a,#0b6bcb)', e: '#0b6bcb' },
        COMPLETED: { t: 'СОСТОЯЛАСЬ', c: 'linear-gradient(90deg,#475569,#64748b)', e: '#64748b' },
        CANCELLED: { t: 'ОТМЕНЕНА', c: 'linear-gradient(90deg,#991b1b,#dc2626)', e: '#dc2626' },
        EXPIRED: { t: 'ИСТЕКЛА', c: 'linear-gradient(90deg,#b45309,#f59e0b)', e: '#f59e0b' },
        PENDING: { t: 'ОЖИДАЕТ', c: 'linear-gradient(90deg,#b45309,#f59e0b)', e: '#f59e0b' },
        CONFIRMING: { t: 'ЖДЁТ ПОДТВ.', c: 'linear-gradient(90deg,#084a8a,#0b6bcb)', e: '#0b6bcb' },
        CONFIRMED: { t: 'ПОДТВЕРЖДЕНА', c: 'linear-gradient(90deg,#15803d,#16a34a)', e: '#16a34a' },
        NO_SHOW_PASSENGER: { t: 'ПАСС. НЕ ПРИШЁЛ', c: 'linear-gradient(90deg,#991b1b,#dc2626)', e: '#dc2626' },
        NO_SHOW_DRIVER: { t: 'ВОД. НЕ ВЫЕХАЛ', c: 'linear-gradient(90deg,#991b1b,#dc2626)', e: '#dc2626' },
        DISPUTED: { t: 'СПОР', c: 'linear-gradient(90deg,#6d28d9,#7c3aed)', e: '#7c3aed' },
        REJECTED: { t: 'ОТКЛОНЕНА', c: 'linear-gradient(90deg,#991b1b,#dc2626)', e: '#dc2626' }
    };
    const st = s => STATUS[s] || { t: s || '—', c: 'linear-gradient(90deg,#475569,#64748b)', e: '#64748b' };
    const ava = (name, url) => { const ch = esc((name || '?').trim().charAt(0).toUpperCase());
        const safe = url && /^[a-zA-Z0-9\-._~:/?#[\]@!$&*+,;=%]+$/.test(url);
        return `<div class="rm-ava" ${safe ? `style="background-image:url(${url})"` : ''}>${safe ? '' : ch}</div>`; };
    const priceTxt = p => p == null ? '' : (window.formatPrice ? window.formatPrice(p) : p + ' BYN');
    const addrCache = new Map();
    function addr(lat, lon) { const key = lat.toFixed(4) + ',' + lon.toFixed(4);
        if (addrCache.has(key)) return Promise.resolve(addrCache.get(key));
        const p = (window.reverseGeocodeShort ? window.reverseGeocodeShort(lat, lon) : Promise.resolve(key))
            .then(a => { addrCache.set(key, a); return a; }).catch(() => key);
        addrCache.set(key, '📍 …'); return p; }
    const addrNow = (lat, lon) => addrCache.get(lat.toFixed(4) + ',' + lon.toFixed(4)) || '📍 …';

    function initData() { if (S.initData) return S.initData;
        const tg = window.Telegram && window.Telegram.WebApp;
        if (tg && tg.initData) S.initData = tg.initData; return S.initData; }
    async function ensureInit() { if (initData()) return true;
        const uid = localStorage.getItem('ridemateTestUser'); if (!uid) return false;
        try { const r = await fetch('/debug/init-data?userId=' + uid + '&firstName=Test');
            if (r.ok) { S.initData = (await r.json()).initData; return true; } } catch (e) {}
        return false; }
    async function api(path, opts) { await ensureInit();
        const o = Object.assign({}, opts);
        o.headers = Object.assign({ 'X-Telegram-Init-Data': initData() }, (opts && opts.headers) || {});
        if (o.body && typeof o.body !== 'string') { o.body = JSON.stringify(o.body); o.headers['Content-Type'] = 'application/json'; }
        const r = await fetch(path, o);
        if (!r.ok) throw new Error(((await r.text()) || ('HTTP ' + r.status)).replace(/["{}]/g, '').slice(0, 160));
        const t = await r.text(); return t ? JSON.parse(t) : null; }
    function myTg() { if (S.me && S.me.telegramId) return S.me.telegramId;
        const tg = window.Telegram && window.Telegram.WebApp;
        if (tg && tg.initDataUnsafe && tg.initDataUnsafe.user) return tg.initDataUnsafe.user.id;
        return Number(localStorage.getItem('ridemateTestUser')) || 0; }
    const myRole = () => (S.me && S.me.role) || 'PASSENGER';
    const active = () => { const s = $('myRidesScreen'); return !!(s && s.classList.contains('active')); };
    const keyOf = it => it.kind + ':' + it.d.id;

    /* ================= счётчики откликов по моим заявкам ================= */
    async function refreshRespCounts(force) {
        const ids = S.rides.map(r => r.id);
        await Promise.all(ids.map(async id => {
            const c = S.resp.get(id);
            if (!force && c && Date.now() - c.ts < RESP_TTL) return;
            try {
                const ms = await api('/api/matches/for-request?rideRequestId=' + id) || [];
                const cnt = { pending: 0, confirming: 0, confirmed: 0, completed: 0, total: 0, ts: Date.now() };
                ms.forEach(m => {
                    cnt.total++;
                    if (m.status === 'PENDING') cnt.pending++;
                    else if (m.status === 'CONFIRMING') cnt.confirming++;
                    else if (m.status === 'CONFIRMED') cnt.confirmed++;
                    else if (FINAL.includes(m.status)) cnt.completed++;
                });
                cnt.active = cnt.pending + cnt.confirming + cnt.confirmed;
                S.resp.set(id, cnt);
            } catch (e) { /* заявка недоступна — пропускаем */ }
        }));
        updateRespBadges();
    }
    function respCountFor(rideId) {
        const c = S.resp.get(rideId);
        if (!c) return { n: 0, hot: false, known: false };
        const n = S.view === 'history' ? c.total : c.active;
        return { n, hot: S.view === 'now' && c.pending > 0, known: true };
    }
    function respBadgeHtml(rideId) {
        const r = respCountFor(rideId);
        const cls = !r.known ? 'rm-cnt zero' : (r.n === 0 ? 'rm-cnt zero' : (r.hot ? 'rm-cnt hot' : 'rm-cnt'));
        return `<span class="${cls}" data-cnt>${r.known ? r.n : '…'}</span>`;
    }
    function updateRespBadges() {
        document.querySelectorAll('.rm-resp-btn').forEach(btn => {
            const id = Number(btn.dataset.ride);
            const r = respCountFor(id);
            const chip = btn.querySelector('[data-cnt]');
            if (chip) {
                chip.textContent = r.known ? r.n : '…';
                chip.className = !r.known ? 'rm-cnt zero' : (r.n === 0 ? 'rm-cnt zero' : (r.hot ? 'rm-cnt hot' : 'rm-cnt'));
            }
            btn.classList.toggle('has-new', r.hot);
            const c = S.resp.get(id);
            btn.title = c ? `Ожидают: ${c.pending} · ждут подтверждения: ${c.confirming} · подтверждены: ${c.confirmed}` : 'Загружаем отклики…';
        });
    }

    /* ================= загрузка ================= */
    async function load(silent) {
        if (S.loading) return;
        S.loading = true;
        if (!silent && S.firstLoad) render();
        await ensureInit();
        const [rR, mR, uR, nR] = await Promise.allSettled([
            api('/api/rides/my?all=true'), api('/api/matches/my'), api('/api/users/me'), api('/api/matches/notifications')
        ]);
        if (uR.status === 'fulfilled' && uR.value) S.me = uR.value;
        if (rR.status === 'fulfilled') S.rides = rR.value || [];
        else if (!S.rides.length) S.error = 'Не удалось загрузить заявки: ' + (rR.reason && rR.reason.message);
        if (mR.status === 'fulfilled') S.matches = mR.value || [];
        if (nR.status === 'fulfilled' && nR.value) S.responded = new Set(nR.value.respondedRideIds || []);
        const have = new Set(S.matches.map(m => m.rideRequestId));
        const missing = [...S.responded].filter(id => !have.has(id)).slice(0, 12);
        for (const id of missing) {
            try { const d = await api('/api/rides/' + id);
                S.matches.push({ id: 'syn-' + id, rideRequestId: id, status: 'PENDING', _synthetic: true,
                    seats: d.availableSeats ?? d.passengerCount ?? 1, ownerName: d.ownerName, ownerTelegramId: d.ownerTelegramId,
                    ownerRating: d.ownerRating, ownerTripCount: d.ownerTripCount, ownerPhotoUrl: d.ownerPhotoUrl,
                    fromLat: d.fromLat, fromLon: d.fromLon, toLat: d.toLat, toLon: d.toLon, departureTime: d.departureTime,
                    timeFlexibilityMinutes: d.timeFlexibilityMinutes, pricePerSeat: d.pricePerSeat, note: d.note, hasReviewed: false });
            } catch (e) {}
        }
        S.matches.forEach(m => { if (FINAL.includes(m.status) || m.status === 'REJECTED') S.responded.delete(m.rideRequestId); });
        S.loading = false; S.firstLoad = false;
        render();
        refreshRespCounts(false);
    }
    function refresh() { clearTimeout(S.loadTimer); S.loadTimer = setTimeout(() => load(true), 350); }
    function refreshNow() { clearTimeout(S.loadTimer); load(true); }

    /* ================= выборки ================= */
    function nowItems() {
        const my = myTg();
        const rides = S.rides.filter(r => r.status === 'ACTIVE' || r.status === 'MATCHED')
            .map(r => ({ kind: 'ride', d: r, date: new Date(r.departureTime || r.createdAt || 0) }));
        const matches = S.matches.filter(m => LIVE_MATCH.includes(m.status) && m.ownerTelegramId !== my)
            .map(m => ({ kind: 'match', d: m, date: new Date(m.departureTime || m.createdAt || 0) }));
        return rides.concat(matches);
    }
    function historyItems() {
        const rides = S.rides.filter(r => r.status === 'COMPLETED')
            .map(r => ({ kind: 'ride', d: r, date: new Date(r.departureTime || r.createdAt || 0) }));
        const matches = S.matches.filter(m => FINAL.includes(m.status))
            .map(m => ({ kind: 'match', d: m, date: new Date(m.departureTime || m.createdAt || 0) }));
        return rides.concat(matches);
    }
    function applyTools(items) {
        let out = items.slice();
        if (S.filter === 'rides') out = out.filter(i => i.kind === 'ride');
        if (S.filter === 'matches') out = out.filter(i => i.kind === 'match');
        if (S.q) { const q = S.q.toLowerCase();
            out = out.filter(i => { const d = i.d;
                return [d.fromAddress, d.toAddress, d.note, d.ownerName, d.responderName, d.ownerUsername, d.contactUsername]
                    .filter(Boolean).join(' ').toLowerCase().includes(q); }); }
        const prio = { CONFIRMED: 0, MATCHED: 1, CONFIRMING: 2, PENDING: 3, ACTIVE: 4, DISPUTED: 5, COMPLETED: 6, NO_SHOW_PASSENGER: 7, NO_SHOW_DRIVER: 7 };
        out.sort((a, b) => {
            if (S.sort === 'date_asc') return a.date - b.date;
            if (S.sort === 'status') return (prio[a.d.status] ?? 9) - (prio[b.d.status] ?? 9) || b.date - a.date;
            return b.date - a.date;
        });
        return out;
    }
    function weekKey(d) { const x = new Date(d); const day = x.getDay();
        x.setDate(x.getDate() - day + (day === 0 ? -6 : 1)); x.setHours(0, 0, 0, 0); return x.toISOString().slice(0, 10); }
    function weekLabel(k) { const diff = Math.floor((now() - new Date(k)) / 864e5);
        if (diff <= 0) return 'Эта неделя'; if (diff <= 7) return 'Прошлая неделя'; if (diff <= 14) return '2 недели назад';
        return new Date(k).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }); }

    /* ================= карточки ================= */
    function sigOf(it) {
        const d = it.d;
        const rc = S.resp.get(d.id);
        return [d.status, d.seats, d.availableSeats, d.passengerCount, d.pricePerSeat, d.departureTime,
            d.timeFlexibilityMinutes, d.note, d.ownerRating, d.ownerTripCount, d.hasReviewed,
            !!d._synthetic, S.responded.has(d.rideRequestId ?? d.id), it.kind,
            rc ? rc.active + '/' + rc.total : '-'].join('|');
    }
    function cardHtml(it) {
        const d = it.d, isRide = it.kind === 'ride';
        const meta = st(d.status);
        const name = isRide ? ('Моя заявка · я ' + roleRu(d.role)) : (d.ownerName || 'Попутчик');
        const rating = isRide ? null : (d.ownerRating ? Number(d.ownerRating) : null);
        const trips = isRide ? null : (d.ownerTripCount || 0);
        const sub = isRide
            ? (d.role === 'DRIVER' ? '🚗 Вы водитель — ищете пассажиров' : '🚶 Вы пассажир — ищете водителя')
            : ('🤝 ' + roleEmoji(myRole()) + ' вы — ' + roleRu(myRole()) + ', ' + roleEmoji(opposite(myRole())) + ' ' + (d.ownerName || 'партнёр') + ' — ' + roleRu(opposite(myRole())));
        const seats = isRide ? (d.role === 'DRIVER' ? (d.availableSeats ?? '—') + ' мест' : (d.passengerCount ?? '—') + ' пасс.')
            : (d.seats ?? 1) + ' мест';
        const sent = !isRide && S.responded.has(d.rideRequestId);
        const overdue = !isRide && d.status === 'CONFIRMED' && departurePassed(d);
        const rc = isRide ? S.resp.get(d.id) : null;
        const respLine = isRide && rc && rc.active > 0
            ? `<div class="rm-wait">🔔 Отклики: ${rc.pending ? rc.pending + ' новых' : ''}${rc.pending && (rc.confirming + rc.confirmed) ? ' · ' : ''}${rc.confirming ? rc.confirming + ' ждут подтв.' : ''}${rc.confirming && rc.confirmed ? ' · ' : ''}${rc.confirmed ? rc.confirmed + ' подтв.' : ''}</div>`
            : '';
        return `
          <div class="rm-top">${isRide ? `<div class="rm-ava">${roleEmoji(d.role)}</div>` : ava(d.ownerName, d.ownerPhotoUrl)}
            <div class="rm-who"><div class="rm-name">${esc(name)}</div>
              <div class="rm-sub">${rating ? `<span class="rm-stars">${stars(rating)}</span> ${rating.toFixed(1)}` : (isRide ? '' : 'нет оценок')}
                ${trips != null ? `<span>· ${trips} поездок</span>` : ''}</div></div>
            <span class="rm-badge" style="background:${meta.c}">${meta.t}</span></div>
          <div class="rm-sub" style="margin-top:6px;">${esc(sub)}</div>
          <div class="rm-route"><div><span class="k a">🅰</span><span class="rm-from">${esc(addrNow(d.fromLat, d.fromLon))}</span></div>
            <div><span class="k b">🅱</span><span class="rm-to">${esc(addrNow(d.toLat, d.toLon))}</span></div></div>
          <div class="rm-meta"><span>🕒 ${fmtDT(d.departureTime)} · <span class="rm-rel">${relTime(d.departureTime)}</span></span>
            <span>💺 ${seats}</span>${d.pricePerSeat != null ? `<span>💰 ${esc(priceTxt(d.pricePerSeat))}</span>` : ''}
            ${d._synthetic ? '<span>⏳ синхронизация…</span>' : ''}</div>
          ${d.note ? `<div class="rm-note">💬 ${esc(d.note)}</div>` : ''}
          ${respLine}
          ${overdue ? '<div class="rm-warn">⏰ Время поездки прошло — отметьте исход, чтобы завершить бронь.</div>' : ''}
          ${!isRide && d.status === 'CONFIRMED' && !overdue ? '<div class="rm-wait">🤝 Бронь подтверждена. После поездки отметьте исход — откроется отзыв.</div>' : ''}
          ${sent && d.status === 'PENDING' ? '<div class="rm-wait">⏳ Отклик отправлен — ждём решения владельца.</div>' : ''}
          <div class="rm-actions"></div>`;
    }
    function fillAddresses(el, it) {
        const d = it.d;
        addr(d.fromLat, d.fromLon).then(a => { const e = el.querySelector('.rm-from'); if (e && e.textContent !== a) e.textContent = a; });
        addr(d.toLat, d.toLon).then(a => { const e = el.querySelector('.rm-to'); if (e && e.textContent !== a) e.textContent = a; });
    }
    function respButton(d, ghost) {
        const b = document.createElement('button');
        b.className = 'rm-btn' + (ghost ? ' ghost' : '') + ' rm-resp-btn';
        b.dataset.ride = d.id;
        b.innerHTML = 'Отклики ' + respBadgeHtml(d.id);
        b.onclick = e => { e.stopPropagation(); window.openResponsesForRide && window.openResponsesForRide(d.id); };
        return b;
    }
    function buildActions(act, it) {
        act.innerHTML = '';
        const d = it.d, isRide = it.kind === 'ride';
        const btn = (label, cls, fn, disabled) => { const b = document.createElement('button');
            b.className = 'rm-btn' + (cls ? ' ' + cls : ''); b.textContent = label;
            if (disabled) b.disabled = true; else b.onclick = e => { e.stopPropagation(); fn(); };
            act.appendChild(b); return b; };
        const done = t => { const s = document.createElement('span'); s.className = 'rm-done'; s.textContent = t; act.appendChild(s); };
        btn('ℹ️ Детали', 'ghost', () => openSheet(it));
        if (isRide) {
            if (d.status === 'ACTIVE') {
                btn('✏️ Изменить', '', () => window.startEditRide && window.startEditRide(d));
                act.appendChild(respButton(d, true));
                if (!departurePassed(d)) btn('Отменить', 'danger', () => cancelRide(d));
            } else if (d.status === 'MATCHED') {
                if (d.acceptedMatchId) btn('💬 Чат', '', () => { window.switchScreen('chatsScreen'); window.openChat(d.acceptedMatchId); });
                act.appendChild(respButton(d, true));
            } else if (d.status === 'COMPLETED') {
                act.appendChild(respButton(d, true));
                if (d.hasReviewed) done('✅ Отзыв оставлен');
                else btn('⭐ Оставить отзыв', 'amber', () => leaveReview(d.id));
            }
            updateRespBadges();
            return;
        }
        if (d.status === 'PENDING') { btn('Отменить отклик', 'danger', () => cancelMatch(d)); return; }
        if (d.status === 'CONFIRMING') {
            btn('✅ Подтвердить', 'green', () => confirmMatch(d));
            if (!departurePassed(d)) btn('Отменить', 'danger', () => cancelMatch(d));
            return;
        }
        if (d.status === 'CONFIRMED') {
            btn('💬 Чат', '', () => { window.switchScreen('chatsScreen'); window.openChat(d.id, d.ownerName); });
            if (!departurePassed(d)) { btn('Отменить', 'danger', () => cancelMatch(d)); return; }
            const iAmDriver = myRole() === 'DRIVER';
            btn('✅ Состоялась', 'green', () => outcome(d, 'COMPLETED'));
            btn(iAmDriver ? '⚠️ Пасс. не пришёл' : '⚠️ Вод. не выехал', 'amber',
                () => outcome(d, iAmDriver ? 'NO_SHOW_PASSENGER' : 'NO_SHOW_DRIVER'));
            return;
        }
        if (FINAL.includes(d.status)) {
            btn('💬 Чат', '', () => { window.switchScreen('chatsScreen'); window.openChat(d.id, d.ownerName); });
            if (d.hasReviewed) done('✅ Отзыв оставлен');
            else btn('⭐ Оставить отзыв', 'amber', () => leaveReview(d.rideRequestId));
            return;
        }
        if (d.status === 'DISPUTED') done('⚖️ Спор на модерации');
    }
    function makeCard(it) {
        const el = document.createElement('div');
        el.className = 'rm-card rm-in';
        el.style.borderLeftColor = st(it.d.status).e;
        el.innerHTML = cardHtml(it);
        buildActions(el.querySelector('.rm-actions'), it);
        fillAddresses(el, it);
        el.addEventListener('click', ev => { if (!ev.target.closest('button')) openSheet(it); });
        el.addEventListener('animationend', () => { el.classList.remove('rm-in'); el.style.animation = 'none'; }, { once: true });
        return el;
    }
    function updateCard(rec, it) {
        const sig = sigOf(it);
        const el = rec.el;
        if (rec.sig !== sig) {
            rec.sig = sig;
            el.style.borderLeftColor = st(it.d.status).e;
            el.innerHTML = cardHtml(it);
            buildActions(el.querySelector('.rm-actions'), it);
            fillAddresses(el, it);
        } else {
            const rel = el.querySelector('.rm-rel');
            const t = relTime(it.d.departureTime);
            if (rel && rel.textContent !== t) rel.textContent = t;
        }
        el._item = it;
    }

    /* ================= согласованный рендер ================= */
    const cards = new Map();
    const headers = new Map();
    function render() {
        const root = ensureRoot(); if (!root) return;
        root.classList.toggle('compact', S.compact);
        syncToolbar();
        const banner = $('rmBanner');
        const errHtml = S.error ? `<div class="rm-err">⚠️ ${esc(S.error)}<button class="rm-btn ghost" style="margin-left:auto;flex:0 0 auto;" onclick="RideMateRidesPro.refresh()">Повторить</button></div>` : '';
        if (banner.innerHTML !== errHtml) banner.innerHTML = errHtml;
        const box = $('rmList');
        if (S.firstLoad && S.loading && !S.rides.length && !S.matches.length) {
            if (!box.querySelector('.rm-skel')) box.innerHTML = '<div class="rm-skel"></div><div class="rm-skel"></div><div class="rm-skel"></div>';
            return;
        }
        const items = applyTools(S.view === 'now' ? nowItems() : historyItems());
        const scrollTop = box.scrollTop;
        const pageY = window.scrollY;
        if (!items.length) {
            cards.clear(); headers.clear();
            const emptyHtml = S.view === 'now'
                ? `<div class="rm-empty"><div class="big">🎉</div><h3>Нет активных поездок</h3><p>Создайте заявку или откликнитесь на попутчика — бронь появится здесь сразу после отклика.</p><button class="rm-btn" style="max-width:220px;margin:0 auto;" onclick="switchScreen('createScreen')">➕ Создать заявку</button></div>`
                : `<div class="rm-empty"><div class="big">📜</div><h3>История пуста</h3><p>Завершённые поездки и закрытые брони появятся здесь после отчёта о поездке.</p></div>`;
            if (box.dataset.empty !== (S.view + S.filter + S.q)) { box.innerHTML = emptyHtml; box.dataset.empty = S.view + S.filter + S.q; }
            box.scrollTop = scrollTop;
            return;
        }
        delete box.dataset.empty;
        const desired = [];
        const wantedKeys = new Set();
        const wantedWeeks = new Set();
        const pushCard = it => {
            const key = keyOf(it); wantedKeys.add(key);
            let rec = cards.get(key);
            if (!rec) { rec = { el: makeCard(it), sig: sigOf(it) }; cards.set(key, rec); rec.el._item = it; }
            else updateCard(rec, it);
            desired.push(rec.el);
        };
        if (S.view === 'history' && S.grouped) {
            const weeks = {};
            items.forEach(i => { const k = weekKey(i.date); (weeks[k] = weeks[k] || []).push(i); });
            Object.keys(weeks).sort((a, b) => new Date(b) - new Date(a)).forEach(k => {
                wantedWeeks.add(k);
                let h = headers.get(k);
                if (!h) { h = document.createElement('div'); h.className = 'rm-week'; headers.set(k, h); }
                const label = weekLabel(k);
                if (h.textContent !== label) h.textContent = label;
                desired.push(h);
                weeks[k].forEach(pushCard);
            });
        } else items.forEach(pushCard);
        for (const [key, rec] of [...cards]) {
            if (!wantedKeys.has(key)) { cards.delete(key); const el = rec.el; el.classList.add('rm-out'); setTimeout(() => el.remove(), 190); }
        }
        for (const [k, h] of [...headers]) if (!wantedWeeks.has(k)) { headers.delete(k); h.remove(); }
        const current = Array.from(box.children).filter(n => !n.classList.contains('rm-out') && !n.classList.contains('rm-skel'));
        let same = current.length === desired.length;
        if (same) for (let i = 0; i < desired.length; i++) if (current[i] !== desired[i]) { same = false; break; }
        if (!same) {
            box.querySelectorAll('.rm-skel').forEach(n => n.remove());
            const cur = Array.from(box.children).filter(n => !n.classList.contains('rm-out'));
            for (let i = 0; i < desired.length; i++) if (cur[i] !== desired[i]) box.insertBefore(desired[i], cur[i] || null);
        }
        box.scrollTop = scrollTop;
        if (Math.abs(window.scrollY - pageY) > 2) window.scrollTo(0, pageY);
        updateCounts();
        updateRespBadges();
        if (S.sheetKey) refreshSheet();
    }
    function updateCounts() {
        const cn = $('rmCntNow'), ch = $('rmCntHist');
        const n = nowItems().length, h = historyItems().length;
        if (cn && cn.textContent !== String(n)) cn.textContent = n;
        if (ch && ch.textContent !== String(h)) ch.textContent = h;
    }

    /* ================= мутации ================= */
    function toast(text, type, undoFn) {
        let box = $('rmToasts');
        if (!box) { box = document.createElement('div'); box.id = 'rmToasts'; box.className = 'rm-toasts'; document.body.appendChild(box); }
        const t = document.createElement('div'); t.className = 'rm-toast ' + (type || 'info');
        t.innerHTML = '<span>' + esc(text) + '</span>';
        if (undoFn) { const b = document.createElement('button'); b.textContent = 'Вернуть';
            b.onclick = () => { t.remove(); undoFn(); }; t.appendChild(b); }
        box.appendChild(t);
        setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; setTimeout(() => t.remove(), 320); }, undoFn ? 6500 : 3200);
    }
    function confirmSheet(title, text, okLabel, fn) {
        let m = $('rmConfirm');
        if (!m) { m = document.createElement('div'); m.id = 'rmConfirm'; m.className = 'rm-scrim'; m.style.zIndex = 4500;
            m.innerHTML = '<div style="margin:auto;background:#fff;border-radius:16px;padding:18px;max-width:340px;width:92%;box-shadow:0 20px 60px rgba(8,26,38,.4);"><h4 style="margin:0 0 8px;font-size:15.5px;"></h4><p style="margin:0 0 14px;font-size:13px;color:var(--rm-muted);line-height:1.5;"></p><div style="display:flex;gap:8px;justify-content:flex-end;"><button class="rm-btn ghost" data-x style="flex:0 0 auto;">Отмена</button><button class="rm-btn danger" data-ok style="flex:0 0 auto;"></button></div></div>';
            m.style.display = 'flex'; m.style.alignItems = 'center'; m.style.justifyContent = 'center';
            document.body.appendChild(m);
            m.querySelector('[data-x]').onclick = () => m.classList.remove('open');
            m.addEventListener('click', e => { if (e.target === m) m.classList.remove('open'); });
        }
        m.querySelector('h4').textContent = title; m.querySelector('p').textContent = text;
        const ok = m.querySelector('[data-ok]'); ok.textContent = okLabel;
        ok.onclick = () => { m.classList.remove('open'); fn(); };
        m.classList.add('open');
    }
    function afterMutation() { refreshNow(); refreshRespCounts(true);
        if (window.loadNearbyRides) window.loadNearbyRides();
        if (window.loadMatchNotifications) window.loadMatchNotifications(); }
    function cancelRide(d) {
        if (departurePassed(d)) { toast('Время выезда прошло — отмена недоступна.', 'warn'); return; }
        confirmSheet('Отменить заявку?', 'Отклики партнёров закроются, заявка исчезнет из поиска.', 'Отменить', () => {
            const payload = { role: d.role, fromLat: d.fromLat, fromLon: d.fromLon, toLat: d.toLat, toLon: d.toLon,
                departureTime: d.departureTime, passengerCount: d.passengerCount, availableSeats: d.availableSeats,
                note: d.note, timeFlexibilityMinutes: d.timeFlexibilityMinutes, pricePerSeat: d.pricePerSeat,
                waypoints: (d.waypoints || []).map(w => ({ lat: w.lat, lon: w.lon, name: w.name })) };
            S.rides = S.rides.filter(r => r.id !== d.id); S.resp.delete(d.id); render();
            api('/api/rides/' + d.id + '/cancel', { method: 'PUT' })
                .then(() => { toast('Заявка отменена', 'ok', () => api('/api/rides', { method: 'POST', body: payload })
                    .then(() => { toast('Заявка восстановлена', 'ok'); afterMutation(); })
                    .catch(e => { toast(e.message, 'err'); afterMutation(); })); afterMutation(); })
                .catch(e => { toast(e.message, 'err'); afterMutation(); });
        });
    }
    function cancelMatch(d) {
        if (departurePassed(d)) { toast('Время выезда прошло — отмена недоступна. Отметьте исход.', 'warn'); return; }
        confirmSheet('Отменить бронь?', 'Место вернётся владельцу, обе стороны получат уведомление.', 'Отменить', () => {
            S.matches = S.matches.filter(m => m.id !== d.id); S.responded.delete(d.rideRequestId); render();
            api('/api/matches/' + d.id + '/cancel', { method: 'PUT' })
                .then(() => { toast('Бронь отменена', 'ok', () => api('/api/matches/' + d.rideRequestId + '/respond?seats=' + (d.seats || 1), { method: 'POST' })
                    .then(() => { toast('Отклик отправлен снова', 'ok'); afterMutation(); })
                    .catch(e => { toast(e.message, 'err'); afterMutation(); })); afterMutation(); })
                .catch(e => { toast(e.message, 'err'); afterMutation(); });
        });
    }
    function confirmMatch(d) {
        const m = S.matches.find(x => x.id === d.id); if (m) m.status = 'CONFIRMED'; render();
        api('/api/matches/' + d.id + '/confirm', { method: 'PUT' })
            .then(() => { toast('Бронь подтверждена — контакты в чате', 'ok'); afterMutation(); })
            .catch(e => { toast(e.message, 'err'); afterMutation(); });
    }
    function outcome(d, code) {
        const labels = { COMPLETED: 'Поездка состоялась', NO_SHOW_PASSENGER: 'Пассажир не пришёл', NO_SHOW_DRIVER: 'Водитель не выехал' };
        confirmSheet(labels[code] + '?', 'Исход зафиксируется после подтверждения второй стороной. Затем откроется отзыв.', 'Подтвердить', () => {
            api('/api/matches/' + d.id + '/outcome?outcome=' + code, { method: 'PUT' })
                .then(() => { toast('Исход зафиксирован', 'ok'); afterMutation(); })
                .catch(e => { toast(e.message, /завершена|отметили|подтверждённой/i.test(e.message) ? 'info' : 'err'); afterMutation(); });
        });
    }
    function leaveReview(rideId) {
        api('/api/reviews/counterparty/' + rideId)
            .then(id => { if (window.openReviewModal) window.openReviewModal(rideId, Number(id)); else toast('Модалка отзыва недоступна', 'warn'); })
            .catch(e => toast(e.message, 'err'));
    }

    /* ================= drawer ================= */
    function ensureSheet() { if ($('rmSheet')) return;
        const sc = document.createElement('div'); sc.className = 'rm-scrim'; sc.id = 'rmScrim';
        const sh = document.createElement('div'); sh.className = 'rm-sheet'; sh.id = 'rmSheet';
        sh.innerHTML = `<div class="rm-shead" id="rmSHead"></div><div class="rm-sbody rm-scroll" id="rmSBody"></div><div class="rm-sactions" id="rmSActions"></div>`;
        document.body.appendChild(sc); document.body.appendChild(sh);
        sc.onclick = closeSheet;
        document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); }); }
    function closeSheet() { const s = $('rmScrim'), sh = $('rmSheet');
        if (s) s.classList.remove('open'); if (sh) sh.classList.remove('open'); S.sheetKey = null; }
    function findItem(key) { return nowItems().concat(historyItems()).find(i => keyOf(i) === key) || null; }
    function openSheet(it) { ensureSheet(); S.sheetKey = keyOf(it); S.seats = 1;
        $('rmScrim').classList.add('open'); $('rmSheet').classList.add('open');
        paintSheet(it, true); }
    function refreshSheet() { const it = findItem(S.sheetKey);
        if (!it) { closeSheet(); return; }
        paintSheet(it, false); }
    function paintSheet(it, force) {
        const d = it.d, isRide = it.kind === 'ride';
        const head = $('rmSHead');
        const headHtml = `${isRide ? `<div class="rm-ava">${roleEmoji(d.role)}</div>` : ava(d.ownerName, d.ownerPhotoUrl)}
          <div style="flex:1;min-width:0;"><div class="nm">${esc(isRide ? 'Моя заявка #' + d.id : (d.ownerName || 'Попутчик'))}</div>
          <div class="sub">${st(d.status).t} · ${isRide ? roleRu(d.role) : roleRu(opposite(myRole()))}</div></div>
          <button class="rm-close" onclick="RideMateRidesPro.close()">✕</button>`;
        if (force || head.innerHTML !== headHtml) head.innerHTML = headHtml;
        const rc = isRide ? S.resp.get(d.id) : null;
        const rows = [
            ['Статус', st(d.status).t],
            ['Откуда', addrNow(d.fromLat, d.fromLon)], ['Куда', addrNow(d.toLat, d.toLon)],
            ['Выезд', fmtDT(d.departureTime) + ' · ' + relTime(d.departureTime)],
            ['Окно', '±' + (d.timeFlexibilityMinutes != null ? d.timeFlexibilityMinutes : 30) + ' мин'],
            [isRide && d.role === 'DRIVER' ? 'Свободно мест' : 'Мест', isRide ? (d.role === 'DRIVER' ? (d.availableSeats ?? '—') : (d.passengerCount ?? '—')) : (d.seats ?? 1)],
            ['Цена', d.pricePerSeat != null ? priceTxt(d.pricePerSeat) + ' за место' : 'по договорённости'],
            ['Комментарий', d.note || '—']
        ];
        if (isRide && rc) rows.push(['Отклики', `${rc.active} активных${rc.pending ? ' · ' + rc.pending + ' новых' : ''}${rc.completed ? ' · ' + rc.completed + ' завершённых' : ''}`]);
        if (!isRide) rows.push(['Партнёр', (d.ownerName || '—') + (d.contactUsername ? ' · @' + d.contactUsername : '')],
            ['Рейтинг партнёра', d.ownerRating ? '⭐ ' + Number(d.ownerRating).toFixed(1) + ' · ' + (d.ownerTripCount || 0) + ' поездок' : 'нет оценок']);
        const body = $('rmSBody');
        const html = `<div class="rm-sec"><h4>🧭 Поездка</h4>${rows.map(r =>
            `<div class="rm-kv"><span class="k">${esc(r[0])}</span><span class="v">${esc(r[1])}</span></div>`).join('')}</div>`;
        const sig = sigOf(it);
        if (force || body.dataset.sig !== sig) {
            const st0 = body.scrollTop;
            body.innerHTML = html; body.dataset.sig = sig; body.scrollTop = st0;
            addr(d.fromLat, d.fromLon).then(() => { if (S.sheetKey === keyOf(it)) paintSheet(it, false); });
            addr(d.toLat, d.toLon).then(() => { if (S.sheetKey === keyOf(it)) paintSheet(it, false); });
            const act = $('rmSActions'); act.innerHTML = '';
            if (isRide && d.status === 'ACTIVE' && d.role === 'DRIVER' && (d.availableSeats || 1) > 1) {
                const stp = document.createElement('span'); stp.className = 'rm-stepper';
                stp.innerHTML = `<button onclick="RideMateRidesPro.seats(-1)">−</button><b id="rmSeats">${S.seats}</b><button onclick="RideMateRidesPro.seats(1)">+</button>`;
                act.appendChild(stp);
            }
            buildActions(act, it);
        }
        updateRespBadges();
    }

    /* ================= toolbar / root ================= */
    function ensureRoot() {
        let root = $('rmProRoot'); const list = $('myRidesList'); if (!list) return null;
        if (!root) {
            root = document.createElement('div'); root.id = 'rmProRoot';
            list.parentNode.insertBefore(root, list);
            root.innerHTML = `
              <div class="rm-toolbar">
                <label class="rm-search">🔍<input id="rmQ" placeholder="Адрес, имя, комментарий…" autocomplete="off"></label>
                <div class="rm-chips"><button class="rm-chip" data-f="all">Все</button><button class="rm-chip" data-f="rides">Мои заявки</button><button class="rm-chip" data-f="matches">Мои отклики</button></div>
                <select class="rm-select" id="rmSort"><option value="date_desc">Сначала новые</option><option value="date_asc">Сначала старые</option><option value="status">По статусу</option></select>
                <button class="rm-iconbtn" id="rmDensity" title="Компактно"><span class="ic">🗜</span></button>
                <button class="rm-iconbtn" id="rmGroup" title="Группировать по неделям"><span class="ic">🗓</span></button>
                <button class="rm-iconbtn" id="rmRefresh" title="Обновить"><span class="ic">🔄</span></button>
              </div><div id="rmBanner"></div><div id="rmList" class="rm-scroll"></div>`;
            $('rmQ').oninput = e => { S.q = e.target.value.trim(); render(); };
            root.querySelectorAll('.rm-chip').forEach(c => c.onclick = () => { S.filter = c.dataset.f; render(); });
            $('rmSort').onchange = e => { S.sort = e.target.value; render(); };
            $('rmDensity').onclick = () => { S.compact = !S.compact; render(); };
            $('rmGroup').onclick = () => { S.grouped = !S.grouped; render(); };
            $('rmRefresh').onclick = e => { const b = e.currentTarget; b.classList.add('spin'); refreshNow(); refreshRespCounts(true); setTimeout(() => b.classList.remove('spin'), 600); };
            list.style.display = 'none';
        }
        const tn = $('tabNow'), th = $('tabHistory');
        if (tn && !tn.dataset.rmPro) { tn.dataset.rmPro = '1'; tn.onclick = () => setView('now');
            if (!tn.querySelector('.rm-ocnt')) tn.insertAdjacentHTML('beforeend', '<span class="rm-ocnt" id="rmCntNow">0</span>'); }
        if (th && !th.dataset.rmPro) { th.dataset.rmPro = '1'; th.onclick = () => setView('history');
            if (!th.querySelector('.rm-ocnt')) th.insertAdjacentHTML('beforeend', '<span class="rm-ocnt" id="rmCntHist">0</span>'); }
        const sub = $('nowSubTabs'); if (sub) sub.classList.add('hidden');
        return root;
    }
    function setView(v) { S.view = v; localStorage.setItem('rmRidesView', v); render(); refresh(); refreshRespCounts(false); }
    function syncToolbar() {
        const tn = $('tabNow'), th = $('tabHistory');
        if (tn) tn.classList.toggle('active-tab', S.view === 'now');
        if (th) th.classList.toggle('active-tab', S.view === 'history');
        const d = $('rmDensity'), g = $('rmGroup');
        if (d) d.classList.toggle('on', S.compact);
        if (g) g.classList.toggle('on', S.grouped);
        document.querySelectorAll('#rmProRoot .rm-chip').forEach(c => c.classList.toggle('active', c.dataset.f === S.filter));
        const q = $('rmQ'); if (q && document.activeElement !== q && q.value !== S.q) q.value = S.q;
        const so = $('rmSort'); if (so && so.value !== S.sort) so.value = S.sort;
    }

    /* ================= интеграция ================= */
    function hookMutations() {
        if (window.__rmRidesHooked) return; window.__rmRidesHooked = true;
        const wrap = (obj, name) => { const orig = obj && obj[name]; if (typeof orig !== 'function') return;
            obj[name] = async function (...a) { const r = await orig.apply(this, a); setTimeout(() => { refresh(); refreshRespCounts(true); }, 350); return r; }; };
        wrap(window, 'respondToRide'); wrap(window, 'reportOutcome'); wrap(window, 'cancelMyRide');
        wrap(window, 'submitReview'); wrap(window, 'selectRole');
        wrap(window, 'renderResponsesList'); wrap(window, 'reloadResponses'); wrap(window, 'loadResponsesForRide');
        if (window.RideDetailPro) wrap(window.RideDetailPro, 'respond');
        window.addEventListener('focus', () => { if (active()) { refresh(); refreshRespCounts(false); } });
        document.addEventListener('visibilitychange', () => { if (!document.hidden && active()) { refresh(); refreshRespCounts(false); } });
        window.addEventListener('ridemate:mutated', () => { refresh(); refreshRespCounts(true); });
    }
    window.switchRidesTab = v => setView(v === 'history' ? 'history' : 'now');
    window.loadNowView = () => { S.view = 'now'; render(); refresh(); };
    window.loadHistoryView = () => { S.view = 'history'; render(); refresh(); };
    window.loadMyRides = () => { render(); refresh(); };
    window.RideMateRidesPro = {
        refresh: refreshNow, close: closeSheet, state: S,
        seats: d => { const it = findItem(S.sheetKey); const max = (it && it.d.availableSeats) || 1;
            S.seats = Math.min(max, Math.max(1, S.seats + d)); const e = $('rmSeats'); if (e) e.textContent = S.seats; }
    };
    (function boot() {
        hookMutations();
        render();
        load(false);
        if (S.interval) clearInterval(S.interval);
        S.interval = setInterval(() => { if (active() && !document.hidden) { load(true); refreshRespCounts(false); } }, 20000);
    })();
})();