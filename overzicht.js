const $ = id => document.getElementById(id);
const esc = t => String(t ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const tijd = ms => ms ? new Date(ms).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" }) : "";
const duur = (a, b) => { if (!a || !b) return ""; const s = Math.round((b - a) / 1000); return `${Math.floor(s / 60)}m${String(s % 60).padStart(2, "0")}s`; };

function render() {
  const sessies = laadSessies().sort((a, b) => a.start_ms - b.start_ms);

  // Matrix: persoon × ronde
  const personen = [...new Map(sessies.map(s => [s.persoon.trim().toLowerCase(), s.persoon.trim()])).values()]
    .sort((a, b) => a.localeCompare(b, "nl"));
  let html = `<tr><th>Persoon</th>${RONDES.map(r => `<th>Ronde ${r.ronde}<div class="sub">${esc(r.telefoon)}</div></th>`).join("")}</tr>`;
  for (const p of personen) {
    html += `<tr><td><b>${esc(p)}</b></td>`;
    for (const r of RONDES) {
      const z = sessies.filter(s => s.persoon.trim().toLowerCase() === p.toLowerCase() && s.ronde === r.ronde);
      const klaar = z.filter(s => s.status === "afgerond");
      const n = takenVoorRonde(r.ronde).length;
      if (klaar.length) {
        html += `<td class="klaar">✓ afgerond${klaar.length > 1 ? ` (${klaar.length}×)` : ""}` +
          klaar.map(s => `<div class="sub">${esc(s.datum)} ${tijd(s.start_ms)} · ${duur(s.start_ms, s.eind_ms)} · ${s.events.length}/${n} taken${s.telefoon !== r.telefoon ? " · " + esc(s.telefoon) : ""}</div>`).join("") + `</td>`;
      } else if (z.length) {
        const s = z[z.length - 1];
        html += `<td class="half">◐ niet afgerond<div class="sub">${esc(s.datum)} · tot taak ${s.events.length}/${n}</div></td>`;
      } else html += `<td class="niet">–</td>`;
    }
    html += `</tr>`;
  }
  if (!personen.length) html += `<tr><td colspan="${RONDES.length + 1}" class="niet">Nog geen sessies.</td></tr>`;
  $("matrix").innerHTML = html;

  // Lijst van sessies
  let lijst = `<tr><th>Persoon</th><th>Datum</th><th>Ronde</th><th>Telefoon</th><th>Start</th><th>Duur</th><th>Status</th><th></th></tr>`;
  for (const s of sessies.slice().reverse()) {
    lijst += `<tr><td>${esc(s.persoon)}</td><td>${esc(s.datum)}</td><td>${s.ronde}</td><td>${esc(s.telefoon)}</td>` +
      `<td>${tijd(s.start_ms)}</td><td>${duur(s.start_ms, s.eind_ms)}</td><td>${s.status}</td>` +
      `<td style="white-space:nowrap"><button class="grijs klein" data-csv="${s.id}">CSV</button> ` +
      `<button class="grijs klein" data-json="${s.id}">JSON</button> ` +
      `<button class="rood klein" data-weg="${s.id}">Wis</button></td></tr>`;
  }
  $("sessies").innerHTML = lijst;
}

$("sessies").onclick = e => {
  const b = e.target.closest("button"); if (!b) return;
  const vind = id => laadSessies().find(s => s.id === id);
  if (b.dataset.csv) downloadCSV(vind(b.dataset.csv));
  if (b.dataset.json) downloadJSON(vind(b.dataset.json));
  if (b.dataset.weg) {
    const s = vind(b.dataset.weg);
    if (confirm(`Sessie van ${s.persoon} (ronde ${s.ronde}, ${s.datum}) overal wissen, ook in de Google Sheet? Download hem eerst als je hem wilt bewaren.`)) {
      wisOveral(s.id).then(render).catch(err => alert("Wissen mislukt: " + err.message));
    }
  }
};

const stempel = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
$("alleCSV").onclick = () => download(`alle_logs_${stempel()}.csv`, naarCSV(laadSessies().flatMap(sessieNaarRijen)), "text/csv");
$("alleJSON").onclick = () => download(`alle_sessies_${stempel()}.json`, JSON.stringify(laadSessies(), null, 2), "application/json");

$("import").onchange = async e => {
  const lijst = laadSessies();
  const ids = new Set(lijst.map(s => s.id));
  let nieuw = 0;
  for (const f of e.target.files) {
    try {
      const data = JSON.parse(await f.text());
      for (const s of Array.isArray(data) ? data : [data]) {
        if (s && s.id && Array.isArray(s.events) && !ids.has(s.id)) { lijst.push(s); ids.add(s.id); zetInWachtrij(s.id); nieuw++; }
      }
    } catch (err) { alert(`Kon ${f.name} niet lezen.`); }
  }
  bewaarSessies(lijst);
  e.target.value = "";
  alert(`${nieuw} sessie(s) geïmporteerd.`);
  render();
  synchroniseer();
};

// ---------- Synchronisatie & instellingen ----------
opSyncStatus((st, tekst) => {
  $("syncregel").textContent = st === "uit" ? "Geen Google Sheet ingesteld: alleen opslag in deze browser." : tekst || "";
  $("syncregel").style.color = st === "fout" || st === "geen-wachtwoord" ? "#dc2626" : "";
});
$("urlInfo").textContent = serverActief()
  ? "Gekoppeld aan Google Sheet (SHEET_URL in config.js)."
  : "SHEET_URL in config.js is nog leeg: er wordt alleen in deze browser opgeslagen.";
$("pw").value = wachtwoord();
$("pwOpslaan").onclick = async () => {
  const pw = $("pw").value;
  if (!serverActief()) { localStorage.setItem(PW_SLEUTEL, pw); return alert("Opgeslagen, maar SHEET_URL is nog leeg."); }
  try {
    const res = await serverVerzoek({ actie: "test" }, pw);
    if (!res.ok) {
      const uitleg = res.fout === "Verkeerd wachtwoord"
        ? "Het wachtwoord klopt niet met WACHTWOORD in je Apps Script (gepubliceerde versie). Nog niets opgeslagen."
        : (res.fout || "Test mislukt");
      $("syncregel").textContent = "❌ " + uitleg; $("syncregel").style.color = "#dc2626";
      return alert(uitleg);
    }
    localStorage.setItem(PW_SLEUTEL, pw);
    alert("Verbinding werkt!");
    await laadVanServer();
    synchroniseer();
  } catch (e) { alert("Geen verbinding met de Google Sheet."); }
};

async function laadVanServer() {
  try {
    if (await haalVanServer()) $("syncregel").textContent = `☁️ Bijgewerkt uit Google Sheet om ${new Date().toLocaleTimeString("nl-NL")}`;
  } catch (e) {
    $("syncregel").textContent = "❌ Ophalen uit Google Sheet mislukt: " + e.message;
    $("syncregel").style.color = "#dc2626";
  }
  render();
}

render();
synchroniseer();
laadVanServer();
