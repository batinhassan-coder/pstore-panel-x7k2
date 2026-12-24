import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  collection,
  addDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  setDoc,
  query,
  where,
  writeBatch,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAiT2aqNg6DG7dfigm4hdy7TymsBF-XbsU",
  authDomain: "packing-store.firebaseapp.com",
  projectId: "packing-store",
  storageBucket: "packing-store.firebasestorage.app",
  messagingSenderId: "484449436356",
  appId: "1:484449436356:web:5bd390fc9c150ffeeabf91",
  measurementId: "G-VK7SSGVWPB"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
  );
}

function safeUrl(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  if (raw.startsWith("data:image/")) return raw;
  try {
    const parsed = new URL(raw, window.location.href);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
  } catch {
    return "";
  }
  return "";
}

function optimizeImageKitUrl(url, width = 800, quality = 70) {
  const clean = safeUrl(url);
  if (!clean || clean.startsWith("data:")) return clean;
  try {
    const parsed = new URL(clean);
    if (parsed.hostname.endsWith("ik.imagekit.io") && !parsed.searchParams.has("tr")) {
      const hashIdx = clean.indexOf("#");
      const base = hashIdx >= 0 ? clean.slice(0, hashIdx) : clean;
      const hash = hashIdx >= 0 ? clean.slice(hashIdx) : "";
      const sep = base.includes("?") ? "&" : "?";
      return `${base}${sep}tr=w-${width},q-${quality},f-auto${hash}`;
    }
  } catch {
    return clean;
  }
  return clean;
}

function toKurdishDigits(num) {
  const map = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
  return String(num).replace(/\d/g, (d) => map[Number(d)]);
}

function parseUrlLines(text) {
  return String(text ?? "")
    .split(/\r?\n/)
    .map((line) => safeUrl(line))
    .filter(Boolean);
}

function expandPattern(pattern, count, start = 1) {
  const trimmed = String(pattern ?? "").trim();
  const n = Number(count);
  const s = Number.isFinite(Number(start)) ? Number(start) : 1;
  if (!trimmed || !Number.isInteger(n) || n < 2 || n > 180) return [];
  const frames = [];
  for (let i = 0; i < n; i++) {
    const num = s + i;
    const url = trimmed
      .replace(/\{nnn\}/gi, String(num).padStart(3, "0"))
      .replace(/\{nn\}/gi, String(num).padStart(2, "0"))
      .replace(/\{n\}/gi, String(num));
    const valid = safeUrl(url);
    if (valid) frames.push(valid);
  }
  return frames;
}

function resolveProductFrames(item) {
  if (Array.isArray(item.images360) && item.images360.length >= 2) {
    return item.images360.map((u) => safeUrl(u)).filter(Boolean);
  }
  return expandPattern(item.frames360Pattern, item.frames360Count, item.frames360Start ?? 1);
}

function has360(item) {
  return resolveProductFrames(item).length >= 2 || Boolean(safeUrl(item.modelUrl));
}

const loginSection = document.getElementById("loginSection");
const dashboardSection = document.getElementById("dashboardSection");
const loginForm = document.getElementById("loginForm");
const loginSubmitBtn = document.getElementById("loginSubmitBtn");
const loginStatus = document.getElementById("loginStatus");
const logoutBtn = document.getElementById("logoutBtn");
const themeToggle = document.getElementById("themeToggle");

const statTotal = document.getElementById("statTotal");
const statAvailable = document.getElementById("statAvailable");
const statOut = document.getElementById("statOut");
const stat360 = document.getElementById("stat360");

const formCard = document.getElementById("formCard");
const formTitle = document.getElementById("formTitle");
const formSubtitle = document.getElementById("formSubtitle");
const cancelEditBtn = document.getElementById("cancelEditBtn");
const productForm = document.getElementById("productForm");
const productName = document.getElementById("productName");
const productCategory = document.getElementById("productCategory");
const productStatus = document.getElementById("productStatus");
const productDetails = document.getElementById("productDetails");
const modelUrlInput = document.getElementById("modelUrl");
const galleryListInput = document.getElementById("galleryList");

const imgUploadWrap = document.getElementById("imgUploadWrap");
const imgUrlWrap = document.getElementById("imgUrlWrap");
const productImageFile = document.getElementById("productImageFile");
const productImageUrl = document.getElementById("productImageUrl");
const imagePreview = document.getElementById("imagePreview");
const imageSizeInfo = document.getElementById("imageSizeInfo");

const mode360PatternWrap = document.getElementById("mode360PatternWrap");
const mode360ListWrap = document.getElementById("mode360ListWrap");
const frames360PatternInput = document.getElementById("frames360Pattern");
const frames360CountInput = document.getElementById("frames360Count");
const frames360StartInput = document.getElementById("frames360Start");
const images360ListInput = document.getElementById("images360List");
const preview360Controls = document.getElementById("preview360Controls");
const preview360Btn = document.getElementById("preview360Btn");
const preview360Info = document.getElementById("preview360Info");
const adminViewer360Box = document.getElementById("adminViewer360Box");

const saveProductBtn = document.getElementById("saveProductBtn");
const adminStatus = document.getElementById("adminStatus");

const adminSearchInput = document.getElementById("adminSearchInput");
const adminCategoryFilter = document.getElementById("adminCategoryFilter");
const adminProductsList = document.getElementById("adminProductsList");

const confirmModal = document.getElementById("confirmModal");
const confirmMessage = document.getElementById("confirmMessage");
const confirmCancelBtn = document.getElementById("confirmCancelBtn");
const confirmDeleteBtn = document.getElementById("confirmDeleteBtn");

let allProducts = [];
const DEFAULT_CATEGORIES = ["قاپ", "کەوچک و چەتاڵ", "پەرداخ", "زبڵی خۆڵ", "سەفەری و بۆنە"];
const categoriesRef = doc(db, "settings", "categories");
const categoryForm = document.getElementById("categoryForm");
const newCategoryName = document.getElementById("newCategoryName");
const categoryStatus = document.getElementById("categoryStatus");
const categoryList = document.getElementById("categoryList");
let categories = [];
let categoriesLoaded = false;
let categoryBusy = false;
let editingId = null;
let existingImageUrl = "";
let compressedImage = "";
let imageMode = "upload";
let mode360 = "none";
let adminPreviewInstance = null;
let pendingDeleteId = null;

themeToggle.addEventListener("click", () => {
  const attr = document.documentElement.getAttribute("data-theme");
  const isDark = attr ? attr === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
  const next = isDark ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  try {
    localStorage.setItem("admin-theme", next);
  } catch {}
});

function setStatus(el, message, isError = false) {
  el.textContent = message;
  el.classList.toggle("is-error", isError);
}

async function compressImage(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.7);
}

function showMainPreview(src, labelText = "") {
  const valid = safeUrl(src);
  if (!valid) {
    imagePreview.removeAttribute("src");
    imagePreview.classList.add("hidden");
    imageSizeInfo.textContent = labelText;
    return;
  }
  imagePreview.src = optimizeImageKitUrl(valid, 400, 75);
  imagePreview.classList.remove("hidden");
  imageSizeInfo.textContent = labelText;
}

function clearImageSelection() {
  compressedImage = "";
  productImageFile.value = "";
  productImageUrl.value = "";
  showMainPreview("", "");
}

function setImageMode(mode) {
  imageMode = mode;
  document.querySelectorAll("[data-img-mode]").forEach((btn) => {
    const active = btn.dataset.imgMode === mode;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  });
  imgUploadWrap.classList.toggle("hidden", mode !== "upload");
  imgUrlWrap.classList.toggle("hidden", mode !== "url");

  if (mode === "upload" && compressedImage) {
    showMainPreview(compressedImage, `قەبارە: ${Math.round(compressedImage.length / 1024)} KB`);
  } else if (mode === "url" && safeUrl(productImageUrl.value)) {
    showMainPreview(productImageUrl.value, "پێشبینی بەستەری دەرەکی");
  } else if (editingId && existingImageUrl) {
    showMainPreview(existingImageUrl, "وێنەی ئێستا (بە بێ گۆڕانکاری دەمێنێتەوە)");
  } else {
    showMainPreview("", "");
  }
}

document.querySelectorAll("[data-img-mode]").forEach((btn) => {
  btn.addEventListener("click", () => setImageMode(btn.dataset.imgMode));
});

productImageFile.addEventListener("change", async () => {
  compressedImage = "";
  const file = productImageFile.files[0];
  if (!file) {
    showMainPreview(editingId ? existingImageUrl : "", "");
    return;
  }
  try {
    const result = await compressImage(file);
    if (file !== productImageFile.files[0]) return;
    compressedImage = result;
    showMainPreview(result, `قەبارەی بچووککراوە: ${Math.round(result.length / 1024)} KB`);
  } catch (err) {
    console.error(err);
    showMainPreview("", "ئەم وێنەیە ناخوێنرێتەوە، وێنەیەکی تر هەڵبژێرە.");
  }
});

productImageUrl.addEventListener("input", () => {
  const url = safeUrl(productImageUrl.value);
  if (url) showMainPreview(url, "پێشبینی بەستەری دەرەکی");
  else showMainPreview(editingId ? existingImageUrl : "", "");
});

function destroyAdminPreview() {
  if (adminPreviewInstance) {
    adminPreviewInstance.destroy();
    adminPreviewInstance = null;
  }
  adminViewer360Box.classList.add("hidden");
  adminViewer360Box.innerHTML = "";
  preview360Info.textContent = "";
}

function set360Mode(mode) {
  mode360 = mode;
  document.querySelectorAll("[data-360-mode]").forEach((btn) => {
    const active = btn.getAttribute("data-360-mode") === mode;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  });
  mode360PatternWrap.classList.toggle("hidden", mode !== "pattern");
  mode360ListWrap.classList.toggle("hidden", mode !== "list");
  preview360Controls.classList.toggle("hidden", mode === "none");
  if (mode === "none") destroyAdminPreview();
}

document.querySelectorAll("[data-360-mode]").forEach((btn) => {
  btn.addEventListener("click", () => set360Mode(btn.getAttribute("data-360-mode")));
});

function getCurrentFormFrames() {
  if (mode360 === "pattern") {
    return expandPattern(frames360PatternInput.value, frames360CountInput.value, frames360StartInput.value);
  }
  if (mode360 === "list") {
    return parseUrlLines(images360ListInput.value);
  }
  return [];
}

class AdminViewer360 {
  constructor(container, urls, statusEl) {
    this.container = container;
    this.rawUrls = urls;
    this.urls = urls.map((u) => optimizeImageKitUrl(u, 600, 70));
    this.statusEl = statusEl;
    this.frames = new Array(this.urls.length).fill(null);
    this.loaded = 0;
    this.failed = 0;
    this.currentFloat = 0;
    this.currentIndex = 0;
    this.isDragging = false;
    this.auto = true;
    this.destroyed = false;
    this.lastX = 0;
    this.rafId = 0;

    this.render();
    this.bind();
    this.preload();
    this.loop();
  }

  render() {
    this.container.innerHTML = `
      <div class="v360-viewport">
        <canvas class="v360-canvas"></canvas>
      </div>
      <div class="v360-controls">
        <button type="button" class="btn-secondary v360-toggle">ڕاگرتن</button>
        <input type="range" class="v360-slider" min="0" max="${this.urls.length - 1}" value="0" />
        <span class="v360-counter">١ / ${toKurdishDigits(this.urls.length)}</span>
      </div>
    `;
    this.viewport = this.container.querySelector(".v360-viewport");
    this.canvas = this.container.querySelector(".v360-canvas");
    this.ctx = this.canvas.getContext("2d");
    this.toggleBtn = this.container.querySelector(".v360-toggle");
    this.slider = this.container.querySelector(".v360-slider");
    this.counter = this.container.querySelector(".v360-counter");
    this.resize();
  }

  resize() {
    const rect = this.viewport.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.round(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.round(rect.height * dpr));
    this.draw(this.currentIndex);
  }

  updateStatus() {
    if (this.destroyed || !this.statusEl) return;
    this.statusEl.textContent = `بارکراوە: ${toKurdishDigits(this.loaded)} / ${toKurdishDigits(this.urls.length)}${
      this.failed ? ` — شکستهێناو: ${toKurdishDigits(this.failed)}` : ""
    }`;
  }

  preload() {
    let cursor = 0;
    const worker = () => {
      if (this.destroyed || cursor >= this.urls.length) return;
      const idx = cursor++;
      const img = new Image();
      img.onload = () => {
        if (this.destroyed) return;
        this.frames[idx] = img;
        this.loaded += 1;
        if (idx === this.currentIndex || this.loaded === 1) this.draw(this.currentIndex);
        this.updateStatus();
        worker();
      };
      img.onerror = () => {
        if (this.destroyed) return;
        if (img.dataset.retried !== "1" && this.rawUrls[idx] !== img.src) {
          img.dataset.retried = "1";
          img.src = this.rawUrls[idx];
          return;
        }
        this.failed += 1;
        this.updateStatus();
        worker();
      };
      img.src = this.urls[idx];
    };
    for (let i = 0; i < 4; i++) worker();
  }

  draw(idx) {
    if (!this.ctx || !this.canvas) return;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    this.ctx.clearRect(0, 0, cw, ch);

    let img = this.frames[idx];
    if (!img) {
      for (let off = 1; off < this.frames.length; off++) {
        img = this.frames[(idx + off) % this.frames.length] || this.frames[(idx - off + this.frames.length) % this.frames.length];
        if (img) break;
      }
    }
    if (!img) return;
    const scale = Math.min(cw / img.naturalWidth, ch / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    this.ctx.drawImage(img, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
  }

  setFrame(val) {
    const n = this.urls.length;
    this.currentFloat = ((val % n) + n) % n;
    const idx = Math.floor(this.currentFloat);
    if (idx !== this.currentIndex) {
      this.currentIndex = idx;
      this.draw(idx);
      this.slider.value = String(idx);
      this.counter.textContent = `${toKurdishDigits(idx + 1)} / ${toKurdishDigits(n)}`;
    }
  }

  bind() {
    this.onResize = () => this.resize();
    window.addEventListener("resize", this.onResize);

    this.viewport.addEventListener("pointerdown", (e) => {
      this.viewport.setPointerCapture(e.pointerId);
      this.isDragging = true;
      this.auto = false;
      this.toggleBtn.textContent = "سوڕانەوە";
      this.lastX = e.clientX;
      this.viewport.classList.add("is-dragging");
    });

    this.viewport.addEventListener("pointermove", (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastX;
      this.lastX = e.clientX;
      this.setFrame(this.currentFloat - dx / 6);
    });

    const stop = () => {
      this.isDragging = false;
      this.viewport.classList.remove("is-dragging");
    };
    this.viewport.addEventListener("pointerup", stop);
    this.viewport.addEventListener("pointercancel", stop);

    this.toggleBtn.addEventListener("click", () => {
      this.auto = !this.auto;
      this.toggleBtn.textContent = this.auto ? "ڕاگرتن" : "سوڕانەوە";
    });

    this.slider.addEventListener("input", () => {
      this.auto = false;
      this.toggleBtn.textContent = "سوڕانەوە";
      this.setFrame(Number(this.slider.value));
    });
  }

  loop() {
    const tick = () => {
      if (this.destroyed) return;
      if (this.auto && !this.isDragging && this.loaded >= 2) this.setFrame(this.currentFloat + 0.14);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this.onResize);
  }
}

preview360Btn.addEventListener("click", () => {
  destroyAdminPreview();
  const frames = getCurrentFormFrames();
  if (frames.length < 2) {
    preview360Info.textContent = "تکایە لانیکەم ٢ بەستەری دروست بنووسە یان پاتێرن و ژمارە پڕبکەرەوە.";
    return;
  }
  adminViewer360Box.classList.remove("hidden");
  adminPreviewInstance = new AdminViewer360(adminViewer360Box, frames, preview360Info);
});

function resetFormToAddMode() {
  editingId = null;
  existingImageUrl = "";
  productForm.reset();
  frames360StartInput.value = "1";
  clearImageSelection();
  setImageMode("upload");
  set360Mode("none");
  destroyAdminPreview();
  formTitle.textContent = "زیادکردنی کاڵای نوێ";
  formSubtitle.textContent = "زانیارییەکان پڕبکەرەوە بەبێ نرخ.";
  saveProductBtn.textContent = "پاشەکەوتکردنی کاڵا";
  cancelEditBtn.classList.add("hidden");
  formCard.classList.remove("editing-highlight");
}

function enterEditMode(item) {
  resetFormToAddMode();
  editingId = item.id;
  existingImageUrl = safeUrl(item.imageUrl);

  formTitle.textContent = `دەستکاری: ${item.name || "بێ ناو"}`;
  formSubtitle.textContent = "گۆڕانکارییەکانت بنووسە و پاشان دوگمەی نوێکردنەوە دابگرە.";
  saveProductBtn.textContent = "نوێکردنەوەی کاڵا";
  cancelEditBtn.classList.remove("hidden");
  formCard.classList.add("editing-highlight");

  productName.value = item.name || "";
  productCategory.value = categories.includes(item.category) ? item.category : "";
  productStatus.value = item.status === "out_of_stock" ? "out_of_stock" : "available";
  productDetails.value = item.details || "";
  modelUrlInput.value = item.modelUrl || "";
  galleryListInput.value = Array.isArray(item.gallery) ? item.gallery.join("\n") : "";

  if (existingImageUrl && !existingImageUrl.startsWith("data:")) {
    productImageUrl.value = existingImageUrl;
    setImageMode("url");
    showMainPreview(existingImageUrl, "وێنەی ئێستا (بەستەری دەرەکی)");
  } else {
    setImageMode("upload");
    showMainPreview(existingImageUrl, "وێنەی ئێستا (ئەگەر فایل نەگۆڕیت هەمان وێنە دەمێنێتەوە)");
  }

  if (Array.isArray(item.images360) && item.images360.length >= 2) {
    images360ListInput.value = item.images360.join("\n");
    set360Mode("list");
  } else if (item.frames360Pattern && Number(item.frames360Count) >= 2) {
    frames360PatternInput.value = item.frames360Pattern;
    frames360CountInput.value = String(item.frames360Count);
    frames360StartInput.value = String(item.frames360Start ?? 1);
    set360Mode("pattern");
  } else {
    set360Mode("none");
  }

  setStatus(adminStatus, "");
  formCard.scrollIntoView({ behavior: "smooth", block: "start" });
}

cancelEditBtn.addEventListener("click", () => {
  resetFormToAddMode();
  setStatus(adminStatus, "دەستکاری هەڵوەشێنرایەوە.");
});

productForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  setStatus(adminStatus, "");

  const name = productName.value.trim();
  const category = productCategory.value;
  const status = productStatus.value;
  const details = productDetails.value.trim();
  const modelUrl = safeUrl(modelUrlInput.value);
  const gallery = parseUrlLines(galleryListInput.value);

  let imageUrl = "";
  if (imageMode === "upload") {
    imageUrl = compressedImage || (editingId ? existingImageUrl : "");
  } else {
    imageUrl = safeUrl(productImageUrl.value) || (editingId ? existingImageUrl : "");
  }

  if (!name) { setStatus(adminStatus, "تکایە ناوی کاڵا بنووسە.", true); return; }
  if (!imageUrl) { setStatus(adminStatus, "تکایە وێنەیەک باربکە یان بەستەری ImageKit دابنێ.", true); return; }

  const payload = { name, category, status, details, imageUrl };

  if (mode360 === "pattern") {
    const pattern = frames360PatternInput.value.trim();
    const count = Number(frames360CountInput.value);
    const startRaw = Number(frames360StartInput.value);
    const start = Number.isFinite(startRaw) && startRaw >= 0 ? Math.floor(startRaw) : 1;

    if (!pattern || !Number.isInteger(count) || count < 2 || count > 180) {
      setStatus(adminStatus, "تکایە پاتێرنی ٣٦٠° و ژمارەی وێنەکان (٢ تا ١٨٠) بە دروستی پڕبکەرەوە.", true);
      return;
    }
    payload.frames360Pattern = pattern;
    payload.frames360Count = count;
    payload.frames360Start = start;
    if (editingId) payload.images360 = deleteField();
  } else if (mode360 === "list") {
    const list = parseUrlLines(images360ListInput.value);
    if (list.length < 2) {
      setStatus(adminStatus, "تکایە لانیکەم ٢ بەستەری وێنەی ٣٦٠° بنووسە.", true);
      return;
    }
    payload.images360 = list;
    if (editingId) {
      payload.frames360Pattern = deleteField();
      payload.frames360Count = deleteField();
      payload.frames360Start = deleteField();
    }
  } else if (editingId) {
    payload.images360 = deleteField();
    payload.frames360Pattern = deleteField();
    payload.frames360Count = deleteField();
    payload.frames360Start = deleteField();
  }

  if (gallery.length > 0) payload.gallery = gallery;
  else if (editingId) payload.gallery = deleteField();

  if (modelUrl) payload.modelUrl = modelUrl;
  else if (editingId) payload.modelUrl = deleteField();

  try {
    saveProductBtn.disabled = true;
    setStatus(adminStatus, editingId ? "خەریکی نوێکردنەوەیە..." : "خەریکی پاشەکەوتکردنە...");

    if (editingId) {
      payload.updatedAt = serverTimestamp();
      await updateDoc(doc(db, "products", editingId), payload);
      resetFormToAddMode();
      setStatus(adminStatus, "کاڵاکە بە سەرکەوتوویی نوێ کرایەوە.");
    } else {
      payload.createdAt = serverTimestamp();
      await addDoc(collection(db, "products"), payload);
      resetFormToAddMode();
      setStatus(adminStatus, "کاڵاکە بە سەرکەوتوویی زیاد کرا.");
    }

    await loadAdminProducts();
  } catch (err) {
    console.error(err);
    setStatus(adminStatus, "کێشەیەک لە پاشەکەوتکردندا ڕوویدا. دڵنیابە لە چوونەژوورەوە و Firestore Rules.", true);
  } finally {
    saveProductBtn.disabled = false;
  }
});

function renderCategories() {
  const selected = productCategory.value;
  const filter = adminCategoryFilter.value;
  productCategory.replaceChildren(...categories.map((c) => new Option(c, c)));
  if (categories.includes(selected)) productCategory.value = selected;
  adminCategoryFilter.replaceChildren(new Option("هەموو پۆلێنەکان", "all"), ...categories.map((c) => new Option(c, c)));
  adminCategoryFilter.value = categories.includes(filter) ? filter : "all";

  categoryList.innerHTML = categories.map((c, i) => `
    <div class="admin-item">
      <strong>${escapeHtml(c)}</strong>
      <div class="admin-actions">
        <button type="button" class="btn-edit" data-action="rename" data-index="${i}">گۆڕینی ناو</button>
        <button type="button" class="btn-danger" data-action="delete" data-index="${i}">سڕینەوە</button>
      </div>
    </div>`).join("");
}

async function loadCategories() {
  try {
    const snap = await getDoc(categoriesRef);
    const list = snap.data()?.list;
    categories = Array.isArray(list) && list.length ? list : [...DEFAULT_CATEGORIES];
    categoriesLoaded = true;
  } catch (err) {
    console.error(err);
    categories = [...DEFAULT_CATEGORIES];
    categoriesLoaded = false;
    setStatus(categoryStatus, "پۆلێنەکان نەخوێنرانەوە. Firestore Rules بپشکنە.", true);
  }
  renderCategories();
}

async function runCategoryTask(task) {
  if (categoryBusy) return;
  if (!categoriesLoaded) {
    setStatus(categoryStatus, "سەرەتا دەبێت پۆلێنەکان بخوێنرێنەوە. لاپەڕەکە نوێ بکەرەوە.", true);
    return;
  }
  categoryBusy = true;
  try {
    await task();
  } catch (err) {
    console.error(err);
    setStatus(categoryStatus, "گۆڕانکارییەکە سەرکەوتوو نەبوو. Firestore Rules بپشکنە.", true);
  } finally {
    categoryBusy = false;
  }
}

async function saveCategories(list, message) {
  await setDoc(categoriesRef, { list });
  categories = list;
  renderCategories();
  setStatus(categoryStatus, message);
}

const productsIn = (name) => getDocs(query(collection(db, "products"), where("category", "==", name)));

categoryForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = newCategoryName.value.trim();
  if (!name) return;
  runCategoryTask(async () => {
    if (categories.includes(name)) return setStatus(categoryStatus, "ئەم پۆلێنە پێشتر هەیە.", true);
    await saveCategories([...categories, name], "پۆلێنەکە زیاد کرا.");
    newCategoryName.value = "";
  });
});

categoryList.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  const oldName = categories[Number(btn.dataset.index)];

  runCategoryTask(async () => {
    if (btn.dataset.action === "delete") {
      if (categories.length === 1) return setStatus(categoryStatus, "دەبێت لانیکەم یەک پۆلێن بمێنێت.", true);
      const used = (await productsIn(oldName)).size;
      if (used) return setStatus(categoryStatus, `ناتوانرێت بسڕدرێتەوە، ${toKurdishDigits(used)} کاڵا لەم پۆلێنەدایە. سەرەتا بیانگوازەرەوە بۆ پۆلێنێکی تر، یان ناوی پۆلێنەکە بگۆڕە.`, true);
      if (!confirm(`پۆلێنی «${oldName}» بسڕدرێتەوە؟`)) return;
      await saveCategories(categories.filter((c) => c !== oldName), "پۆلێنەکە سڕدرایەوە.");
      return;
    }

    const name = prompt("ناوی نوێی پۆلێن:", oldName)?.trim();
    if (!name || name === oldName) return;
    if (categories.includes(name)) return setStatus(categoryStatus, "ئەم پۆلێنە پێشتر هەیە.", true);
    const docs = (await productsIn(oldName)).docs;
    for (let i = 0; i < docs.length; i += 450) {
      const batch = writeBatch(db);
      docs.slice(i, i + 450).forEach((d) => batch.update(d.ref, { category: name }));
      await batch.commit();
    }
    const editingThis = productCategory.value === oldName;
    await saveCategories(categories.map((c) => (c === oldName ? name : c)), "ناوی پۆلێنەکە گۆڕدرا.");
    if (editingThis) productCategory.value = name;
    await loadAdminProducts();
  });
});

function updateStats() {
  const total = allProducts.length;
  const avail = allProducts.filter((p) => p.status === "available").length;
  const interactive = allProducts.filter((p) => has360(p)).length;

  statTotal.textContent = toKurdishDigits(total);
  statAvailable.textContent = toKurdishDigits(avail);
  statOut.textContent = toKurdishDigits(total - avail);
  stat360.textContent = toKurdishDigits(interactive);
}

function renderAdminProducts() {
  const q = adminSearchInput.value.trim().toLowerCase();
  const cat = adminCategoryFilter.value;

  const filtered = allProducts.filter((item) => {
    const matchCat = cat === "all" || item.category === cat;
    const matchQ =
      !q ||
      String(item.name || "").toLowerCase().includes(q) ||
      String(item.details || "").toLowerCase().includes(q) ||
      String(item.category || "").toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  if (allProducts.length === 0) {
    adminProductsList.innerHTML = `<p class="field-hint">هێشتا هیچ کاڵایەک زیاد نەکراوە.</p>`;
    return;
  }

  if (filtered.length === 0) {
    adminProductsList.innerHTML = `<p class="field-hint">هیچ کاڵایەک بەم گەڕان یان پۆلێنە نەدۆزرایەوە.</p>`;
    return;
  }

  adminProductsList.innerHTML = "";
  const fragment = document.createDocumentFragment();

  filtered.forEach((item) => {
    const isAvailable = item.status === "available";
    const framesCount = resolveProductFrames(item).length;
    const thumb = optimizeImageKitUrl(item.imageUrl, 200, 70);

    const row = document.createElement("div");
    row.className = "admin-item";
    row.innerHTML = `
      <div class="admin-item-info">
        <img src="${escapeHtml(thumb)}" alt="${escapeHtml(item.name || "کاڵا")}" loading="lazy" />
        <div>
          <strong>${escapeHtml(item.name || "بێ ناو")}</strong>
          <div class="admin-item-meta">
            <span>${escapeHtml(item.category || "-")}</span>
            <span class="pill ${isAvailable ? "pill-avail" : "pill-out"}">
              ${isAvailable ? "بەردەستە" : "تەواو بووە"}
            </span>
            ${framesCount >= 2 ? `<span class="pill pill-360">٣٦٠° (${toKurdishDigits(framesCount)})</span>` : ""}
            ${safeUrl(item.modelUrl) ? `<span class="pill pill-360">٣D</span>` : ""}
          </div>
        </div>
      </div>
      <div class="admin-actions">
        <button type="button" class="btn-edit edit-btn" data-id="${escapeHtml(item.id)}">دەستکاری</button>
        <button type="button" class="btn-secondary toggle-status-btn" data-id="${escapeHtml(item.id)}" data-status="${escapeHtml(item.status || "available")}">
          گۆڕین بۆ ${isAvailable ? "تەواو بووە" : "بەردەستە"}
        </button>
        <button type="button" class="btn-danger delete-btn" data-id="${escapeHtml(item.id)}" data-name="${escapeHtml(item.name || "کاڵا")}">سڕینەوە</button>
      </div>
    `;
    fragment.appendChild(row);
  });

  adminProductsList.appendChild(fragment);
}

async function loadAdminProducts() {
  adminProductsList.innerHTML = `<p class="field-hint">خەریکی بارکردنی کاڵاکانە...</p>`;
  try {
    const snapshot = await getDocs(collection(db, "products"));
    allProducts = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
    allProducts.sort((a, b) => {
      const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
      const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
      return timeB - timeA;
    });
    updateStats();
    renderAdminProducts();
  } catch (err) {
    console.error(err);
    adminProductsList.innerHTML = `<p class="status-msg is-error">هەڵە لە خوێندنەوەی لیستی کاڵاکان.</p>`;
  }
}

adminSearchInput.addEventListener("input", renderAdminProducts);
adminCategoryFilter.addEventListener("change", renderAdminProducts);

adminProductsList.addEventListener("click", async (e) => {
  const target = e.target.closest("button");
  if (!target) return;
  const id = target.dataset.id;
  if (!id) return;

  if (target.classList.contains("edit-btn")) {
    const item = allProducts.find((p) => p.id === id);
    if (item) enterEditMode(item);
    return;
  }

  if (target.classList.contains("toggle-status-btn")) {
    try {
      target.disabled = true;
      const nextStatus = target.dataset.status === "available" ? "out_of_stock" : "available";
      await updateDoc(doc(db, "products", id), { status: nextStatus, updatedAt: serverTimestamp() });
      await loadAdminProducts();
    } catch (err) {
      console.error(err);
      target.disabled = false;
      setStatus(adminStatus, "گۆڕینی دۆخ سەرکەوتوو نەبوو.", true);
    }
    return;
  }

  if (target.classList.contains("delete-btn")) {
    pendingDeleteId = id;
    confirmMessage.textContent = `دڵنیایت لە سڕینەوەی «${target.dataset.name || "ئەم کاڵایە"}»؟ ئەم کردارە ناگەڕێتەوە.`;
    confirmModal.classList.remove("hidden");
    confirmCancelBtn.focus();
  }
});

function closeConfirmModal() {
  pendingDeleteId = null;
  confirmModal.classList.add("hidden");
}

confirmCancelBtn.addEventListener("click", closeConfirmModal);
confirmModal.addEventListener("click", (e) => {
  if (e.target === confirmModal) closeConfirmModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !confirmModal.classList.contains("hidden")) closeConfirmModal();
});

confirmDeleteBtn.addEventListener("click", async () => {
  if (!pendingDeleteId) return;
  const idToDelete = pendingDeleteId;
  try {
    confirmDeleteBtn.disabled = true;
    await deleteDoc(doc(db, "products", idToDelete));
    if (editingId === idToDelete) resetFormToAddMode();
    closeConfirmModal();
    setStatus(adminStatus, "کاڵاکە سڕدرایەوە.");
    await loadAdminProducts();
  } catch (err) {
    console.error(err);
    setStatus(adminStatus, "سڕینەوە سەرکەوتوو نەبوو. Firestore Rules بپشکنە.", true);
  } finally {
    confirmDeleteBtn.disabled = false;
  }
});

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  setStatus(loginStatus, "");
  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;

  try {
    loginSubmitBtn.disabled = true;
    await signInWithEmailAndPassword(auth, email, password);
  } catch (err) {
    console.error(err);
    let msg = "ئیمەیڵ یان وشەی نهێنی هەڵەیە.";
    if (err.code === "auth/too-many-requests") {
      msg = "هەوڵی زۆرت داوە، تکایە چەند خولەکێک چاوەڕوان بە.";
    } else if (err.code === "auth/network-request-failed") {
      msg = "کێشەی ئینتەرنێت هەیە، تکایە هێڵەکەت بپشکنە.";
    }
    setStatus(loginStatus, msg, true);
  } finally {
    loginSubmitBtn.disabled = false;
  }
});

logoutBtn.addEventListener("click", async () => {
  resetFormToAddMode();
  await signOut(auth);
});

onAuthStateChanged(auth, async (user) => {
  if (user) {
    loginSection.classList.add("hidden");
    dashboardSection.classList.remove("hidden");
    logoutBtn.classList.remove("hidden");
    await loadCategories();
    await loadAdminProducts();
  } else {
    loginSection.classList.remove("hidden");
    dashboardSection.classList.add("hidden");
    logoutBtn.classList.add("hidden");
    destroyAdminPreview();
  }
});