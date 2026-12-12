const KODE = ["P", "M", "X", "C", "I", "SK", "TK"];
const EXCL = ["KORLAP", "ADMIN", "FIO"]; // tidak ikut rekap per tanggal (sama seperti rumus baris 9-26 di Excel)
const ULANG = { NONE: "Tidak berulang", WEEKLY: "Mingguan", MONTHLY: "Bulanan (tanggal sama)", MONTHEND: "Bulanan (akhir bulan)" };
const tglIndo = s => s ? new Date(s + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) : "";

/* ================= DASHBOARD ================= */
const hariIniISO = () => new Date().toLocaleDateString("sv-SE");
let chart = null, gTerakhir = null;
loaders.dashboard = async () => {
  const [h, g, ps] = await Promise.all([
    api("home.get"), api("jadwal.get", {}),
    api("posisi.get", { tanggal: hariIniISO() }).catch(() => null)   // posisi jaga: kosong bila belum dipasang
  ]);
  // Hanya DANRU 1 sampai SO terakhir (tanpa KORLAP, ADMIN, FIO), mengikuti urutan daftar personil
  const urut = g.grid.filter(p => !EXCL.includes(p.jabatan));
  const idx = g.dates.findIndex(d => d.iso === h.tanggal);
  const kode = p => idx >= 0 ? p.codes[idx] : "";
  const pos = {};
  if (ps) ["P", "M"].forEach(sf => ps.shifts[sf].items.forEach(i => pos[i.noId] = i.pos));
  const dengan_ = k => urut.filter(p => kode(p) === k);

  $("#hsPagi").textContent = dengan_("P").length;
  $("#hsMalam").textContent = dengan_("M").length;
  $("#hsOff").textContent = dengan_("X").length;
  $("#sapaan").textContent = salam() + ", " + namaTampil();
  $("#subSapaan").textContent = new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const kolom = (k, judul, ikon, kls) => {
    const a = dengan_(k);
    return `<div class="shift ${kls}"><div class="shift-h"><i class="bi ${ikon}"></i>${judul}<span class="cnt">${a.length}</span></div>` +
      (a.map(p => `<div class="srow"><span class="av">${esc(p.nama.charAt(0))}</span><span class="nm">${esc(p.nama)}<small>${esc(p.jabatan)}</small></span>${pos[p.noId] ? `<span class="pos-b">${esc(pos[p.noId])}</span>` : ""}</div>`).join("") || '<p class="muted m-0">Tidak ada.</p>') + "</div>";
  };
  const chip = (k, judul, wajib) => { const a = dengan_(k).map(p => p.nama); return (a.length || wajib) ? `<div class="chip"><b>${judul} (${a.length})</b>${esc(a.join(", ") || "-")}</div>` : ""; };
  const lain = urut.filter(p => kode(p) && !["P", "M", "X", "C"].includes(kode(p))).map(p => `${p.nama} (${kode(p)})`);
  $("#hariIni").innerHTML = `<div class="shift-cols">${kolom("P", "Pagi", "bi-sun-fill", "pagi")}${kolom("M", "Malam", "bi-moon-stars-fill", "malam")}</div>` +
    `<div class="chips">${chip("X", "Off", true)}${chip("C", "Cuti", true)}${lain.length ? `<div class="chip"><b>Izin / sakit / TK (${lain.length})</b>${esc(lain.join(", "))}</div>` : ""}</div>`;

  // Cuti terakhir: semua personil DANRU 1 sampai SO terakhir, urut seperti daftar
  const terakhir = Object.fromEntries(h.cuti.map(c => [c.nama, c.terakhir]));
  $("#cutiList").innerHTML = urut.map(p => `<li><span>${esc(p.nama)} <small class="muted">${esc(p.jabatan)}</small></span><span class="muted">${terakhir[p.nama] ? tglIndo(terakhir[p.nama]) : "belum tercatat"}</span></li>`).join("");
  $("#pengDash").innerHTML = h.pengingat.length
    ? h.pengingat.map(p => `<li class="${p.tanggal < h.tanggal ? "late" : ""}">${esc(p.judul)} <span>${tglIndo(p.tanggal)}</span></li>`).join("")
    : '<li class="muted">Tidak ada pengingat.</li>';
  gTerakhir = g; gambarGrafik(g);
};

function gambarGrafik(g) { // jumlah dinas per tanggal, hitungan sama dengan rekap Excel (tanpa KORLAP, ADMIN, FIO)
  const ikut = g.grid.filter(p => !EXCL.includes(p.jabatan));
  const seri = k => g.dates.map((d, j) => ikut.filter(p => p.codes[j] === k).length);
  const gelap = document.documentElement.dataset.theme === "dark";
  $("#grafikPeriode").textContent = g.label;
  if (chart) chart.destroy();
  chart = new ApexCharts($("#grafik"), {
    chart: { type: "bar", height: 260, stacked: true, toolbar: { show: false }, background: "transparent", fontFamily: "inherit" },
    series: [{ name: "Pagi", data: seri("P") }, { name: "Malam", data: seri("M") }, { name: "Off", data: seri("X") }],
    xaxis: { categories: g.dates.map(d => d.tgl) },
    colors: ["#f0b44a", "#7c6cf0", "#9a94b8"],
    plotOptions: { bar: { borderRadius: 4, columnWidth: "62%" } },
    dataLabels: { enabled: false }, legend: { position: "top", horizontalAlign: "right" },
    grid: { borderColor: gelap ? "#2b2150" : "#e6e1f4" },
    theme: { mode: gelap ? "dark" : "light" }, tooltip: { theme: gelap ? "dark" : "light" }
  });
  chart.render();
}
window.addEventListener("tema", () => { if (gTerakhir && !$("#p-dashboard").hidden) gambarGrafik(gTerakhir); });

/* ================= JADWAL & ABSEN ================= */
let J = null, jKey = null, dirty = false;
const hariOffCocok = (p, d) => ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"][new Date(d.iso + "T00:00:00Z").getUTCDay()] === p.hariOff;
const geserKunci = n => { const [y, m] = jKey.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + n, 21)).toISOString().slice(0, 10); };

async function muatJadwal(key) {
  J = await api("jadwal.get", { key });
  jKey = J.key; dirty = false; $("#jHasil").hidden = true;
  gambarJadwal();
}
loaders.jadwal = () => muatJadwal(jKey);

function gambarJadwal() {
  $("#jLabel").textContent = J.label;
  $("#jDirty").hidden = !dirty;
  const th = J.dates.map(d => `<th class="${d.hari === "SAB" || d.hari === "MNG" ? "we" : ""}">${d.hari}<br>${d.tgl}</th>`).join("");
  const body = J.grid.map((p, i) => {
    const cells = p.codes.map((c, j) =>
      `<td><select class="k k${c}" data-i="${i}" data-j="${j}" ${hariOffCocok(p, J.dates[j]) ? "disabled" : ""}>${KODE.map(k => `<option ${k === c ? "selected" : ""}>${k}</option>`).join("")}</select></td>`).join("");
    return `<tr data-r="${i}"><td class="s1">${i + 1}</td><td class="s2">${esc(p.nama)}</td><td>${esc(p.jabatan)}</td>${cells}<td class="rk"></td><td class="rk"></td><td class="rk"></td><td class="rk"></td><td class="rk"></td><td class="rk"></td><td class="act"><button class="btn-soft" data-pa="edit" data-id="${esc(p.noId)}">Ubah</button><button class="btn-soft hapus" data-pa="del" data-id="${esc(p.noId)}">Hapus</button></td></tr>`;
  }).join("");
  const foot = ["PAGI", "MALAM", "CUTI", "LIBUR", "TOTAL"].map((l, x) =>
    `<tr><td class="s1"></td><td class="s2">${l}</td><td></td>${J.dates.map((d, j) => `<td id="f${x}-${j}"></td>`).join("")}<td colspan="7"></td></tr>`).join("");
  $("#jTable").innerHTML = `<thead><tr><th class="s1">No</th><th class="s2">Nama</th><th>Jabatan</th>${th}<th>I</th><th>SK</th><th>C</th><th>X</th><th>TK</th><th>JML HDR</th><th>Aksi</th></tr></thead><tbody>${body}</tbody><tfoot>${foot}</tfoot>`;
  hitungJadwal();
}

function hitungJadwal() { // rumus sama dengan file Excel
  J.grid.forEach((p, i) => {
    const n = k => p.codes.filter(c => c === k).length;
    const r = $(`tr[data-r="${i}"]`).querySelectorAll(".rk");
    [n("I"), n("SK"), n("C"), n("X"), n("TK"), n("P") + n("M") + n("TK")].forEach((v, x) => r[x].textContent = v);
  });
  const ikut = J.grid.filter(p => !EXCL.includes(p.jabatan));
  J.dates.forEach((d, j) => {
    let total = 0;
    ["P", "M", "C", "X"].forEach((k, x) => { const v = ikut.filter(p => p.codes[j] === k).length; total += v; $(`#f${x}-${j}`).textContent = v; });
    $(`#f4-${j}`).textContent = total;
  });
}

$("#jTable").addEventListener("change", e => {
  const s = e.target.closest("select.k"); if (!s) return;
  const p = J.grid[+s.dataset.i], v = s.value;
  p.codes[+s.dataset.j] = v;
  s.className = "k k" + v;
  dirty = true; $("#jDirty").hidden = false;
  hitungJadwal();
});
async function pindahPeriode(n) {
  if (dirty && !confirm("Ada perubahan yang belum disimpan. Tetap pindah periode?")) return;
  await muatJadwal(geserKunci(n)).catch(ex => toast(ex.message, true));
}
$("#jPrev").addEventListener("click", () => pindahPeriode(-1));
$("#jNext").addEventListener("click", () => pindahPeriode(1));

async function simpanJadwal() {
  J = await dengan($("#jSimpan"), "Menyimpan...", () => api("jadwal.save", { key: jKey, data: J.grid.map(p => ({ noId: p.noId, codes: p.codes })) }));
  dirty = false; gambarJadwal();
}
$("#jSimpan").addEventListener("click", async () => {
  try { await simpanJadwal(); toast("Jadwal tersimpan"); } catch (ex) { toast(ex.message, true); }
});
$("#jExport").addEventListener("click", async () => {
  try {
    if (dirty) await simpanJadwal();
    const r = await dengan($("#jExport"), "Membuat file...", () => api("jadwal.export", { key: jKey }));
    const box = $("#jHasil");
    box.hidden = false;
    box.innerHTML = `File siap: <a href="${esc(r.url)}" target="_blank" rel="noopener">Buka di Google Sheets</a><a href="${esc(r.xlsx)}" target="_blank" rel="noopener">Unduh .xlsx</a>`;
    toast("File Excel dibuat di Drive");
  } catch (ex) { toast(ex.message, true); }
});

/* ===== CRUD personil & reset dari halaman Jadwal ===== */
async function siapUbahPersonil() { // simpan dulu jadwal yang belum tersimpan supaya tidak hilang saat tabel dimuat ulang
  if (!dirty) return true;
  if (!confirm("Ada perubahan jadwal yang belum disimpan. Simpan dulu sebelum lanjut?")) return false;
  try { await simpanJadwal(); return true; } catch (ex) { toast(ex.message, true); return false; }
}
window.setelahPersonil = () => { if (J) muatJadwal(jKey).catch(ex => toast(ex.message, true)); };

$("#jTambah").addEventListener("click", async () => { if (await siapUbahPersonil()) bukaForm(null); });
$("#jTable").addEventListener("click", async e => {
  const b = e.target.closest("button[data-pa]"); if (!b) return;
  const p = personil.find(x => x.noId === b.dataset.id); if (!p) return;
  if (!(await siapUbahPersonil())) return;
  if (b.dataset.pa === "edit") return bukaForm(p);
  hapusId = p.noId;
  $("#delText").textContent = `${p.nama} (${p.noId}) akan dihapus dari daftar personil.`;
  $("#dlgDel").showModal();
});
$("#jReset").addEventListener("click", async () => {
  if (!confirm("Kembalikan jadwal periode ini ke default? Jadwal yang sudah disimpan untuk periode ini akan dihapus.")) return;
  try {
    J = await dengan($("#jReset"), "Mengembalikan...", () => api("jadwal.reset", { key: jKey }));
    dirty = false; gambarJadwal(); toast("Jadwal dikembalikan ke default");
  } catch (ex) { toast(ex.message, true); }
});

/* ================= LONCENG PENGINGAT ================= */
async function muatBel() { try { PG = await api("pengingat.list"); isiBel(); } catch (e) { /* diam: lonceng tidak vital */ } }
function isiBel() {
  const hari = new Date().toLocaleDateString("sv-SE");
  const batas = new Date(Date.now() + 7 * 864e5).toLocaleDateString("sv-SE");
  const aktif = PG.filter(p => p.status === "TODO" && p.tanggal <= batas);
  $("#bellBadge").hidden = !aktif.length;
  $("#bellList").innerHTML = aktif.length ? aktif.slice(0, 6).map(p => {
    const telat = p.tanggal < hari;
    return `<a href="#pengingat" class="notification-item"><div class="notification-icon ${telat ? "bg-danger" : "bg-primary"} text-white"><i class="bi bi-alarm"></i></div>
      <div class="notification-content"><p class="notification-text">${esc(p.judul)}</p><span class="notification-time">${tglIndo(p.tanggal)}${telat ? " &middot; lewat tenggat" : ""}</span></div></a>`;
  }).join("") : '<p class="muted p-3 m-0">Tidak ada pengingat dalam 7 hari ke depan.</p>';
}

/* ================= POSISI JAGA ================= */
let PS = null, psTgl = hariIniISO(), posEdit = null;
const geserHari = (iso, n) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

loaders.posisi = async () => { $("#psTgl").value = psTgl; await muatPosisi(); };
async function muatPosisi() { PS = await api("posisi.get", { tanggal: psTgl }); gambarPosisi(); }

function gambarPosisi() {
  // daftar pos
  $("#posList").innerHTML = PS.pos.length ? PS.pos.map((p, i) => `<div class="pos-row"><span class="nm">${esc(p.nama)}<small>${p.kuota} orang</small></span>
      <button class="btn-soft" data-pa="up" data-id="${esc(p.id)}" ${i === 0 ? "disabled" : ""} aria-label="Naikkan"><i class="bi bi-arrow-up"></i></button>
      <button class="btn-soft" data-pa="down" data-id="${esc(p.id)}" ${i === PS.pos.length - 1 ? "disabled" : ""} aria-label="Turunkan"><i class="bi bi-arrow-down"></i></button>
      <button class="btn-soft" data-pa="edit" data-id="${esc(p.id)}">Ubah</button>
      <button class="btn-soft hapus" data-pa="del" data-id="${esc(p.id)}">Hapus</button></div>`).join("")
    : '<p class="muted">Belum ada pos. Klik "Tambah pos" untuk mulai.</p>';

  // kartu shift
  const opsi = pid => `<option value="" ${pid === "" ? "selected" : ""}>- tanpa pos -</option>` +
    PS.pos.map(p => `<option value="${esc(p.id)}" ${pid === p.id ? "selected" : ""}>${esc(p.nama)}</option>`).join("") +
    `<option value="CAD" ${pid === "CAD" ? "selected" : ""}>Cadangan</option>`;
  const urutPos = id => id === "CAD" ? 1000 : id === "" ? 2000 : PS.pos.findIndex(p => p.id === id);
  $("#psShifts").innerHTML = [["P", "Pagi", "bi-sun-fill"], ["M", "Malam", "bi-moon-stars-fill"]].map(([sf, judul, ikon]) => {
    const sh = PS.shifts[sf];
    const baris = sh.items.slice().sort((a, b) => urutPos(a.posId) - urutPos(b.posId)).map(i =>
      `<tr><td><b>${esc(i.nama)}</b><br><small class="muted">${esc(i.jabatan)}</small></td><td><select class="ps-sel" data-sf="${sf}" data-id="${esc(i.noId)}">${opsi(i.posId)}</select></td></tr>`).join("");
    return `<div class="col-12 col-lg-6"><div class="box">
      <div class="ps-head"><h3><i class="bi ${ikon}"></i>${judul} <span class="muted" style="font-size:13px;font-weight:500">${sh.items.length} orang</span></h3>
        <span class="ps-state ${sh.terkunci ? "kunci" : ""}">${sh.terkunci ? "Terkunci" : "Otomatis"}</span>
        <button class="btn-soft" data-lock="${sf}" data-k="${sh.terkunci ? 0 : 1}"><i class="bi ${sh.terkunci ? "bi-unlock" : "bi-lock"}"></i> ${sh.terkunci ? "Buka kunci" : "Kunci hari ini"}</button></div>
      ${baris ? `<table class="table-custom"><thead><tr><th>Personil</th><th>Pos</th></tr></thead><tbody>${baris}</tbody></table>` : '<p class="muted m-0">Tidak ada yang dinas pada shift ini.</p>'}
    </div></div>`;
  }).join("");
}

$("#psShifts").addEventListener("change", async e => {
  const s = e.target.closest("select.ps-sel"); if (!s) return;
  try { PS = await api("posisi.set", { tanggal: psTgl, shift: s.dataset.sf, noId: s.dataset.id, posId: s.value }); gambarPosisi(); toast("Posisi diubah, shift ini otomatis terkunci"); }
  catch (ex) { toast(ex.message, true); gambarPosisi(); }
});
$("#psShifts").addEventListener("click", async e => {
  const b = e.target.closest("button[data-lock]"); if (!b) return;
  try {
    PS = await dengan(b, "...", () => api("posisi.lock", { tanggal: psTgl, shift: b.dataset.lock, kunci: b.dataset.k === "1" }));
    gambarPosisi(); toast(b.dataset.k === "1" ? "Penempatan dikunci" : "Kunci dibuka, kembali otomatis");
  } catch (ex) { toast(ex.message, true); }
});
const pindahHari = async iso => { psTgl = iso; $("#psTgl").value = iso; await muatPosisi().catch(ex => toast(ex.message, true)); };
$("#psPrev").addEventListener("click", () => pindahHari(geserHari(psTgl, -1)));
$("#psNext").addEventListener("click", () => pindahHari(geserHari(psTgl, 1)));
$("#psHariIni").addEventListener("click", () => pindahHari(hariIniISO()));
$("#psTgl").addEventListener("change", e => { if (e.target.value) pindahHari(e.target.value); });

/* --- CRUD daftar pos --- */
const posForm = $("#posForm");
function bukaPos(p) {
  posEdit = p ? p.id : null;
  $("#posTitle").textContent = p ? "Ubah pos" : "Tambah pos";
  $("#posErr").textContent = "";
  posForm.nama.value = p?.nama ?? ""; posForm.kuota.value = p?.kuota ?? 1;
  $("#dlgPos").showModal(); posForm.nama.focus();
}
$("#posTambah").addEventListener("click", () => bukaPos(null));
posForm.addEventListener("submit", async e => {
  e.preventDefault();
  try {
    await dengan($("#posSimpan"), "Menyimpan...", () => api("pos.save", { data: { id: posEdit, nama: posForm.nama.value, kuota: posForm.kuota.value } }));
    $("#dlgPos").close(); toast(posEdit ? "Pos diperbarui" : "Pos ditambahkan");
    await muatPosisi();
  } catch (ex) { $("#posErr").textContent = ex.message; }
});
$("#posList").addEventListener("click", async e => {
  const b = e.target.closest("button[data-pa]"); if (!b) return;
  const p = PS.pos.find(x => x.id === b.dataset.id);
  try {
    if (b.dataset.pa === "edit") return bukaPos(p);
    if (b.dataset.pa === "del") {
      if (!confirm(`Hapus pos "${p.nama}"? Hari yang sudah dikunci dan memakai pos ini akan menjadi tanpa pos.`)) return;
      await api("pos.delete", { id: p.id }); toast("Pos dihapus");
    } else await api("pos.move", { id: p.id, arah: b.dataset.pa === "up" ? -1 : 1 });
    await muatPosisi();
  } catch (ex) { toast(ex.message, true); }
});
