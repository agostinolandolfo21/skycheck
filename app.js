(() => {
    'use strict';

    /* ------------------------------------------------------------------ */
    /*  Configurazione                                                    */
    /* ------------------------------------------------------------------ */

    const API = {
        forecast: 'https://api.open-meteo.com/v1/forecast',
        air: 'https://air-quality-api.open-meteo.com/v1/air-quality',
        geocode: 'https://geocoding-api.open-meteo.com/v1/search',
        reverse: 'https://nominatim.openstreetmap.org/reverse',
        radar: 'https://api.rainviewer.com/public/weather-maps.json'
    };

    const KEYS = {
        units: 'skycheck:units',
        favorites: 'skycheck:favorites',
        last: 'skycheck:last',
        cache: 'skycheck:cache'
    };

    const REFRESH_AFTER_MS = 15 * 60 * 1000;
    const CACHE_MAX_ENTRIES = 8;
    const RADAR_REFRESH_MS = 5 * 60 * 1000;

    const QUICK_PICKS = [
        { name: 'Napoli', admin: 'Campania, Italia', lat: 40.8522, lon: 14.2681 },
        { name: 'Roma', admin: 'Lazio, Italia', lat: 41.8947, lon: 12.4839 },
        { name: 'Milano', admin: 'Lombardia, Italia', lat: 45.4643, lon: 9.1895 },
        { name: 'Torino', admin: 'Piemonte, Italia', lat: 45.0705, lon: 7.6868 },
        { name: 'Palermo', admin: 'Sicilia, Italia', lat: 38.1157, lon: 13.3615 }
    ];

    /* Codici WMO -> [descrizione, icona giorno, icona notte, tipo di cielo] */
    const WMO = {
        0: ['Sereno', '☀️', '🌙', 'clear'],
        1: ['Prevalentemente sereno', '🌤️', '🌙', 'clear'],
        2: ['Parzialmente nuvoloso', '⛅', '☁️', 'cloudy'],
        3: ['Coperto', '☁️', '☁️', 'cloudy'],
        45: ['Nebbia', '🌫️', '🌫️', 'fog'],
        48: ['Nebbia con brina', '🌫️', '🌫️', 'fog'],
        51: ['Pioggerella leggera', '🌦️', '🌧️', 'rain'],
        53: ['Pioggerella', '🌦️', '🌧️', 'rain'],
        55: ['Pioggerella intensa', '🌧️', '🌧️', 'rain'],
        56: ['Pioggerella gelata', '🌧️', '🌧️', 'rain'],
        57: ['Pioggerella gelata intensa', '🌧️', '🌧️', 'rain'],
        61: ['Pioggia debole', '🌧️', '🌧️', 'rain'],
        63: ['Pioggia', '🌧️', '🌧️', 'rain'],
        65: ['Pioggia forte', '🌧️', '🌧️', 'rain'],
        66: ['Pioggia gelata', '🌧️', '🌧️', 'rain'],
        67: ['Pioggia gelata forte', '🌧️', '🌧️', 'rain'],
        71: ['Neve debole', '🌨️', '🌨️', 'snow'],
        73: ['Neve', '❄️', '❄️', 'snow'],
        75: ['Neve forte', '❄️', '❄️', 'snow'],
        77: ['Granelli di neve', '❄️', '❄️', 'snow'],
        80: ['Rovesci deboli', '🌦️', '🌧️', 'rain'],
        81: ['Rovesci', '🌧️', '🌧️', 'rain'],
        82: ['Rovesci violenti', '🌧️', '🌧️', 'rain'],
        85: ['Rovesci di neve', '🌨️', '🌨️', 'snow'],
        86: ['Forti rovesci di neve', '🌨️', '🌨️', 'snow'],
        95: ['Temporale', '⛈️', '⛈️', 'storm'],
        96: ['Temporale con grandine', '⛈️', '⛈️', 'storm'],
        99: ['Forte temporale con grandine', '⛈️', '⛈️', 'storm']
    };

    const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];

    /* ------------------------------------------------------------------ */
    /*  Utilità                                                           */
    /* ------------------------------------------------------------------ */

    const $ = (id) => document.getElementById(id);

    const store = {
        get(key, fallback) {
            try {
                const raw = localStorage.getItem(key);
                return raw === null ? fallback : JSON.parse(raw);
            } catch (e) {
                return fallback;
            }
        },
        set(key, value) {
            try {
                localStorage.setItem(key, JSON.stringify(value));
            } catch (e) { /* storage non disponibile: l'app funziona comunque */ }
        }
    };

    /* Crea un elemento DOM; i testi passano sempre da textContent (niente innerHTML). */
    function h(tag, attrs, ...children) {
        const el = document.createElement(tag);
        if (attrs) {
            for (const [key, value] of Object.entries(attrs)) {
                if (value === null || value === undefined) continue;
                if (key === 'class') el.className = value;
                else if (key === 'text') el.textContent = value;
                else el.setAttribute(key, value);
            }
        }
        for (const child of children.flat()) {
            if (child !== null && child !== undefined) el.append(child);
        }
        return el;
    }

    const qs = (params) => new URLSearchParams(params).toString();
    const isNum = (n) => typeof n === 'number' && Number.isFinite(n);

    async function fetchJSON(url, { timeout = 10000, signal } = {}) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeout);
        if (signal) {
            if (signal.aborted) controller.abort();
            else signal.addEventListener('abort', () => controller.abort(), { once: true });
        }
        try {
            const res = await fetch(url, { signal: controller.signal });
            if (!res.ok) {
                const err = new Error('HTTP ' + res.status);
                err.status = res.status;
                throw err;
            }
            return await res.json();
        } finally {
            clearTimeout(timer);
        }
    }

    const fmtClock = (ms) => new Date(ms).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    const placeKey = (p) => p.lat.toFixed(2) + ',' + p.lon.toFixed(2);
    const samePlace = (a, b) => Math.abs(a.lat - b.lat) < 0.02 && Math.abs(a.lon - b.lon) < 0.02;

    function sanitizePlace(p) {
        if (!p || typeof p !== 'object' || !isNum(p.lat) || !isNum(p.lon) || typeof p.name !== 'string' || !p.name) return null;
        return { name: p.name.slice(0, 80), admin: typeof p.admin === 'string' ? p.admin.slice(0, 120) : '', lat: p.lat, lon: p.lon };
    }

    /* ------------------------------------------------------------------ */
    /*  Stato                                                             */
    /* ------------------------------------------------------------------ */

    const savedUnits = store.get(KEYS.units, {});
    const state = {
        place: null,
        payload: null,
        requestId: 0,
        units: {
            temp: savedUnits.temp === 'f' ? 'f' : 'c',
            wind: savedUnits.wind === 'mph' ? 'mph' : 'kmh'
        },
        favorites: (Array.isArray(store.get(KEYS.favorites, [])) ? store.get(KEYS.favorites, []) : [])
            .map(sanitizePlace).filter(Boolean).slice(0, 20)
    };

    /* Cache degli ultimi risultati (per l'uso offline) */
    function cacheGet(key) {
        const cache = store.get(KEYS.cache, {});
        return cache && typeof cache === 'object' ? cache[key] || null : null;
    }

    function cachePut(key, payload) {
        const cache = store.get(KEYS.cache, {});
        const safe = cache && typeof cache === 'object' ? cache : {};
        safe[key] = payload;
        const keys = Object.keys(safe).sort((a, b) => (safe[b].fetchedAt || 0) - (safe[a].fetchedAt || 0));
        keys.slice(CACHE_MAX_ENTRIES).forEach((k) => delete safe[k]);
        store.set(KEYS.cache, safe);
    }

    /* ------------------------------------------------------------------ */
    /*  Formattazione                                                     */
    /* ------------------------------------------------------------------ */

    const toTemp = (c) => (state.units.temp === 'f' ? c * 9 / 5 + 32 : c);
    const fmtTemp = (c, withUnit = true) => {
        if (!isNum(c)) return '–';
        return Math.round(toTemp(c)) + (withUnit ? '°' + state.units.temp.toUpperCase() : '°');
    };
    const fmtWind = (kmh) => {
        if (!isNum(kmh)) return '–';
        return state.units.wind === 'mph'
            ? Math.round(kmh * 0.621371) + ' mph'
            : Math.round(kmh) + ' km/h';
    };
    const compass = (deg) => (isNum(deg) ? COMPASS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16] : '');

    function describe(code, isDay) {
        const entry = WMO[code];
        if (!entry) return { label: 'Condizioni non disponibili', icon: '🌡️', sky: 'cloudy' };
        return { label: entry[0], icon: isDay ? entry[1] : entry[2], sky: entry[3] };
    }

    function uvLabel(uv) {
        if (!isNum(uv)) return '';
        if (uv < 3) return 'Basso';
        if (uv < 6) return 'Moderato';
        if (uv < 8) return 'Alto';
        if (uv < 11) return 'Molto alto';
        return 'Estremo';
    }

    /* Le date di Open-Meteo arrivano già nel fuso orario della città (timezone=auto). */
    function dayLabel(dateStr, todayStr) {
        if (dateStr === todayStr) return 'Oggi';
        const d = new Date(dateStr + 'T12:00:00Z');
        const t = new Date(todayStr + 'T12:00:00Z');
        if (Math.round((d - t) / 86400000) === 1) return 'Domani';
        return d.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
    }

    /* ------------------------------------------------------------------ */
    /*  Messaggi e stato dell'interfaccia                                 */
    /* ------------------------------------------------------------------ */

    function setLoading(show) {
        $('loading').hidden = !show;
        $('refreshBtn').classList.toggle('spinning', show);
    }

    function showError(message) {
        const el = $('errorMessage');
        el.textContent = '❌ ' + message;
        el.hidden = false;
    }

    function clearError() {
        $('errorMessage').hidden = true;
    }

    function setStatus(message) {
        const el = $('status');
        el.textContent = message || '';
        el.hidden = !message;
    }

    /* ------------------------------------------------------------------ */
    /*  Rendering                                                         */
    /* ------------------------------------------------------------------ */

    function render(payload) {
        const { place, weather, air } = payload;
        const cur = weather.current;
        const daily = weather.daily;
        const hourly = weather.hourly;
        const isDay = cur.is_day === 1;
        const info = describe(cur.weather_code, isDay);

        $('emptyState').hidden = true;
        $('weatherInfo').hidden = false;

        $('cityName').textContent = place.name;
        const localTime = typeof cur.time === 'string' ? 'Ora locale ' + cur.time.slice(11, 16) : '';
        $('cityMeta').textContent = [place.admin, localTime].filter(Boolean).join(' · ');
        $('updated').textContent = 'Aggiornato alle ' + fmtClock(payload.fetchedAt);

        const card = $('weatherCard');
        card.dataset.sky = info.sky;
        card.dataset.night = isDay ? '0' : '1';
        $('weatherIcon').textContent = info.icon;
        $('temperature').textContent = fmtTemp(cur.temperature_2m);
        $('description').textContent = info.label;

        const today = daily && daily.time ? daily.time[0] : null;
        $('todayRange').textContent = today
            ? 'Max ' + fmtTemp(daily.temperature_2m_max[0], false) + ' · Min ' + fmtTemp(daily.temperature_2m_min[0], false)
            : '';
        $('sunrise').textContent = today && daily.sunrise[0] ? daily.sunrise[0].slice(11, 16) : '–';
        $('sunset').textContent = today && daily.sunset[0] ? daily.sunset[0].slice(11, 16) : '–';

        $('feelsLike').textContent = fmtTemp(cur.apparent_temperature);
        $('humidity').textContent = isNum(cur.relative_humidity_2m) ? Math.round(cur.relative_humidity_2m) + '%' : '–';
        $('wind').textContent = fmtWind(cur.wind_speed_10m);
        const windBits = [];
        if (isNum(cur.wind_direction_10m)) windBits.push('da ' + compass(cur.wind_direction_10m));
        if (isNum(cur.wind_gusts_10m)) windBits.push('raffiche ' + fmtWind(cur.wind_gusts_10m));
        $('windMeta').textContent = windBits.join(' · ');
        $('pressure').textContent = isNum(cur.surface_pressure) ? Math.round(cur.surface_pressure) + ' hPa' : '–';

        const rain = today ? daily.precipitation_probability_max[0] : null;
        $('rainProb').textContent = isNum(rain) ? Math.round(rain) + '%' : '–';
        const uv = today ? daily.uv_index_max[0] : null;
        $('uv').textContent = isNum(uv) ? uv.toFixed(1) : '–';
        $('uvMeta').textContent = uvLabel(uv);

        renderHourly(hourly, cur);
        renderDaily(daily, cur);
        renderAir(air);
        renderFavoriteButton();
        updateMap(place);
    }

    function renderHourly(hourly, cur) {
        const container = $('hourly');
        container.replaceChildren();
        if (!hourly || !Array.isArray(hourly.time) || typeof cur.time !== 'string') return;

        const startFrom = cur.time.slice(0, 13) + ':00';
        let start = hourly.time.findIndex((t) => t >= startFrom);
        if (start < 0) start = 0;

        hourly.time.slice(start, start + 24).forEach((time, offset) => {
            const i = start + offset;
            const info = describe(hourly.weather_code[i], hourly.is_day[i] === 1);
            const label = offset === 0 ? 'Ora' : time.slice(11, 16);
            const prob = hourly.precipitation_probability ? hourly.precipitation_probability[i] : null;
            const temp = fmtTemp(hourly.temperature_2m[i], false);
            container.append(h('div', {
                class: 'hour',
                role: 'listitem',
                'aria-label': label + ', ' + info.label + ', ' + temp + (isNum(prob) && prob >= 10 ? ', pioggia ' + prob + '%' : '')
            },
            h('span', { class: 'hour-time', text: label }),
            h('span', { class: 'hour-icon', 'aria-hidden': 'true', text: info.icon }),
            h('span', { class: 'hour-temp', text: temp }),
            h('span', { class: 'hour-rain', 'aria-hidden': 'true', text: isNum(prob) && prob >= 10 ? '💧' + Math.round(prob) + '%' : '' })));
        });
    }

    function renderDaily(daily, cur) {
        const container = $('forecastContainer');
        container.replaceChildren();
        if (!daily || !Array.isArray(daily.time)) return;
        const todayStr = daily.time[0];

        daily.time.forEach((date, i) => {
            const info = describe(daily.weather_code[i], true);
            const label = dayLabel(date, todayStr);
            const max = fmtTemp(daily.temperature_2m_max[i], false);
            const min = fmtTemp(daily.temperature_2m_min[i], false);
            const prob = daily.precipitation_probability_max ? daily.precipitation_probability_max[i] : null;
            container.append(h('div', {
                class: 'forecast-day',
                role: 'listitem',
                'aria-label': label + ', ' + info.label + ', massima ' + max + ', minima ' + min
            },
            h('div', { class: 'forecast-date', text: label }),
            h('div', { class: 'forecast-icon', 'aria-hidden': 'true', text: info.icon }),
            h('div', { class: 'forecast-temp', 'aria-hidden': 'true', text: max }),
            h('div', { class: 'forecast-temp-range', 'aria-hidden': 'true', text: 'min ' + min }),
            h('div', { class: 'forecast-desc', 'aria-hidden': 'true', text: info.label }),
            h('div', { class: 'forecast-rain', 'aria-hidden': 'true', text: isNum(prob) && prob >= 10 ? '💧 ' + Math.round(prob) + '%' : '' })));
        });
    }

    /* Scala europea dell'indice di qualità dell'aria (EEA) */
    function aqiBand(aqi) {
        if (aqi <= 20) return ['Buona', 'aqi-good'];
        if (aqi <= 40) return ['Discreta', 'aqi-fair'];
        if (aqi <= 60) return ['Moderata', 'aqi-moderate'];
        if (aqi <= 80) return ['Scarsa', 'aqi-poor'];
        if (aqi <= 100) return ['Molto scarsa', 'aqi-very-poor'];
        return ['Estremamente scarsa', 'aqi-extreme'];
    }

    function renderAir(air) {
        const container = $('airContent');
        container.replaceChildren();
        const cur = air && air.current;
        if (!cur) {
            container.append(h('p', { class: 'muted', text: 'Dati sulla qualità dell\'aria non disponibili per questa località.' }));
            return;
        }

        if (isNum(cur.european_aqi)) {
            const [label, cls] = aqiBand(cur.european_aqi);
            container.append(h('div', { class: 'aqi-indicator ' + cls, text: 'Qualità: ' + label + ' (AQI europeo: ' + Math.round(cur.european_aqi) + ')' }));
        }

        const rows = [
            ['PM2.5', cur.pm2_5], ['PM10', cur.pm10], ['NO₂', cur.nitrogen_dioxide],
            ['O₃', cur.ozone], ['SO₂', cur.sulphur_dioxide], ['CO', cur.carbon_monoxide]
        ].filter(([, value]) => isNum(value));

        if (rows.length) {
            container.append(h('ul', { class: 'pollutants' },
                rows.map(([name, value]) => h('li', null, h('strong', { text: name + ': ' }), value.toFixed(1) + ' μg/m³'))));
        } else if (!isNum(cur.european_aqi)) {
            container.append(h('p', { class: 'muted', text: 'Dati sulla qualità dell\'aria non disponibili per questa località.' }));
        }
    }

    /* ------------------------------------------------------------------ */
    /*  Caricamento dei dati                                              */
    /* ------------------------------------------------------------------ */

    const forecastUrl = (p) => API.forecast + '?' + qs({
        latitude: p.lat.toFixed(4),
        longitude: p.lon.toFixed(4),
        current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day,wind_speed_10m,wind_direction_10m,wind_gusts_10m,surface_pressure',
        hourly: 'temperature_2m,precipitation_probability,weather_code,is_day',
        daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max,uv_index_max',
        timezone: 'auto',
        forecast_days: 7,
        wind_speed_unit: 'kmh',
        temperature_unit: 'celsius'
    });

    const airUrl = (p) => API.air + '?' + qs({
        latitude: p.lat.toFixed(4),
        longitude: p.lon.toFixed(4),
        current: 'european_aqi,pm2_5,pm10,nitrogen_dioxide,ozone,sulphur_dioxide,carbon_monoxide',
        timezone: 'auto'
    });

    function validWeather(w) {
        return w && w.current && isNum(w.current.temperature_2m) && w.daily && Array.isArray(w.daily.time) && w.hourly && Array.isArray(w.hourly.time);
    }

    async function loadPlace(place, { background = false } = {}) {
        const id = ++state.requestId;
        const key = placeKey(place);
        state.place = place;
        clearError();
        if (!background) setLoading(true);

        try {
            const [weather, air] = await Promise.all([
                fetchJSON(forecastUrl(place)),
                fetchJSON(airUrl(place)).catch(() => null)
            ]);
            if (id !== state.requestId) return;
            if (!validWeather(weather)) throw new Error('Risposta non valida');

            const payload = { place, fetchedAt: Date.now(), weather, air };
            cachePut(key, payload);
            store.set(KEYS.last, place);
            state.payload = payload;
            setStatus('');
            render(payload);
        } catch (err) {
            if (id !== state.requestId) return;
            const cached = cacheGet(key);
            if (cached && validWeather(cached.weather)) {
                state.payload = cached;
                render(cached);
                setStatus('Non riesco ad aggiornare il meteo: ti mostro gli ultimi dati salvati (' + fmtClock(cached.fetchedAt) + ').');
            } else {
                showError(navigator.onLine
                    ? 'Non riesco a caricare il meteo in questo momento. Riprova tra poco.'
                    : 'Sei offline e non ci sono dati salvati per questa località.');
            }
        } finally {
            if (id === state.requestId) setLoading(false);
        }
    }

    async function geocode(name, count, signal) {
        const data = await fetchJSON(API.geocode + '?' + qs({ name, count, language: 'it', format: 'json' }), { signal });
        return Array.isArray(data.results) ? data.results : [];
    }

    const placeFromGeocode = (r) => ({
        name: r.name,
        admin: [r.admin1, r.country].filter(Boolean).join(', '),
        lat: r.latitude,
        lon: r.longitude
    });

    async function reverseName(lat, lon) {
        try {
            const data = await fetchJSON(API.reverse + '?' + qs({
                format: 'jsonv2', lat: lat.toFixed(5), lon: lon.toFixed(5), zoom: 10, 'accept-language': 'it'
            }), { timeout: 4000 });
            const a = data && data.address;
            if (!a) return null;
            const name = a.city || a.town || a.village || a.municipality || a.county || null;
            if (!name) return null;
            return { name, admin: [a.state, a.country].filter(Boolean).join(', ') };
        } catch (e) {
            return null;
        }
    }

    /* ------------------------------------------------------------------ */
    /*  Ricerca con suggerimenti                                          */
    /* ------------------------------------------------------------------ */

    const input = $('cityInput');
    const listbox = $('suggestions');
    let suggestions = [];
    let activeIndex = -1;
    let suggestTimer = null;
    let suggestController = null;

    function closeSuggestions() {
        listbox.hidden = true;
        listbox.replaceChildren();
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
        suggestions = [];
        activeIndex = -1;
    }

    function setActive(index) {
        activeIndex = index;
        [...listbox.children].forEach((li, i) => {
            const active = i === index;
            li.setAttribute('aria-selected', active ? 'true' : 'false');
            if (active) {
                input.setAttribute('aria-activedescendant', li.id);
                li.scrollIntoView({ block: 'nearest' });
            }
        });
        if (index < 0) input.removeAttribute('aria-activedescendant');
    }

    function openSuggestions(items) {
        suggestions = items;
        activeIndex = -1;
        listbox.replaceChildren();
        if (!items.length) {
            listbox.hidden = true;
            input.setAttribute('aria-expanded', 'false');
            return;
        }
        items.forEach((place, i) => {
            const li = h('li', { id: 'sugg-' + i, role: 'option', 'aria-selected': 'false' },
                h('span', { class: 'sugg-name', text: place.name }),
                h('span', { class: 'sugg-admin', text: place.admin }));
            /* pointerdown evita che il blur dell'input chiuda la lista prima del click */
            li.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                chooseSuggestion(place);
            });
            listbox.append(li);
        });
        listbox.hidden = false;
        input.setAttribute('aria-expanded', 'true');
    }

    function chooseSuggestion(place) {
        input.value = place.name;
        closeSuggestions();
        loadPlace(place);
    }

    input.addEventListener('input', () => {
        clearTimeout(suggestTimer);
        const query = input.value.trim();
        if (query.length < 2) {
            if (suggestController) suggestController.abort();
            closeSuggestions();
            return;
        }
        suggestTimer = setTimeout(async () => {
            if (suggestController) suggestController.abort();
            suggestController = new AbortController();
            try {
                const results = await geocode(query, 6, suggestController.signal);
                if (input.value.trim() === query) openSuggestions(results.map(placeFromGeocode));
            } catch (e) { /* suggerimenti opzionali: ignoro errori e annullamenti */ }
        }, 250);
    });

    input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeSuggestions();
        } else if (e.key === 'ArrowDown' && suggestions.length) {
            e.preventDefault();
            setActive((activeIndex + 1) % suggestions.length);
        } else if (e.key === 'ArrowUp' && suggestions.length) {
            e.preventDefault();
            setActive(activeIndex <= 0 ? suggestions.length - 1 : activeIndex - 1);
        }
    });

    input.addEventListener('blur', () => setTimeout(closeSuggestions, 150));

    $('searchForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        clearTimeout(suggestTimer);
        if (activeIndex >= 0 && suggestions[activeIndex]) {
            chooseSuggestion(suggestions[activeIndex]);
            return;
        }
        const query = input.value.trim();
        if (!query) {
            showError('Inserisci il nome di una città.');
            return;
        }
        if (suggestController) suggestController.abort();
        closeSuggestions();
        clearError();
        setLoading(true);
        try {
            const results = await geocode(query, 1);
            if (!results.length) {
                setLoading(false);
                showError('Città non trovata. Controlla il nome e riprova.');
                return;
            }
            const place = placeFromGeocode(results[0]);
            input.value = place.name;
            await loadPlace(place);
        } catch (err) {
            setLoading(false);
            showError(navigator.onLine ? 'Ricerca non riuscita. Riprova tra poco.' : 'Sei offline: non posso cercare nuove città.');
        }
    });

    /* ------------------------------------------------------------------ */
    /*  Geolocalizzazione                                                 */
    /* ------------------------------------------------------------------ */

    $('locateBtn').addEventListener('click', () => {
        if (!('geolocation' in navigator)) {
            showError('La geolocalizzazione non è supportata dal tuo browser.');
            return;
        }
        clearError();
        setLoading(true);
        navigator.geolocation.getCurrentPosition(
            async (pos) => {
                const { latitude: lat, longitude: lon } = pos.coords;
                const found = await reverseName(lat, lon);
                await loadPlace({
                    name: found ? found.name : 'La tua posizione',
                    admin: found ? found.admin : '',
                    lat,
                    lon
                });
            },
            (error) => {
                setLoading(false);
                let msg = 'Impossibile ottenere la tua posizione. ';
                if (error.code === error.PERMISSION_DENIED) msg += 'Hai negato il permesso di geolocalizzazione.';
                else if (error.code === error.POSITION_UNAVAILABLE) msg += 'Posizione non disponibile.';
                else msg += 'Timeout nella richiesta.';
                showError(msg);
            },
            { timeout: 10000, maximumAge: 10 * 60 * 1000 }
        );
    });

    /* ------------------------------------------------------------------ */
    /*  Preferiti e località rapide                                       */
    /* ------------------------------------------------------------------ */

    function saveFavorites() {
        store.set(KEYS.favorites, state.favorites);
        renderFavorites();
        renderFavoriteButton();
    }

    function renderFavorites() {
        const list = $('favList');
        list.replaceChildren();
        $('favorites').hidden = state.favorites.length === 0;
        state.favorites.forEach((place) => {
            const open = h('button', { type: 'button', class: 'chip', text: place.name, title: place.admin || place.name });
            open.addEventListener('click', () => {
                input.value = place.name;
                loadPlace(place);
            });
            const remove = h('button', { type: 'button', class: 'chip-remove', 'aria-label': 'Rimuovi ' + place.name + ' dai preferiti', text: '×' });
            remove.addEventListener('click', () => {
                state.favorites = state.favorites.filter((f) => !samePlace(f, place));
                saveFavorites();
            });
            list.append(h('li', { class: 'chip-item' }, open, remove));
        });
    }

    function renderFavoriteButton() {
        const btn = $('favBtn');
        const isFav = !!state.place && state.favorites.some((f) => samePlace(f, state.place));
        btn.textContent = isFav ? '★' : '☆';
        btn.setAttribute('aria-pressed', isFav ? 'true' : 'false');
        const label = isFav ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti';
        btn.setAttribute('aria-label', label);
        btn.title = label;
    }

    $('favBtn').addEventListener('click', () => {
        if (!state.place) return;
        const isFav = state.favorites.some((f) => samePlace(f, state.place));
        if (isFav) {
            state.favorites = state.favorites.filter((f) => !samePlace(f, state.place));
        } else if (state.favorites.length < 20) {
            state.favorites.push(sanitizePlace(state.place));
        }
        saveFavorites();
    });

    function renderQuickPicks() {
        const list = $('quickPicks');
        QUICK_PICKS.forEach((place) => {
            const btn = h('button', { type: 'button', class: 'chip', text: place.name });
            btn.addEventListener('click', () => {
                input.value = place.name;
                loadPlace(place);
            });
            list.append(h('li', { class: 'chip-item' }, btn));
        });
    }

    /* ------------------------------------------------------------------ */
    /*  Unità di misura                                                   */
    /* ------------------------------------------------------------------ */

    function syncUnitButtons() {
        document.querySelectorAll('[data-unit-group]').forEach((btn) => {
            const pressed = state.units[btn.dataset.unitGroup] === btn.dataset.value;
            btn.setAttribute('aria-pressed', pressed ? 'true' : 'false');
        });
    }

    document.querySelectorAll('[data-unit-group]').forEach((btn) => {
        btn.addEventListener('click', () => {
            state.units[btn.dataset.unitGroup] = btn.dataset.value;
            store.set(KEYS.units, state.units);
            syncUnitButtons();
            if (state.payload) render(state.payload);
        });
    });

    /* ------------------------------------------------------------------ */
    /*  Mappa e radar                                                     */
    /* ------------------------------------------------------------------ */

    let map = null;
    let marker = null;
    let radarLayer = null;
    let radarCache = { at: 0, data: null };

    function updateMap(place) {
        if (typeof L === 'undefined') {
            $('map').hidden = true;
            $('radarBtn').hidden = true;
            return;
        }
        if (!map) {
            map = L.map('map', { scrollWheelZoom: false }).setView([place.lat, place.lon], 8);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '© OpenStreetMap contributors',
                maxZoom: 19
            }).addTo(map);
            marker = L.marker([place.lat, place.lon]).addTo(map);
        } else {
            map.setView([place.lat, place.lon], map.getZoom() || 8);
            marker.setLatLng([place.lat, place.lon]);
        }
        map.invalidateSize();
    }

    async function loadRadar() {
        if (radarCache.data && Date.now() - radarCache.at < RADAR_REFRESH_MS) return radarCache.data;
        const data = await fetchJSON(API.radar);
        const past = data && data.radar && data.radar.past;
        if (!data.host || !Array.isArray(past) || !past.length) throw new Error('Radar non disponibile');
        radarCache = { at: Date.now(), data: { host: data.host, frame: past[past.length - 1] } };
        return radarCache.data;
    }

    $('radarBtn').addEventListener('click', async () => {
        const btn = $('radarBtn');
        if (!map) return;
        if (radarLayer) {
            map.removeLayer(radarLayer);
            radarLayer = null;
            btn.setAttribute('aria-pressed', 'false');
            $('radarInfo').textContent = '';
            return;
        }
        btn.disabled = true;
        try {
            const radar = await loadRadar();
            /* Il radar gratuito arriva fino allo zoom 7: sopra, Leaflet ingrandisce le tessere. */
            radarLayer = L.tileLayer(radar.host + radar.frame.path + '/256/{z}/{x}/{y}/2/1_1.png', {
                opacity: 0.7,
                maxNativeZoom: 7,
                maxZoom: 19,
                attribution: 'Radar © RainViewer'
            }).addTo(map);
            btn.setAttribute('aria-pressed', 'true');
            $('radarInfo').textContent = 'Radar delle ' + fmtClock(radar.frame.time * 1000) + ' (ultima rilevazione disponibile).';
        } catch (e) {
            setStatus('Il radar della pioggia non è disponibile al momento.');
        } finally {
            btn.disabled = false;
        }
    });

    /* ------------------------------------------------------------------ */
    /*  Aggiornamento, offline, installazione                             */
    /* ------------------------------------------------------------------ */

    $('refreshBtn').addEventListener('click', () => {
        if (state.place) loadPlace(state.place);
    });

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && state.place && state.payload
            && Date.now() - state.payload.fetchedAt > REFRESH_AFTER_MS) {
            loadPlace(state.place, { background: true });
        }
    });

    window.addEventListener('offline', () => setStatus('Sei offline: vedi gli ultimi dati salvati.'));
    window.addEventListener('online', () => {
        setStatus('');
        if (state.place) loadPlace(state.place, { background: true });
    });

    let installPrompt = null;
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        installPrompt = e;
        $('installBtn').hidden = false;
    });
    window.addEventListener('appinstalled', () => {
        installPrompt = null;
        $('installBtn').hidden = true;
    });
    $('installBtn').addEventListener('click', async () => {
        if (!installPrompt) return;
        installPrompt.prompt();
        await installPrompt.userChoice.catch(() => null);
        installPrompt = null;
        $('installBtn').hidden = true;
    });

    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('service-worker.js').catch(() => { /* la PWA funziona anche senza */ });
        });
    }

    /* ------------------------------------------------------------------ */
    /*  Avvio                                                             */
    /* ------------------------------------------------------------------ */

    function init() {
        syncUnitButtons();
        renderFavorites();
        renderQuickPicks();

        const last = sanitizePlace(store.get(KEYS.last, null));
        if (!last) return;

        const cached = cacheGet(placeKey(last));
        if (cached && validWeather(cached.weather)) {
            /* Mostro subito i dati salvati e aggiorno in background. */
            state.place = last;
            state.payload = cached;
            render(cached);
            if (navigator.onLine) loadPlace(last, { background: true });
            else setStatus('Sei offline: vedi gli ultimi dati salvati.');
        } else {
            loadPlace(last);
        }
    }

    init();
})();
