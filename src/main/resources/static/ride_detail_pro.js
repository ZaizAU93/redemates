/* ride_detail_pro.js — v6 «Карта: люди рядом + роль и диагностика».
   Заменяет предыдущую версию файла ЦЕЛИКОМ.
   Подключение в index.html (после ride_mate_app.js, до rides_screen_pro.js):
     <script src="ride_mate_app.js?v=20261212k"></script>
     <script src="ride_detail_pro.js?v=20261212k"></script>
     <script src="ride_mate_launch_fix.js?v=20261212k"></script>
     <script src="rides_screen_pro.js?v=20261212k"></script>
   Исправляет «водитель не видит пассажира»: в тест-режиме роль пользователя
   синхронизируется с назначением (Вася=водитель, Мария=пассажир), а пустой список
   объясняет направление поиска и предлагает сменить роль / создать заявку / засеять данные. */
(function () {
    'use strict';

    const CSS = `
    :root{
      --rd-ink:#081a26; --rd-asphalt:#0d2434; --rd-surface:#ffffff; --rd-paper:#f1f6f9;
      --rd-route:#0b6bcb; --rd-deep:#084a8a; --rd-teal:#0e7c86; --rd-green:#16a34a;
      --rd-amber:#f59e0b; --rd-red:#dc2626; --rd-magenta:#d63384; --rd-line:#d7e3ea; --rd-muted:#5b7183;
    }
    .rd-scroll{ scrollbar-width:thin; scrollbar-color:var(--rd-route) #e6eef2; }
    .rd-scroll::-webkit-scrollbar{ width:9px; height:9px; }
    .rd-scroll::-webkit-scrollbar-track{ background:#e6eef2; border-radius:8px; }
    .rd-scroll::-webkit-scrollbar-thumb{ background:linear-gradient(180deg,var(--rd-route),var(--rd-teal)); border-radius:8px; border:2px solid #e6eef2; }
    .rd-scroll::-webkit-scrollbar-thumb:hover{ background:linear-gradient(180deg,var(--rd-deep),var(--rd-teal)); }
    .rd-mapctl{ display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-top:9px; padding-top:9px;
      border-top:1px dashed var(--rd-line); }
    .rd-ctl{ display:inline-flex; align-items:center; gap:5px; border:1px solid var(--rd-line); background:var(--rd-paper);
      color:var(--rd-deep); border-radius:9px; padding:5px 9px; font-size:11.5px; font-weight:700; cursor:pointer;
      transition:all .16s; line-height:1.2; }
    .rd-ctl:hover{ background:#e2ecf3; transform:translateY(-1px); }
    .rd-ctl.on{ background:linear-gradient(90deg,var(--rd-route),var(--rd-teal)); color:#fff; border-color:transparent;
      box-shadow:0 2px 8px rgba(11,107,203,.28); }
    .rd-ctl.role{ background:linear-gradient(90deg,#15803d,var(--rd-green)); color:#fff; border-color:transparent; }
    .rd-ctl.role.driver{ background:linear-gradient(90deg,var(--rd-deep),var(--rd-route)); }
    .rd-ctl.spin .ic{ display:inline-block; animation:rdSpin .7s linear infinite; }
    @keyframes rdSpin{ to{ transform:rotate(360deg); } }
    .rd-diag{ margin:8px 12px 0; padding:8px 11px; border-radius:11px; font-size:12px; line-height:1.5;
      background:#e8f2ff; border:1px solid #bcd8f7; color:var(--rd-deep); }
    .rd-diag b{ color:var(--rd-asphalt); }
    .rd-diag .row{ display:flex; flex-wrap:wrap; gap:4px 12px; margin-top:4px; }
    .rd-person{ background:var(--rd-surface); border:1px solid var(--rd-line); border-left:5px solid var(--rd-green);
      border-radius:13px; padding:11px 12px; margin:0 12px 9px; cursor:pointer;
      animation:rdIn .34s cubic-bezier(.2,.7,.3,1) both; transition:box-shadow .18s, transform .18s; }
    .rd-person:hover{ box-shadow:0 6px 18px rgba(8,74,138,.14); transform:translateY(-1px); }
    .rd-person.driver{ border-left-color:var(--rd-route); }
    .rd-person.sent{ border-left-color:#9aa7b1; opacity:.88; }
    @keyframes rdIn{ from{ opacity:0; transform:translateY(9px);} to{ opacity:1; transform:none;} }
    .rd-phead{ display:flex; align-items:center; gap:10px; }
    .rd-ava{ width:42px; height:42px; border-radius:50%; flex-shrink:0; background:linear-gradient(135deg,var(--rd-deep),var(--rd-teal));
      color:#fff; display:flex; align-items:center; justify-content:center; font-weight:800; font-size:17px;
      background-size:cover; background-position:center; border:2px solid #fff; box-shadow:0 2px 8px rgba(8,26,38,.18); }
    .rd-pwho{ flex:1; min-width:0; }
    .rd-pname{ font-weight:800; font-size:14px; color:var(--rd-ink); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .rd-psub{ font-size:11.5px; color:var(--rd-muted); margin-top:2px; display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
    .rd-stars{ color:var(--rd-amber); letter-spacing:.5px; }
    .rd-rolechip{ font-size:10px; font-weight:800; letter-spacing:.3px; padding:4px 8px; border-radius:999px; color:#fff;
      background:linear-gradient(90deg,#15803d,var(--rd-green)); white-space:nowrap; }
    .rd-rolechip.driver{ background:linear-gradient(90deg,var(--rd-deep),var(--rd-route)); }
    .rd-rolechip.sent{ background:linear-gradient(90deg,#64748b,#94a3b8); }
    .rd-route{ margin:8px 0 0; font-size:12.5px; font-weight:600; display:grid; gap:3px; color:var(--rd-ink); }
    .rd-route .k{ font-weight:800; margin-right:5px; }
    .rd-route .a{ color:var(--rd-teal); } .rd-route .b{ color:var(--rd-magenta); }
    .rd-meta{ margin-top:7px; font-size:11.5px; color:var(--rd-muted); display:flex; flex-wrap:wrap; gap:4px 10px; }
    .rd-note{ margin-top:6px; font-size:12px; color:var(--rd-muted); background:var(--rd-paper);
      border-left:3px solid var(--rd-teal); border-radius:8px; padding:5px 8px; }
    .rd-pact{ display:flex; gap:7px; margin-top:9px; }
    .rd-btn{ border:0; border-radius:10px; padding:8px 12px; font-size:12px; font-weight:800; cursor:pointer;
      background:linear-gradient(90deg,var(--rd-route),var(--rd-teal)); color:#fff; flex:1;
      box-shadow:0 3px 10px rgba(11,107,203,.28); transition:transform .15s, filter .15s;
      display:inline-flex; align-items:center; justify-content:center; gap:7px; }
    .rd-btn:hover{ transform:translateY(-1px); filter:brightness(1.07); }
    .rd-btn:disabled{ opacity:.55; cursor:not-allowed; transform:none; box-shadow:none; }
    .rd-btn.ghost{ background:var(--rd-paper); color:var(--rd-deep); border:1px solid var(--rd-line); box-shadow:none; }
    .rd-btn.icon{ flex:0 0 36px; padding:8px 0; text-align:center; }
    .rd-btn.green{ background:linear-gradient(90deg,#15803d,var(--rd-green)); }
    .rd-btn.amber{ background:linear-gradient(90deg,#d97706,var(--rd-amber)); }
    .rd-empty{ text-align:center; padding:22px 14px; color:var(--rd-muted); }
    .rd-empty .big{ font-size:34px; margin-bottom:8px; }
    .rd-empty h3{ margin:0 0 6px; color:var(--rd-ink); font-size:15px; }
    .rd-empty p{ margin:0 0 12px; font-size:12.5px; line-height:1.55; }
    .rd-empty .acts{ display:flex; gap:7px; flex-wrap:wrap; justify-content:center; }
    .rd-empty .acts .rd-btn{ flex:0 1 auto; }
    .rd-popup .leaflet-popup-content-wrapper{ border-radius:15px; box-shadow:0 14px 40px rgba(8,26,38,.28); padding:0; overflow:hidden; }
    .rd-popup .leaflet-popup-content{ margin:0; width:292px !important; }
    .rd-card{ font-family:inherit; color:var(--rd-ink); }
    .rd-head{ display:flex; gap:10px; align-items:center; padding:11px 13px;
      background:linear-gradient(120deg,var(--rd-deep),var(--rd-route) 55%,var(--rd-teal)); color:#fff; }
    .rd-head .rd-ava{ width:38px; height:38px; font-size:16px; border-color:rgba(255,255,255,.6); }
    .rd-head .who{ flex:1; min-width:0; }
    .rd-head .nm{ font-weight:800; font-size:14px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .rd-head .sub{ font-size:11px; opacity:.92; margin-top:2px; }
    .rd-chiprole{ font-size:10px; font-weight:800; padding:4px 8px; border-radius:999px;
      background:rgba(255,255,255,.2); border:1px solid rgba(255,255,255,.4); white-space:nowrap; }
    .rd-body{ padding:11px 13px; background:#fff; }
    .rd-chips{ display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; }
    .rd-chip{ font-size:11px; font-weight:700; padding:4px 8px; border-radius:8px; background:var(--rd-paper);
      border:1px solid var(--rd-line); color:var(--rd-asphalt); }
    .rd-chip.time{ background:#e8f2ff; border-color:#bcd8f7; color:var(--rd-deep); }
    .rd-chip.money{ background:#fdeef6; border-color:#f6c9e0; color:var(--rd-magenta); }
    .rd-chip.seats{ background:#e9f8ef; border-color:#bfe8cd; color:#15803d; }
    .rd-chip.sent{ background:#eef1f4; border-color:#cfd8e0; color:var(--rd-muted); }
    .rd-actions{ display:flex; gap:7px; padding:0 13px 12px; background:#fff; }
    .rd-scrim{ position:fixed; inset:0; background:rgba(8,26,38,.55); backdrop-filter:blur(3px);
      opacity:0; pointer-events:none; transition:opacity .25s; z-index:4300; }
    .rd-scrim.open{ opacity:1; pointer-events:auto; }
    .rd-sheet{ position:fixed; left:0; right:0; bottom:0; top:0; background:var(--rd-paper); z-index:4301;
      transform:translateY(102%); transition:transform .32s cubic-bezier(.2,.75,.25,1); display:flex; flex-direction:column; }
    .rd-sheet.open{ transform:none; }
    @media (min-width:820px){ .rd-sheet{ left:auto; width:470px; transform:translateX(102%); box-shadow:-16px 0 50px rgba(8,26,38,.35); } .rd-sheet.open{ transform:none; } }
    .rd-shead{ padding:14px 16px; background:linear-gradient(120deg,var(--rd-asphalt),var(--rd-deep) 45%,var(--rd-teal));
      color:#fff; display:flex; gap:12px; align-items:center; }
    .rd-shead .rd-ava{ width:50px; height:50px; font-size:20px; }
    .rd-shead .nm{ font-size:16.5px; font-weight:800; }
    .rd-shead .sub{ font-size:12px; opacity:.92; margin-top:3px; }
    .rd-close{ margin-left:auto; border:0; background:rgba(255,255,255,.18); color:#fff; width:33px; height:33px; border-radius:10px; cursor:pointer; }
    .rd-tabs{ display:flex; background:#fff; border-bottom:1px solid var(--rd-line); }
    .rd-tab{ flex:1; border:0; background:transparent; padding:11px 4px; font-size:12.5px; font-weight:800; color:var(--rd-muted); cursor:pointer; position:relative; }
    .rd-tab.on{ color:var(--rd-deep); }
    .rd-tab.on::after{ content:""; position:absolute; left:20%; right:20%; bottom:0; height:3px; border-radius:3px 3px 0 0;
      background:linear-gradient(90deg,var(--rd-route),var(--rd-teal)); }
    .rd-sbody{ flex:1; overflow-y:auto; padding:14px 16px 20px; }
    .rd-sec{ background:#fff; border:1px solid var(--rd-line); border-radius:13px; padding:12px 13px; margin-bottom:11px; }
    .rd-sec h4{ margin:0 0 8px; font-size:12px; letter-spacing:.3px; text-transform:uppercase; color:var(--rd-muted); }
    .rd-kv{ display:flex; gap:10px; padding:6px 0; border-bottom:1px dashed var(--rd-line); font-size:13px; }
    .rd-kv:last-child{ border-bottom:0; }
    .rd-kv .k{ width:108px; flex-shrink:0; color:var(--rd-muted); }
    .rd-kv .v{ flex:1; font-weight:600; word-break:break-word; }
    #rdMap{ height:190px; border-radius:12px; background:#e6eef2; margin-bottom:10px; }
    .rd-stat{ display:flex; gap:8px; margin-top:10px; }
    .rd-stat div{ flex:1; text-align:center; background:var(--rd-paper); border:1px solid var(--rd-line); border-radius:11px; padding:8px 4px; }
    .rd-stat b{ display:block; font-size:16px; color:var(--rd-deep); }
    .rd-stat span{ font-size:10.5px; color:var(--rd-muted); }
    .rd-rev{ border:1px solid var(--rd-line); border-left:4px solid var(--rd-amber); border-radius:11px; padding:9px 11px; margin-bottom:8px; }
    .rd-rev .top{ display:flex; align-items:center; gap:8px; }
    .rd-rev .nm{ font-weight:700; font-size:12.5px; flex:1; }
    .rd-rev .dt{ font-size:10.5px; color:var(--rd-muted); }
    .rd-rev .cm{ font-size:12.5px; margin-top:5px; }
    .rd-select, .rd-textarea{ width:100%; border:1px solid var(--rd-line); border-radius:10px; background:var(--rd-paper);
      padding:8px 10px; font-size:13px; outline:0; font-family:inherit; }
    .rd-textarea{ min-height:70px; resize:vertical; }
    .rd-sactions{ padding:12px 16px calc(12px + env(safe-area-inset-bottom)); background:#fff; border-top:1px solid var(--rd-line); display:flex; gap:8px; flex-wrap:wrap; }
    .rd-banner{ border-radius:11px; padding:9px 12px; font-size:12.5px; font-weight:700; margin-bottom:11px; }
    .rd-banner.ok{ background:#e9f8ef; border:1px solid #bfe8cd; color:#15803d; }
    .rd-banner.warn{ background:#fff7e6; border:1px solid #f5d9a8; color:#b45309; }
    .rd-banner.info{ background:#e8f2ff; border:1px solid #bcd8f7; color:var(--rd-deep); }
    .rd-navs{ display:flex; gap:7px; flex-wrap:wrap; }
    .rd-navs button{ flex:1; border:0; border-radius:10px; padding:8px 6px; color:#fff; font-size:12px; font-weight:800; cursor:pointer; }
    `;
    const stEl = document.createElement('style'); stEl.textContent = CSS; document.head.appendChild(stEl);

    /* ---------- перехват Leaflet ---------- */
    if (window.L && !window.__rmLP) {
        window.__rmLP = true;
        window.__rmMaps = {};
        const om = L.map;
        L.map = function (el, opts) {
            const m = om.call(this, el, opts);
            const id = typeof el === 'string' ? el : (el && el.id) || ('map' + Object.keys(window.__rmMaps).length);
            window.__rmMaps[id] = m;
            return m;
        };
    }
    const mainMap = () => (window.__rmMaps && window.__rmMaps['mainMap']) || null;

    /* ---------- утилиты ---------- */
    const $ = id => document.getElementById(id);
    const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const BOT = 'ridemates_bot';
    const TEST_ROLES = { '111111': 'DRIVER', '222222': 'PASSENGER' };
    let initDataCache = '', meCache = null, respondedSet = new Set(), currentRides = [];
    let showResponded = localStorage.getItem('rdShowResponded') !== '0';
    let diag = { drivers: 0, passengers: 0, ts: 0 };
    const addrCache = new Map(), revCache = new Map();
    const S = { sheetRide: null, tab: 'trip', seats: 1, revSort: 'new', sheetMap: null, cache: new Map(), routes: new Map() };
    const opposite = r => r === 'DRIVER' ? 'PASSENGER' : 'DRIVER';
    const roleEmoji = r => r === 'DRIVER' ? '🚗' : '🚶';
    const roleRu = r => r === 'DRIVER' ? 'водитель' : 'пассажир';
    const fmtDT = d => d ? new Date(d).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
    const stars = r => '★'.repeat(Math.round(r || 0)) + '☆'.repeat(5 - Math.round(r || 0));
    const hav = (a, b, c, d) => { const R = 6371, p = Math.PI / 180;
        const x = Math.sin((c - a) * p / 2) ** 2 + Math.cos(a * p) * Math.cos(c * p) * Math.sin((d - b) * p / 2) ** 2;
        return 2 * R * Math.asin(Math.sqrt(x)); };
    function relTime(d) { if (!d) return 'время не указано';
        const ms = new Date(d) - Date.now(), abs = Math.abs(ms), h = Math.floor(abs / 3600e3), m = Math.round((abs % 3600e3) / 60e3);
        const t = h > 0 ? `${h} ч ${m} мин` : `${m} мин`;
        return ms > 0 ? 'через ' + t : t + ' назад'; }
    function initData() { if (initDataCache) return initDataCache;
        const tg = window.Telegram && window.Telegram.WebApp;
        if (tg && tg.initData) initDataCache = tg.initData; return initDataCache; }
    const isTest = () => !(window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData);
    async function ensureInit() { if (initData()) return true;
        const uid = localStorage.getItem('ridemateTestUser'); if (!uid) return false;
        try { const r = await fetch('/debug/init-data?userId=' + uid + '&firstName=Test');
            if (r.ok) { initDataCache = (await r.json()).initData; return true; } } catch (e) {}
        return false; }
    async function api(path, opts) { await ensureInit();
        const o = Object.assign({}, opts);
        o.headers = Object.assign({ 'X-Telegram-Init-Data': initData() }, (opts && opts.headers) || {});
        if (o.body && typeof o.body !== 'string') { o.body = JSON.stringify(o.body); o.headers['Content-Type'] = 'application/json'; }
        const r = await fetch(path, o);
        if (!r.ok) throw new Error(((await r.text()) || ('HTTP ' + r.status)).replace(/["{}]/g, '').slice(0, 160));
        const t = await r.text(); return t ? JSON.parse(t) : null; }
    async function me(force) { if (meCache && !force) return meCache;
        meCache = await api('/api/users/me').catch(() => null); return meCache; }
    async function refreshResponded() { try { const d = await api('/api/matches/notifications');
        respondedSet = new Set(d.respondedRideIds || []); } catch (e) {} }
    function addr(lat, lon) { const key = lat.toFixed(4) + ',' + lon.toFixed(4);
        if (addrCache.has(key)) return Promise.resolve(addrCache.get(key));
        const p = (window.reverseGeocodeShort ? window.reverseGeocodeShort(lat, lon) : Promise.resolve(key))
            .then(a => { addrCache.set(key, a); return a; }).catch(() => key);
        addrCache.set(key, '📍 …'); return p; }
    const addrNow = (lat, lon) => addrCache.get(lat.toFixed(4) + ',' + lon.toFixed(4)) || '📍 …';
    async function getLoc() { if (window.__rmLastLoc) return window.__rmLastLoc;
        try { const s = JSON.parse(localStorage.getItem('rmLastLoc') || 'null'); if (s) return s; } catch (e) {}
        if (window.requestUserLocation) { const l = await window.requestUserLocation(); if (l) { window.__rmLastLoc = l; return l; } }
        return { lat: 53.9, lon: 27.56 }; }
    const radiusM = () => { const s = $('mapRadiusSlider'); return (s ? Number(s.value) : 10) * 1000; };
    const ava = (name, url) => { const ch = esc((name || '?').trim().charAt(0).toUpperCase());
        const safe = url && /^[a-zA-Z0-9\-._~:/?#[\]@!$&*+,;=%]+$/.test(url);
        return `<div class="rd-ava" ${safe ? `style="background-image:url(${url})"` : ''}>${safe ? '' : ch}</div>`; };
    const priceTxt = p => p == null ? '' : (window.formatPrice ? window.formatPrice(p) : p + ' BYN');

    /* ---------- синхронизация роли в тест-режиме ---------- */
    async function syncRole() {
        if (!isTest()) return;
        const uid = localStorage.getItem('ridemateTestUser');
        const want = TEST_ROLES[String(uid)];
        if (!want) return;
        const u = await me(true);
        if (!u) return;
        if (u.role !== want && typeof window.selectRole === 'function') {
            try { await window.selectRole(want); } catch (e) {}
            await me(true);
        }
        paintRoleChip();
    }
    function paintRoleChip() {
        const chip = $('rdRoleChip'); if (!chip) return;
        const r = (meCache && meCache.role) || 'PASSENGER';
        chip.className = 'rd-ctl role' + (r === 'DRIVER' ? ' driver' : '');
        chip.innerHTML = `${roleEmoji(r)} Я ${roleRu(r)} · ищу ${r === 'DRIVER' ? 'пассажиров' : 'водителей'}`;
        chip.title = 'Нажмите, чтобы сменить роль';
    }
    async function toggleRole() {
        const r = (meCache && meCache.role) || 'PASSENGER';
        const next = opposite(r);
        if (typeof window.selectRole === 'function') { try { await window.selectRole(next); } catch (e) {} }
        await me(true); paintRoleChip();
        window.loadNearbyRides();
    }

    /* ---------- диагностика: сколько кого рядом ---------- */
    async function refreshDiag(loc) {
        const radius = radiusM();
        const q = role => `/api/rides/matches?role=${role}&fromLat=${loc.lat}&fromLon=${loc.lon}&toLat=${loc.lat}&toLon=${loc.lon}&fromRadiusMeters=${radius}&toRadiusMeters=${radius}&flexibilityMinutes=120&limit=50`;
        try {
            const [d, p] = await Promise.all([api(q('DRIVER')).catch(() => []), api(q('PASSENGER')).catch(() => [])]);
            diag = { drivers: (d || []).length, passengers: (p || []).length, ts: Date.now() };
        } catch (e) { diag = { drivers: 0, passengers: 0, ts: Date.now() }; }
        paintDiag();
    }
    function paintDiag() {
        const el = $('rdDiag'); if (!el) return;
        const r = (meCache && meCache.role) || 'PASSENGER';
        const seek = opposite(r);
        const seekCount = seek === 'DRIVER' ? diag.drivers : diag.passengers;
        el.innerHTML = `🔎 Поиск: вы <b>${roleRu(r)}</b>, показываем <b>${seek === 'DRIVER' ? 'водителей' : 'пассажиров'}</b> в радиусе ${radiusM() / 1000} км.
          <div class="row"><span>🚗 Водителей рядом: <b>${diag.drivers}</b></span><span>🚶 Пассажиров рядом: <b>${diag.passengers}</b></span>
          <span>${seekCount === 0 ? '⚠️ нужной роли рядом нет — смените роль или создайте заявку' : '✅ есть кого показать'}</span></div>`;
    }

    /* ---------- панель управления картой ---------- */
    function ensureControls() {
        const old = $('rdTools'); if (old) old.remove();
        if ($('rdMapCtl')) { paintRoleChip(); return; }
        const slider = $('mapRadiusSlider');
        const host = slider ? slider.closest('.card') || slider.parentNode : null;
        if (!host) return;
        const row = document.createElement('div');
        row.id = 'rdMapCtl'; row.className = 'rd-mapctl';
        row.innerHTML = `
          <button class="rd-ctl role" id="rdRoleChip" title="Сменить роль"></button>
          <button class="rd-ctl ${showResponded ? 'on' : ''}" id="rdCtlSent"><span class="ic">👁</span> Откликнутые</button>
          <button class="rd-ctl" id="rdCtlReset"><span class="ic">🧭</span> Сброс вида</button>
          <button class="rd-ctl" id="rdCtlRefresh"><span class="ic">🔄</span> Обновить</button>`;
        host.appendChild(row);
        const diagBox = document.createElement('div');
        diagBox.id = 'rdDiag'; diagBox.className = 'rd-diag';
        host.parentNode.insertBefore(diagBox, host.nextSibling);
        $('rdRoleChip').onclick = toggleRole;
        $('rdCtlSent').onclick = e => { showResponded = !showResponded;
            localStorage.setItem('rdShowResponded', showResponded ? '1' : '0');
            e.currentTarget.classList.toggle('on', showResponded);
            window.drawRideMarkers(currentRides); renderList(); };
        $('rdCtlReset').onclick = async () => { const m = mainMap(); if (!m) return;
            const loc = await getLoc(); m.setView([loc.lat, loc.lon], 11); };
        $('rdCtlRefresh').onclick = e => { const b = e.currentTarget; b.classList.add('spin');
            Promise.resolve(window.loadNearbyRides()).finally(() => setTimeout(() => b.classList.remove('spin'), 500)); };
        paintRoleChip();
    }

    /* ---------- загрузка людей рядом ---------- */
    window.loadNearbyRides = async function () {
        ensureControls();
        await me();
        const list = $('mapRideList');
        const loc = await getLoc();
        const hint = $('mapRadiusValue'); if (hint) hint.textContent = (radiusM() / 1000) + ' км';
        let rides = [];
        try { rides = await api(`/api/rides/nearby?lat=${loc.lat}&lon=${loc.lon}&radius=${radiusM()}`) || []; }
        catch (e) { if (list) list.innerHTML = `<div class="rd-empty"><div class="big">📡</div><h3>Не удалось загрузить</h3><p>${esc(e.message)}</p>
            <div class="acts"><button class="rd-btn" onclick="loadNearbyRides()">Повторить</button></div></div>`; return; }
        await refreshResponded();
        const my = await api('/api/matches/my').catch(() => []);
        const m0 = meCache || { role: 'PASSENGER' };
        const seen = new Set(rides.map(r => r.id));
        (my || []).forEach(m => {
            if (!['PENDING', 'CONFIRMING', 'CONFIRMED'].includes(m.status)) return;
            if (seen.has(m.rideRequestId)) return;
            seen.add(m.rideRequestId);
            rides.push({ id: m.rideRequestId, role: opposite(m0.role), fromLat: m.fromLat, fromLon: m.fromLon,
                toLat: m.toLat, toLon: m.toLon, departureTime: m.departureTime, availableSeats: null,
                passengerCount: null, seats: m.seats, pricePerSeat: m.pricePerSeat, note: m.note,
                ownerName: m.ownerName, ownerRating: m.ownerRating, ownerTripCount: m.ownerTripCount,
                ownerPhotoUrl: m.ownerPhotoUrl, status: 'ACTIVE', _sent: true });
        });
        rides.forEach(r => { if (respondedSet.has(r.id)) r._sent = true; });
        rides.sort((a, b) => (a._sent ? 1 : 0) - (b._sent ? 1 : 0) || new Date(a.departureTime || 0) - new Date(b.departureTime || 0));
        currentRides = rides;
        window.drawRideMarkers(rides);
        renderList();
        refreshDiag(loc);
        const h3 = list && list.closest('.card') ? list.closest('.card').querySelector('h3') : null;
        if (h3) { const n = rides.filter(r => showResponded || !r._sent).length;
            h3.innerHTML = `Поездки рядом <span style="color:var(--rd-teal);font-size:12px;font-weight:800;">· ${n}</span>`; }
        rides.forEach(r => { if (!r.ownerName) api('/api/rides/' + r.id).then(d => {
            Object.assign(r, { ownerName: d.ownerName, ownerRating: d.ownerRating, ownerTripCount: d.ownerTripCount,
                ownerPhotoUrl: d.ownerPhotoUrl, pricePerSeat: d.pricePerSeat, note: d.note,
                availableSeats: d.availableSeats, passengerCount: d.passengerCount });
            const el = $('rdp_' + r.id); if (el) { el.outerHTML = personHtml(r); bindPerson($('rdp_' + r.id), r); }
            const mk = (window.__rmRideMarkers || []).find(x => x.__rideId === r.id);
            if (mk && mk.getPopup() && mk.getPopup().isOpen()) mk.getPopup().setContent(popupHtml(r));
        }).catch(() => {}); });
    };

    function personHtml(r) {
        const name = r.ownerName || (r.role === 'DRIVER' ? 'Водитель' : 'Пассажир');
        const rating = r.ownerRating ? Number(r.ownerRating) : null;
        const seats = r.availableSeats ?? r.passengerCount ?? r.seats ?? '?';
        return `<div class="rd-person ${r.role === 'DRIVER' ? 'driver' : ''} ${r._sent ? 'sent' : ''}" id="rdp_${r.id}">
          <div class="rd-phead">${ava(name, r.ownerPhotoUrl)}
            <div class="rd-pwho"><div class="rd-pname">${esc(name)}</div>
              <div class="rd-psub">${rating ? `<span class="rd-stars">${stars(rating)}</span> ${rating.toFixed(1)}` : 'нет оценок'}
                <span>· ${r.ownerTripCount || 0} поездок</span></div></div>
            <span class="rd-rolechip ${r._sent ? 'sent' : (r.role === 'DRIVER' ? 'driver' : '')}">${r._sent ? '✓ ОТКЛИК' : roleEmoji(r.role) + ' ' + roleRu(r.role).toUpperCase()}</span></div>
          <div class="rd-route"><div><span class="k a">🅰</span><span data-addr="from">📍 …</span></div>
            <div><span class="k b">🅱</span><span data-addr="to">📍 …</span></div></div>
          <div class="rd-meta"><span>🕒 ${fmtDT(r.departureTime)} · ${relTime(r.departureTime)}</span>
            <span>💺 ${seats} ${r.role === 'DRIVER' ? 'мест' : 'пасс.'}</span>
            ${r.pricePerSeat != null ? `<span>💰 ${esc(priceTxt(r.pricePerSeat))}</span>` : ''}</div>
          ${r.note ? `<div class="rd-note">💬 ${esc(r.note)}</div>` : ''}
          <div class="rd-pact">${r._sent ? '<button class="rd-btn ghost" disabled>✓ Отклик отправлен</button>'
            : `<button class="rd-btn" data-act="respond">Откликнуться</button>`}
            <button class="rd-btn ghost icon" data-act="details" title="Подробнее">ℹ️</button></div>
        </div>`;
    }
    function bindPerson(el, r) {
        if (!el) return;
        el.onclick = ev => {
            const act = ev.target.closest('[data-act]');
            if (act) { ev.stopPropagation();
                if (act.dataset.act === 'respond') respond(r.id, act);
                else openSheet(r.id);
                return; }
            const m = mainMap(); if (m) m.flyTo([r.fromLat, r.fromLon], 14);
            const mk = (window.__rmRideMarkers || []).find(x => x.__rideId === r.id); if (mk) mk.openPopup();
        };
        addr(r.fromLat, r.fromLon).then(a => { const s = el.querySelector('[data-addr="from"]'); if (s) s.textContent = a; });
        addr(r.toLat, r.toLon).then(a => { const s = el.querySelector('[data-addr="to"]'); if (s) s.textContent = a; });
    }
    function renderList() {
        const list = $('mapRideList'); if (!list) return;
        const rides = currentRides.filter(r => showResponded || !r._sent);
        if (!rides.length) {
            const r = (meCache && meCache.role) || 'PASSENGER';
            const seek = opposite(r);
            const seekCount = seek === 'DRIVER' ? diag.drivers : diag.passengers;
            list.innerHTML = `<div class="rd-empty"><div class="big">🔍</div><h3>Рядом никого нет</h3>
              <p>Вы <b>${roleRu(r)}</b> и ищете <b>${seek === 'DRIVER' ? 'водителей' : 'пассажиров'}</b> в радиусе ${radiusM() / 1000} км.
              ${seekCount === 0 ? `Сейчас активных ${seek === 'DRIVER' ? 'водителей' : 'пассажиров'} рядом нет.` : 'Попробуйте увеличить радиус.'}
              <br>Смените роль, создайте заявку или подпишитесь на маршрут.</p>
              <div class="acts">
                <button class="rd-btn ${r === 'DRIVER' ? 'green' : ''}" onclick="RideDetailPro.toggleRole()">${roleEmoji(seek)} Стать ${roleRu(seek)}</button>
                <button class="rd-btn ghost" onclick="switchScreen('createScreen')">➕ Создать заявку</button>
                ${isTest() ? '<button class="rd-btn amber" onclick="RideDetailPro.seed()">🧪 Засеять данные</button>' : ''}
              </div></div>`;
            return;
        }
        list.innerHTML = '';
        rides.forEach(r => { const wrap = document.createElement('div'); wrap.innerHTML = personHtml(r);
            const el = wrap.firstElementChild; list.appendChild(el); bindPerson(el, r); });
    }

    /* ---------- маркеры и попапы ---------- */
    window.__rmRideMarkers = [];
    window.drawRideMarkers = function (rides) {
        const map = mainMap(); if (!map) return;
        (window.__rmRideMarkers || []).forEach(m => { if (map.hasLayer(m)) map.removeLayer(m); });
        window.__rmRideMarkers = [];
        (rides || []).filter(r => showResponded || !r._sent).forEach(r => {
            const sent = !!r._sent;
            const color = sent ? '#9aa7b1' : (r.role === 'DRIVER' ? '#0b6bcb' : '#16a34a');
            const mk = L.circleMarker([r.fromLat, r.fromLon], { radius: sent ? 8 : 10, color, fillColor: color,
                fillOpacity: sent ? .45 : .8, weight: sent ? 1 : 2 }).addTo(map);
            mk.__rideId = r.id;
            mk.bindPopup(popupHtml(r), { maxWidth: 310, className: 'rd-popup' });
            mk.on('popupopen', () => { mk.setStyle({ weight: 4, radius: 12 });
                addr(r.fromLat, r.fromLon).then(() => { const p = mk.getPopup(); if (p && p.isOpen()) p.setContent(popupHtml(r)); });
                addr(r.toLat, r.toLon).then(() => { const p = mk.getPopup(); if (p && p.isOpen()) p.setContent(popupHtml(r)); });
                if (!r.ownerName) api('/api/rides/' + r.id).then(d => { Object.assign(r, d);
                    const p = mk.getPopup(); if (p && p.isOpen()) p.setContent(popupHtml(r)); }).catch(() => {}); });
            mk.on('popupclose', () => mk.setStyle({ weight: sent ? 1 : 2, radius: sent ? 8 : 10 }));
            window.__rmRideMarkers.push(mk);
        });
    };
    function popupHtml(r) {
        const name = r.ownerName || 'Попутчик';
        const rating = r.ownerRating ? Number(r.ownerRating) : null;
        return `<div class="rd-card">
          <div class="rd-head">${ava(name, r.ownerPhotoUrl)}
            <div class="who"><div class="nm">${esc(name)}</div>
              <div class="sub">${rating ? '⭐ ' + rating.toFixed(1) + ' · ' : ''}${r.ownerTripCount || 0} поездок</div></div>
            <span class="rd-chiprole">${roleEmoji(r.role)} ${roleRu(r.role)}</span></div>
          <div class="rd-body">
            <div class="rd-route"><div><span class="k a">🅰</span>${esc(addrNow(r.fromLat, r.fromLon))}</div>
              <div><span class="k b">🅱</span>${esc(addrNow(r.toLat, r.toLon))}</div></div>
            <div class="rd-chips"><span class="rd-chip time">🕒 ${relTime(r.departureTime)}</span>
              <span class="rd-chip seats">💺 ${r.availableSeats ?? r.passengerCount ?? r.seats ?? '?'}</span>
              ${r.pricePerSeat != null ? `<span class="rd-chip money">💰 ${esc(priceTxt(r.pricePerSeat))}</span>` : ''}
              ${r._sent ? '<span class="rd-chip sent">✓ отклик отправлен</span>' : ''}</div>
            ${r.note ? `<div class="rd-note">💬 ${esc(r.note)}</div>` : ''}
          </div>
          <div class="rd-actions">
            ${r._sent ? '<button class="rd-btn ghost" disabled>✓ Отклик отправлен</button>'
            : `<button class="rd-btn" onclick="RideDetailPro.respond(${r.id}, this)">Откликнуться</button>`}
            <button class="rd-btn ghost" onclick="RideDetailPro.open(${r.id})">ℹ️ Подробнее</button>
            <button class="rd-btn ghost icon" onclick="RideDetailPro.share(${r.id})">📤</button>
          </div></div>`;
    }

    /* ---------- полная карточка ---------- */
    async function loadRide(id) { const hit = S.cache.get(id);
        if (hit && Date.now() - hit.ts < 60000) return hit.dto;
        const dto = await api('/api/rides/' + id);
        S.cache.set(id, { dto, ts: Date.now() });
        if (!revCache.has(dto.ownerTelegramId)) api('/api/reviews/about?telegramId=' + dto.ownerTelegramId)
            .then(r => { revCache.set(dto.ownerTelegramId, r || []); if (S.sheetRide === id) renderTab(); }).catch(() => revCache.set(dto.ownerTelegramId, []));
        if (!S.routes.has(id)) api('/api/rides/' + id + '/route')
            .then(r => { S.routes.set(id, r); if (S.sheetRide === id) renderTab(); }).catch(() => S.routes.set(id, null));
        return dto; }
    function ensureSheet() { if ($('rdSheet')) return;
        const sc = document.createElement('div'); sc.className = 'rd-scrim'; sc.id = 'rdScrim';
        const sh = document.createElement('div'); sh.className = 'rd-sheet'; sh.id = 'rdSheet';
        sh.innerHTML = `<div class="rd-shead" id="rdSHead"></div>
          <div class="rd-tabs"><button class="rd-tab" data-t="trip">🧭 Поездка</button><button class="rd-tab" data-t="person">👤 Человек</button>
          <button class="rd-tab" data-t="reviews">⭐ Отзывы</button><button class="rd-tab" data-t="safety">🛡️ Безопасность</button></div>
          <div class="rd-sbody rd-scroll" id="rdSBody"></div><div class="rd-sactions" id="rdSActions"></div>`;
        document.body.appendChild(sc); document.body.appendChild(sh);
        sc.onclick = closeSheet;
        sh.querySelectorAll('.rd-tab').forEach(b => b.onclick = () => { S.tab = b.dataset.t; renderTab(); });
        document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); }); }
    function closeSheet() { const s = $('rdScrim'), sh = $('rdSheet');
        if (s) s.classList.remove('open'); if (sh) sh.classList.remove('open');
        if (S.sheetMap) { S.sheetMap.remove(); S.sheetMap = null; } S.sheetRide = null; }
    async function openSheet(id) { ensureSheet(); S.sheetRide = id; S.tab = 'trip'; S.seats = 1;
        $('rdScrim').classList.add('open'); $('rdSheet').classList.add('open');
        $('rdSHead').innerHTML = '<div style="flex:1">Загрузка…</div>';
        $('rdSBody').innerHTML = '<div class="rd-sec">Загружаем детали…</div>'; $('rdSActions').innerHTML = '';
        try { const d = await loadRide(id); if (S.sheetRide !== id) return;
            renderHead(d); renderTab(); renderActions(d); }
        catch (e) { $('rdSBody').innerHTML = `<div class="rd-banner warn">Не удалось загрузить: ${esc(e.message)}</div>
            <button class="rd-btn ghost" onclick="RideDetailPro.open(${id})">Повторить</button>`; } }
    function renderHead(d) { $('rdSHead').innerHTML = `${ava(d.ownerName, d.ownerPhotoUrl)}
        <div style="flex:1;min-width:0;"><div class="nm">${esc(d.ownerName)}</div>
        <div class="sub">${roleEmoji(d.role)} ${roleRu(d.role)} · ${d.ownerRating ? '⭐ ' + Number(d.ownerRating).toFixed(1) + ' · ' : ''}${d.ownerTripCount || 0} поездок</div></div>
        <button class="rd-close" onclick="RideDetailPro.close()">✕</button>`; }
    function renderTab() { if (S.sheetRide == null) return; const hit = S.cache.get(S.sheetRide); if (!hit) return;
        const d = hit.dto;
        document.querySelectorAll('#rdSheet .rd-tab').forEach(b => b.classList.toggle('on', b.dataset.t === S.tab));
        const body = $('rdSBody');
        if (S.tab === 'trip') body.innerHTML = tripTab(d);
        else if (S.tab === 'person') body.innerHTML = personTab(d);
        else if (S.tab === 'reviews') body.innerHTML = reviewsTab(d);
        else body.innerHTML = safetyTab(d);
        if (S.tab === 'trip') { mountMap(d);
            addr(d.fromLat, d.fromLon).then(a => { const e = $('rdFrom'); if (e) e.textContent = a; });
            addr(d.toLat, d.toLon).then(a => { const e = $('rdTo'); if (e) e.textContent = a; }); } }
    function tripTab(d) {
        const route = S.routes.get(d.id);
        const km = route && route.length > 1 ? route.reduce((s, p, i, a) => i ? s + hav(a[i - 1][0], a[i - 1][1], p[0], p[1]) : 0, 0) : hav(d.fromLat, d.fromLon, d.toLat, d.toLon);
        const mins = Math.max(5, Math.round(km / 45 * 60));
        const flex = d.timeFlexibilityMinutes || 30;
        const dep = d.departureTime ? new Date(d.departureTime) : null;
        const win = dep ? `${new Date(dep - flex * 60000).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}–${new Date(+dep + flex * 60000).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}` : '—';
        return `${respondedSet.has(d.id) ? '<div class="rd-banner ok">✓ Ваш отклик отправлен — следите за статусом во вкладке «Заявки».</div>' : ''}
        ${d.isMine ? '<div class="rd-banner info">Это ваша заявка.</div>' : ''}
        <div class="rd-sec"><h4>🧭 Маршрут</h4><div id="rdMap"></div>
          <div class="rd-kv"><span class="k">🅰 Откуда</span><span class="v" id="rdFrom">📍 …</span></div>
          ${(d.waypoints || []).map((w, i) => `<div class="rd-kv"><span class="k">📍 Точка ${i + 1}</span><span class="v">${esc(w.name || (w.lat.toFixed(4) + ', ' + w.lon.toFixed(4)))}</span></div>`).join('')}
          <div class="rd-kv"><span class="k">🅱 Куда</span><span class="v" id="rdTo">📍 …</span></div>
          <div class="rd-kv"><span class="k">Дистанция</span><span class="v">≈ ${km.toFixed(1)} км · ~${mins} мин${route ? ' (по дорогам)' : ' (по прямой)'}</span></div>
          <div class="rd-navs" style="margin-top:10px;">
            <button style="background:#fc3f1d" onclick="RideDetailPro.nav('yandex')">Яндекс</button>
            <button style="background:#4285F4" onclick="RideDetailPro.nav('google')">Google</button>
            <button style="background:#16a34a" onclick="RideDetailPro.nav('2gis')">2ГИС</button></div></div>
        <div class="rd-sec"><h4>🕒 Время и условия</h4>
          <div class="rd-kv"><span class="k">Выезд</span><span class="v">${fmtDT(d.departureTime)} · ${relTime(d.departureTime)}</span></div>
          <div class="rd-kv"><span class="k">Окно выезда</span><span class="v">${win} (±${flex} мин)</span></div>
          <div class="rd-kv"><span class="k">${d.role === 'DRIVER' ? 'Свободно мест' : 'Пассажиров'}</span><span class="v">${d.role === 'DRIVER' ? (d.availableSeats ?? '—') : (d.passengerCount ?? '—')}</span></div>
          <div class="rd-kv"><span class="k">Цена</span><span class="v">${d.pricePerSeat != null ? esc(priceTxt(d.pricePerSeat)) + ' за место' : 'по договорённости'}</span></div>
          ${d.note ? `<div class="rd-note" style="margin-top:8px;">💬 ${esc(d.note)}</div>` : ''}</div>`; }
    function personTab(d) { const revs = revCache.get(d.ownerTelegramId) || [];
        return `<div class="rd-sec"><div style="display:flex;gap:12px;align-items:center;">${ava(d.ownerName, d.ownerPhotoUrl)}
          <div style="flex:1;min-width:0;"><div style="font-weight:800;font-size:16px;">${esc(d.ownerName)}</div>
          <div style="font-size:12.5px;color:var(--rd-muted);margin-top:3px;">${d.ownerUsername ? '@' + esc(d.ownerUsername) : 'username не указан'}</div></div></div>
          <div class="rd-stat"><div><b>${d.ownerRating ? Number(d.ownerRating).toFixed(1) : '—'}</b><span>рейтинг</span></div>
          <div><b>${d.ownerTripCount || 0}</b><span>поездок</span></div><div><b>${revs.length}</b><span>отзывов</span></div></div></div>
        <div class="rd-sec"><h4>✍️ О себе</h4><div style="font-size:13px;line-height:1.5;">${d.ownerAboutMe ? esc(d.ownerAboutMe) : '<span style="color:var(--rd-muted)">Не заполнено.</span>'}</div></div>
        ${d.role === 'DRIVER' ? `<div class="rd-sec"><h4>🚗 Автомобиль</h4>${d.vehicleBrand ? `
          <div class="rd-kv"><span class="k">Марка/модель</span><span class="v">${esc(d.vehicleBrand)} ${esc(d.vehicleModel || '')}</span></div>
          <div class="rd-kv"><span class="k">Цвет</span><span class="v">${esc(d.vehicleColor || '—')}</span></div>
          <div class="rd-kv"><span class="k">Мест</span><span class="v">${d.vehicleSeats ?? '—'}</span></div>`
            : '<div style="font-size:12.5px;color:var(--rd-muted)">Не указан — уточните в чате.</div>'}</div>` : ''}`; }
    function reviewsTab(d) { const revs = (revCache.get(d.ownerTelegramId) || []).slice();
        if (!revCache.has(d.ownerTelegramId)) return '<div class="rd-sec">Загружаем отзывы…</div>';
        const avg = revs.length ? revs.reduce((s, r) => s + r.rating, 0) / revs.length : 0;
        const sorted = revs.sort((a, b) => S.revSort === 'high' ? b.rating - a.rating : S.revSort === 'low' ? a.rating - b.rating : new Date(b.createdAt) - new Date(a.createdAt));
        return `<div class="rd-sec"><h4>⭐ Репутация</h4>
          <div style="display:flex;align-items:center;gap:12px;"><div style="font-size:32px;font-weight:800;color:var(--rd-deep);">${revs.length ? avg.toFixed(1) : '—'}</div>
          <div><div class="rd-stars" style="font-size:16px;">${stars(avg)}</div>
          <div style="font-size:11.5px;color:var(--rd-muted);">${revs.length} отзывов</div></div></div></div>
        <div class="rd-sec"><h4>📝 Отзывы</h4>
          <select class="rd-select" onchange="RideDetailPro.revSort(this.value)" style="margin-bottom:10px;">
            <option value="new" ${S.revSort === 'new' ? 'selected' : ''}>Сначала новые</option>
            <option value="high" ${S.revSort === 'high' ? 'selected' : ''}>Сначала высокие</option>
            <option value="low" ${S.revSort === 'low' ? 'selected' : ''}>Сначала низкие</option></select>
          ${sorted.length ? sorted.map(r => `<div class="rd-rev"><div class="top"><div class="nm">${esc(r.authorName || 'Пользователь')}</div>
            <div class="dt">${r.createdAt ? new Date(r.createdAt).toLocaleDateString('ru-RU') : ''}</div></div>
            <div class="rd-stars">${stars(r.rating)}</div>${r.comment ? `<div class="cm">«${esc(r.comment)}»</div>` : ''}</div>`).join('')
            : '<div style="font-size:12.5px;color:var(--rd-muted)">Отзывов пока нет.</div>'}</div>`; }
    function safetyTab(d) { return `<div class="rd-sec"><h4>🛡️ Перед поездкой</h4>
        <div style="font-size:12.5px;line-height:1.6;">✅ Сверьте рейтинг и отзывы.<br>✅ Договоритесь о точке встречи в чате после подтверждения брони.<br>✅ Сообщите близким маршрут и время выезда.<br>✅ Не переводите предоплату незнакомым людям.</div></div>
        <div class="rd-sec"><h4>🚩 Пожаловаться</h4>
        <select class="rd-select" id="rdRepReason"><option>Подозрительный аккаунт</option><option>Фиктивная заявка</option><option>Грубое поведение</option><option>Мошенничество / предоплата</option><option>Другое</option></select>
        <textarea class="rd-textarea" id="rdRepText" placeholder="Опишите ситуацию" style="margin-top:8px;"></textarea>
        <button class="rd-btn" style="margin-top:9px;background:linear-gradient(90deg,#b91c1c,#dc2626);" onclick="RideDetailPro.report(${d.ownerTelegramId}, this)">Отправить жалобу</button></div>`; }
    function renderActions(d) { const box = $('rdSActions');
        const sent = respondedSet.has(d.id);
        let main;
        if (d.isMine) main = `<button class="rd-btn" onclick="RideDetailPro.edit()">✏️ Изменить заявку</button>`;
        else if (sent) main = `<button class="rd-btn ghost" disabled>✓ Отклик отправлен</button>`;
        else if (d.role === 'DRIVER' && (d.availableSeats || 1) > 1) main = `
            <span class="rd-stepper" style="display:flex;align-items:center;gap:8px;flex:0 0 auto;">
              <button style="width:30px;height:30px;border-radius:9px;border:1px solid var(--rd-line);background:#fff;color:var(--rd-deep);font-weight:800;cursor:pointer;" onclick="RideDetailPro.seats(-1)">−</button>
              <b id="rdSeats" style="min-width:22px;text-align:center;">${S.seats}</b>
              <button style="width:30px;height:30px;border-radius:9px;border:1px solid var(--rd-line);background:#fff;color:var(--rd-deep);font-weight:800;cursor:pointer;" onclick="RideDetailPro.seats(1)">+</button></span>
            <button class="rd-btn" onclick="RideDetailPro.respond(${d.id}, this, true)">Откликнуться</button>`;
        else main = `<button class="rd-btn" onclick="RideDetailPro.respond(${d.id}, this)">Откликнуться</button>`;
        box.innerHTML = main + `<button class="rd-btn ghost icon" onclick="RideDetailPro.share(${d.id})">📤</button>
          <button class="rd-btn ghost icon" onclick="RideDetailPro.onMap()">🗺️</button>`; }
    function mountMap(d) { const el = $('rdMap'); if (!el) return;
        if (S.sheetMap) { S.sheetMap.remove(); S.sheetMap = null; }
        if (!window.L) { el.innerHTML = '<div style="padding:14px;font-size:12.5px;color:var(--rd-muted)">Карта недоступна</div>'; return; }
        S.sheetMap = L.map(el, { center: [(d.fromLat + d.toLat) / 2, (d.fromLon + d.toLon) / 2], zoom: 10, attributionControl: false });
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(S.sheetMap);
        const pts = [[d.fromLat, d.fromLon], ...(d.waypoints || []).map(w => [w.lat, w.lon]), [d.toLat, d.toLon]];
        const route = S.routes.get(d.id);
        const line = route && route.length > 1 ? route : pts;
        const poly = L.polyline(line, { color: '#0b6bcb', weight: 4, opacity: .85, dashArray: route ? null : '6 6' }).addTo(S.sheetMap);
        L.circleMarker(pts[0], { radius: 7, color: '#0e7c86', fillColor: '#0e7c86', fillOpacity: .95 }).addTo(S.sheetMap);
        (d.waypoints || []).forEach(w => L.circleMarker([w.lat, w.lon], { radius: 5, color: '#f59e0b', fillColor: '#f59e0b', fillOpacity: .95 }).addTo(S.sheetMap));
        L.circleMarker(pts[pts.length - 1], { radius: 7, color: '#d63384', fillColor: '#d63384', fillOpacity: .95 }).addTo(S.sheetMap);
        S.sheetMap.fitBounds(poly.getBounds().pad(.2));
        setTimeout(() => S.sheetMap && S.sheetMap.invalidateSize(), 350); }

    /* ---------- действия ---------- */
    async function respond(id, btn, fromSheet) {
        const old = btn ? btn.textContent : '';
        if (btn) { btn.disabled = true; btn.textContent = 'Отправка…'; }
        try { const d = S.cache.get(id) ? S.cache.get(id).dto : await loadRide(id);
            const seats = fromSheet ? S.seats : 1;
            const q = d.role === 'DRIVER' && seats > 1 ? '?seats=' + seats : '';
            await api('/api/matches/' + id + '/respond' + q, { method: 'POST' });
            respondedSet.add(id);
            if (window.showToast) window.showToast('✅ Отклик отправлен', 'ok');
            S.cache.delete(id);
            if (S.sheetRide === id) { const d2 = await loadRide(id); renderActions(d2); renderTab(); }
            window.loadNearbyRides();
            if (window.loadMatchNotifications) window.loadMatchNotifications();
        } catch (e) { if (window.showToast) window.showToast(e.message, 'err');
            if (btn) { btn.disabled = false; btn.textContent = old; } } }
    function share(id) { const url = `https://t.me/${BOT}?startapp=ride_${id}`;
        const text = `🚗 Поездка через RideMate — присоединяйся! ${url}`;
        if (navigator.share) navigator.share({ title: 'RideMate', text, url }).catch(() => copy(url)); else copy(url); }
    function copy(url) { if (navigator.clipboard && navigator.clipboard.writeText)
        navigator.clipboard.writeText(url).then(() => window.showToast && window.showToast('Ссылка скопирована', 'ok')).catch(() => window.showToast && window.showToast(url, 'info'));
    else window.showToast && window.showToast(url, 'info'); }
    function nav(app) { const hit = S.cache.get(S.sheetRide); if (!hit) return; const d = hit.dto;
        const wps = (d.waypoints || []).map(w => [w.lat, w.lon]); let url = '';
        if (app === 'yandex') { let rt = `${d.fromLat},${d.fromLon}`; wps.forEach(w => rt += `~${w[0]},${w[1]}`); rt += `~${d.toLat},${d.toLon}`;
            url = `https://yandex.ru/maps/?rtext=${encodeURIComponent(rt)}&rtt=auto`; }
        else if (app === 'google') { url = `https://www.google.com/maps/dir/?api=1&origin=${d.fromLat},${d.fromLon}&destination=${d.toLat},${d.toLon}&travelmode=driving`;
            if (wps.length) url += '&waypoints=' + encodeURIComponent(wps.map(w => w.join(',')).join('|')); }
        else url = `https://2gis.ru/routeSearch/rsType/car/from/${d.fromLon},${d.fromLat}/to/${d.toLon},${d.toLat}`;
        window.open(url, '_blank'); }
    async function report(tgId, btn) { const reason = ($('rdRepReason') || {}).value || 'Другое';
        const details = ($('rdRepText') || {}).value || '';
        btn.disabled = true; btn.textContent = 'Отправка…';
        try { await api('/api/safety/report', { method: 'POST', body: { reportedTelegramId: tgId, reason, details } });
            if (window.showToast) window.showToast('Жалоба отправлена. Спасибо!', 'ok'); btn.textContent = '✓ Отправлено'; }
        catch (e) { if (window.showToast) window.showToast(e.message, 'err'); btn.disabled = false; btn.textContent = 'Отправить жалобу'; } }
    function onMap() { const hit = S.cache.get(S.sheetRide); if (!hit) return; closeSheet();
        if (window.switchScreen) window.switchScreen('mapScreen');
        setTimeout(() => { const m = mainMap(); if (m) m.flyTo([hit.dto.fromLat, hit.dto.fromLon], 14);
            const mk = (window.__rmRideMarkers || []).find(x => x.__rideId === hit.dto.id); if (mk) mk.openPopup(); }, 350); }
    function edit() { const hit = S.cache.get(S.sheetRide); if (!hit) return; closeSheet();
        if (window.startEditRide) window.startEditRide(hit.dto); }
    async function seed() { try { const r = await fetch('/debug/seed');
        if (r.ok) { if (window.showToast) window.showToast('🧪 Тестовые данные созданы', 'ok'); window.loadNearbyRides(); }
        else if (window.showToast) window.showToast('Не удалось засеять данные', 'err'); }
    catch (e) { if (window.showToast) window.showToast('Сервер недоступен', 'err'); } }

    window.openRideDetails = openSheet;
    window.closeDetailsModal = closeSheet;
    window.RideDetailPro = {
        open: openSheet, close: closeSheet, respond, share, nav, report, onMap, edit, seed,
        toggleRole,
        seats: d => { const hit = S.cache.get(S.sheetRide); if (!hit) return;
            const max = hit.dto.availableSeats || 1; S.seats = Math.min(max, Math.max(1, S.seats + d));
            const e = $('rdSeats'); if (e) e.textContent = S.seats; },
        revSort: v => { S.revSort = v; renderTab(); }
    };

    /* ---------- boot ---------- */
    (async function boot() {
        await ensureInit();
        // синхронизируем роль тест-пользователя ДО и ПОСЛЕ регистрации базового приложения
        await syncRole();
        const origRegister = window.registerUser;
        if (typeof origRegister === 'function' && !window.__rdRegWrapped) {
            window.__rdRegWrapped = true;
            window.registerUser = async function () { const r = await origRegister.apply(this, arguments);
                await syncRole(); paintRoleChip(); return r; };
        }
        await me(true);
        await refreshResponded();
        const origReq = window.requestUserLocation;
        if (origReq && !window.__rdLocWrapped) { window.__rdLocWrapped = true;
            window.requestUserLocation = async function (o) { const l = await origReq(o);
                if (l) { window.__rmLastLoc = l; try { localStorage.setItem('rmLastLoc', JSON.stringify(l)); } catch (e) {} } return l; }; }
        ensureControls();
        paintRoleChip();
        window.loadNearbyRides();
        setInterval(() => { const scr = $('mapScreen');
            if (scr && scr.classList.contains('active') && !document.hidden && !document.querySelector('.leaflet-popup')) window.loadNearbyRides(); }, 30000);
    })();
})();