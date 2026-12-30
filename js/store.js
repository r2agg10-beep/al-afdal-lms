/**
 * Al-Afdal Academy LMS — Local-first Auth & Data Store
 * Works immediately on static hosting (persists in localStorage on the student's device).
 * Designed with clean service functions so Firebase/Supabase can be plugged in anytime.
 */
(() => {
  "use strict";

  const DB_KEY = "al_afdal_lms_db_v2";
  const USERS_KEY = "al_afdal_lms_users_v1";
  const SESSION_KEY = "al_afdal_lms_session_v1";
  const ATTEMPTS_KEY = "al_afdal_lms_attempts_v1";

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore quota errors
    }
  }

  async function hashPassword(password) {
    const enc = new TextEncoder().encode(`afdal_salt_v1::${password}`);
    const buf = await crypto.subtle.digest("SHA-256", enc);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  function extractYouTubeId(input) {
    const s = String(input || "").trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s;
    const patterns = [
      /[?&]v=([a-zA-Z0-9_-]{11})/,
      /youtu\.be\/([a-zA-Z0-9_-]{11})/,
      /\/embed\/([a-zA-Z0-9_-]{11})/,
      /\/shorts\/([a-zA-Z0-9_-]{11})/,
      /\/live\/([a-zA-Z0-9_-]{11})/,
    ];
    for (const p of patterns) {
      const m = s.match(p);
      if (m) return m[1];
    }
    return "";
  }

  async function loadDb() {
    const cached = readJson(DB_KEY, null);
    if (cached && Array.isArray(cached.subjects)) return cached;
    const res = await fetch("./data/seed.json?v=2", { cache: "no-store" });
    const seed = await res.json();
    writeJson(DB_KEY, seed);
    return seed;
  }

  function saveDb(db) {
    writeJson(DB_KEY, db);
  }

  async function resetDbToSeed() {
    const res = await fetch("./data/seed.json?v=2", { cache: "no-store" });
    const seed = await res.json();
    writeJson(DB_KEY, seed);
    return seed;
  }

  function getUsers() {
    return readJson(USERS_KEY, []);
  }

  function saveUsers(users) {
    writeJson(USERS_KEY, users);
  }

  function getCurrentUser() {
    const session = readJson(SESSION_KEY, null);
    if (!session || !session.id) return null;
    const users = getUsers();
    return users.find((u) => u.id === session.id) || null;
  }

  async function registerUser({ name, phone, email, password }) {
    const cleanName = String(name || "").trim();
    const cleanPhone = String(phone || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanName || cleanName.length < 3) throw new Error("اكتب اسمك الثلاثي بشكل صحيح");
    if (!/^01[0125]\d{8}$/.test(cleanPhone)) throw new Error("اكتب رقم موبايل مصري صحيح (11 رقم يبدأ بـ 01)");
    if (!password || password.length < 6) throw new Error("كلمة المرور لازم تكون 6 حروف أو أرقام على الأقل");

    const users = getUsers();
    if (users.some((u) => u.phone === cleanPhone)) {
      throw new Error("رقم الموبايل ده مسجّل بالفعل — ادخل على تسجيل الدخول");
    }
    if (cleanEmail && users.some((u) => u.email === cleanEmail)) {
      throw new Error("الإيميل ده مسجّل بالفعل");
    }

    const user = {
      id: `stu-${Date.now()}`,
      name: cleanName,
      phone: cleanPhone,
      email: cleanEmail,
      passwordHash: await hashPassword(password),
      unlockedSubjects: [],
      hasAllAccess: false,
      createdAt: new Date().toISOString(),
    };

    users.push(user);
    saveUsers(users);
    writeJson(SESSION_KEY, { id: user.id, loggedInAt: new Date().toISOString() });
    return user;
  }

  async function loginUser({ identifier, password }) {
    const idClean = String(identifier || "").trim().toLowerCase();
    if (!idClean || !password) throw new Error("اكتب رقم الموبايل أو الإيميل وكلمة المرور");

    const users = getUsers();
    const user = users.find((u) => u.phone === idClean || (u.email && u.email === idClean));
    if (!user) throw new Error("الحساب ده مش موجود — أنشئ حساب جديد الأول");

    const hashed = await hashPassword(password);
    if (hashed !== user.passwordHash) throw new Error("كلمة المرور غير صحيحة");

    writeJson(SESSION_KEY, { id: user.id, loggedInAt: new Date().toISOString() });
    return user;
  }

  function logoutUser() {
    localStorage.removeItem(SESSION_KEY);
  }

  function isSubjectUnlocked(user, subjectId) {
    if (!user) return false;
    if (user.hasAllAccess) return true;
    return Array.isArray(user.unlockedSubjects) && user.unlockedSubjects.includes(subjectId);
  }

  function isItemUnlocked(user, item) {
    if (!user) return false;
    if (item.isFree) return true;
    return isSubjectUnlocked(user, item.subjectId);
  }

  function redeemActivationCode(userId, rawCode) {
    const codeStr = String(rawCode || "").trim().toUpperCase();
    if (!codeStr) throw new Error("اكتب كود التفعيل الأول");

    const db = readJson(DB_KEY, null);
    if (!db || !Array.isArray(db.codes)) throw new Error("تعذر قراءة الأكواد");

    const found = db.codes.find((c) => c.code.toUpperCase() === codeStr);
    if (!found) throw new Error("كود التفعيل غير صحيح — راجع السنتر");

    const users = getUsers();
    const userIdx = users.findIndex((u) => u.id === userId);
    if (userIdx === -1) throw new Error("المستخدم غير موجود");

    const user = users[userIdx];
    if (found.scope === "ALL") {
      user.hasAllAccess = true;
    } else {
      user.unlockedSubjects = Array.from(new Set([...(user.unlockedSubjects || []), found.scope]));
    }

    users[userIdx] = user;
    saveUsers(users);
    return { user, label: found.label, scope: found.scope };
  }

  function addComment(db, { lessonId, user, text }) {
    const clean = String(text || "").trim();
    if (!clean) throw new Error("اكتب سؤالك أو تعليقك الأول");
    const comment = {
      id: `cmt-${Date.now()}`,
      lessonId,
      userId: user.id,
      author: user.name,
      isStaff: false,
      text: clean,
      createdAt: new Date().toISOString(),
    };
    db.comments = Array.isArray(db.comments) ? db.comments : [];
    db.comments.unshift(comment);
    saveDb(db);
    return comment;
  }

  function deleteComment(db, commentId) {
    db.comments = (db.comments || []).filter((c) => c.id !== commentId);
    saveDb(db);
  }

  function saveExamAttempt(attempt) {
    const list = readJson(ATTEMPTS_KEY, []);
    list.unshift(attempt);
    writeJson(ATTEMPTS_KEY, list);
  }

  function getExamAttempts(userId) {
    return readJson(ATTEMPTS_KEY, []).filter((a) => a.userId === userId);
  }

  window.AfdalStore = {
    extractYouTubeId,
    loadDb,
    saveDb,
    resetDbToSeed,
    getUsers,
    saveUsers,
    getCurrentUser,
    registerUser,
    loginUser,
    logoutUser,
    isSubjectUnlocked,
    isItemUnlocked,
    redeemActivationCode,
    addComment,
    deleteComment,
    saveExamAttempt,
    getExamAttempts,
  };
})();
