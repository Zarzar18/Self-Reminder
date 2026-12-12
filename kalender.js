/* ================= CALENDAR (halaman Pengingat) ================= */
let PG = [], TG = [];
const KAT = { Dana: { en: "Funds", c: "#f0b44a" }, CSR: { en: "CSR", c: "#34c38f" }, Security: { en: "Security", c: "#8b7cf6" }, Lainnya: { en: "Other", c: "#38bdf8" } };
const HOUR_H = 48;
const pad2 = n => String(n).padStart(2, "0");
const toD = s => new Date(s + "T00:00:00Z");
const awalMinggu = s => geserHari(s, -toD(s).getUTCDay());                 // minggu dimulai hari Minggu, seperti contoh
const akhirBulan = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
const tglEn = (s, o = { day: "numeric", month: "short", year: "numeric" }) => toD(s).toLocaleDateString("en-GB", { timeZone: "UTC", ...o });
const bulanEn = s => toD(s + (s.length === 7 ? "-01" : "")).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", year: "numeric" });
const menit = s => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
let calView = localStorage.getItem("sr_calview") || "month", calDate = hariIniISO(), miniBulan = hariIniISO().slice(0, 7), sembunyi = new Set(), evEdit = null;

/* ---------- data: kemunculan pengingat (termasuk yang berulang) ---------- */
function kejadian(ev, awal, akhir) {
  const out = [];
  if (ev.ulang === "NONE") { if (ev.tanggal >= awal && ev.tanggal <= akhir) out.push(ev.tanggal); return out; }
  if (ev.ulang === "WEEKLY") {
    for (let d = ev.tanggal, i = 0; i < 700 && d <= akhir; i++, d = geserHari(d, 7)) if (d >= awal) out.push(d);
    return out;
  }
  const [y0, m0, d0] = ev.tanggal.split("-").map(Number);
  for (let k = 0; k < 150; k++) {
    const y = y0 + Math.floor((m0 - 1 + k) / 12), m = (m0 - 1 + k) % 12, last = akhirBulan(y, m);
    const day = ev.ulang === "MONTHEND" ? last : Math.min(d0, last);
    const s = k === 0 ? ev.tanggal : `${y}-${pad2(m + 1)}-${pad2(day)}`;
    if (s > akhir) break;
    if (s >= awal) out.push(s);
  }
  return out;
}

function kumpul(awal, akhir) { // pengingat + task bertenggat dalam rentang, sudah memperhatikan filter kategori
  const hari = hariIniISO(), out = [];
  PG.forEach(ev => {
    if (sembunyi.has(ev.kategori)) return;
    kejadian(ev, awal, akhir).forEach(tgl => out.push({ kind: "ev", id: ev.id, judul: ev.judul, kat: ev.kategori, tgl, mulai: ev.mulai, selesai: ev.selesai, done: ev.status === "DONE", late: ev.status === "TODO" && tgl < hari }));
  });
  TG.forEach(t => {
    if (!t.tenggat || t.kolom === "DONE" || sembunyi.has(t.kategori) || t.tenggat < awal || t.tenggat > akhir) return;
    out.push({ kind: "task", id: t.id, judul: t.judul, kat: t.kategori, tgl: t.tenggat, mulai: "", selesai: "", done: false, late: t.tenggat < hari });
  });
  return out.sort((a, b) => (a.tgl + (a.mulai || "00:00")) < (b.tgl + (b.mulai || "00:00")) ? -1 : 1);
}
const warna = x => (KAT[x.kat] || KAT.Lainnya).c;
const chip = x => `<div class="ev-chip ${x.done ? "done" : ""} ${x.late ? "late" : ""} ${x.kind}" data-kind="${x.kind}" data-id="${esc(x.id)}" style="--c:${warna(x)}" title="${esc(x.judul)}">${x.kind === "task" ? '<i class="bi bi-check2-square"></i> ' : ""}${x.mulai ? x.mulai + " " : ""}${esc(x.judul)}</div>`;

/* ---------- tampilan ---------- */
function tampilBulan() {
  const first = calDate.slice(0, 7) + "-01", start = awalMinggu(first), end = geserHari(start, 41), hari = hariIniISO();
  const items = kumpul(start, end);
  const head = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(d => `<div class="mh">${d}</div>`).join("");
  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = geserHari(start, i), a = items.filter(x => x.tgl === d);
    return `<div class="mc ${d.slice(0, 7) === first.slice(0, 7) ? "" : "out"}" data-day="${d}"><span class="dn ${d === hari ? "today" : ""}">${+d.slice(8)}</span>${a.slice(0, 3).map(chip).join("")}${a.length > 3 ? `<div class="ev-more" data-day="${d}">+${a.length - 3} more</div>` : ""}</div>`;
  }).join("");
  return `<div class="mgrid">${head}${cells}</div>`;
}

function blok(list) { // blok acara per hari; yang tumpang-tindih dibagi kolom
  const e = list.map(x => ({ x, a: menit(x.mulai), b: x.selesai ? menit(x.selesai) : menit(x.mulai) + 60 })).sort((p, q) => p.a - q.a), akhirKol = [];
  e.forEach(o => { let k = akhirKol.findIndex(end => end <= o.a); if (k < 0) { k = akhirKol.length; akhirKol.push(0); } akhirKol[k] = o.b; o.k = k; });
  const tot = Math.max(akhirKol.length, 1);
  return e.map(o => `<div class="evb ${o.x.done ? "done" : ""} ${o.x.late ? "late" : ""}" data-kind="ev" data-id="${esc(o.x.id)}" style="--c:${warna(o.x)};top:${o.a / 60 * HOUR_H}px;height:${Math.max((o.b - o.a) / 60 * HOUR_H, 22)}px;left:${o.k * 100 / tot}%;width:calc(${100 / tot}% - 3px)"><b>${o.x.mulai}${o.x.selesai ? " - " + o.x.selesai : ""}</b> ${esc(o.x.judul)}</div>`).join("");
}

function tampilPekan(days) {
  const n = days.length, items = kumpul(days[0], days[n - 1]), hari = hariIniISO();
  const head = `<div class="wk-head" style="--n:${n}"><div></div>${days.map(d => `<div><small>${tglEn(d, { weekday: "short" })}</small><br><span class="dn ${d === hari ? "today" : ""}">${+d.slice(8)}</span></div>`).join("")}</div>`;
  const semua = `<div class="wk-all" style="--n:${n}"><div class="lbl">all-day</div>${days.map(d => `<div data-day="${d}">${items.filter(x => x.tgl === d && !x.mulai).map(chip).join("")}</div>`).join("")}</div>`;
  const jam = Array.from({ length: 24 }, (_, h) => `<div>${h ? pad2(h) + ":00" : ""}</div>`).join("");
  const kol = days.map(d => `<div class="dcol" data-day="${d}">${blok(items.filter(x => x.tgl === d && x.mulai))}</div>`).join("");
  return head + semua + `<div class="wk-scroll" id="wkScroll"><div class="wk-body" style="--n:${n}"><div class="hrs">${jam}</div>${kol}</div></div>`;
}

function gambarKal() {
  document.querySelectorAll("#calViews button").forEach(b => b.classList.toggle("on", b.dataset.v === calView));
  let html, judul;
  if (calView === "month") { html = tampilBulan(); judul = bulanEn(calDate.slice(0, 7)); }
  else if (calView === "week") {
    const s = awalMinggu(calDate), days = Array.from({ length: 7 }, (_, i) => geserHari(s, i));
    html = tampilPekan(days); judul = `${tglEn(s, { day: "numeric", month: "short" })} - ${tglEn(days[6])}`;
  } else { html = tampilPekan([calDate]); judul = tglEn(calDate, { weekday: "long", day: "numeric", month: "long", year: "numeric" }); }
  $("#calTitle").textContent = judul;
  $("#calBody").innerHTML = html;
  if ($("#wkScroll")) $("#wkScroll").scrollTop = 7 * HOUR_H;
  gambarMini(); gambarKat(); gambarUp(); isiBel();
}

function gambarMini() {
  const first = miniBulan + "-01", start = awalMinggu(first), hari = hariIniISO();
  const ada = new Set(kumpul(start, geserHari(start, 41)).map(x => x.tgl));
  $("#miniTitle").textContent = bulanEn(miniBulan);
  $("#miniCal").innerHTML = ["S", "M", "T", "W", "T", "F", "S"].map(d => `<div class="mh2">${d}</div>`).join("") +
    Array.from({ length: 42 }, (_, i) => {
      const d = geserHari(start, i);
      return `<div class="d ${d.slice(0, 7) === miniBulan ? "" : "out"} ${d === hari ? "today" : ""} ${d === calDate ? "sel" : ""} ${ada.has(d) ? "dot" : ""}" data-day="${d}">${+d.slice(8)}</div>`;
    }).join("");
}

function gambarKat() {
  $("#catList").innerHTML = Object.entries(KAT).map(([k, v]) => {
    const n = PG.filter(e => e.kategori === k && e.status === "TODO").length + TG.filter(t => t.kategori === k && t.kolom !== "DONE").length;
    return `<label class="cat"><input type="checkbox" data-kat="${k}" ${sembunyi.has(k) ? "" : "checked"} style="accent-color:${v.c}"><span class="cat-n">${v.en}</span><span class="cnt">${n}</span></label>`;
  }).join("");
}

function gambarUp() {
  const hari = hariIniISO(), a = kumpul(hari, geserHari(hari, 45)).filter(x => !x.done).slice(0, 6);
  $("#upList").innerHTML = a.length ? a.map(x => `<li class="up ${x.late ? "late" : ""}" data-kind="${x.kind}" data-id="${esc(x.id)}" style="--c:${warna(x)}"><span class="up-dot"></span><span class="up-t">${esc(x.judul)}<small>${tglEn(x.tgl, { day: "numeric", month: "short" })}${x.mulai ? " · " + x.mulai : ""}</small></span></li>`).join("")
    : '<li class="muted">Nothing coming up.</li>';
}

/* ---------- navigasi ---------- */
const setView = v => { calView = v; localStorage.setItem("sr_calview", v); gambarKal(); };
function geserKal(n) {
  if (calView === "month") { const [y, m] = calDate.split("-").map(Number); calDate = new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10); }
  else calDate = geserHari(calDate, n * (calView === "week" ? 7 : 1));
  miniBulan = calDate.slice(0, 7); gambarKal();
}
$("#calPrev").addEventListener("click", () => geserKal(-1));
$("#calNext").addEventListener("click", () => geserKal(1));
$("#calToday").addEventListener("click", () => { calDate = hariIniISO(); miniBulan = calDate.slice(0, 7); gambarKal(); });
$("#calViews").addEventListener("click", e => { const b = e.target.closest("button[data-v]"); if (b) setView(b.dataset.v); });
const geserMini = n => { const [y, m] = miniBulan.split("-").map(Number); miniBulan = new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); gambarMini(); };
$("#miniPrev").addEventListener("click", () => geserMini(-1));
$("#miniNext").addEventListener("click", () => geserMini(1));
$("#miniCal").addEventListener("click", e => { const d = e.target.closest(".d"); if (d) { calDate = d.dataset.day; miniBulan = calDate.slice(0, 7); gambarKal(); } });
$("#catList").addEventListener("change", e => { const k = e.target.dataset.kat; if (!k) return; e.target.checked ? sembunyi.delete(k) : sembunyi.add(k); gambarKal(); });

const bukaItem = (kind, id) => kind === "task" ? bukaTask(TG.find(t => t.id === id)) : bukaEv(PG.find(e => e.id === id));
$("#upList").addEventListener("click", e => { const li = e.target.closest("li.up"); if (li) bukaItem(li.dataset.kind, li.dataset.id); });
$("#calBody").addEventListener("click", e => {
  const c = e.target.closest(".ev-chip, .evb"); if (c) return bukaItem(c.dataset.kind, c.dataset.id);
  const more = e.target.closest(".ev-more"); if (more) { calDate = more.dataset.day; return setView("day"); }
  const kol = e.target.closest(".dcol");
  if (kol) {                                   // klik area kosong di kolom jam: acara baru pada jam itu
    const h = Math.min(22, Math.max(0, Math.floor((e.clientY - kol.getBoundingClientRect().top) / HOUR_H)));
    return bukaEv(null, kol.dataset.day, `${pad2(h)}:00`, `${pad2(h + 1)}:00`);
  }
  const sel = e.target.closest(".mc, .wk-all > div[data-day]"); if (sel) bukaEv(null, sel.dataset.day);
});

/* ---------- dialog acara ---------- */
const pForm = $("#pengForm");
function bukaEv(ev, tgl, mulai = "", selesai = "") {
  evEdit = ev ? ev.id : null;
  $("#pgTitle").textContent = ev ? "Edit event" : "Create event";
  $("#pgErr").textContent = "";
  pForm.judul.value = ev?.judul ?? ""; pForm.kategori.value = ev?.kategori ?? "Dana";
  pForm.tanggal.value = ev?.tanggal ?? tgl ?? calDate;
  pForm.mulai.value = ev ? ev.mulai : mulai; pForm.selesai.value = ev ? ev.selesai : selesai;
  pForm.ulang.value = ev?.ulang ?? "NONE"; pForm.catatan.value = ev?.catatan ?? "";
  $("#pgHapus").hidden = !ev; $("#pgSelesai").hidden = !ev || ev.status === "DONE"; $("#pgHint").hidden = !ev || ev.ulang === "NONE";
  $("#dlgPeng").showModal(); pForm.judul.focus();
}
$("#evBaru").addEventListener("click", () => bukaEv(null, calDate));

pForm.addEventListener("submit", async e => {
  e.preventDefault();
  if (pForm.mulai.value && pForm.selesai.value && pForm.selesai.value <= pForm.mulai.value) { $("#pgErr").textContent = "End time must be after start time."; return; }
  const data = { id: evEdit, judul: pForm.judul.value, kategori: pForm.kategori.value, tanggal: pForm.tanggal.value, mulai: pForm.mulai.value, selesai: pForm.selesai.value, ulang: pForm.ulang.value, catatan: pForm.catatan.value };
  try {
    PG = await dengan($("#pgSimpan"), "Saving...", () => api("pengingat.save", { data }));
    calDate = data.tanggal; miniBulan = calDate.slice(0, 7);
    $("#dlgPeng").close(); gambarKal(); toast("Event saved");
  } catch (ex) { $("#pgErr").textContent = ex.message; }
});
$("#pgSelesai").addEventListener("click", async () => {
  try { PG = await dengan($("#pgSelesai"), "...", () => api("pengingat.done", { id: evEdit })); $("#dlgPeng").close(); gambarKal(); toast("Marked as done"); }
  catch (ex) { $("#pgErr").textContent = ex.message; }
});
$("#pgHapus").addEventListener("click", async () => {
  if (!confirm("Delete this event?")) return;
  try { PG = await dengan($("#pgHapus"), "...", () => api("pengingat.delete", { id: evEdit })); $("#dlgPeng").close(); gambarKal(); toast("Event deleted"); }
  catch (ex) { $("#pgErr").textContent = ex.message; }
});

loaders.pengingat = async () => {
  const [p, t] = await Promise.all([api("pengingat.list"), api("tugas.list").catch(() => null)]);
  PG = p; if (t) TG = t;
  gambarKal();
};
