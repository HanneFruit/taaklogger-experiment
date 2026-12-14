const $ = id => document.getElementById(id);
let sessie = null;      // huidige sessie
let klokTimer = null;
let wakeLock = null;

function toon(scherm) {
  ["start", "taakscherm", "eind"].forEach(id => $(id).classList.toggle("verborgen", id !== scherm));
}

// ---------- Startscherm ----------
function vandaag() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function initStart() {
  $("datum").value = vandaag();
  $("ronde").innerHTML = RONDES.map(r => `<option value="${r.ronde}">Ronde ${r.ronde} — ${r.telefoon}</option>`).join("");
  const vorigeRonde = localStorage.getItem("taaklogger_laatste_ronde");
  if (vorigeRonde && rondeConfig(vorigeRonde).ronde) $("ronde").value = vorigeRonde;
  $("telefoon").value = rondeConfig($("ronde").value).telefoon || "";
  $("ronde").onchange = () => { $("telefoon").value = rondeConfig($("ronde").value).telefoon || ""; checkAlGedaan(); };
  $("persoon").oninput = checkAlGedaan;

  vulNamen();

  const actiefId = localStorage.getItem(ACTIEF_SLEUTEL);
  const actief = laadSessies().find(s => s.id === actiefId && s.status === "bezig");
  if (actief) {
    $("hervatNaam").textContent = `${actief.persoon} (ronde ${actief.ronde})`;
    $("hervat").classList.remove("verborgen");
    $("knopHervat").onclick = () => { sessie = actief; startTaken(); };
    $("knopNegeer").onclick = () => $("hervat").classList.add("verborgen");
  }
  $("knopStart").onclick = startNieuw;
}

function vulNamen() {
  const namen = [...new Set(laadSessies().map(s => s.persoon))].sort();
  $("bekendePersonen").innerHTML = namen.map(n => `<option value="${n.replace(/"/g, "&quot;")}">`).join("");
}

function checkAlGedaan() {
  const naam = $("persoon").value.trim().toLowerCase();
  const ronde = Number($("ronde").value);
  const eerder = laadSessies().filter(s => s.persoon.trim().toLowerCase() === naam && s.ronde === ronde && s.status === "afgerond");
  const el = $("alGedaan");
  if (naam && eerder.length) {
    el.textContent = `Let op: ${$("persoon").value.trim()} heeft ronde ${ronde} al afgerond (${eerder.map(s => s.datum).join(", ")}).`;
    el.classList.remove("verborgen");
  } else el.classList.add("verborgen");
}

function startNieuw() {
  const persoon = $("persoon").value.trim();
  const telefoon = $("telefoon").value.trim();
  if (!persoon) { $("persoon").focus(); return; }
  if (!telefoon) { $("telefoon").focus(); return; }
  const t = nu();
  const ronde = Number($("ronde").value);
  localStorage.setItem("taaklogger_laatste_ronde", ronde);
  sessie = {
    id: `${t.ms}-${Math.random().toString(36).slice(2, 7)}`,
    persoon, datum: $("datum").value, ronde, telefoon,
    status: "bezig", start_iso: t.iso, start_ms: t.ms,
    eind_iso: null, eind_ms: null,
    events: [],            // één event per taakstart; "Vorige" haalt het laatste weg
    correcties: [],        // logboek van Vorige-klikken (alleen ter info)
  };
  voegTaakToe(0, t);
  startTaken();
}

// ---------- Taken ----------
function huidigeIndex() { return sessie.events[sessie.events.length - 1].taak_nr - 1; }

function voegTaakToe(index, t = nu()) {
  const taken = takenVoorRonde(sessie.ronde);
  sessie.events.push({ taak_nr: index + 1, taak_id: taken[index].id, start_iso: t.iso, start_ms: t.ms });
  bewaarSessie(sessie);
}

function startTaken() {
  localStorage.setItem(ACTIEF_SLEUTEL, sessie.id);
  bewaarSessie(sessie);
  toon("taakscherm");
  vraagWakeLock();
  render();
  clearInterval(klokTimer);
  klokTimer = setInterval(tik, 250);
}

function render() {
  const taken = takenVoorRonde(sessie.ronde);
  const i = huidigeIndex();
  $("info").textContent = `${sessie.persoon} · ronde ${sessie.ronde} · ${sessie.telefoon}`;
  $("taakNr").textContent = `Opdracht ${i + 1} van ${taken.length}`;
  $("taakTekst").innerHTML = vulIn(taken[i].tekst, sessie.ronde);
  $("voortgang").style.width = `${(i / (taken.length - 1 || 1)) * 100}%`;
  $("knopVorige").disabled = i === 0;
  const laatste = i === taken.length - 1;
  $("knopVolgende").textContent = laatste ? "Afronden ✓" : "Volgende →";
  $("knopVolgende").className = laatste ? "groen" : "primair";
  $("knopStop").classList.toggle("verborgen", laatste);
  tik();
}

function tik() {
  if (!sessie || !sessie.events.length) return;
  const s = Math.floor((Date.now() - sessie.events[sessie.events.length - 1].start_ms) / 1000);
  $("klok").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

let laatsteKlik = 0;
function debounce() { const n = Date.now(); if (n - laatsteKlik < 400) return true; laatsteKlik = n; return false; }

function volgende() {
  if (debounce()) return;
  const taken = takenVoorRonde(sessie.ronde);
  const i = huidigeIndex();
  if (i === taken.length - 1) return afronden();
  voegTaakToe(i + 1);
  render();
}

function vorige() {
  if (debounce()) return;
  if (sessie.events.length <= 1) return;
  const weg = sessie.events.pop();       // de foutieve overgang telt niet: vorige taak loopt gewoon door
  sessie.correcties.push({ verwijderd: weg, op_iso: nu().iso });
  bewaarSessie(sessie);
  render();
}

function afronden() {
  const t = nu();
  sessie.status = "afgerond";
  sessie.eind_iso = t.iso;
  sessie.eind_ms = t.ms;
  bewaarSessie(sessie);
  localStorage.removeItem(ACTIEF_SLEUTEL);
  clearInterval(klokTimer);
  if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  const duur = Math.round((sessie.eind_ms - sessie.start_ms) / 1000);
  $("eindInfo").textContent = `${sessie.persoon}, ronde ${sessie.ronde} (${sessie.telefoon}), ${sessie.datum}: ${sessie.events.length} taken in ${Math.floor(duur / 60)} min ${duur % 60} s.`;
  toon("eind");
}

$("knopVolgende").onclick = volgende;
$("knopVorige").onclick = vorige;
$("knopStop").onclick = () => { if (confirm("Sessie nu afronden? De huidige taak krijgt nu als eindtijd.")) afronden(); };
$("dlCSV").onclick = () => downloadCSV(sessie);
$("dlJSON").onclick = () => downloadJSON(sessie);
$("knopNieuw").onclick = () => location.reload();

// Scherm aan houden tijdens het experiment (werkt alleen via http(s)/localhost).
async function vraagWakeLock() {
  try { if ("wakeLock" in navigator) wakeLock = await navigator.wakeLock.request("screen"); } catch (e) {}
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && sessie && sessie.status === "bezig") vraagWakeLock();
});

// Synchronisatiestatus tonen
const SYNC_ICOON = { uit: "💾", "geen-wachtwoord": "⚠️", bezig: "⏳", ok: "☁️", wacht: "📴", fout: "❌" };
opSyncStatus((st, tekst) => {
  document.querySelectorAll(".syncregel").forEach(el => {
    el.textContent = st === "uit" ? "Alleen opgeslagen in deze browser" : `${SYNC_ICOON[st] || ""} ${tekst || ""}`;
    el.style.color = st === "fout" || st === "geen-wachtwoord" ? "#dc2626" : "";
  });
});

initStart();
synchroniseer();
haalVanServer().then(ok => { if (ok) { vulNamen(); checkAlGedaan(); } }).catch(() => {});
