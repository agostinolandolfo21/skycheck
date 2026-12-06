'use strict';
// SkyCheck - widget meteo per iPhone (app Scriptable)
// Dati: Open-Meteo.com (CC BY 4.0), nessuna chiave API.
//
// Parametro del widget (opzionale):
//   - vuoto            -> usa la tua posizione attuale
//   - "Napoli"         -> cerca la città per nome
//   - "40.85,14.27"    -> latitudine,longitudine
// Guida completa: https://github.com/agostinolandolfo21/skycheck/tree/main/widget

const SITE_URL = 'https://agostinolandolfo21.github.io/skycheck/';
const DEFAULT_PLACE = { name: 'Napoli', lat: 40.8522, lon: 14.2681 };
const CACHE_FILE = 'skycheck-widget-cache.json';
const REFRESH_MINUTES = 30;

// Codici WMO -> [descrizione, icona giorno, icona notte, cielo]
const WMO = {
  0: ['Sereno', '☀️', '🌙', 'clear'], 1: ['Quasi sereno', '🌤️', '🌙', 'clear'],
  2: ['Poco nuvoloso', '⛅', '☁️', 'cloudy'], 3: ['Coperto', '☁️', '☁️', 'cloudy'],
  45: ['Nebbia', '🌫️', '🌫️', 'fog'], 48: ['Nebbia con brina', '🌫️', '🌫️', 'fog'],
  51: ['Pioggerella', '🌦️', '🌧️', 'rain'], 53: ['Pioggerella', '🌦️', '🌧️', 'rain'], 55: ['Pioggerella forte', '🌧️', '🌧️', 'rain'],
  56: ['Pioggia gelata', '🌧️', '🌧️', 'rain'], 57: ['Pioggia gelata', '🌧️', '🌧️', 'rain'],
  61: ['Pioggia debole', '🌧️', '🌧️', 'rain'], 63: ['Pioggia', '🌧️', '🌧️', 'rain'], 65: ['Pioggia forte', '🌧️', '🌧️', 'rain'],
  66: ['Pioggia gelata', '🌧️', '🌧️', 'rain'], 67: ['Pioggia gelata', '🌧️', '🌧️', 'rain'],
  71: ['Neve debole', '🌨️', '🌨️', 'snow'], 73: ['Neve', '❄️', '❄️', 'snow'], 75: ['Neve forte', '❄️', '❄️', 'snow'], 77: ['Neve granulare', '❄️', '❄️', 'snow'],
  80: ['Rovesci', '🌦️', '🌧️', 'rain'], 81: ['Rovesci', '🌧️', '🌧️', 'rain'], 82: ['Rovesci violenti', '🌧️', '🌧️', 'rain'],
  85: ['Rovesci di neve', '🌨️', '🌨️', 'snow'], 86: ['Rovesci di neve', '🌨️', '🌨️', 'snow'],
  95: ['Temporale', '⛈️', '⛈️', 'storm'], 96: ['Temporale e grandine', '⛈️', '⛈️', 'storm'], 99: ['Temporale e grandine', '⛈️', '⛈️', 'storm']
};

// Stessi colori della web app
const SKY = {
  clear: ['#1d56a3', '#2a6ec2'], cloudy: ['#44566e', '#5a6d86'], fog: ['#505a66', '#66717e'],
  rain: ['#2f4157', '#45586f'], snow: ['#41607e', '#587794'], storm: ['#2a2c47', '#463b66'],
  night: ['#111833', '#232c58']
};

const pad = (n) => String(n).padStart(2, '0');
const isNum = (n) => typeof n === 'number' && isFinite(n);

function describe(code, isDay) {
  const e = WMO[code];
  if (!e) return { label: 'Meteo', icon: '🌡️', sky: 'cloudy' };
  return { label: e[0], icon: isDay ? e[1] : e[2], sky: e[3] };
}

const degrees = (v) => (isNum(v) ? Math.round(v) + '°' : '–');

async function getJSON(url) {
  const req = new Request(url);
  req.timeoutInterval = 12;
  return await req.loadJSON();
}

/* ---------- Cache (per mostrare l'ultimo meteo se la rete non c'è) ---------- */

function cachePath() {
  const fm = FileManager.local();
  return { fm, path: fm.joinPath(fm.documentsDirectory(), CACHE_FILE) };
}

function readCache() {
  try {
    const { fm, path } = cachePath();
    if (!fm.fileExists(path)) return {};
    return JSON.parse(fm.readString(path)) || {};
  } catch (e) {
    return {};
  }
}

function writeCache(key, value) {
  try {
    const { fm, path } = cachePath();
    const all = readCache();
    all[key] = value;
    fm.writeString(path, JSON.stringify(all));
  } catch (e) { /* senza cache il widget funziona comunque */ }
}

/* ---------- Posizione ---------- */

async function placeName(lat, lon) {
  try {
    const found = await Location.reverseGeocode(lat, lon, 'it_IT');
    const p = found && found[0];
    return (p && (p.locality || p.subAdministrativeArea || p.administrativeArea)) || 'La tua posizione';
  } catch (e) {
    return 'La tua posizione';
  }
}

async function resolvePlace(param) {
  const text = (param || '').trim();

  const coords = text.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (coords) {
    const lat = parseFloat(coords[1]);
    const lon = parseFloat(coords[2]);
    return { name: await placeName(lat, lon), lat, lon };
  }

  if (text) {
    const url = 'https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(text) + '&count=1&language=it&format=json';
    const data = await getJSON(url);
    const r = data && data.results && data.results[0];
    if (!r) throw new Error('Città non trovata: ' + text);
    return { name: r.name, lat: r.latitude, lon: r.longitude };
  }

  try {
    Location.setAccuracyToKilometer();
    const here = await Location.current();
    return { name: await placeName(here.latitude, here.longitude), lat: here.latitude, lon: here.longitude };
  } catch (e) {
    return DEFAULT_PLACE;
  }
}

/* ---------- Dati meteo ---------- */

async function fetchWeather(place) {
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + place.lat.toFixed(4) + '&longitude=' + place.lon.toFixed(4)
    + '&current=temperature_2m,apparent_temperature,weather_code,is_day'
    + '&hourly=temperature_2m,weather_code,is_day,precipitation_probability'
    + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
    + '&timezone=auto&forecast_days=5';
  const w = await getJSON(url);
  if (!w || !w.current || !isNum(w.current.temperature_2m) || !w.hourly || !w.daily) throw new Error('Risposta non valida');
  return w;
}

async function loadData(param) {
  const key = (param || 'posizione').trim().toLowerCase();
  try {
    const place = await resolvePlace(param);
    const weather = await fetchWeather(place);
    const data = { place, weather, fetchedAt: Date.now(), offline: false };
    writeCache(key, data);
    return data;
  } catch (e) {
    const cached = readCache()[key];
    if (cached && cached.weather) return Object.assign({}, cached, { offline: true });
    throw e;
  }
}

function upcomingHours(w, count) {
  const nowHour = w.current.time.slice(0, 13) + ':00';
  let start = w.hourly.time.findIndex((t) => t >= nowHour);
  if (start < 0) start = 0;
  const hours = [];
  for (let i = start; i < start + count && i < w.hourly.time.length; i++) {
    hours.push({
      label: i === start ? 'Ora' : w.hourly.time[i].slice(11, 16),
      info: describe(w.hourly.weather_code[i], w.hourly.is_day[i] === 1),
      temp: w.hourly.temperature_2m[i],
      rain: w.hourly.precipitation_probability ? w.hourly.precipitation_probability[i] : null
    });
  }
  return hours;
}

function dayName(dateStr, index) {
  if (index === 0) return 'Oggi';
  if (index === 1) return 'Domani';
  const names = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
  return names[new Date(dateStr + 'T12:00:00Z').getUTCDay()];
}

/* ---------- Disegno del widget ---------- */

function gradientFor(sky, isDay) {
  const [a, b] = SKY[isDay ? sky : 'night'];
  const g = new LinearGradient();
  g.colors = [new Color(a), new Color(b)];
  g.locations = [0, 1];
  return g;
}

function text(parent, value, size, weight, opacity) {
  const t = parent.addText(String(value));
  t.font = weight === 'bold' ? Font.boldSystemFont(size)
    : weight === 'semibold' ? Font.semiboldSystemFont(size)
    : weight === 'medium' ? Font.mediumSystemFont(size)
    : Font.systemFont(size);
  t.textColor = Color.white();
  if (opacity !== undefined) t.textOpacity = opacity;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.7;
  return t;
}

function updatedLabel(data) {
  const d = new Date(data.fetchedAt);
  return (data.offline ? 'Offline · ' : 'Agg. ') + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

function buildCurrentBlock(parent, data, big) {
  const c = data.weather.current;
  const today = data.weather.daily;
  const info = describe(c.weather_code, c.is_day === 1);

  text(parent, data.place.name, big ? 17 : 14, 'semibold');
  const row = parent.addStack();
  row.layoutHorizontally();
  row.centerAlignContent();
  text(row, info.icon, big ? 34 : 28);
  row.addSpacer(6);
  text(row, degrees(c.temperature_2m), big ? 40 : 34, 'bold');
  text(parent, info.label, 13, 'medium', 0.95);
  text(parent, 'Max ' + degrees(today.temperature_2m_max[0]) + '  Min ' + degrees(today.temperature_2m_min[0]), 12, 'regular', 0.9);
  return info;
}

function buildHours(parent, data, count, big) {
  const row = parent.addStack();
  row.layoutHorizontally();
  upcomingHours(data.weather, count).forEach((h, i, all) => {
    const col = row.addStack();
    col.layoutVertically();
    col.centerAlignContent();
    text(col, h.label, 11, 'medium', 0.85).centerAlignText();
    text(col, h.info.icon, big ? 20 : 18).centerAlignText();
    text(col, degrees(h.temp), 13, 'semibold').centerAlignText();
    if (isNum(h.rain) && h.rain >= 20) text(col, '💧' + Math.round(h.rain) + '%', 10, 'regular', 0.85).centerAlignText();
    if (i < all.length - 1) row.addSpacer();
  });
}

function buildDays(parent, data) {
  const d = data.weather.daily;
  d.time.slice(0, 4).forEach((date, i) => {
    const row = parent.addStack();
    row.layoutHorizontally();
    row.centerAlignContent();
    const info = describe(d.weather_code[i], true);
    const name = text(row, dayName(date, i), 14, 'medium');
    name.lineLimit = 1;
    row.addSpacer();
    text(row, info.icon, 16);
    if (isNum(d.precipitation_probability_max[i]) && d.precipitation_probability_max[i] >= 20) {
      text(row, ' 💧' + Math.round(d.precipitation_probability_max[i]) + '%', 11, 'regular', 0.85);
    }
    row.addSpacer(10);
    text(row, degrees(d.temperature_2m_max[i]) + ' / ' + degrees(d.temperature_2m_min[i]), 14, 'semibold');
    if (i < 3) parent.addSpacer(4);
  });
}

function buildWidget(data, family) {
  const w = new ListWidget();
  const c = data.weather.current;
  const info = describe(c.weather_code, c.is_day === 1);

  w.backgroundGradient = gradientFor(info.sky, c.is_day === 1);
  w.url = SITE_URL;
  w.refreshAfterDate = new Date(Date.now() + REFRESH_MINUTES * 60 * 1000);

  if (family === 'accessoryInline') {
    w.addText(info.icon + ' ' + degrees(c.temperature_2m) + ' ' + data.place.name);
    return w;
  }

  if (family === 'accessoryCircular') {
    const t1 = w.addText(info.icon);
    t1.centerAlignText();
    const t2 = w.addText(degrees(c.temperature_2m));
    t2.centerAlignText();
    return w;
  }

  if (family === 'accessoryRectangular') {
    w.addText(data.place.name + ' ' + info.icon);
    w.addText(degrees(c.temperature_2m) + '  ' + info.label);
    w.addText('Max ' + degrees(data.weather.daily.temperature_2m_max[0]) + ' Min ' + degrees(data.weather.daily.temperature_2m_min[0]));
    return w;
  }

  if (family === 'medium') {
    w.setPadding(12, 14, 10, 14);
    const row = w.addStack();
    row.layoutHorizontally();
    const left = row.addStack();
    left.layoutVertically();
    buildCurrentBlock(left, data, false);
    row.addSpacer();
    const right = row.addStack();
    right.layoutVertically();
    right.addSpacer();
    buildHours(right, data, 4, false);
    right.addSpacer();
    w.addSpacer();
    text(w, updatedLabel(data), 10, 'regular', 0.7);
    return w;
  }

  if (family === 'large' || family === 'extraLarge') {
    w.setPadding(16, 16, 12, 16);
    buildCurrentBlock(w, data, true);
    w.addSpacer(10);
    buildHours(w, data, family === 'extraLarge' ? 8 : 6, true);
    w.addSpacer(12);
    buildDays(w, data);
    w.addSpacer();
    text(w, updatedLabel(data), 10, 'regular', 0.7);
    return w;
  }

  // small (e anteprima predefinita)
  w.setPadding(12, 14, 10, 14);
  buildCurrentBlock(w, data, false);
  w.addSpacer();
  text(w, updatedLabel(data), 10, 'regular', 0.7);
  return w;
}

function buildMessage(message) {
  const w = new ListWidget();
  w.backgroundColor = new Color('#2a2c47');
  w.url = SITE_URL;
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  text(w, '☁️ SkyCheck', 15, 'bold');
  w.addSpacer(6);
  const t = text(w, message, 12, 'regular', 0.9);
  t.lineLimit = 4;
  return w;
}

/* ---------- Avvio ---------- */

async function main() {
  const family = config.widgetFamily || 'medium';
  let widget;
  try {
    const data = await loadData(args.widgetParameter);
    widget = buildWidget(data, family);
  } catch (e) {
    widget = buildMessage('Meteo non disponibile. Controlla la connessione o il nome della città nel parametro del widget.');
  }

  if (config.runsInWidget) {
    Script.setWidget(widget);
  } else {
    // eseguito dall'app Scriptable: anteprima
    if (family === 'small') await widget.presentSmall();
    else if (family === 'large') await widget.presentLarge();
    else await widget.presentMedium();
  }
  Script.complete();
}

await main();
