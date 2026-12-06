# ☁️ SkyCheck

App meteo gratuita e installabile (PWA): previsioni orarie e a 7 giorni, radar della pioggia, qualità dell'aria, alba e tramonto per qualsiasi città del mondo.

**Online:** https://agostinolandolfo21.github.io/skycheck/

## Funzioni

- Ricerca con suggerimenti, geolocalizzazione e città preferite
- Meteo attuale, prossime 24 ore e 7 giorni (minime/massime reali, probabilità di pioggia)
- Alba, tramonto e ora locale nel fuso orario della città cercata
- Vento con direzione e raffiche, pressione, indice UV
- Qualità dell'aria con indice europeo (PM2.5, PM10, NO₂, O₃, SO₂, CO)
- Mappa con radar della pioggia
- °C/°F e km/h/mph
- Funziona offline con gli ultimi dati salvati; installabile su Android, iOS e desktop

## Widget iPhone

Le PWA non possono fare widget su iOS. In [`widget/`](widget/) c'è uno script per l'app gratuita Scriptable che mostra il meteo di SkyCheck sulla schermata Home e sulla schermata di blocco: [guida all'installazione](widget/README.md).

## Struttura

| File | Contenuto |
| --- | --- |
| `index.html` | Struttura della pagina, SEO, dati strutturati, CSP |
| `style.css` | Stile (tema chiaro/scuro automatico) |
| `app.js` | Logica dell'app |
| `service-worker.js` | Cache dell'app shell per l'uso offline |
| `manifest.json` | Configurazione PWA |
| `vendor/leaflet/` | Leaflet 1.9.4 (copia locale, niente CDN) |

Non servono build né dipendenze: è un sito statico, basta pubblicare la cartella (es. GitHub Pages).

## Fonti dei dati

- Meteo e geocodifica: [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0), senza chiave API
- Qualità dell'aria: CAMS tramite Open-Meteo
- Mappa: © OpenStreetMap contributors
- Radar: [RainViewer](https://www.rainviewer.com/) (versione gratuita: ultime 2 ore, zoom nativo fino a 7)
- Nome della località da geolocalizzazione: Nominatim (OpenStreetMap)

> Open-Meteo è gratuito per uso non commerciale. Se in futuro l'app avrà pubblicità o abbonamenti, serve una licenza commerciale.

## Rilasciare una nuova versione

Dopo ogni modifica ai file dell'app, cambia `VERSION` in `service-worker.js` (es. `skycheck-v4`) così il browser aggiorna la cache dei visitatori.
