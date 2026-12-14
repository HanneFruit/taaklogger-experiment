// ============================================================
//  CONFIGURATIE — pas dit bestand aan voor je experiment.
// ============================================================

// Web-app-URL van het Google Apps Script (zie README). Leeg = alleen opslag in de browser.
// Het wachtwoord staat NIET hier (de repo is openbaar); dat tik je één keer per apparaat in op de overzichtspagina.
const SHEET_URL = "https://script.google.com/macros/s/AKfycbzQT5ijhDozZwF-6XmReAjCFH-0rb1a4_6zUkXtEJUmASej866MihvBXnmg-jcRhuJg/exec";
//
// Placeholders in een taaktekst, zoals {artikelLink}, worden
// ingevuld met de waarden hieronder. Een waarde in een ronde gaat
// voor op dezelfde waarde in ALGEMEEN, dus je kunt per ronde/telefoon
// bijvoorbeeld een ander artikel geven.

const ALGEMEEN = {
  artikelLink: "https://www.nrc.nl/nieuws/2026/12/02/als-de-sint-niet-blijkt-te-bestaan-ik-mag-niet-liegen-maar-mijn-ouders-liegen-wel-a4942821",
};

// Elke ronde hoort bij één telefoon. Vul de telefoonnaam in.
// LET OP: deze repo is openbaar, zet hier dus geen unlockcodes neer.
// Optioneel: geef een ronde een eigen `taken: [...]` lijst als die ronde
// andere opdrachten heeft dan de standaardlijst hieronder.
const RONDES = [
  { ronde: 1, telefoon: "iPhone 1" },
  { ronde: 2, telefoon: "iPhone 2" },
  { ronde: 3, telefoon: "Android 1" },
];

// Standaard takenlijst. `id` is een korte naam die in de CSV komt;
// `tekst` is wat de proefpersoon op het scherm ziet (HTML mag).
const TAKEN = [
  { id: "unlock_start", tekst: "Unlock de telefoon. De code staat op je uitgeprinte instructieblad." },
  { id: "timer_zetten", tekst: "Zet een timer van twee minuten. Wanneer de timer gaat mag je hem uitzetten hoe je wilt, ga wel hierna meteen verder met de volgende opdracht." },
  { id: "lopen_gang", tekst: "Loop de tijd van de timer die je net gezet hebt over de gang hier, blijf gelijkvloers. Loop op je normale tempo een beetje heen en weer." },
  { id: "trap", tekst: "Loop naar de begane grond, en ook weer naar boven." },
  { id: "browser_muis", tekst: "Vind een draadloze muis op een online shopsite naar jouw keuze, in de browser. Je hoeft hem niet te bestellen." },
  { id: "uit_unlock_1", tekst: "Zet de telefoon uit, leg hem face down op tafel, pak de telefoon op, en unlock de telefoon weer." },
  { id: "whatsapp_vast", tekst: "Open WhatsApp, en verstuur de tekst van je instructieblad aan het contact dat daarop staat." },
  { id: "whatsapp_vrij", tekst: "Blijf in WhatsApp, en vertel aan hetzelfde contact wat je graag vanavond zou willen eten, en dat jij wel langs de supermarkt gaat. Doe dit zoals je het normaal ook zelf zou doen." },
  { id: "maps_ah", tekst: "Open Google Maps, en navigeer naar de dichtstbijzijnde Albert Heijn. Je hoeft er niet echt heen, breek de navigatie af als het je is gelukt." },
  { id: "uit_unlock_2", tekst: "Zet de telefoon uit, leg hem face down op tafel, pak de telefoon op, en unlock de telefoon weer." },
  { id: "artikel_lezen", tekst: "Ga naar <a href=\"{artikelLink}\" target=\"_blank\" rel=\"noopener\">deze link</a>, hij is al geopend in de browser, en lees het artikel." },
  { id: "foto", tekst: "Open de camera, en maak een foto van het uitzicht hier." },
  { id: "einde", tekst: "Zet de telefoon uit, leg hem face down op tafel. Je bent klaar!" },
];
