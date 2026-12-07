const KODE = ["P", "M", "X", "C", "I", "SK", "TK"];
const EXCL = ["KORLAP", "ADMIN", "FIO"]; // tidak ikut rekap per tanggal (sama seperti rumus baris 9-26 di Excel)
const ULANG = { NONE: "Tidak berulang", WEEKLY: "Mingguan", MONTHLY: "Bulanan (tanggal sama)", MONTHEND: "Bulanan (akhir bulan)" };
const tglIndo = s => s ? new Date(s + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) : "";

/* ================= DASHBOARD ================= */
loaders.dashboard = async () => {
  const h = await api("home.get");
  const isi = a => a.length ? a.join(", ") : "-";
  $("#hariIni").innerHTML = [["P", "Pagi"], ["M", "Malam"], ["X", "Off"], ["C", "Cuti"]]
    .map(([k, l]) => `<p><b>${l} (${h.hari[k].length})</b><br>${esc(isi(h.hari[k]))}</p>`).join("");
  $("#cutiList").innerHTML = h.cuti.slice(0, 8).map(c => `<li>${esc(c.nama)} <span class="muted">${c.terakhir ? tglIndo(c.terakhir) : "belum tercatat"}</span></li>`).join("");
  $("#pengDash").innerHTML = h.pengingat.length
    ? h.pengingat.map(p => `<li class="${p.tanggal < h.tanggal ? "late" : ""}">${esc(p.judul)} <span>${tglIndo(p.tanggal)}</span></li>`).join("")
    : '<li class="muted">Tidak ada pengingat.</li>';
};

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
    return `<tr data-r="${i}"><td class="s1">${i + 1}</td><td class="s2">${esc(p.nama)}</td><td>${esc(p.jabatan)}</td>${cells}<td class="rk"></td><td class="rk"></td><td class="rk"></td><td class="rk"></td><td class="rk"></td><td class="rk"></td><td class="act"><button class="btn ghost" data-pa="edit" data-id="${esc(p.noId)}">Ubah</button><button class="btn ghost" data-pa="del" data-id="${esc(p.noId)}">Hapus</button></td></tr>`;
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

/* ================= PENGINGAT ================= */
let PG = [], pgId = null;
const pForm = $("#pengForm");

loaders.pengingat = async () => { PG = await api("pengingat.list"); gambarPeng(); };

function gambarPeng() {
  const hari = new Date().toLocaleDateString("sv-SE"); // yyyy-mm-dd menurut jam perangkat
  $("#pgList").innerHTML = PG.length ? PG.map(p => {
    const telat = p.status === "TODO" && p.tanggal < hari, selesai = p.status === "DONE";
    return `<div class="pg ${telat ? "late" : ""} ${selesai ? "done" : ""}">
      <div class="info"><b>${esc(p.judul)}</b><small>${esc(p.kategori)} &middot; ${tglIndo(p.tanggal)}${telat ? " (lewat tenggat)" : ""} &middot; ${ULANG[p.ulang] || ""}</small>${p.catatan ? `<small>${esc(p.catatan)}</small>` : ""}</div>
      ${selesai ? '<span class="tag">Selesai</span>' : `<button class="btn" data-a="done" data-id="${esc(p.id)}">Selesai</button>`}
      <button class="btn ghost" data-a="edit" data-id="${esc(p.id)}">Ubah</button>
      <button class="btn ghost" data-a="del" data-id="${esc(p.id)}">Hapus</button></div>`;
  }).join("") : '<p class="muted">Belum ada pengingat. Klik "Tambah pengingat".</p>';
}

function bukaPeng(p) {
  pgId = p ? p.id : null;
  $("#pgTitle").textContent = p ? "Ubah pengingat" : "Tambah pengingat";
  $("#pgErr").textContent = "";
  pForm.judul.value = p?.judul ?? ""; pForm.kategori.value = p?.kategori ?? "Dana";
  pForm.tanggal.value = p?.tanggal ?? new Date().toLocaleDateString("sv-SE");
  pForm.ulang.value = p?.ulang ?? "NONE"; pForm.catatan.value = p?.catatan ?? "";
  $("#dlgPeng").showModal(); pForm.judul.focus();
}
$("#pgTambah").addEventListener("click", () => bukaPeng(null));

pForm.addEventListener("submit", async e => {
  e.preventDefault();
  const data = { id: pgId, judul: pForm.judul.value, kategori: pForm.kategori.value, tanggal: pForm.tanggal.value, ulang: pForm.ulang.value, catatan: pForm.catatan.value };
  try {
    PG = await dengan($("#pgSimpan"), "Menyimpan...", () => api("pengingat.save", { data }));
    gambarPeng(); $("#dlgPeng").close(); toast("Pengingat tersimpan");
  } catch (ex) { $("#pgErr").textContent = ex.message; }
});

$("#pgList").addEventListener("click", async e => {
  const b = e.target.closest("button[data-a]"); if (!b) return;
  const id = b.dataset.id, p = PG.find(x => x.id === id);
  try {
    if (b.dataset.a === "edit") return bukaPeng(p);
    if (b.dataset.a === "del") {
      if (!confirm(`Hapus pengingat "${p.judul}"?`)) return;
      PG = await api("pengingat.delete", { id }); toast("Pengingat dihapus");
    } else {
      PG = await dengan(b, "...", () => api("pengingat.done", { id }));
      toast(p.ulang === "NONE" ? "Ditandai selesai" : "Selesai. Jadwal berikutnya: " + tglIndo(PG.find(x => x.id === id).tanggal));
    }
    gambarPeng();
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