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
  doc,
  orderBy,
  query,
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

// Elements
const loginSection = document.getElementById("loginSection");
const dashboardSection = document.getElementById("dashboardSection");
const loginForm = document.getElementById("loginForm");
const loginStatus = document.getElementById("loginStatus");
const logoutBtn = document.getElementById("logoutBtn");

const addProductForm = document.getElementById("addProductForm");
const productImageInput = document.getElementById("productImage");
const imageSizeInfo = document.getElementById("imageSizeInfo");
const imagePreview = document.getElementById("imagePreview");
const saveProductBtn = document.getElementById("saveProductBtn");
const adminStatus = document.getElementById("adminStatus");
const adminProductsList = document.getElementById("adminProductsList");

// بچووککردنەوەی وێنە و پێشبینینی
let compressedImage = "";

async function compressImage(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.7);
}

function clearImage() {
  compressedImage = "";
  imageSizeInfo.textContent = "";
  imagePreview.removeAttribute("src");
  imagePreview.classList.add("hidden");
}

productImageInput.addEventListener("change", async () => {
  clearImage();
  const file = productImageInput.files[0];
  if (!file) return;
  try {
    const result = await compressImage(file);
    if (file !== productImageInput.files[0]) return;
    compressedImage = result;
    imagePreview.src = result;
    imagePreview.classList.remove("hidden");
    imageSizeInfo.textContent = `قەبارە: ${Math.round(result.length / 1024)} KB`;
  } catch (err) {
    console.error(err);
    imageSizeInfo.textContent = "ئەم وێنەیە ناخوێنرێتەوە، وێنەیەکی تر هەڵبژێرە.";
  }
});

// پاراستنی دەق پێش خستنە ناو HTML
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
  );
}

// هێنانی لیستی کاڵاکان بۆ بەشی ئەدمین
async function loadAdminProducts() {
  adminProductsList.innerHTML = "<p>خەریکی بارکردنی کاڵاکانە...</p>";
  try {
    const q = query(collection(db, "products"), orderBy("createdAt", "desc"));
    const snapshot = await getDocs(q);

    if (snapshot.empty) {
      adminProductsList.innerHTML = "<p>هێشتا هیچ کاڵایەک زیاد نەکراوە.</p>";
      return;
    }

    adminProductsList.innerHTML = "";
    snapshot.forEach((docSnap) => {
      const item = docSnap.data();
      const id = docSnap.id;
      const isAvailable = item.status === "available";

      const row = document.createElement("div");
      row.className = "admin-item";
      row.innerHTML = `
        <div class="admin-item-info">
          <img src="${escapeHtml(item.imageUrl || "")}" alt="${escapeHtml(item.name || "کاڵا")}" />
          <div>
            <strong>${escapeHtml(item.name || "بێ ناو")}</strong>
            <div style="font-size: 0.85rem; color: var(--text-muted);">
              پۆلێن: ${escapeHtml(item.category || "-")} | دۆخ: ${isAvailable ? "بەردەستە" : "تەواو بووە"}
            </div>
          </div>
        </div>
        <div class="admin-actions">
          <button type="button" class="btn-secondary toggle-status-btn" data-id="${id}" data-status="${escapeHtml(item.status)}">
            گۆڕین بۆ ${isAvailable ? "تەواو بووە" : "بەردەستە"}
          </button>
          <button type="button" class="btn-danger delete-btn" data-id="${id}">سڕینەوە</button>
        </div>
      `;

      adminProductsList.appendChild(row);
    });
  } catch (err) {
    console.error(err);
    adminProductsList.innerHTML = "<p>هەڵە لە خوێندنەوەی لیستی کاڵاکان.</p>";
  }
}

// گۆڕینی دۆخ یان سڕینەوەی کاڵا
adminProductsList.addEventListener("click", async (e) => {
  const target = e.target;
  const id = target.dataset.id;
  if (!id) return;

  try {
    if (target.classList.contains("toggle-status-btn")) {
      target.disabled = true;
      const nextStatus = target.dataset.status === "available" ? "out_of_stock" : "available";
      await updateDoc(doc(db, "products", id), { status: nextStatus });
      await loadAdminProducts();
    }

    if (target.classList.contains("delete-btn")) {
      if (!confirm("دڵنیایت لە سڕینەوەی ئەم کاڵایە؟")) return;
      target.disabled = true;
      await deleteDoc(doc(db, "products", id));
      await loadAdminProducts();
    }
  } catch (err) {
    console.error(err);
    target.disabled = false;
    alert("کردارەکە سەرکەوتوو نەبوو. ئینتەرنێت و Firestore Rules بپشکنە.");
  }
});

// زیادکردنی کاڵای نوێ
addProductForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  adminStatus.textContent = "";

  const name = document.getElementById("productName").value.trim();
  const category = document.getElementById("productCategory").value;
  const status = document.getElementById("productStatus").value;
  const details = document.getElementById("productDetails").value.trim();
  const imageUrl = compressedImage;

  if (!name || !imageUrl) {
    adminStatus.textContent = "تکایە ناوی کاڵا بنووسە و وێنەیەک هەڵبژێرە.";
    return;
  }

  try {
    saveProductBtn.disabled = true;
    adminStatus.textContent = "خەریکی پاشەکەوتکردنە...";

    await addDoc(collection(db, "products"), {
      name,
      category,
      status,
      details,
      imageUrl,
      createdAt: serverTimestamp()
    });

    addProductForm.reset();
    clearImage();
    adminStatus.textContent = "کاڵاکە بە سەرکەوتوویی زیاد کرا.";
    await loadAdminProducts();
  } catch (err) {
    console.error(err);
    adminStatus.textContent = "کێشەیەک لە پاشەکەوتکردندا ڕوویدا. دڵنیابە لە چوونەژوورەوە و Firestore Rules.";
  } finally {
    saveProductBtn.disabled = false;
  }
});

// چوونەژوورەوە و چوونەدەرەوە
loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginStatus.textContent = "";
  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;

  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (err) {
    console.error(err);
    loginStatus.textContent = "ئیمەیڵ یان وشەی نهێنی هەڵەیە.";
  }
});

logoutBtn.addEventListener("click", async () => {
  await signOut(auth);
});

onAuthStateChanged(auth, async (user) => {
  if (user) {
    loginSection.classList.add("hidden");
    dashboardSection.classList.remove("hidden");
    await loadAdminProducts();
  } else {
    loginSection.classList.remove("hidden");
    dashboardSection.classList.add("hidden");
  }
});