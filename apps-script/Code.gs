/**
 * Taaklogger — Google Apps Script backend.
 *
 * Plak dit in Extensies → Apps Script van je Google Sheet.
 * Zet hieronder je eigen wachtwoord; dit script is niet openbaar,
 * dus het wachtwoord staat alleen in jouw Google-account.
 */
const WACHTWOORD = "VERANDER-MIJ";

const SESSIES = "Sessies";   // één rij per sessie (bron van waarheid, incl. volledige JSON)
const TAKEN = "Taken";       // één rij per taak, automatisch opnieuw opgebouwd

const SESSIE_KOLOMMEN = ["sessie_id", "persoon", "datum", "ronde", "telefoon", "status",
  "start_iso", "eind_iso", "aantal_taken", "bijgewerkt_iso", "json"];
const TAAK_KOLOMMEN = ["sessie_id", "persoon", "datum", "ronde", "telefoon", "taak_nr", "taak_id",
  "start_iso", "start_ms", "eind_iso", "eind_ms", "duur_s"];

function doGet() {
  return antwoord({ ok: true, info: "Taaklogger backend draait." });
}

function doPost(e) {
  let verzoek;
  try { verzoek = JSON.parse(e.postData.contents); }
  catch (err) { return antwoord({ ok: false, fout: "Ongeldige JSON" }); }
  if (verzoek.pw !== WACHTWOORD) return antwoord({ ok: false, fout: "Verkeerd wachtwoord" });

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (verzoek.actie === "opslaan") return antwoord(opslaan(verzoek.sessie));
    if (verzoek.actie === "lijst") return antwoord({ ok: true, sessies: lijst() });
    if (verzoek.actie === "wis") return antwoord(wis(verzoek.id));
    if (verzoek.actie === "test") return antwoord({ ok: true });
    return antwoord({ ok: false, fout: "Onbekende actie" });
  } finally {
    lock.releaseLock();
  }
}

function antwoord(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function blad(naam, kolommen) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(naam);
  if (!sh) sh = ss.insertSheet(naam);
  if (sh.getLastRow() === 0) {
    sh.appendRow(kolommen);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, kolommen.length).setFontWeight("bold");
  }
  return sh;
}

function alleRijen(sh) {
  const n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, sh.getLastColumn()).getValues();
}

function opslaan(s) {
  if (!s || !s.id || !Array.isArray(s.events)) return { ok: false, fout: "Ongeldige sessie" };
  const sh = blad(SESSIES, SESSIE_KOLOMMEN);
  const rijen = alleRijen(sh);
  const idCol = 0, jsonCol = SESSIE_KOLOMMEN.indexOf("json");
  const index = rijen.findIndex(r => String(r[idCol]) === s.id);

  // Een oudere versie mag een nieuwere niet overschrijven.
  if (index >= 0) {
    try {
      const bestaand = JSON.parse(rijen[index][jsonCol]);
      if ((bestaand.bijgewerkt_ms || 0) > (s.bijgewerkt_ms || 0)) return { ok: true, overgeslagen: true };
    } catch (err) {}
  }

  const rij = [s.id, s.persoon, s.datum, s.ronde, s.telefoon, s.status,
    s.start_iso || "", s.eind_iso || "", s.events.length,
    s.bijgewerkt_ms ? new Date(s.bijgewerkt_ms).toISOString() : "", JSON.stringify(s)];
  // Tekstnotatie voorkomen dat Sheets datum/ids omzet.
  if (index >= 0) {
    sh.getRange(index + 2, 1, 1, rij.length).setNumberFormat("@").setValues([rij]);
  } else {
    sh.getRange(sh.getLastRow() + 1, 1, 1, rij.length).setNumberFormat("@").setValues([rij]);
  }
  herbouwTaken();
  return { ok: true };
}

function lijst() {
  const sh = blad(SESSIES, SESSIE_KOLOMMEN);
  const jsonCol = SESSIE_KOLOMMEN.indexOf("json");
  const uit = [];
  for (const r of alleRijen(sh)) {
    try { uit.push(JSON.parse(r[jsonCol])); } catch (err) {}
  }
  return uit;
}

function wis(id) {
  const sh = blad(SESSIES, SESSIE_KOLOMMEN);
  const rijen = alleRijen(sh);
  for (let i = rijen.length - 1; i >= 0; i--) {
    if (String(rijen[i][0]) === id) sh.deleteRow(i + 2);
  }
  herbouwTaken();
  return { ok: true };
}

function herbouwTaken() {
  const sh = blad(TAKEN, TAAK_KOLOMMEN);
  const uit = [];
  for (const s of lijst()) {
    s.events.forEach((e, i) => {
      const volgende = s.events[i + 1];
      const eindMs = volgende ? volgende.start_ms : (s.eind_ms || "");
      uit.push([s.id, s.persoon, s.datum, s.ronde, s.telefoon, e.taak_nr, e.taak_id,
        e.start_iso, String(e.start_ms),
        eindMs ? new Date(eindMs).toISOString() : "", eindMs ? String(eindMs) : "",
        eindMs ? ((eindMs - e.start_ms) / 1000).toFixed(3) : ""]);
    });
  }
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, TAAK_KOLOMMEN.length).clearContent();
  if (uit.length) sh.getRange(2, 1, uit.length, TAAK_KOLOMMEN.length).setNumberFormat("@").setValues(uit);
}
