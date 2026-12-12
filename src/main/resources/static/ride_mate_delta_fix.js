/* ride_mate_delta_fix.js — дельта-патч поверх текущего ride_mate_app.js.
   Подключать ПОСЛЕДНИМ в index.html:
     <script src="ride_mate_delta_fix.js?v=20261212i"></script>
   Что поменялось (всё применяется живьём, без правок базового файла):
   1. Адреса: исправлен COORD_PATTERN — больше не склеивает «Фрунзенский районулица…».
   2. Карта: после отклика маркеры перерисовываются сразу (lastNearby + redraw).
   3. Чаты: непрочитанные суммируются по собеседнику; бейдж вкладки = сумме строк;
      при открытии чата прочитывается ВСЯ переписка с человеком (во всех его матчах),
      поэтому бейдж больше не «висит» без серверного /read-peer.
   4. Заявки: на кнопке «Отклики» — живое количество откликов по КОНКРЕТНОЙ заявке
      (янтарный пульс, если есть новые), а не глобальный счётчик.
   5. Убрана устаревшая подсказка «во вкладке Мои отклики» и дубль строки рейтинга. */
(function () {
    'use strict';

    const CSS = `
    .rmx-cnt{ display:inline-block; min-width:19px; padding:1px 7px; margin-left:6px; border-radius:999px;
      font-size:11px; font-weight:800; line-height:1.5; background:#dceaf5; color:#084a8a; vertical-align:middle; }
    .rmx-cnt.zero{ background:#eef1f4; color:#5b7183; }
    .rmx-cnt.hot{ background:linear-gradient(90deg,#d97706,#f59e0b); color:#fff;
      box-shadow:0 0 0 3px rgba(245,158,11,.22); animation:rmxPulse 1.6s ease-in-out infinite; }
    @keyframes rmxPulse{ 0%,100%{ box-shadow:0 0 0 3px rgba(245,158,11,.22);} 50%{ box-shadow:0 0 0 6px rgba(245,158,11,.10);} }
    .rmx-unread{ display:inline-block; min-width:20px; padding:2px 7px; border-radius:999px; background:linear-gradient(90deg,#0b6bcb,#0e7c86);
      color:#fff; font-size:11px; font-weight:800; text-align:center; }
    `;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

    const $ = id => document.getElementById(id);
    const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    let initDataCache = '';
    function initData() { if (initDataCache) return initDataCache;
        const tg = window.Telegram && window.Telegram.WebApp;
        if (tg && tg.initData) initDataCache = tg.initData; return initDataCache; }
    async function ensureInit() { if (initData()) return true;
        const uid = localStorage.getItem('ridemateTestUser'); if (!uid) return false;
        try { const r = await fetch('/debug/init-data?userId=' + uid + '&firstName=Test');
            if (r.ok) { initDataCache = (await r.json()).initData; return true; } } catch (e) {}
        return false; }
    async function api(path, opts) { await ensureInit();
        const o = Object.assign({}, opts);
        o.headers = Object.assign({ 'X-Telegram-Init-Data': initData() }, (opts && opts.headers) || {});
        const r = await fetch(path, o);
        if (!r.ok) throw new Error(((await r.text()) || ('HTTP ' + r.status)).slice(0, 160));
        const t = await r.text(); return t ? JSON.parse(t) : null; }

    /* ---------- 1. Адреса без склейки ---------- */
    const COORD_FIXED = /[(]?(\d{1,2}\.\d{3,6}),\s*(\d{1,3}\.\d{3,6})[)]?/g;
    window.beautifyCoordinates = async function (root) {
        root = root || document.body;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const targets = [];
        while (walker.nextNode()) {
            COORD_FIXED.lastIndex = 0;
            if (COORD_FIXED.test(walker.currentNode.nodeValue)) targets.push(walker.currentNode);
        }
        for (const node of targets) {
            const original = node.nodeValue;
            COORD_FIXED.lastIndex = 0;
            const pairs = []; let m;
            while ((m = COORD_FIXED.exec(original)) !== null)
                pairs.push({ full: m[0], lat: parseFloat(m[1]), lon: parseFloat(m[2]) });
            let updated = original;
            for (const p of pairs) {
                const a = window.reverseGeocodeShort ? await window.reverseGeocodeShort(p.lat, p.lon) : p.full;
                updated = updated.replace(p.full, a);
            }
            if (updated !== original) node.nodeValue = updated;
        }
    };

    /* ---------- 2. Карта: мгновенная перерисовка после отклика ---------- */
    let lastNearby = [];
    const origDraw = window.drawRideMarkers;
    if (typeof origDraw === 'function') {
        window.drawRideMarkers = function (rides) { lastNearby = rides || lastNearby; return origDraw.apply(this, arguments); };
    }
    const origRespond = window.respondToRide;
    if (typeof origRespond === 'function') {
        window.respondToRide = async function () {
            const r = await origRespond.apply(this, arguments);
            setTimeout(() => { if (window.loadNearbyRides) window.loadNearbyRides(); }, 400);
            return r;
        };
    }

    /* ---------- 3. Чаты: сумма по собеседнику + чтение всей переписки ---------- */
    async function fetchChats() { try { return (await api('/api/messages/chats')) || []; } catch (e) { return []; } }
    function groupByPeer(chats) {
        const map = new Map();
        chats.forEach(c => {
            const key = c.peerTelegramId;
            let g = map.get(key);
            if (!g) { g = { peer: c, unread: 0, matchIds: [] }; map.set(key, g); }
            g.unread += (c.unreadCount || 0);
            g.matchIds.push(c.matchId);
            const tNew = c.lastMessageTime ? new Date(c.lastMessageTime).getTime() : 0;
            const tOld = g.peer.lastMessageTime ? new Date(g.peer.lastMessageTime).getTime() : 0;
            if (tNew >= tOld) g.peer = c;
        });
        return [...map.values()].sort((a, b) =>
            (b.peer.lastMessageTime ? new Date(b.peer.lastMessageTime).getTime() : 0) -
            (a.peer.lastMessageTime ? new Date(a.peer.lastMessageTime).getTime() : 0));
    }
    async function readAllPeer(g) {
        for (const id of g.matchIds) { try { await api('/api/messages/' + id); } catch (e) {} }
    }
    window.loadChats = async function () {
        const list = $('chatsList'); if (!list) return;
        const groups = groupByPeer(await fetchChats());
        list.innerHTML = '';
        if (!groups.length) {
            list.innerHTML = '<p class="muted" style="text-align:center;padding:16px;">Нет активных переписок. Чат откроется после подтверждения брони.</p>';
            return;
        }
        groups.forEach(g => {
            const c = g.peer;
            const item = document.createElement('div');
            item.className = 'chat-item';
            item.dataset.matchId = c.matchId;
            const timeStr = c.lastMessageTime ? new Date(c.lastMessageTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
            const initial = esc((c.peerName || '?').trim().charAt(0).toUpperCase());
            const ava = (window.avatarHtml ? window.avatarHtml(c.peerName, c.peerPhotoUrl) : initial);
            item.innerHTML = `<div class="avatar">${ava}</div>
              <div class="chat-mid"><div class="chat-name">${esc(c.peerName)}</div>
              <div class="chat-preview">${c.lastMessageText ? esc(c.lastMessageText) : 'Нет сообщений — напишите первым'}</div></div>
              <div class="chat-side"><div class="chat-time">${esc(timeStr)}</div>
              ${g.unread > 0 ? `<span class="rmx-unread">${g.unread > 99 ? '99+' : g.unread}</span>` : ''}</div>`;
            item.onclick = async () => {
                await readAllPeer(g);
                if (window.openChat) window.openChat(c.matchId, c.peerName);
                window.updateUnreadBadge();
            };
            list.appendChild(item);
        });
    };
    window.updateUnreadBadge = async function () {
        const badge = $('msgBadge'); if (!badge) return;
        const groups = groupByPeer(await fetchChats());
        const n = groups.reduce((s, g) => s + g.unread, 0);
        if (n > 0) { badge.textContent = n > 99 ? '99+' : n; badge.classList.remove('hidden'); }
        else badge.classList.add('hidden');
    };

    /* ---------- 4. Счётчик откликов на кнопке конкретной заявки ---------- */
    const respCache = new Map();
    async function countFor(rideId) {
        const hit = respCache.get(rideId);
        if (hit && Date.now() - hit.ts < 20000) return hit;
        try {
            const ms = (await api('/api/matches/for-request?rideRequestId=' + rideId)) || [];
            const c = { pending: 0, active: 0, ts: Date.now() };
            ms.forEach(m => {
                if (m.status === 'PENDING') { c.pending++; c.active++; }
                else if (m.status === 'CONFIRMING' || m.status === 'CONFIRMED') c.active++;
            });
            respCache.set(rideId, c); return c;
        } catch (e) { return { pending: 0, active: 0, ts: Date.now() }; }
    }
    function paintCount(btn, rideId) {
        countFor(rideId).then(c => {
            if (!btn.isConnected) return;
            btn.innerHTML = 'Отклики <span class="rmx-cnt ' + (c.active === 0 ? 'zero' : (c.pending > 0 ? 'hot' : '')) + '">' + c.active + '</span>';
            btn.title = c.pending > 0 ? `Новых откликов: ${c.pending}` : `Активных откликов: ${c.active}`;
        });
    }
    function patchCard(card, rideId) {
        if (!card || !card.querySelectorAll) return card;
        card.querySelectorAll('button').forEach(b => {
            if (/^Отклики/.test((b.textContent || '').trim())) paintCount(b, rideId);
        });
        // 5a. устаревшая подсказка
        card.querySelectorAll('div').forEach(d => {
            if (/во вкладке «Мои отклики»/.test(d.textContent || '') && d.children.length === 0)
                d.textContent = '🤝 Есть бронь. Чат, подтверждение и исход — в списке «Сейчас» и на экране «Отклики на заявку».';
        });
        // 5b. дубль строки рейтинга
        const metas = [...card.querySelectorAll('div')].filter(d => d.children.length === 0 && /⭐/.test(d.textContent || '') && /Поездок:/.test(d.textContent || ''));
        for (let i = 1; i < metas.length; i++)
            if (metas[i].textContent === metas[0].textContent) metas[i].remove();
        return card;
    }
    ['renderRideCardUnified', 'renderRideCard', 'renderResponseCard'].forEach(name => {
        const orig = window[name];
        if (typeof orig !== 'function') return;
        window[name] = function (obj) {
            const card = orig.apply(this, arguments);
            const rideId = name === 'renderResponseCard' ? (obj && obj.rideRequestId) : (obj && obj.id);
            return patchCard(card, rideId);
        };
    });
    const origRespList = window.renderResponsesList;
    if (typeof origRespList === 'function') {
        window.renderResponsesList = async function (rideId) {
            const r = await origRespList.apply(this, arguments);
            respCache.delete(rideId);
            return r;
        };
    }

    window.RideMateDeltaFix = { refreshChats: () => { window.loadChats(); window.updateUnreadBadge(); }, counts: respCache };
    setTimeout(() => { window.updateUnreadBadge(); }, 1200);
})();