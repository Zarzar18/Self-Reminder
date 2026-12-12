const $ = (s, r = document) => r.querySelector(s);
const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const POLA = { PAGI: ["Pagi terus", "pagi"], MINGGUAN: ["Seminggu pagi, seminggu malam", "minggu"], "3P3M": ["3 pagi, 3 malam", "tiga"] };
let token = localStorage.getItem("pk_token");
let personil = [];
let editId = null, hapusId = null;

/* ---------- util ---------- */
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const namaTampil = () => { const u = localStorage.getItem("sr_user") || "Admin"; return u.charAt(0).toUpperCase() + u.slice(1); };
const salam = () => { const h = new Date().getHours(); return h < 11 ? "Selamat pagi" : h < 15 ? "Selamat siang" : h < 18 ? "Selamat sore" : "Selamat malam"; };

function toast(msg, bad) {
  const t = document.createElement("div");
  t.className = "toast-s" + (bad ? " bad" : "");
  t.textContent = msg;
  $("#toasts").append(t);
  setTimeout(() => t.remove(), 3200);
}

async function api(action, payload = {}) {
  let j;
  try {
    const r = await fetch(API_URL, { method: "POST", body: JSON.stringify({ action, token, ...payload }) });
    j = await r.json();
  } catch (e) {
    throw new Error("Tidak bisa terhubung ke server. Periksa internet atau API_URL di config.js.");
  }
  if (!j.ok) {
    if (j.error === "SESI_HABIS") { keluar(true); throw new Error("Sesi habis, silakan masuk lagi."); }
    throw new Error(j.error);
  }
  return j.data;
}

async function dengan(btn, teks, fn) { // tombol menampilkan teks proses selama berjalan
  const awal = btn.innerHTML;
  btn.disabled = true; btn.textContent = teks;
  try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = awal; }
}

/* ---------- tema ---------- */
function setTema(t) {
  document.documentElement.dataset.theme = t;
  localStorage.setItem("sr_tema", t);
  $("#btnTema i").className = t === "dark" ? "bi bi-sun" : "bi bi-moon-stars";
  window.dispatchEvent(new Event("tema"));
}
$("#btnTema").addEventListener("click", () => setTema(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));

/* ---------- login ---------- */
function tampilApp(on) {
  $("#login").hidden = on;
  $("#app").hidden = !on;
  if (on) { $("#namaUser").textContent = namaTampil(); $("#avatarI").textContent = namaTampil().charAt(0); }
}

$("#togglePass").addEventListener("click", () => {
  const i = $("#inPass"), tampil = i.type === "password";
  i.type = tampil ? "text" : "password";
  $("#togglePass i").className = tampil ? "bi bi-eye-slash" : "bi bi-eye";
});

$("#loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, err = $("#loginErr");
  err.textContent = "";
  try {
    const d = await dengan($("#btnMasuk"), "Memeriksa...", () =>
      api("login", { username: f.username.value.trim(), password: f.password.value }));
    token = d.token;
    localStorage.setItem("pk_token", token);
    localStorage.setItem("sr_user", f.username.value.trim());
    f.password.value = "";
    await mulai();
  } catch (ex) { err.textContent = ex.message; }
});

function keluar(diam) {
  if (!diam && token) api("logout").catch(() => {});
  token = null;
  localStorage.removeItem("pk_token");
  personil = [];
  tampilApp(false);
}
$("#btnLogout").addEventListener("click", e => { e.preventDefault(); keluar(); });
$("#btnLogout2").addEventListener("click", e => { e.preventDefault(); keluar(); });

/* ---------- navigasi & sidebar ---------- */
const loaders = {};
const HALAMAN = ["dashboard", "personil", "jadwal", "posisi", "pengingat", "task"];
function buka() {
  const h = location.hash.slice(1);
  const p = HALAMAN.includes(h) ? h : "dashboard";
  document.querySelectorAll(".page").forEach(s => s.hidden = s.id !== "p-" + p);
  document.querySelectorAll(".sidebar-menu-link[data-page]").forEach(a => a.classList.toggle("active", a.dataset.page === p));
  $("#sidebar").classList.remove("show"); overlay.classList.remove("show");
  if (token && loaders[p]) loaders[p]().catch(ex => toast(ex.message, true));
}
const overlay = document.createElement("div");
overlay.className = "sidebar-overlay";
document.body.append(overlay);
$(".sidebar-toggle-btn").addEventListener("click", () => { $("#sidebar").classList.toggle("show"); overlay.classList.toggle("show", $("#sidebar").classList.contains("show")); });
overlay.addEventListener("click", () => { $("#sidebar").classList.remove("show"); overlay.classList.remove("show"); });
window.addEventListener("hashchange", buka);

async function mulai() {
  tampilApp(true);
  try {
    personil = await api("personil.list");
    render();
  } catch (ex) { if (token) toast(ex.message, true); }
  buka();
  if (typeof muatBel === "function") muatBel();
}

/* ---------- personil: tampilan ---------- */
function render() {
  const hitung = k => personil.filter(p => p.pola === k).length;
  $("#stTotal").textContent = personil.length;
  $("#stPagi").textContent = hitung("PAGI");
  $("#stMinggu").textContent = hitung("MINGGUAN");
  $("#stTiga").textContent = hitung("3P3M");

  const q = $("#cari").value.trim().toLowerCase();
  const rows = personil.filter(p => !q || (p.nama + " " + p.noId + " " + p.jabatan).toLowerCase().includes(q));
  $("#tbody").innerHTML = rows.map((p, i) => {
    const [label, kls] = POLA[p.pola] || [p.pola, ""];
    return `<tr><td>${i + 1}</td><td>${esc(p.nama)}</td><td>${esc(p.noId)}</td><td>${esc(p.jabatan)}</td>
      <td>${esc(p.hariOff)}</td><td><span class="tag ${kls}">${esc(label)}</span></td>
      <td class="text-center"><button class="btn-soft" data-edit="${esc(p.noId)}">Ubah</button> <button class="btn-soft hapus" data-del="${esc(p.noId)}">Hapus</button></td></tr>`;
  }).join("");
  $("#kosong").hidden = rows.length > 0;
}
$("#cari").addEventListener("input", render);
$("#cariTop").addEventListener("input", e => {          // pencarian di bilah atas membuka halaman Personil
  $("#cari").value = e.target.value;
  if (location.hash !== "#personil") location.hash = "#personil"; else render();
});

/* ---------- tambah / ubah ---------- */
const dlgForm = $("#dlgForm"), form = $("#personilForm");

function bukaForm(p) {
  editId = p ? p.noId : null;
  $("#formTitle").textContent = p ? "Ubah personil" : "Tambah personil";
  $("#formErr").textContent = "";
  form.nama.value = p?.nama ?? "";
  form.noId.value = p?.noId ?? "";
  const jab = p?.jabatan ?? "SO";
  if (![...form.jabatan.options].some(o => o.value === jab)) form.jabatan.add(new Option(jab, jab));
  form.jabatan.value = jab;
  form.hariOff.value = p?.hariOff ?? "Senin";
  form.pola.value = p?.pola ?? "3P3M";
  dlgForm.showModal();
  form.nama.focus();
}
$("#btnTambah").addEventListener("click", () => bukaForm(null));

form.addEventListener("submit", async e => {
  e.preventDefault();
  const data = { nama: form.nama.value, noId: form.noId.value, jabatan: form.jabatan.value, hariOff: form.hariOff.value, pola: form.pola.value, noIdLama: editId };
  try {
    personil = await dengan($("#btnSimpan"), "Menyimpan...", () => api("personil.save", { data }));
    render();
    if (typeof setelahPersonil === "function") setelahPersonil();
    dlgForm.close();
    toast(editId ? "Perubahan tersimpan" : "Personil ditambahkan");
  } catch (ex) { $("#formErr").textContent = ex.message; }
});

/* ---------- hapus ---------- */
$("#tbody").addEventListener("click", e => {
  const ed = e.target.closest("[data-edit]"), dl = e.target.closest("[data-del]");
  if (ed) bukaForm(personil.find(p => p.noId === ed.dataset.edit));
  if (dl) {
    const p = personil.find(x => x.noId === dl.dataset.del);
    hapusId = p.noId;
    $("#delText").textContent = `${p.nama} (${p.noId}) akan dihapus dari daftar personil.`;
    $("#dlgDel").showModal();
  }
});
$("#btnHapus").addEventListener("click", async () => {
  try {
    personil = await dengan($("#btnHapus"), "Menghapus...", () => api("personil.delete", { noId: hapusId }));
    render();
    if (typeof setelahPersonil === "function") setelahPersonil();
    toast("Personil dihapus");
  } catch (ex) { toast(ex.message, true); }
  $("#dlgDel").close();
});
document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => b.closest("dialog").close()));

/* ---------- start ---------- */
document.addEventListener("DOMContentLoaded", () => {
  setTema(document.documentElement.dataset.theme);
  $("#lnkFuel").href = FUEL_URL || "#"; $("#lnkCsr").href = CSR_URL || "#";
  [["#lnkFuel", FUEL_URL], ["#lnkCsr", CSR_URL]].forEach(([s, u]) => $(s).addEventListener("click", e => { if (!u) { e.preventDefault(); toast("Isi alamatnya dulu di config.js", true); } }));
  if (token) mulai(); else tampilApp(false);
});
