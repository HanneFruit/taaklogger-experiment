# Taaklogger experiment

Simpele statische website om tijdens het telefoon-experiment bij te houden wanneer elke opdracht begint, zodat je een tijdlijn kunt leggen naast de logs van de telefoon.

## Gebruik

Online: **https://hannefruit.github.io/taaklogger-experiment/** (GitHub Pages).

Of lokaal:
1. Start een lokale server in deze map:
   ```
   python -m http.server 8000
   ```
2. Open op de telefoon `http://<ip-van-je-laptop>:8000` (zelfde wifi), of op de laptop `http://localhost:8000`.
   `index.html` direct openen werkt ook, maar dan blijft het scherm niet automatisch aan.
3. Vul naam, datum, ronde (telefoon wordt automatisch ingevuld) in en druk op **Start**.
4. **Volgende** logt het begin van de volgende opdracht. **Vorige** maakt de laatste overgang ongedaan: de vorige opdracht loopt dan gewoon door alsof er niet geklikt is.
5. Bij de laatste opdracht wordt de knop **Afronden**. Daarna kun je CSV/JSON downloaden.

Elke klik wordt meteen in de browseropslag (localStorage) bewaard én, als de Google Sheet is gekoppeld, naar de Sheet gestuurd. Zonder internet blijven klikken in een wachtrij staan en worden ze later alsnog verstuurd. Sluit je per ongeluk de tab, dan kun je bij openen **Doorgaan**.

## Google Sheet koppelen (centrale opslag)

1. Maak een nieuwe Google Sheet (bijv. "Taaklogger data").
2. Kies **Extensies → Apps Script**, wis wat er staat en plak de inhoud van [`apps-script/Code.gs`](apps-script/Code.gs).
3. Verander bovenaan `WACHTWOORD` in een eigen wachtwoord en sla op.
4. **Implementeren → Nieuwe implementatie** → type **Web-app**. Uitvoeren als: **Ik**. Wie heeft toegang: **Iedereen**. Klik Implementeren en geef toestemming.
5. Kopieer de web-app-URL (eindigt op `/exec`) en zet die in `config.js` bij `SHEET_URL`.
6. Open op elk apparaat `overzicht.html`, vul het wachtwoord in en klik **Opslaan & testen**.

De Sheet krijgt twee tabbladen: **Sessies** (één rij per sessie, incl. volledige JSON) en **Taken** (één rij per opdracht, zelfde kolommen als de CSV). Pas je later `Code.gs` aan, kies dan *Implementaties beheren → bewerken → nieuwe versie*, zodat de URL hetzelfde blijft.

`resultaten.html` toont grafieken: een tijdlijn per sessie, de duur per opdracht per telefoon, een vergelijking per persoon over telefoons en een tabel met totale duur. Als je opdrachten toevoegt, zet ze dan in `GROEPEN` bovenin `resultaten.js` (bepaalt de kleur in de tijdlijn).

`overzicht.html` toont per persoon welke rondes af zijn, en heeft downloads van alles, wissen per sessie en import van JSON van een ander apparaat.

## Aanpassen

Alles staat in `config.js`:
- `RONDES`: per ronde de telefoon. De repo is openbaar, dus geen unlockcodes in de config: die staan op het uitgeprinte instructieblad.
- `ALGEMEEN`: artikellink. WhatsApp-contact, vaste tekst en unlockcodes staan op het uitgeprinte instructieblad.
- `TAKEN`: de opdrachten. Placeholders zoals `{artikelLink}` worden ingevuld; waarden in een ronde gaan voor op `ALGEMEEN`. Een ronde kan een eigen `taken: [...]` lijst krijgen.

## Output (CSV, één rij per opdracht)

`sessie_id, persoon, datum, ronde, telefoon, taak_nr, taak_id, start_iso, start_ms, eind_iso, eind_ms, duur_s`

Tijden zijn UTC (ISO 8601 met milliseconden) en Unix-tijd in ms. Eind = start van de volgende opdracht (of het moment van afronden).
De JSON bevat daarnaast een lijst `correcties` met elke Vorige-klik.
