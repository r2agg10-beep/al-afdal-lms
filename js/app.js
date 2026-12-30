(() => {
  "use strict";

  const Store = window.AfdalStore;
  const THEME_KEY = "al_afdal_lms_theme";

  const state = {
    db: null,
    user: null,
    section: "subjects", // subjects | lesson | exams | examRun | handouts | discussions
    activeSubjectId: null,
    activeLessonId: null,
    activeExamId: null,
    examTimer: null,
    examResult: null,
    playerEngine: null,
  };

  const el = {
    authGate: document.getElementById("authGate"),
    authError: document.getElementById("authError"),
    loginForm: document.getElementById("loginForm"),
    registerForm: document.getElementById("registerForm"),
    appShell: document.getElementById("appShell"),
    brandHomeBtn: document.getElementById("brandHomeBtn"),
    headerUserName: document.getElementById("headerUserName"),
    openRedeemBtn: document.getElementById("openRedeemBtn"),
    themeToggleBtn: document.getElementById("themeToggleBtn"),
    logoutBtn: document.getElementById("logoutBtn"),
    mainView: document.getElementById("mainView"),
    redeemModal: document.getElementById("redeemModal"),
    closeRedeemBtn: document.getElementById("closeRedeemBtn"),
    redeemForm: document.getElementById("redeemForm"),
    redeemCodeInput: document.getElementById("redeemCodeInput"),
    whatsappSubLink: document.getElementById("whatsappSubLink"),
    toast: document.getElementById("toast"),
  };

  function esc(v) {
    return String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.toast.hidden = true; }, 2600);
  }

  function showAuthError(msg) {
    if (!msg) { el.authError.hidden = true; el.authError.textContent = ""; return; }
    el.authError.textContent = msg;
    el.authError.hidden = false;
  }

  function destroyPlayer() {
    if (state.playerEngine) {
      state.playerEngine.destroy();
      state.playerEngine = null;
    }
    clearInterval(state.examTimer);
  }

  function setActiveNav(sectionKey) {
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      const target = sectionKey === "lesson" ? "subjects" : sectionKey === "examRun" ? "exams" : sectionKey;
      btn.classList.toggle("active", btn.dataset.section === target);
    });
  }

  function renderAuthOrApp() {
    state.user = Store.getCurrentUser();
    if (!state.user) {
      destroyPlayer();
      el.authGate.hidden = false;
      el.appShell.hidden = true;
      return;
    }
    el.authGate.hidden = true;
    el.appShell.hidden = false;
    el.headerUserName.textContent = state.user.name.split(" ")[0] || state.user.name;
    if (state.db?.brand?.whatsapp) {
      el.whatsappSubLink.href = `https://wa.me/${state.db.brand.whatsapp}?text=${encodeURIComponent(`أهلاً سنتر الأفضل، عايز أشترك في المنصة. اسمي: ${state.user.name}`)}`;
    }
    renderSection();
  }

  function subjectIconSvg(id) {
    if (id.includes("gov")) return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="11" x2="10" y2="11"/><line x1="14" y1="11" x2="16" y2="11"/></svg>`;
    if (id.includes("stat")) return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`;
    if (id.includes("ins")) return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`;
    if (id.includes("fin")) return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>`;
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>`;
  }

  function renderSubjects() {
    const subjects = state.db.subjects || [];
    const lessons = state.db.lessons || [];
    const handouts = state.db.handouts || [];

    el.mainView.innerHTML = `
      <div class="page-head">
        <div>
          <h2>المواد الدراسية</h2>
          <p>اختر المادة للدخول إلى المحاضرات والفيديوهات (المحاضرات التجريبية مفتوحة، وباقي الفيديوهات تُفتح بكود الاشتراك).</p>
        </div>
        ${state.user.hasAllAccess ? `<span class="badge badge-ok">باقة الترم الكاملة مفعّلة ✓</span>` : `<button type="button" class="btn btn-primary btn-sm" id="inlineRedeemBtn">عندك كود اشتراك؟ فعّله</button>`}
      </div>
      <div class="subjects-grid">
        ${subjects.map((s) => {
          const unlocked = Store.isSubjectUnlocked(state.user, s.id);
          const lCount = lessons.filter((l) => l.subjectId === s.id).length;
          const hCount = handouts.filter((h) => h.subjectId === s.id).length;
          return `
            <article class="subject-card" data-open-subject="${esc(s.id)}" style="--sc-color:${esc(s.color)};--sc-dark:${esc(s.dark)}">
              <div class="subject-top">
                <div class="subject-icon">${subjectIconSvg(s.id)}</div>
                <span class="badge ${unlocked ? "badge-ok" : "badge-lock"}">${unlocked ? "مشترك ✓" : "يتطلب اشتراك"}</span>
              </div>
              <div>
                <h3>${esc(s.name)}</h3>
                <div class="subject-doctor">${esc(s.doctor || "هيئة التدريس")}</div>
              </div>
              <p class="subject-desc">${esc(s.description || "")}</p>
              <div class="subject-foot">
                <span>${lCount} محاضرة • ${hCount} ملزمة</span>
                <span>${esc(s.priceLabel || "")}</span>
              </div>
            </article>`;
        }).join("")}
      </div>`;

    el.mainView.querySelector("#inlineRedeemBtn")?.addEventListener("click", openRedeem);
    el.mainView.querySelectorAll("[data-open-subject]").forEach((card) => {
      card.addEventListener("click", () => {
        state.activeSubjectId = card.dataset.openSubject;
        const firstLesson = (state.db.lessons || []).find((l) => l.subjectId === state.activeSubjectId);
        state.activeLessonId = firstLesson ? firstLesson.id : null;
        state.section = "lesson";
        renderSection();
      });
    });
  }

  function renderLessonView() {
    const subject = (state.db.subjects || []).find((s) => s.id === state.activeSubjectId);
    if (!subject) { state.section = "subjects"; renderSubjects(); return; }

    const lessons = (state.db.lessons || [])
      .filter((l) => l.subjectId === subject.id)
      .sort((a, b) => (a.order || 0) - (b.order || 0));

    let current = lessons.find((l) => l.id === state.activeLessonId) || lessons[0] || null;
    if (current) state.activeLessonId = current.id;

    const unlocked = current ? Store.isItemUnlocked(state.user, current) : false;
    const lessonComments = current
      ? (state.db.comments || []).filter((c) => c.lessonId === current.id)
      : [];

    el.mainView.innerHTML = `
      <div class="page-head">
        <div>
          <button type="button" class="btn btn-secondary btn-sm" id="backSubjectsBtn" style="margin-bottom:0.65rem;">→ كل المواد</button>
          <h2>${esc(subject.name)}</h2>
          <p>${esc(subject.doctor || "")}</p>
        </div>
        ${Store.isSubjectUnlocked(state.user, subject.id)
          ? `<span class="badge badge-ok">المادة مفعّلة على حسابك ✓</span>`
          : `<button type="button" class="btn btn-primary btn-sm" id="unlockSubjBtn">تفعيل المادة بكود الاشتراك</button>`}
      </div>

      ${current ? `
      <div class="lesson-layout">
        <div class="player-panel">
          <div class="player-box" id="playerMount">
            ${unlocked ? "" : `
              <div class="locked-overlay">
                <div class="lock-circle">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                </div>
                <h3>الفيديو ده مقفول — خاص بالمشتركين</h3>
                <p>اشترك في مادة <strong>${esc(subject.name)}</strong> من سنتر الأفضل أو أدخل كود التفعيل عشان تشاهد المحاضرة فورًا.</p>
                <div class="row-actions" style="justify-content:center;margin-top:0.3rem;">
                  <button type="button" class="btn btn-primary" id="lockRedeemBtn">إدخال كود التفعيل</button>
                  <a class="btn btn-secondary" href="https://wa.me/${esc(state.db.brand?.whatsapp || "201000000000")}" target="_blank" rel="noopener noreferrer">اشتراك واتساب</a>
                </div>
              </div>`}
          </div>

          <div class="panel-card">
            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.45rem;">
              <h3 style="margin:0;">${esc(current.title)}</h3>
              <span class="badge ${current.isFree ? "badge-info" : unlocked ? "badge-ok" : "badge-lock"}">${current.isFree ? "محاضرة تجريبية" : unlocked ? "متاح لك" : "مقفل"}</span>
            </div>
            <p style="margin:0;font-size:0.84rem;color:var(--muted);">المحاضر: ${esc(current.doctor || subject.doctor)} • المدة: ${esc(current.duration || "—")}</p>
          </div>

          <div class="panel-card">
            <h3>تعليقات وأسئلة الطلبة (${lessonComments.length})</h3>
            <form class="comment-form" id="commentForm">
              <div class="field">
                <textarea id="commentInput" placeholder="اكتب سؤالك أو تعليقك على المحاضرة هنا..." required></textarea>
              </div>
              <div>
                <button type="submit" class="btn btn-primary btn-sm">إرسال التعليق</button>
              </div>
            </form>
            <div class="comment-list">
              ${lessonComments.length ? lessonComments.map((c) => `
                <div class="comment-item">
                  <div class="comment-head">
                    <span class="comment-author">${esc(c.author)} ${c.isStaff ? `<span class="badge badge-info">الإدارة</span>` : ""}</span>
                    ${c.userId === state.user.id ? `<button type="button" class="btn btn-danger btn-sm" style="height:26px;font-size:0.72rem;" data-del-comment="${esc(c.id)}">حذف</button>` : ""}
                  </div>
                  <p class="comment-text">${esc(c.text)}</p>
                </div>`).join("") : `<p style="font-size:0.85rem;color:var(--muted);margin:0;">لسه مفيش تعليقات على الفيديو ده — كن أول واحد يسأل!</p>`}
            </div>
          </div>
        </div>

        <aside class="panel-card">
          <h3>قائمة المحاضرات (${lessons.length})</h3>
          <div class="lesson-list">
            ${lessons.map((l) => {
              const ok = Store.isItemUnlocked(state.user, l);
              return `
                <button type="button" class="lesson-item ${l.id === current.id ? "active" : ""}" data-select-lesson="${esc(l.id)}">
                  <div>
                    <span class="lesson-item-title">${esc(l.title)}</span>
                    <span class="lesson-item-meta">${esc(l.duration || "")}</span>
                  </div>
                  <span class="badge ${ok ? "badge-ok" : "badge-lock"}">${l.isFree ? "مجاني" : ok ? "مفتوح" : "مقفل"}</span>
                </button>`;
            }).join("")}
          </div>
        </aside>
      </div>` : `<div class="panel-card"><p style="margin:0;color:var(--muted);">لسه مفيش محاضرات مضافة في المادة دي حاليًا.</p></div>`}`;

    el.mainView.querySelector("#backSubjectsBtn")?.addEventListener("click", () => {
      state.section = "subjects";
      renderSection();
    });
    el.mainView.querySelector("#unlockSubjBtn")?.addEventListener("click", openRedeem);
    el.mainView.querySelector("#lockRedeemBtn")?.addEventListener("click", openRedeem);

    el.mainView.querySelectorAll("[data-select-lesson]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeLessonId = btn.dataset.selectLesson;
        renderSection();
      });
    });

    el.mainView.querySelector("#commentForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = el.mainView.querySelector("#commentInput");
      try {
        Store.addComment(state.db, { lessonId: current.id, user: state.user, text: input.value });
        toast("تم نشر تعليقك بنجاح");
        renderSection();
      } catch (err) {
        toast(err.message);
      }
    });

    el.mainView.querySelectorAll("[data-del-comment]").forEach((btn) => {
      btn.addEventListener("click", () => {
        Store.deleteComment(state.db, btn.dataset.delComment);
        toast("تم حذف التعليق");
        renderSection();
      });
    });

    if (current && unlocked) {
      const mount = el.mainView.querySelector("#playerMount");
      state.playerEngine = new window.CustomYouTubeEngine(mount);
      state.playerEngine.load(current.youtubeId, `${state.user.name} • ${state.user.phone}`);
    }
  }

  function renderExams() {
    const exams = state.db.exams || [];
    const attempts = Store.getExamAttempts(state.user.id);

    el.mainView.innerHTML = `
      <div class="page-head">
        <div>
          <h2>الامتحانات الإلكترونية</h2>
          <p>اختبر نفسك في كل مادة مع تصحيح فوري ودرجات محفوظة على حسابك.</p>
        </div>
      </div>
      <div class="cards-grid">
        ${exams.map((ex) => {
          const subj = (state.db.subjects || []).find((s) => s.id === ex.subjectId);
          const unlocked = Store.isItemUnlocked(state.user, ex);
          const prev = attempts.find((a) => a.examId === ex.id);
          return `
            <article class="item-card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
                <span class="badge badge-info">${esc(subj ? subj.name : "عام")}</span>
                <span class="badge ${unlocked ? "badge-ok" : "badge-lock"}">${ex.isFree ? "مجاني" : unlocked ? "مفتوح" : "مقفل"}</span>
              </div>
              <h3>${esc(ex.title)}</h3>
              <div class="item-meta">${ex.questions.length} أسئلة • المدة ${ex.durationMin || 10} دقائق</div>
              ${prev ? `<div class="badge badge-ok" style="width:fit-content;">آخر درجة: ${prev.score} / ${prev.total}</div>` : ""}
              <button type="button" class="btn ${unlocked ? "btn-primary" : "btn-secondary"} btn-sm" data-start-exam="${esc(ex.id)}" data-unlocked="${unlocked ? "1" : "0"}">
                ${unlocked ? "ابدأ الامتحان" : "افتح بكود الاشتراك"}
              </button>
            </article>`;
        }).join("")}
      </div>`;

    el.mainView.querySelectorAll("[data-start-exam]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.unlocked !== "1") { openRedeem(); return; }
        state.activeExamId = btn.dataset.startExam;
        state.examResult = null;
        state.section = "examRun";
        renderSection();
      });
    });
  }

  function renderExamRunner() {
    const exam = (state.db.exams || []).find((e) => e.id === state.activeExamId);
    if (!exam) { state.section = "exams"; renderExams(); return; }

    let secsLeft = (exam.durationMin || 10) * 60;

    el.mainView.innerHTML = `
      <div class="page-head">
        <div>
          <button type="button" class="btn btn-secondary btn-sm" id="backExamsBtn" style="margin-bottom:0.65rem;">→ كل الامتحانات</button>
          <h2>${esc(exam.title)}</h2>
          <p>${exam.questions.length} أسئلة اختيار من متعدد</p>
        </div>
        ${state.examResult ? `<span class="badge badge-ok" style="font-size:0.9rem;height:32px;">نتيجتك: ${state.examResult.score} من ${state.examResult.total}</span>` : `<span class="badge badge-info bidi-ltr" id="examTimerBadge" dir="ltr" style="font-size:0.9rem;height:32px;">${exam.durationMin}:00</span>`}
      </div>
      <form class="panel-card" id="examForm">
        ${exam.questions.map((q, qi) => `
          <div class="exam-q">
            <h4>${qi + 1}. ${esc(q.q)}</h4>
            ${q.options.map((opt, oi) => {
              let cls = "exam-opt";
              if (state.examResult) {
                if (oi === q.answer) cls += " correct";
                else if (state.examResult.chosen[qi] === oi && oi !== q.answer) cls += " wrong";
              }
              return `
                <label class="${cls}">
                  <input type="radio" name="q_${qi}" value="${oi}" ${state.examResult ? "disabled" : ""} ${state.examResult && state.examResult.chosen[qi] === oi ? "checked" : ""} />
                  <span>${esc(opt)}</span>
                </label>`;
            }).join("")}
          </div>`).join("")}
        ${state.examResult
          ? `<button type="button" class="btn btn-secondary" id="retakeExamBtn">إعادة المحاولة</button>`
          : `<button type="submit" class="btn btn-primary">تسليم وتصحيح فوري</button>`}
      </form>`;

    el.mainView.querySelector("#backExamsBtn")?.addEventListener("click", () => {
      state.section = "exams";
      renderSection();
    });
    el.mainView.querySelector("#retakeExamBtn")?.addEventListener("click", () => {
      state.examResult = null;
      renderExamRunner();
    });

    const submitExam = () => {
      const chosen = exam.questions.map((_, qi) => {
        const picked = el.mainView.querySelector(`input[name="q_${qi}"]:checked`);
        return picked ? Number(picked.value) : -1;
      });
      const score = exam.questions.reduce((acc, q, qi) => acc + (chosen[qi] === q.answer ? 1 : 0), 0);
      state.examResult = { score, total: exam.questions.length, chosen };
      Store.saveExamAttempt({
        userId: state.user.id,
        examId: exam.id,
        score,
        total: exam.questions.length,
        takenAt: new Date().toISOString(),
      });
      clearInterval(state.examTimer);
      toast(`انتهى التصحيح: درجتك ${score} من ${exam.questions.length}`);
      renderExamRunner();
    };

    el.mainView.querySelector("#examForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      submitExam();
    });

    if (!state.examResult) {
      const badge = el.mainView.querySelector("#examTimerBadge");
      clearInterval(state.examTimer);
      state.examTimer = setInterval(() => {
        secsLeft -= 1;
        if (secsLeft <= 0) { submitExam(); return; }
        const m = String(Math.floor(secsLeft / 60)).padStart(2, "0");
        const s = String(secsLeft % 60).padStart(2, "0");
        if (badge) badge.textContent = `${m}:${s}`;
      }, 1000);
    }
  }

  function renderHandouts() {
    const handouts = state.db.handouts || [];
    el.mainView.innerHTML = `
      <div class="page-head">
        <div>
          <h2>الملازم والملفات</h2>
          <p>ملازم ومقررات PDF منظمة حسب المادة — تفتح أو تتحمّل بدوسة واحدة.</p>
        </div>
      </div>
      <div class="cards-grid">
        ${handouts.map((h) => {
          const subj = (state.db.subjects || []).find((s) => s.id === h.subjectId);
          const unlocked = Store.isItemUnlocked(state.user, h);
          return `
            <article class="item-card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
                <span class="badge badge-info">${esc(subj ? subj.name : "عام")}</span>
                <span class="badge ${unlocked ? "badge-ok" : "badge-lock"}">${h.isFree ? "مجانية" : unlocked ? "متاحة" : "مقفولة"}</span>
              </div>
              <h3>${esc(h.title)}</h3>
              <div class="item-meta bidi-ltr" dir="ltr">${esc(h.size || "PDF")}</div>
              ${unlocked
                ? `<a class="btn btn-primary btn-sm" href="${esc(h.url)}" target="_blank" rel="noopener noreferrer">فتح / تحميل الملزمة</a>`
                : `<button type="button" class="btn btn-secondary btn-sm" data-need-unlock="1">افتح بكود الاشتراك</button>`}
            </article>`;
        }).join("")}
      </div>`;

    el.mainView.querySelectorAll("[data-need-unlock]").forEach((b) => b.addEventListener("click", openRedeem));
  }

  function renderDiscussions() {
    const comments = state.db.comments || [];
    const lessons = state.db.lessons || [];
    el.mainView.innerHTML = `
      <div class="page-head">
        <div>
          <h2>الأسئلة والتعليقات</h2>
          <p>كل أسئلة وتعليقات الطلبة على المحاضرات في مكان واحد — تقدر تكتب تعليقك مباشرة جوا أي فيديو.</p>
        </div>
      </div>
      <div class="panel-card">
        <div class="comment-list">
          ${comments.length ? comments.map((c) => {
            const lesson = lessons.find((l) => l.id === c.lessonId);
            return `
              <div class="comment-item">
                <div class="comment-head">
                  <span class="comment-author">${esc(c.author)} ${c.isStaff ? `<span class="badge badge-info">الإدارة</span>` : ""}</span>
                  ${lesson ? `<span class="badge badge-info">${esc(lesson.title)}</span>` : ""}
                </div>
                <p class="comment-text">${esc(c.text)}</p>
              </div>`;
          }).join("") : `<p style="margin:0;color:var(--muted);">مفيش تعليقات حاليًا.</p>`}
        </div>
      </div>`;
  }

  function renderSection() {
    destroyPlayer();
    setActiveNav(state.section);
    if (state.section === "subjects") renderSubjects();
    else if (state.section === "lesson") renderLessonView();
    else if (state.section === "exams") renderExams();
    else if (state.section === "examRun") renderExamRunner();
    else if (state.section === "handouts") renderHandouts();
    else if (state.section === "discussions") renderDiscussions();
  }

  function openRedeem() {
    el.redeemCodeInput.value = "";
    el.redeemModal.hidden = false;
  }

  function bindEvents() {
    document.querySelectorAll("[data-auth-tab]").forEach((tab) => {
      tab.addEventListener("click", () => {
        const mode = tab.dataset.authTab;
        document.querySelectorAll("[data-auth-tab]").forEach((t) => t.classList.toggle("active", t === tab));
        el.loginForm.hidden = mode !== "login";
        el.registerForm.hidden = mode !== "register";
        showAuthError("");
      });
    });

    el.loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      showAuthError("");
      try {
        await Store.loginUser({
          identifier: document.getElementById("loginIdentifier").value,
          password: document.getElementById("loginPassword").value,
        });
        toast("أهلاً بيك في الأفضل أكاديمي!");
        renderAuthOrApp();
      } catch (err) {
        showAuthError(err.message);
      }
    });

    el.registerForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      showAuthError("");
      try {
        await Store.registerUser({
          name: document.getElementById("regName").value,
          phone: document.getElementById("regPhone").value,
          email: document.getElementById("regEmail").value,
          password: document.getElementById("regPassword").value,
        });
        toast("تم إنشاء حسابك والدخول بنجاح!");
        renderAuthOrApp();
      } catch (err) {
        showAuthError(err.message);
      }
    });

    el.logoutBtn.addEventListener("click", () => {
      Store.logoutUser();
      renderAuthOrApp();
    });

    el.brandHomeBtn.addEventListener("click", () => {
      state.section = "subjects";
      renderSection();
    });

    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.section = btn.dataset.section;
        renderSection();
      });
    });

    el.openRedeemBtn.addEventListener("click", openRedeem);
    el.closeRedeemBtn.addEventListener("click", () => { el.redeemModal.hidden = true; });
    el.redeemModal.addEventListener("click", (e) => { if (e.target === el.redeemModal) el.redeemModal.hidden = true; });

    el.redeemForm.addEventListener("submit", (e) => {
      e.preventDefault();
      try {
        const res = Store.redeemActivationCode(state.user.id, el.redeemCodeInput.value);
        state.user = res.user;
        el.redeemModal.hidden = true;
        toast(`تم التفعيل بنجاح: ${res.label}`);
        renderSection();
      } catch (err) {
        toast(err.message);
      }
    });

    el.themeToggleBtn.addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem(THEME_KEY, next);
    });
  }

  async function init() {
    document.documentElement.setAttribute("data-theme", localStorage.getItem(THEME_KEY) || "light");
    state.db = await Store.loadDb();
    bindEvents();
    renderAuthOrApp();
  }

  init();
})();
