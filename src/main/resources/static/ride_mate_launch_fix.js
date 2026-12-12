/* ride_mate_launch_fix.js — подключать ПОСЛЕ ride_mate_app.js.
   Гейт геолокации: диалог Telegram невозможен во время splash
   и невозможен без явного действия пользователя. */
(function () {
    'use strict';

    const GRANTED_KEY = 'rmGeoGranted';
    const DENIED_KEY = 'rmGeoDenied';

    /* ---------- 1. Splash-гейт ---------- */
    let resolveSplash;
    const splashDone = new Promise(res => { resolveSplash = res; });
    const splashEl = document.getElementById('splashScreen');
    if (!splashEl) {
        resolveSplash();
    } else {
        const mo = new MutationObserver(() => {
            if (!document.getElementById('splashScreen')) { mo.disconnect(); resolveSplash(); }
        });
        mo.observe(document.body, { childList: true, subtree: true });
        setTimeout(() => { mo.disconnect(); resolveSplash(); }, 2600); // страховка
    }

    /* ---------- 2. Признак «пользователь сам нажал» ---------- */
    let gestureUntil = 0;
    const markGesture = () => { gestureUntil = Date.now() + 1500; };
    document.addEventListener('pointerdown', markGesture, true);
    document.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') markGesture();
    }, true);
    const isGesture = () => Date.now() < gestureUntil;

    const granted = () => localStorage.getItem(GRANTED_KEY) === '1';

    /* ---------- 3. Обёртка запроса геолокации ---------- */
    const nativeRequest = window.requestUserLocation;
    window.__rmLastLoc = window.__rmLastLoc || null;

    window.requestUserLocation = async function (opts) {
        await splashDone;                       // во время splash — никогда
        const userInitiated = (opts && opts.userInitiated) || isGesture();
        // Автозапрос без выданного разрешения = тихий отказ, БЕЗ диалога
        if (!userInitiated && !granted()) return null;
        const loc = await nativeRequest.call(window);
        if (loc) {
            window.__rmLastLoc = loc;
            localStorage.setItem(GRANTED_KEY, '1');
            localStorage.removeItem(DENIED_KEY);
        } else if (userInitiated) {
            localStorage.setItem(DENIED_KEY, '1');
        }
        return loc;
    };

    /* ---------- 4. Вкладка «Создать»: без самодеятельности ---------- */
    window.useMyLocationAsFrom = async function () {
        const known = window.__rmLastLoc;
        const fill = loc => {
            window.assignPlace('from', {
                displayName: `Моё местоположение (${loc.lat.toFixed(4)}, ${loc.lon.toFixed(4)})`,
                latitude: loc.lat, longitude: loc.lon
            });
            window.reverseGeocodeShort(loc.lat, loc.lon).then(addr => {
                window.assignPlace('from', { displayName: addr, latitude: loc.lat, longitude: loc.lon });
            });
        };
        if (known) { fill(known); return; }
        if (!isGesture()) return;               // нет тапа — нет диалога
        const loc = await window.requestUserLocation({ userInitiated: true });
        if (loc) fill(loc);
    };

    window.onOpenCreateScreen = function () {
        const fromDisp = document.getElementById('fromDisplay');
        const empty = !fromDisp || fromDisp.classList.contains('route-placeholder');
        if (empty && window.__rmLastLoc) window.useMyLocationAsFrom();
        window.loadActiveRide();
        window.searchMatchesForActiveRide();
    };

    /* ---------- 5. Fallback-плашка для старых сборок без showGeoPrompt ---------- */
    if (typeof window.showGeoPrompt !== 'function') {
        window.hideGeoPrompt = function () { document.getElementById('geoPrompt')?.remove(); };
        window.showGeoPrompt = function () {
            if (document.getElementById('geoPrompt')) return;
            const screen = document.getElementById('mapScreen');
            if (!screen) return;
            const bar = document.createElement('div');
            bar.id = 'geoPrompt';
            bar.style.cssText = 'margin:8px 12px 0;padding:10px 12px;background:#e3f2fd;border:1px solid #90caf9;'
                + 'border-radius:12px;font-size:13px;line-height:1.4;color:#0d47a1;';
            bar.innerHTML = '📍 Нажмите кнопку 📍 на карте, чтобы включить геолокацию и увидеть попутчиков рядом.';
            screen.prepend(bar);
        };
        window.enableGeolocation = async function () {
            const loc = await window.requestUserLocation({ userInitiated: true });
            if (loc) window.hideGeoPrompt();
        };
    }

    /* ---------- 6. После splash: плашка, если координаты нет ---------- */
    splashDone.then(() => setTimeout(() => {
        const list = document.getElementById('mapRideList');
        const noLoc = list && /Геолокация не определена/.test(list.textContent || '');
        if (noLoc && !window.__rmLastLoc && !granted()) window.showGeoPrompt();
    }, 400));
})();