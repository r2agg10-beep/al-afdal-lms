(() => {
  "use strict";

  const Store = window.AfdalStore;
  let db = null;

  const toastEl = document.getElementById("toast");
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { toastEl.hidden = true; }, 2500);
  }

  function fillSubjectSelects() {
    const opts = (db.subjects || [])
      .map((s) => `<option value="${s.id}">${s.name}</option>`)
      .join("");
    document.getElementById("lesSubject").innerHTML = opts;
    document.getElementById("hndSubject").innerHTML = opts;
    document.getElementById("codeScope").innerHTML =
      `<option value="ALL">باقة الترم الكاملة (كل المواد)</option>${opts}`;
  }

  function renderCodes() {
    const list = document.getElementById("codesList");
    list.innerHTML = (db.codes || [])
      .map(
        (c) => `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:0.45rem 0.7rem;border-radius:10px;background:var(--bg);border:1px solid var(--border);font-size:0.82rem;">
          <code dir="ltr" class="bidi-ltr" style="font-weight:700;">${c.code}</code>
          <span style="color:var(--muted);">${c.label}</span>
        </div>`
      )
      .join("");
  }

  function renderStats() {
    const users = Store.getUsers();
    document.getElementById("adminStatsLine").textContent =
      `المواد: ${(db.subjects || []).length} • المحاضرات: ${(db.lessons || []).length} • الامتحانات: ${(db.exams || []).length} • الملازم: ${(db.handouts || []).length} • التعليقات: ${(db.comments || []).length} • الحسابات المسجلة على الجهاز: ${users.length}`;
  }

  function refresh() {
    fillSubjectSelects();
    renderCodes();
    renderStats();
  }

  async function init() {
    db = await Store.loadDb();
    refresh();

    document.getElementById("addLessonForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const rawYt = document.getElementById("lesYt").value;
      const ytId = Store.extractYouTubeId(rawYt);
      if (!ytId) { toast("رابط أو ID اليوتيوب غير صحيح"); return; }
      const subjId = document.getElementById("lesSubject").value;
      const subj = db.subjects.find((s) => s.id === subjId);
      db.lessons.push({
        id: `les-${Date.now()}`,
        subjectId: subjId,
        title: document.getElementById("lesTitle").value.trim(),
        doctor: document.getElementById("lesDoctor").value.trim() || subj?.doctor || "",
        youtubeId: ytId,
        duration: document.getElementById("lesDur").value.trim() || "—",
        isFree: document.getElementById("lesFree").checked,
        order: db.lessons.length + 1,
      });
      Store.saveDb(db);
      e.target.reset();
      refresh();
      toast("تم إضافة المحاضرة بنجاح");
    });

    document.getElementById("addHandoutForm").addEventListener("submit", (e) => {
      e.preventDefault();
      db.handouts.push({
        id: `hnd-${Date.now()}`,
        subjectId: document.getElementById("hndSubject").value,
        title: document.getElementById("hndTitle").value.trim(),
        url: document.getElementById("hndUrl").value.trim(),
        size: document.getElementById("hndSize").value.trim() || "PDF",
        isFree: document.getElementById("hndFree").checked,
      });
      Store.saveDb(db);
      e.target.reset();
      refresh();
      toast("تم إضافة الملزمة بنجاح");
    });

    document.getElementById("addCodeForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const scope = document.getElementById("codeScope").value;
      const rawCode = document.getElementById("codeValue").value.trim().toUpperCase();
      const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
      const code = rawCode || `AFDAL-${rand}-2026`;
      const subj = db.subjects.find((s) => s.id === scope);
      db.codes.unshift({
        code,
        scope,
        label: scope === "ALL" ? "باقة الترم الكاملة (كل المواد)" : subj?.name || scope,
        used: false,
      });
      Store.saveDb(db);
      e.target.reset();
      refresh();
      toast(`تم إنشاء الكود: ${code}`);
    });

    document.getElementById("addSubjectForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = `subj-${Date.now()}`;
      db.subjects.push({
        id,
        name: document.getElementById("subName").value.trim(),
        doctor: document.getElementById("subDoctor").value.trim(),
        color: "#0ea5e9",
        dark: "#0284c7",
        description: "محاضرات وملازم وامتحانات إلكترونية شاملة.",
        priceLabel: document.getElementById("subPrice").value.trim() || "150 ج.م",
      });
      Store.saveDb(db);
      e.target.reset();
      refresh();
      toast("تم إضافة المادة بنجاح");
    });

    document.getElementById("exportDbBtn").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = "seed.json";
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      toast("اتحمّل ملف seed.json");
    });

    document.getElementById("resetSeedBtn").addEventListener("click", async () => {
      db = await Store.resetDbToSeed();
      refresh();
      toast("تمت إعادة البيانات للافتراضية");
    });
  }

  init();
})();
