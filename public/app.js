const $ = (s) => document.querySelector(s);
const money = (n) => (Math.round(Number(n) * 100) / 100).toLocaleString("ar-EG");
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

let CONFIG = {}, PRODUCTS = [], BRANCHES = [], BRANCH = null, CAT = "", FULFIL = "delivery";
let CART = {}, QTY = {};
try { CART = JSON.parse(localStorage.getItem("dk_cart3") || "{}") || {}; } catch { CART = {}; }
try { BRANCH = JSON.parse(localStorage.getItem("dk_branch") || "null"); } catch { BRANCH = null; }
const saveCart = () => localStorage.setItem("dk_cart3", JSON.stringify(CART));

const base = (p) => (p.unit === "كيلو" || p.unit === "لتر" ? 1000 : 1);
const stepOf = (p) => Number(p.step) || 1;
const amountLabel = (p, steps) => {
  const n = steps * stepOf(p);
  return p.unit === "قطعة" ? `${n} قطعة` : `${n} ${p.stepLabel || (p.unit === "لتر" ? "مل" : "جم")}`;
};
const lineTotal = (p, steps) => Number(p.price) * (steps * stepOf(p)) / base(p);

function toast(msg, isErr) {
  const el = document.createElement("div");
  el.className = isErr ? "err toast" : "ok toast";
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

function skeletons(n = 8) {
  $("#grid").innerHTML = Array.from({ length: n }, () => `
    <article class="card sk">
      <div class="thumb sk-thumb"></div>
      <div class="sk-line" style="width:70%"></div>
      <div class="sk-line" style="width:45%"></div>
      <div class="foot"><div class="sk-line" style="width:40%"></div><div class="sk-btn"></div></div>
    </article>`).join("");
}
function errorState(msg) {
  $("#count").textContent = "";
  $("#grid").innerHTML = `<div class="empty">
    <b style="display:block;margin-bottom:6px">مش عارفين نجيب الأصناف دلوقتي</b>
    <span>${esc(msg || "اتأكد من النت وجرب تاني.")}</span>
    <div style="margin-top:14px"><button class="add" id="retry" type="button">جرب تاني</button></div>
  </div>`;
  $("#retry").onclick = () => boot();
}

async function boot() {
  skeletons();
  let data;
  try {
    const r = await fetch("/api/shop");
    if (!r.ok) throw new Error("السيرفر مش راضي يرد");
    data = await r.json();
  } catch (e) { return errorState(e.message); }
  CONFIG = data.settings || {};
  PRODUCTS = data.products || [];
  BRANCHES = data.branches || [];

  $("#brand").textContent = CONFIG.shopName || "المتجر";
  $("#shopName").textContent = CONFIG.shopName || "المتجر";
  document.title = (CONFIG.shopName || "المتجر") + " — سوبر ماركت وعطارة وخضار";
  $("#tagline").textContent = CONFIG.tagline || "";
  if (CONFIG.demo) $("#demoBadge").hidden = false;
  if (CONFIG.announcement) { $("#announce").hidden = false; $("#announce").textContent = CONFIG.announcement; }

  if (!BRANCHES.length) { $("#branches").hidden = true; }
  else { $("#branches").hidden = false; renderBranches(); }

  renderChips();
  renderGrid();
  renderCart();
}

/* ---------- branches (only if the admin added real ones) ---------- */
function renderBranches() {
  const govs = [...new Set(BRANCHES.map((b) => b.governorate))];
  const govSel = $("#govSel");
  govSel.innerHTML = `<option value="">كل المحافظات</option>` + govs.map((g) => `<option value="${esc(g)}">${esc(g)}</option>`).join("");
  if (BRANCH && !BRANCHES.some((b) => b.id === BRANCH.id)) BRANCH = null;
  if (BRANCH) govSel.value = BRANCH.governorate;
  govSel.onchange = () => fillBranchSelect(govSel.value ? BRANCHES.filter((b) => b.governorate === govSel.value) : BRANCHES, "");
  fillBranchSelect(govSel.value ? BRANCHES.filter((b) => b.governorate === govSel.value) : BRANCHES, BRANCH ? BRANCH.id : "");
}
function fillBranchSelect(list, selectedId) {
  const sel = $("#brSel");
  sel.innerHTML = `<option value="">استلام من المحل</option>` +
    list.map((b) => `<option value="${esc(b.id)}"${b.id === selectedId ? " selected" : ""}>${esc(b.name)}</option>`).join("");
  sel.onchange = () => {
    BRANCH = BRANCHES.find((b) => b.id === sel.value) || null;
    localStorage.setItem("dk_branch", JSON.stringify(BRANCH));
    renderBranchInfo(); renderCart();
  };
  renderBranchInfo();
}
function renderBranchInfo() {
  const box = $("#brInfo");
  box.innerHTML = BRANCH
    ? `<b>${esc(BRANCH.name)}</b><span>${esc(BRANCH.address || "")}</span>`
    : `<span class="muted">من غير فرع — الطلب بيروح لواتساب المتجر.</span>`;
}

/* ---------- products ---------- */
function cats() {
  const m = new Map();
  PRODUCTS.forEach((p) => m.set(p.category || "عام", (m.get(p.category || "عام") || 0) + 1));
  const order = Array.isArray(CONFIG.categories) ? CONFIG.categories : [];
  return [...m.entries()].sort((a, b) => {
    const ia = order.indexOf(a[0]), ib = order.indexOf(b[0]);
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
  });
}
function renderChips() {
  const box = $("#chips");
  box.innerHTML = "";
  const mk = (label, val, n) => {
    const b = document.createElement("button");
    b.type = "button";
    b.innerHTML = `${esc(label)} <span class="n">${n}</span>`;
    if (CAT === val) b.className = "on";
    b.onclick = () => { CAT = val; renderChips(); renderGrid(); };
    box.appendChild(b);
  };
  mk("الكل", "", PRODUCTS.length);
  cats().forEach(([c, n]) => mk(c, c, n));
}

function renderGrid() {
  const q = ($("#q").value || "").trim().toLowerCase();
  const list = PRODUCTS.filter((p) => (!CAT || p.category === CAT) && (!q || (p.name + " " + (p.desc || "") + " " + (p.category || "")).toLowerCase().includes(q)));
  $("#count").textContent = list.length ? `${list.length} صنف` : "";
  const grid = $("#grid");
  if (!list.length) {
    grid.innerHTML = `<div class="empty"><b style="display:block;margin-bottom:4px">مفيش صنف بالاسم ده</b><span>جرب كلمة تانية أو اختار تصنيف مختلف.</span></div>`;
    return;
  }
  grid.innerHTML = "";
  list.forEach((p) => {
    if (QTY[p.id] == null) QTY[p.id] = 1;
    const card = document.createElement("article");
    card.className = "card";
    card.innerHTML = `
      <div class="thumb">
        ${p.img ? `<img src="${esc(p.img)}" alt="${esc(p.name)}" width="800" height="600" loading="lazy" decoding="async">` : `<span class="noimg">${esc((p.name || "؟").slice(0, 1))}</span>`}
        ${p.kind === "خدمة" ? `<span class="svc">خدمة</span>` : ""}
      </div>
      <h3></h3>
      <p class="desc"></p>
      <div class="qline">
        <button class="qbtn" type="button" data-d="-1" aria-label="أنقص">−</button>
        <span class="qval">${amountLabel(p, QTY[p.id])}</span>
        <button class="qbtn" type="button" data-d="1" aria-label="زود">+</button>
      </div>
      <div class="foot">
        <span class="price"><b class="pt">${money(lineTotal(p, QTY[p.id]))}</b> <small>ج.م</small>
          <em class="per">${money(p.price)} ج.م / ${esc(p.unit)}</em></span>
        <button class="add" type="button">ضيف</button>
      </div>`;
    card.querySelector("h3").textContent = p.name;
    card.querySelector(".desc").textContent = p.desc || "";
    card.querySelectorAll(".qbtn").forEach((b) => {
      b.onclick = () => {
        QTY[p.id] = Math.max(1, (QTY[p.id] || 1) + Number(b.dataset.d));
        card.querySelector(".qval").textContent = amountLabel(p, QTY[p.id]);
        card.querySelector(".pt").textContent = money(lineTotal(p, QTY[p.id]));
      };
    });
    card.querySelector(".add").onclick = () => addToCart(p.id, QTY[p.id]);
    grid.appendChild(card);
  });
}

function addToCart(id, steps) {
  CART[id] = (CART[id] || 0) + (steps || 1);
  QTY[id] = 1;
  saveCart(); renderCart(); renderGrid();
  toast("اتضاف للسلة");
  openCart();
}

const cartLines = () => Object.entries(CART).map(([id, steps]) => { const p = PRODUCTS.find((x) => x.id === id); return p ? { p, steps } : null; }).filter(Boolean);
const total = () => cartLines().reduce((s, l) => s + lineTotal(l.p, l.steps), 0);

/* ---------- cart ---------- */
function renderCart() {
  const lines = cartLines();
  const count = lines.length;
  $("#cartCount").textContent = count;
  const body = $("#cartBody"), foot = $("#cartFoot");
  $("#stickyTotal").textContent = money(total()) + " ج.م";
  $("#stickyBar").classList.toggle("on", count > 0);
  if (!lines.length) {
    body.innerHTML = `<div class="empty"><b style="display:block;margin-bottom:4px">السلة فاضية</b><span>اختار من الأصناف اللي فوق وحدد الكمية.</span></div>`;
    foot.innerHTML = "";
    return;
  }
  body.innerHTML = "";
  lines.forEach(({ p, steps }) => {
    const row = document.createElement("div");
    row.className = "line";
    row.innerHTML = `
      <span class="e">${p.img ? `<img src="${esc(p.img)}" alt="" width="46" height="46" loading="lazy">` : `<span class="noimg">${esc((p.name || "؟").slice(0, 1))}</span>`}</span>
      <div class="info"><b></b><span class="amt">${amountLabel(p, steps)} · ${money(lineTotal(p, steps))} ج.م</span></div>
      <div class="qty"><button type="button" data-d="-1">−</button><span>${steps}</span><button type="button" data-d="1">+</button></div>`;
    row.querySelector("b").textContent = p.name;
    row.querySelectorAll(".qty button").forEach((b) => {
      b.onclick = () => {
        CART[p.id] = Math.max(0, (CART[p.id] || 0) + Number(b.dataset.d));
        if (!CART[p.id]) delete CART[p.id];
        saveCart(); renderCart();
      };
    });
    body.appendChild(row);
  });

  const branchBlock = BRANCHES.length
    ? `<div class="branch-mini">${BRANCH ? `الطلب هيروح لـ <b>${esc(BRANCH.name)}</b>` : "الطلب هيروح لواتساب المتجر"}</div>` : "";
  foot.innerHTML = `
    ${branchBlock}
    <div class="total"><span>الإجمالي</span><b>${money(total())} ج.م</b></div>
    <form id="co" novalidate>
      <div class="field"><label for="cn">الاسم</label><input id="cn" name="name" required autocomplete="name" placeholder="اسمك"></div>
      <div class="field"><label for="cp">الموبايل (واتساب)</label><input id="cp" name="phone" required inputmode="tel" placeholder="01xxxxxxxxx" dir="ltr"></div>
      <div class="field">
        <label>إزاي تستلم الطلب؟</label>
        <div class="fulfil">
          <label class="opt"><input type="radio" name="ful" value="delivery" ${FULFIL === "delivery" ? "checked" : ""}> توصيل للمنزل</label>
          <label class="opt"><input type="radio" name="ful" value="pickup" ${FULFIL === "pickup" ? "checked" : ""}> استلام من المحل</label>
        </div>
        <p class="note" id="dnote">${esc(CONFIG.deliveryNote || "الدليفري هيتواصل معاك على رقمك لتحديد الميعاد.")}</p>
      </div>
      <div class="field" id="addrWrap"><label for="ca">العنوان</label><input id="ca" name="address" placeholder="الشارع، رقم العمارة، الدور، علامة مميزة"></div>
      <div class="field"><label for="cm">ملاحظات (اختياري)</label><input id="cm" name="note" placeholder="أي تفاصيل تحب تضيفها"></div>
      <div class="err" id="coErr"></div>
      <button class="btn wa" id="coBtn" type="submit">ابعت الطلب على واتساب</button>
      <p class="note">هنسجل الطلب، وبعدها هيتفتح واتساب برسالة فيها الطلب كامل تبعتها للمتجر. لو اخترت توصيل، الدليفري هيكلمك على رقمك.</p>
    </form>`;
  const syncAddr = () => {
    const v = document.querySelector('input[name="ful"]:checked').value;
    FULFIL = v;
    $("#addrWrap").style.display = v === "delivery" ? "" : "none";
  };
  document.querySelectorAll('input[name="ful"]').forEach((r) => (r.onchange = syncAddr));
  syncAddr();
  $("#co").onsubmit = submitOrder;
}

async function submitOrder(e) {
  e.preventDefault();
  const btn = $("#coBtn"), err = $("#coErr");
  err.textContent = "";
  const name = $("#cn").value.trim(), phone = $("#cp").value.replace(/[\s-]/g, "");
  const address = ($("#ca") && $("#ca").value.trim()) || "";
  if (name.length < 2) { err.textContent = "اكتب اسمك"; $("#cn").focus(); return; }
  if (!/^01\d{9}$/.test(phone)) { err.textContent = "رقم الموبايل لازم ١١ رقم ويبدأ بـ ٠١"; $("#cp").focus(); return; }
  if (FULFIL === "delivery" && address.length < 6) { err.textContent = "اكتب العنوان بالتفصيل عشان الدليفري يوصلك"; $("#ca").focus(); return; }
  btn.disabled = true; btn.textContent = "بنبعت…";
  try {
    const r = await fetch("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        branchId: BRANCH ? BRANCH.id : "",
        fulfilment: FULFIL, name, phone, address, note: $("#cm").value,
        items: Object.entries(CART).map(([id, steps]) => ({ id, steps })),
      }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "حصلت مشكلة، جرب تاني");
    const num = (d.whatsapp || "").replace(/\D/g, "");
    const text = encodeURIComponent(d.text || "");
    CART = {}; saveCart();
    $("#cartCount").textContent = "0";
    $("#stickyBar").classList.remove("on");
    $("#cartBody").innerHTML = `<div class="done">
      <div class="done-mark">✓</div>
      <b>اتسجل طلبك رقم ${esc(d.id.slice(-6))}</b>
      <span>الإجمالي ${money(d.total)} ج.م</span>
      <span>${FULFIL === "delivery" ? "الدليفري هيكلمك على رقمك." : "استلام من المحل."}</span>
    </div>`;
    $("#cartFoot").innerHTML = num
      ? `<a class="btn wa" href="https://wa.me/${num}?text=${text}" target="_blank" rel="noopener">افتح واتساب وابعت الطلب</a>
         <p class="note">لو واتساب مفتحش لوحده، اضغط الزرار. الطلب مش بيتأكد غير لما تبعته للمتجر.</p>
         <button class="btn ghost" id="newOrder" type="button">طلب جديد</button>`
      : `<p class="note">المتجر لسه مضبطش رقم الواتساب، فمش هيتفتح واتساب. طلبك محفوظ عند المسؤول.</p>
         <button class="btn ghost" id="newOrder" type="button">طلب جديد</button>`;
    if (num) window.open(`https://wa.me/${num}?text=${text}`, "_blank", "noopener");
    $("#newOrder").onclick = () => { renderCart(); closeCart(); };
  } catch (ex) {
    err.textContent = ex.message;
    btn.disabled = false; btn.textContent = "ابعت الطلب على واتساب";
  }
}

const openCart = () => { $("#cart").classList.add("on"); $("#ov").classList.add("on"); };
const closeCart = () => { $("#cart").classList.remove("on"); $("#ov").classList.remove("on"); };
$("#cartOpen").onclick = openCart;
$("#cartClose").onclick = closeCart;
$("#ov").onclick = closeCart;
$("#q").oninput = renderGrid;
$("#stickyBar").onclick = openCart;
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeCart(); });

boot();
