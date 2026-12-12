/* ================= TASK BOARD (KANBAN) ================= */
const KOLOM = [["TODO", "To Do"], ["DOING", "In Progress"], ["DONE", "Done"]];
const PRIO = { LOW: ["Low", "#34c38f"], MED: ["Medium", "#f0b44a"], HIGH: ["High", "#ff7a85"] };
let taskEdit = null, dragId = null;
const taskForm = $("#taskForm");

loaders.task = async () => { TG = await api("tugas.list"); gambarKb(); };

function kartu(t) {
  const kt = KAT[t.kategori] || KAT.Lainnya, pr = PRIO[t.prioritas] || PRIO.MED;
  const telat = t.tenggat && t.tenggat < hariIniISO() && t.kolom !== "DONE";
  return `<div class="kcard" draggable="true" data-id="${esc(t.id)}">
    <div class="ktags"><span class="ktag" style="--c:${kt.c}">${kt.en}</span><span class="ktag" style="--c:${pr[1]}">${pr[0]}</span></div>
    <div class="ktitle">${esc(t.judul)}</div>
    ${t.catatan ? `<div class="knote">${esc(t.catatan)}</div>` : ""}
    <div class="kfoot">${t.tenggat ? `<span class="kdue ${telat ? "late" : ""}"><i class="bi bi-calendar-event"></i> ${tglEn(t.tenggat, { day: "numeric", month: "short" })}</span>` : "<span></span>"}
      <span class="kact"><select class="kmove" data-id="${esc(t.id)}" aria-label="Move to"><option value="">Move...</option>${KOLOM.filter(([k]) => k !== t.kolom).map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</select>
      <button class="btn-soft" data-edit="${esc(t.id)}" aria-label="Edit"><i class="bi bi-pencil"></i></button>
      <button class="btn-soft hapus" data-del="${esc(t.id)}" aria-label="Delete"><i class="bi bi-trash"></i></button></span></div></div>`;
}

function gambarKb() {
  $("#kb").innerHTML = KOLOM.map(([k, judul]) => {
    const a = TG.filter(t => t.kolom === k);
    return `<div class="kcol" data-col="${k}"><div class="kcol-h"><b>${judul}</b><span class="cnt">${a.length}</span><button class="btn-soft" data-add="${k}" aria-label="Add task">+</button></div>
      <div class="kcol-b" data-col="${k}">${a.map(kartu).join("") || '<p class="muted kempty">No tasks</p>'}</div></div>`;
  }).join("");
}

async function pindahTask(id, kolom, sebelum) {
  const lama = TG, asli = TG.find(x => x.id === id); if (!asli) return;
  const t = { ...asli, kolom };                                   // tampilan langsung berubah, server menyusul
  TG = TG.filter(x => x.id !== id);
  const j = sebelum ? TG.findIndex(x => x.id === sebelum) : -1;
  if (j < 0) TG.push(t); else TG.splice(j, 0, t);
  gambarKb();
  try { TG = await api("tugas.move", { id, kolom, sebelum }); gambarKb(); }
  catch (ex) { TG = lama; gambarKb(); toast(ex.message, true); }
}

/* drag & drop (desktop); di HP gunakan menu "Move..." pada kartu */
const kb = $("#kb");
kb.addEventListener("dragstart", e => { const c = e.target.closest(".kcard"); if (!c) return; dragId = c.dataset.id; c.classList.add("drag"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", dragId); });
kb.addEventListener("dragend", () => { dragId = null; kb.querySelectorAll(".drag, .over").forEach(x => x.classList.remove("drag", "over")); });
kb.addEventListener("dragover", e => {
  const b = e.target.closest(".kcol-b"); if (!b || !dragId) return;
  e.preventDefault(); kb.querySelectorAll(".over").forEach(x => x !== b && x.classList.remove("over")); b.classList.add("over");
});
kb.addEventListener("drop", e => {
  const b = e.target.closest(".kcol-b"); if (!b || !dragId) return;
  e.preventDefault();
  const sesudah = [...b.querySelectorAll(".kcard:not(.drag)")].find(c => e.clientY < c.getBoundingClientRect().top + c.offsetHeight / 2);
  const id = dragId; dragId = null;
  pindahTask(id, b.dataset.col, sesudah ? sesudah.dataset.id : "");
});
kb.addEventListener("change", e => { const s = e.target.closest("select.kmove"); if (s && s.value) pindahTask(s.dataset.id, s.value, ""); });
kb.addEventListener("click", async e => {
  const add = e.target.closest("[data-add]"), ed = e.target.closest("[data-edit]"), dl = e.target.closest("[data-del]");
  if (add) return bukaTask(null, add.dataset.add);
  if (ed) return bukaTask(TG.find(t => t.id === ed.dataset.edit));
  if (dl) {
    const t = TG.find(x => x.id === dl.dataset.del);
    if (!confirm(`Delete task "${t.judul}"?`)) return;
    try { TG = await api("tugas.delete", { id: t.id }); gambarKb(); toast("Task deleted"); } catch (ex) { toast(ex.message, true); }
  }
});

/* ---------- dialog task ---------- */
function bukaTask(t, kolom = "TODO") {
  taskEdit = t ? t.id : null;
  $("#taskTitle").textContent = t ? "Edit task" : "Add task";
  $("#taskErr").textContent = "";
  taskForm.judul.value = t?.judul ?? ""; taskForm.kategori.value = t?.kategori ?? "Dana"; taskForm.prioritas.value = t?.prioritas ?? "MED";
  taskForm.kolom.value = t?.kolom ?? kolom; taskForm.tenggat.value = t?.tenggat ?? ""; taskForm.catatan.value = t?.catatan ?? "";
  $("#dlgTask").showModal(); taskForm.judul.focus();
}
$("#taskBaru").addEventListener("click", () => bukaTask(null));
taskForm.addEventListener("submit", async e => {
  e.preventDefault();
  const data = { id: taskEdit, judul: taskForm.judul.value, kategori: taskForm.kategori.value, prioritas: taskForm.prioritas.value, kolom: taskForm.kolom.value, tenggat: taskForm.tenggat.value, catatan: taskForm.catatan.value };
  try {
    TG = await dengan($("#taskSimpan"), "Saving...", () => api("tugas.save", { data }));
    $("#dlgTask").close();
    if (!$("#p-task").hidden) gambarKb(); else if (typeof gambarKal === "function") gambarKal();
    toast("Task saved");
  } catch (ex) { $("#taskErr").textContent = ex.message; }
});
