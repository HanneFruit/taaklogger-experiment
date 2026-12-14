// Visualisaties van de experimentlogs (gewone SVG, geen libraries).
const $ = id => document.getElementById(id);
const NS = "http://www.w3.org/2000/svg";
const KLEUREN = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)", "var(--s6)"];

// Opdrachten gegroepeerd in 6 soorten (kleur in de tijdlijn); de exacte opdracht staat in de tooltip.
const GROEPEN = [
  { naam: "Unlock / aan-uit", ids: ["unlock_start", "uit_unlock_1", "uit_unlock_2", "einde"] },
  { naam: "Timer & lopen", ids: ["timer_zetten", "lopen_gang", "trap"] },
  { naam: "Browser & lezen", ids: ["browser_muis", "artikel_lezen"] },
  { naam: "WhatsApp", ids: ["whatsapp_vast", "whatsapp_vrij"] },
  { naam: "Google Maps", ids: ["maps_ah"] },
  { naam: "Camera", ids: ["foto"] },
];
function groepVan(taakId) {
  const i = GROEPEN.findIndex(g => g.ids.includes(taakId));
  return i >= 0 ? i : GROEPEN.length - 1;
}

// Kleur volgt de telefoon (vaste volgorde uit config), nooit de rangorde na filteren.
let telefoonVolgorde = [];
function kleurTelefoon(t) { return KLEUREN[telefoonVolgorde.indexOf(t) % 3] || "var(--s1)"; }

const fmt = s => { s = Math.round(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const fmtS = s => s < 60 ? `${s.toFixed(1)} s` : fmt(s);

function el(naam, attrs = {}, ouder) {
  const e = document.createElementNS(NS, naam);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (ouder) ouder.appendChild(e);
  return e;
}
function tekst(ouder, x, y, inhoud, attrs = {}) {
  const t = el("text", Object.assign({ x, y, "font-size": 12, fill: "var(--text-secondary)" }, attrs), ouder);
  t.textContent = inhoud;
  return t;
}

// ---------- Tooltip ----------
const tip = $("tooltip");
function toonTip(ev, regels) {
  tip.replaceChildren();
  regels.forEach(([kleur, waarde, label], i) => {
    const d = document.createElement("div");
    if (kleur) { const l = document.createElement("span"); l.className = "lijn"; l.style.background = kleur; d.appendChild(l); }
    const b = document.createElement(i === 0 ? "b" : "span"); b.textContent = waarde; d.appendChild(b);
    if (label) d.appendChild(document.createTextNode(" " + label));
    tip.appendChild(d);
  });
  tip.style.display = "block";
  const x = Math.min(ev.clientX + 14, innerWidth - tip.offsetWidth - 8);
  const y = Math.min(ev.clientY + 14, innerHeight - tip.offsetHeight - 8);
  tip.style.left = x + "px"; tip.style.top = y + "px";
}
function verbergTip() { tip.style.display = "none"; }
function metTip(node, regels) {
  node.style.cursor = "default";
  node.addEventListener("pointermove", ev => toonTip(ev, regels));
  node.addEventListener("pointerleave", verbergTip);
}

// ---------- Data ----------
function taakDuren(s) {
  // [{taak_nr, taak_id, start (s sinds begin), duur (s)}], alleen taken met een eind
  const t0 = s.events[0].start_ms;
  return s.events.map((e, i) => {
    const eind = s.events[i + 1] ? s.events[i + 1].start_ms : s.eind_ms;
    return eind ? { taak_nr: e.taak_nr, taak_id: e.taak_id, start: (e.start_ms - t0) / 1000, duur: (eind - e.start_ms) / 1000 } : null;
  }).filter(Boolean);
}
const totaal = s => s.eind_ms ? (s.eind_ms - s.events[0].start_ms) / 1000 : null;

let alle = [];
function gefilterd() {
  const aan = new Set([...document.querySelectorAll("#telFilters input:checked")].map(i => i.value));
  return alle.filter(s => s.events.length && aan.has(s.telefoon) && (!$("alleenAf").checked || s.status === "afgerond"));
}

function legenda(doel, items, rond) {
  doel.replaceChildren();
  for (const [kleur, naam] of items) {
    const sp = document.createElement("span");
    const i = document.createElement("i"); i.style.background = kleur; if (rond) i.className = "rond";
    sp.appendChild(i); sp.appendChild(document.createTextNode(naam)); doel.appendChild(sp);
  }
}

// ---------- 1. Tijdlijn ----------
function tekenTijdlijn(sessies) {
  const doel = $("tijdlijn"); doel.replaceChildren();
  legenda($("legTijdlijn"), GROEPEN.map((g, i) => [KLEUREN[i], g.naam]));
  if (!sessies.length) { doel.innerHTML = '<div class="leeg">Nog geen sessies.</div>'; return; }
  const rijen = sessies.slice().sort((a, b) => a.persoon.localeCompare(b.persoon, "nl") || telefoonVolgorde.indexOf(a.telefoon) - telefoonVolgorde.indexOf(b.telefoon));
  const W = doel.clientWidth || 900, links = W < 500 ? 120 : 170, rechts = 16, rijH = 26, boven = 8, onder = 28;
  const maxS = Math.max(60, ...rijen.map(s => { const d = taakDuren(s); return d.length ? d[d.length - 1].start + d[d.length - 1].duur : 0; }));
  const x = s => links + (s / maxS) * (W - links - rechts);
  const H = boven + rijen.length * rijH + onder;
  const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}` }, doel);
  const stap = [60, 120, 300, 600].find(v => (W - links - rechts) / (maxS / v) >= 45) || 900;
  for (let t = 0; t <= maxS; t += stap) {
    el("line", { x1: x(t), x2: x(t), y1: boven, y2: H - onder, stroke: "var(--grid)" }, svg);
    tekst(svg, x(t), H - onder + 16, `${t / 60} min`, { "text-anchor": "middle" });
  }
  rijen.forEach((s, r) => {
    const y = boven + r * rijH + 4, h = rijH - 8;
    tekst(svg, links - 8, y + h / 2 + 4, `${s.persoon} · ${s.telefoon}`, { "text-anchor": "end", fill: "var(--text-primary)", "font-size": W < 500 ? 11 : 12 });
    for (const d of taakDuren(s)) {
      const x0 = x(d.start), w = Math.max(1, x(d.start + d.duur) - x0 - 2); // 2px gap tussen segmenten
      const kleur = KLEUREN[groepVan(d.taak_id)];
      const rect = el("rect", { x: x0, y, width: w, height: h, rx: Math.min(4, w / 2), fill: kleur }, svg);
      if (w > 18) tekst(svg, x0 + w / 2, y + h / 2 + 4, d.taak_nr, { "text-anchor": "middle", fill: "#fff", "font-size": 11, "font-weight": 600, "pointer-events": "none" });
      metTip(rect, [[kleur, fmtS(d.duur), `opdracht ${d.taak_nr}: ${d.taak_id}`], [null, `${s.persoon} · ${s.telefoon}`], [null, `start na ${fmt(d.start)}`]]);
    }
  });
}

// ---------- 2 & 3. Stippen per opdracht ----------
function tekenStippen(doel, sessies, verbind) {
  doel.replaceChildren();
  if (!sessies.length) { doel.innerHTML = '<div class="leeg">Geen sessies voor deze selectie.</div>'; return; }
  const taken = takenVoorRonde(1);
  const tels = telefoonVolgorde.filter(t => sessies.some(s => s.telefoon === t));
  const W = doel.clientWidth || 900, links = W < 500 ? 120 : 150, rechts = 20, rijH = 34, boven = 6, onder = 28;
  const punten = sessies.flatMap(s => taakDuren(s).map(d => Object.assign({ s }, d)));
  const maxD = Math.max(10, ...punten.map(p => p.duur)) * 1.05;
  const x = v => links + (v / maxD) * (W - links - rechts);
  const H = boven + taken.length * rijH + onder;
  const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}` }, doel);
  const stap = [5, 10, 15, 30, 60, 120, 300].find(v => maxD / v <= 8 && (W - links - rechts) / (maxD / v) >= 45) || 600;
  for (let t = 0; t <= maxD; t += stap) {
    el("line", { x1: x(t), x2: x(t), y1: boven, y2: H - onder, stroke: "var(--grid)" }, svg);
    tekst(svg, x(t), H - onder + 16, t < 60 ? `${t}s` : fmt(t), { "text-anchor": "middle" });
  }
  taken.forEach((taak, r) => {
    const yMid = boven + r * rijH + rijH / 2;
    if (r % 2 === 0) el("rect", { x: links, y: boven + r * rijH, width: W - links - rechts, height: rijH, fill: "#fafafa" }, svg);
    tekst(svg, links - 8, yMid + 4, `${r + 1}. ${taak.id}`, { "text-anchor": "end", fill: "var(--text-primary)", "font-size": W < 500 ? 11 : 12 });
    const hier = punten.filter(p => p.taak_id === taak.id);
    const yVan = t => yMid + (tels.indexOf(t) - (tels.length - 1) / 2) * 8; // sub-baan per telefoon
    if (verbind && hier.length > 1) {
      const xs = hier.map(p => x(p.duur));
      el("line", { x1: Math.min(...xs), x2: Math.max(...xs), y1: yMid, y2: yMid, stroke: "var(--axis)", "stroke-width": 2 }, svg);
    }
    for (const p of hier) {
      const kleur = kleurTelefoon(p.s.telefoon);
      const cy = verbind ? yMid : yVan(p.s.telefoon);
      const c = el("circle", { cx: x(p.duur), cy, r: 5, fill: kleur, stroke: "#fff", "stroke-width": 2 }, svg);
      const hit = el("circle", { cx: x(p.duur), cy, r: 10, fill: "transparent" }, svg);
      metTip(hit, [[kleur, fmtS(p.duur), p.taak_id], [null, `${p.s.persoon} · ${p.s.telefoon}`], [null, `${p.s.datum}, ronde ${p.s.ronde}`]]);
    }
  });
}

// ---------- 4. Tabel ----------
function tekenTabel(sessies) {
  const personen = [...new Set(sessies.map(s => s.persoon))].sort((a, b) => a.localeCompare(b, "nl"));
  const tels = telefoonVolgorde.filter(t => sessies.some(s => s.telefoon === t));
  const tabel = $("tabel"); tabel.replaceChildren();
  const kop = tabel.insertRow();
  ["Persoon", ...tels].forEach(t => { const th = document.createElement("th"); th.textContent = t; kop.appendChild(th); });
  for (const p of personen) {
    const tr = tabel.insertRow();
    const td0 = tr.insertCell(); td0.textContent = p; td0.style.fontWeight = 600;
    for (const t of tels) {
      const td = tr.insertCell();
      const z = sessies.filter(s => s.persoon === p && s.telefoon === t);
      td.textContent = z.length ? z.map(s => totaal(s) != null ? fmt(totaal(s)) : `(${s.events.length} taken, bezig)`).join(" · ") : "–";
      if (!z.length) td.className = "niet";
    }
  }
}

// ---------- Alles ----------
function teken() {
  const sessies = gefilterd();
  tekenTijdlijn(sessies);
  const tels = telefoonVolgorde.filter(t => sessies.some(s => s.telefoon === t));
  legenda($("legStippen"), tels.map(t => [kleurTelefoon(t), t]), true);
  tekenStippen($("stippen"), sessies, false);

  const p = $("persoonKeuze").value;
  const vanP = sessies.filter(s => s.persoon === p);
  $("persoonUitleg").textContent = p
    ? `${p}: per opdracht één stip per telefoon; de grijze lijn toont hoe ver de telefoons uit elkaar liggen.`
    : "Kies een persoon in de filters hierboven.";
  legenda($("legPersoon"), telefoonVolgorde.filter(t => vanP.some(s => s.telefoon === t)).map(t => [kleurTelefoon(t), t]), true);
  if (p) tekenStippen($("perPersoon"), vanP, true); else $("perPersoon").replaceChildren();
  tekenTabel(sessies);
}

function vulFilters() {
  telefoonVolgorde = [...RONDES.map(r => r.telefoon)];
  for (const s of alle) if (!telefoonVolgorde.includes(s.telefoon)) telefoonVolgorde.push(s.telefoon);
  const vorige = new Set([...document.querySelectorAll("#telFilters input")].filter(i => !i.checked).map(i => i.value));
  $("telFilters").replaceChildren(...telefoonVolgorde.map(t => {
    const l = document.createElement("label");
    const i = document.createElement("input"); i.type = "checkbox"; i.value = t; i.checked = !vorige.has(t); i.onchange = teken;
    l.appendChild(i); l.appendChild(document.createTextNode(t)); return l;
  }));
  const keuze = $("persoonKeuze").value;
  const personen = [...new Set(alle.map(s => s.persoon))].sort((a, b) => a.localeCompare(b, "nl"));
  $("persoonKeuze").replaceChildren(...["", ...personen].map(n => { const o = document.createElement("option"); o.value = n; o.textContent = n || "— kies —"; return o; }));
  $("persoonKeuze").value = personen.includes(keuze) ? keuze : (personen.find(n => new Set(alle.filter(s => s.persoon === n).map(s => s.telefoon)).size > 1) || "");
}

async function laad() {
  $("status").textContent = "Ophalen…";
  try {
    const ok = await haalVanServer();
    $("status").textContent = ok ? `☁️ Data uit Google Sheet, bijgewerkt om ${new Date().toLocaleTimeString("nl-NL")}` : "Alleen data uit deze browser (geen wachtwoord ingesteld).";
  } catch (e) { $("status").textContent = "❌ Ophalen uit Google Sheet mislukt, ik toon de data uit deze browser."; }
  alle = laadSessies().sort((a, b) => a.start_ms - b.start_ms);
  vulFilters();
  teken();
}

$("alleenAf").onchange = teken;
$("persoonKeuze").onchange = teken;
$("ververs").onclick = laad;
let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(teken, 150); });
laad();
