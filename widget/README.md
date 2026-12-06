# 📱 Widget SkyCheck per iPhone

Una web app (PWA) non può creare widget sulla schermata Home di iPhone: servirebbe un'app nativa. Questo script usa invece l'app gratuita **[Scriptable](https://apps.apple.com/app/id1405459188)**, che permette di scrivere widget in JavaScript. Mostra gli stessi dati di SkyCheck (Open-Meteo), senza chiavi API e senza account.

## Installazione (2 minuti)

1. Installa **Scriptable** dall'App Store (gratis).
2. Apri [`skycheck-widget.js`](skycheck-widget.js) su GitHub, tocca **Raw** e copia tutto il testo.
3. In Scriptable tocca **+**, incolla il codice e rinomina lo script in **SkyCheck** (tocca il titolo in alto). Tocca ▶︎ per vedere l'anteprima: la prima volta iOS chiede il permesso di usare la posizione.
4. Sulla schermata Home tieni premuto in un punto vuoto → **+** → **Scriptable** → scegli la dimensione → **Aggiungi widget**.
5. Tocca il widget (o tienilo premuto → **Modifica widget**) e imposta:
   - **Script:** SkyCheck
   - **Parameter:** vuoto per la tua posizione, oppure il nome di una città (`Napoli`), oppure `latitudine,longitudine` (`40.85,14.27`)

Per avere più città, aggiungi più widget con parametri diversi.

## Cosa mostra

| Formato | Contenuto |
| --- | --- |
| Piccolo | città, icona, temperatura, descrizione, massima e minima |
| Medio | come il piccolo + prossime 4 ore |
| Grande | come il medio, prossime 6 ore + 4 giorni |
| Schermata di blocco | in linea, circolare, rettangolare |

Il colore dello sfondo segue il cielo (sereno, nuvoloso, pioggia, neve, temporale, notte). Toccando il widget si apre SkyCheck. Se manca la rete, mostra gli ultimi dati salvati con la scritta "Offline".

## Note

- iOS decide ogni quanto aggiornare i widget: lo script chiede un aggiornamento ogni 30 minuti, ma non è garantito.
- Per la posizione attuale, Scriptable deve avere il permesso di localizzazione (Impostazioni → Scriptable → Posizione). Se non è concesso, il widget ripiega su Napoli.
- Dati meteo: [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0), gratuiti per uso non commerciale.
- Lo script è stato provato con un simulatore delle API di Scriptable; l'aspetto sul telefono può richiedere piccoli ritocchi di dimensioni dei testi.
