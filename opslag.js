// Gedeelde opslag- en exportfuncties (localStorage + CSV/JSON-download).
const OPSLAG_SLEUTEL = "taaklogger_sessies";
const ACTIEF_SLEUTEL = "taaklogger_actief";

function laadSessies() {
  try { return JSON.parse(localStorage.getItem(OPSLAG_SLEUTEL)) || []; }
  catch (e) { return []; }
}
function bewaarSessies(lijst) { localStorage.setItem(OPSLAG_SLEUTEL, JSON.stringify(lijst)); }
function bewaarSessie(s) {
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
