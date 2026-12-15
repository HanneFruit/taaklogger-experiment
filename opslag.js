// Gedeelde opslag- en exportfuncties (localStorage + CSV/JSON-download).
const OPSLAG_SLEUTEL = "taaklogger_sessies";
const ACTIEF_SLEUTEL = "taaklogger_actief";

function laadSessies() {
  try { return JSON.parse(localStorage.getItem(OPSLAG_SLEUTEL)) || []; }
  catch (e) { return []; }
}
function bewaarSessies(lijst) { localStorage.setItem(OPSLAG_SLEUTEL, JSON.stringify(lijst)); }
function bewaarSessie(s) {
  s.bijgewerkt_ms = Date.now();
  bewaarLokaal(s);
  zetInWachtrij(s.id);
  synchroniseer();
}
function bewaarLokaal(s) {
  const lijst = laadSessies();
  const i = lijst.findIndex(x => x.id === s.id);
  if (i >= 0) lijst[i] = s; else lijst.push(s);
  bewaarSessies(lijst);
}
function verwijderSessie(id) { bewaarSessies(laadSessies().filter(s => s.id !== id)); }

function nu() { const d = new Date(); return { iso: d.toISOString(), ms: d.getTime() }; }

function rondeConfig(nr) { return RONDES.find(r => r.ronde === Number(nr)) || {}; }
function takenVoorRonde(nr) { return rondeConfig(nr).taken || TAKEN; }
function vulIn(tekst, nr) {
  const waarden = Object.assign({}, ALGEMEEN, rondeConfig(nr));
  return tekst.replace(/\{(\w+)\}/g, (m, k) => (k in waarden ? String(waarden[k]) : m));
}

// Eén rij per uitgevoerde taak: start = moment van klikken, eind = start volgende taak.
function sessieNaarRijen(s) {
  const rijen = [];
  s.events.forEach((e, i) => {
    const volgende = s.events[i + 1];
    const eindMs = volgende ? volgende.start_ms : (s.eind_ms || null);
    rijen.push({
      sessie_id: s.id, persoon: s.persoon, datum: s.datum, ronde: s.ronde, telefoon: s.telefoon,
      taak_nr: e.taak_nr, taak_id: e.taak_id,
      start_iso: e.start_iso, start_ms: e.start_ms,
      eind_iso: eindMs ? new Date(eindMs).toISOString() : "",
      eind_ms: eindMs || "",
      duur_s: eindMs ? ((eindMs - e.start_ms) / 1000).toFixed(3) : "",
    });
  });
  return rijen;
}

function naarCSV(rijen) {
  if (!rijen.length) return "";
  const kolommen = Object.keys(rijen[0]);
  const esc = v => { v = v == null ? "" : String(v); return /[",;\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return [kolommen.join(","), ...rijen.map(r => kolommen.map(k => esc(r[k])).join(","))].join("\n");
}

function download(bestandsnaam, inhoud, type) {
  const blob = new Blob([inhoud], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = bestandsnaam;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function bestandsbasis(s) {
  const veilig = t => String(t || "").trim().replace(/[^\w\-]+/g, "_");
  return `log_${veilig(s.persoon)}_ronde${s.ronde}_${veilig(s.telefoon)}_${s.datum}`;
}
function downloadCSV(s) { download(bestandsbasis(s) + ".csv", naarCSV(sessieNaarRijen(s)), "text/csv"); }
function downloadJSON(s) { download(bestandsbasis(s) + ".json", JSON.stringify(s, null, 2), "application/json"); }

// ---------- Synchronisatie met de Google Sheet ----------
const WACHTRIJ_SLEUTEL = "taaklogger_wachtrij";
const PW_SLEUTEL = "taaklogger_pw";

function wachtwoord() { return localStorage.getItem(PW_SLEUTEL) || ""; }
function serverActief() { return typeof SHEET_URL !== "undefined" && !!SHEET_URL; }
function wachtrij() { try { return JSON.parse(localStorage.getItem(WACHTRIJ_SLEUTEL)) || []; } catch (e) { return []; } }
function zetInWachtrij(id) {
  const q = wachtrij(); if (!q.includes(id)) q.push(id);
  localStorage.setItem(WACHTRIJ_SLEUTEL, JSON.stringify(q));
}
function uitWachtrij(id) { localStorage.setItem(WACHTRIJ_SLEUTEL, JSON.stringify(wachtrij().filter(x => x !== id))); }

// Status voor de interface: "uit", "geen-wachtwoord", "bezig", "ok", "wacht", "fout"
let syncStatus = "uit";
const syncLuisteraars = [];
function zetStatus(st, tekst) { syncStatus = st; syncLuisteraars.forEach(f => f(st, tekst)); }
function opSyncStatus(f) { syncLuisteraars.push(f); }

async function serverVerzoek(body, pw = wachtwoord()) {
  // text/plain voorkomt een CORS-preflight, die Apps Script niet ondersteunt.
  const r = await fetch(SHEET_URL, {
    method: "POST", redirect: "follow",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(Object.assign({ pw }, body)),
  });
  return r.json();
}

let syncLoopt = false, syncOpnieuw = false;
async function synchroniseer() {
  if (!serverActief()) return zetStatus("uit");
  if (!wachtwoord()) return zetStatus("geen-wachtwoord", "Nog geen werkend wachtwoord op dit apparaat (vul het in onderaan Overzicht)");
  if (syncLoopt) { syncOpnieuw = true; return; }
  syncLoopt = true;
  try {
    do {
      syncOpnieuw = false;
      for (const id of wachtrij()) {
        const s = laadSessies().find(x => x.id === id);
        if (!s) { uitWachtrij(id); continue; }
        zetStatus("bezig", `Opslaan… (${wachtrij().length} in wachtrij)`);
        const versie = s.bijgewerkt_ms;
        const res = await serverVerzoek({ actie: "opslaan", sessie: s });
        if (!res.ok) { zetStatus("fout", res.fout || "Opslaan mislukt"); return; }
        const nu = laadSessies().find(x => x.id === id);
        if (!nu || nu.bijgewerkt_ms === versie) uitWachtrij(id);
      }
    } while (syncOpnieuw || wachtrij().length);
    zetStatus("ok", "Opgeslagen in Google Sheet");
  } catch (e) {
    zetStatus("wacht", `Geen verbinding, ${wachtrij().length} wachtend (probeert opnieuw)`);
  } finally {
    syncLoopt = false;
  }
}

// Haal alle sessies uit de Sheet en voeg ze samen met de lokale (nieuwste versie wint).
async function haalVanServer() {
  if (!serverActief() || !wachtwoord()) return false;
  const res = await serverVerzoek({ actie: "lijst" });
  if (!res.ok) throw new Error(res.fout || "Ophalen mislukt");
  const lokaal = laadSessies();
  const opId = new Map(lokaal.map(s => [s.id, s]));
  for (const s of res.sessies) {
    const l = opId.get(s.id);
    if (!l || (s.bijgewerkt_ms || 0) > (l.bijgewerkt_ms || 0)) opId.set(s.id, s);
  }
  bewaarSessies([...opId.values()]);
  corrigeerRondes();
  // Lokale sessies die nog niet in de Sheet staan (bijv. van vóór de koppeling) alsnog versturen.
  const opServer = new Set(res.sessies.map(s => s.id));
  const ontbrekend = lokaal.filter(s => !opServer.has(s.id));
  if (ontbrekend.length) { ontbrekend.forEach(s => zetInWachtrij(s.id)); synchroniseer(); }
  return true;
}

async function wisOveral(id) {
  if (serverActief() && wachtwoord()) {
    const res = await serverVerzoek({ actie: "wis", id });
    if (!res.ok) throw new Error(res.fout || "Wissen mislukt");
  }
  uitWachtrij(id);
  verwijderSessie(id);
}

setInterval(() => { if (wachtrij().length) synchroniseer(); }, 15000);
window.addEventListener("online", synchroniseer);

// De ronde volgt uit de telefoon (zie RONDES). Sessies waarvan de ronde niet meer klopt
// (bijv. na het omwisselen van ronde 2 en 3) worden aangepast en opnieuw naar de Sheet gestuurd.
function corrigeerRondes() {
  const lijst = laadSessies();
  let aangepast = 0;
  for (const s of lijst) {
    const r = RONDES.find(r => r.telefoon === s.telefoon);
    if (r && s.ronde !== r.ronde) {
      (s.correcties = s.correcties || []).push({ ronde_was: s.ronde, ronde_wordt: r.ronde, op_iso: new Date().toISOString() });
      s.ronde = r.ronde; s.bijgewerkt_ms = Date.now(); zetInWachtrij(s.id); aangepast++;
    }
  }
  if (aangepast) { bewaarSessies(lijst); synchroniseer(); }
  return aangepast;
}
corrigeerRondes();
