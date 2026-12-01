const $ = (s) => document.querySelector(s);
const money = (n) => (Math.round(Number(n) * 100) / 100).toLocaleString("ar-EG");
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const GOVS = ["القاهرة","الجيزة","الإسكندرية","القليوبية","الشرقية","الدقهلية","الغربية","المنوفية","البحيرة","كفر الشيخ","دمياط","بورسعيد","الإسماعيلية","السويس","شمال سيناء","جنوب سيناء","بني سويف","الفيوم","المنيا","أسيوط","سوهاج","قنا","الأقصر","أسوان","البحر الأحمر","الوادي الجديد","مطروح"];
let TAB = "orders";
let PRODUCTS = [], ORDERS = [], BRANCHES = [], SETTINGS = {}, ORDER_BRANCH = "", CATS = [];

async function api(path, opts = {}) {
  const r = await fetch("/api" + path, { credentials: "same-origin", ...opts });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "حصلت مشكلة");
  return d;
}
const post = (path, body, method = "POST") => api(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

function loginView() {
  $("#app").innerHTML = `<div class="login">
    <h2>دخول المسؤول</h2>
    <p class="muted" style="margin-bottom:14px">الصفحة دي لصاحب المتجر بس.</p>
    <form id="lf">
      <div class="field"><label for="pw">كلمة السر</label><input id="pw" type="password" autocomplete="current-password" required></div>
      <div class="err" id="le"></div>
      <button class="btn" type="submit">دخول</button>
    </form>
  </div>`;
  $("#lf").onsubmit = async (e) => {
    e.preventDefault();
    try {
      await post("/login", { password: $("#pw").value });
      boot();
    } catch (ex) { $("#le").textContent = ex.message; }
  };
}

async function boot() {
  const me = await api("/me");
  if (!me.admin) return loginView();
  $("#out").hidden = false;
  $("#out").onclick = async (e) => { e.preventDefault(); await api("/logout", { method: "POST" }); location.reload(); };
  $("#outall").hidden = false;
  $("#outall").onclick = async (e) => { e.preventDefault(); if (!confirm("هيخرج كل الأجهزة من لوحة التحكم. متأكد؟")) return; await api("/logout-all", { method: "POST" }); location.reload(); };
  const cfg = await api("/config");
  $("#brand").textContent = cfg.shopName || "المتجر";
  await loadAll();
  render();
}

async function loadAll() {
  const [p, o, b, s] = await Promise.all([api("/admin/products"), api("/orders"), api("/admin/branches"), api("/settings")]);
  PRODUCTS = p.products || [];
  ORDERS = o.orders || [];
  BRANCHES = b.branches || [];
  SETTINGS = s.settings || {};
  CATS = Array.isArray(SETTINGS.categories) ? SETTINGS.categories : [];
}

function render() {
  const newCount = ORDERS.filter((o) => o.status === "new").length;
  $("#app").innerHTML = `
    <h1 style="font-size:24px">لوحة التحكم</h1>
    <div class="tabs">
      <button data-t="orders" class="${TAB === "orders" ? "on" : ""}">الطلبات (${ORDERS.length}${newCount ? " · جديد " + newCount : ""})</button>
      <button data-t="products" class="${TAB === "products" ? "on" : ""}">المنتجات (${PRODUCTS.length})</button>
      <button data-t="categories" class="${TAB === "categories" ? "on" : ""}">الأقسام (${CATS.length})</button>
      <button data-t="branches" class="${TAB === "branches" ? "on" : ""}">الفروع (${BRANCHES.length})</button>
      <button data-t="settings" class="${TAB === "settings" ? "on" : ""}">الإعدادات</button>
    </div>
    <div id="tab"></div>`;
  document.querySelectorAll(".tabs button").forEach((b) => (b.onclick = () => { TAB = b.dataset.t; render(); }));
  if (TAB === "orders") ordersView();
  if (TAB === "categories") categoriesView();
  if (TAB === "branches") branchesView();
  if (TAB === "products") productsView();
  if (TAB === "settings") settingsView();
}

/* ----- orders ----- */
function ordersView() {
  const el = $("#tab");
  const statusLabel = { new: "جديد", done: "تم", cancel: "ملغي" };
  const list = ORDER_BRANCH ? ORDERS.filter((o) => o.branchId === ORDER_BRANCH) : ORDERS;
  const perBranch = BRANCHES.filter((b) => b.orders).map((b) => `${esc(b.name)}: ${b.orders}`).join(" · ");
  el.innerHTML = `<div class="panel">
    <h2>الطلبات</h2>
    <p class="warn">الطلب بيتم على واتساب. السجل هنا نسخة عندك عشان تتابع، ومفيهوش أي دفع أونلاين. عمود «التسليم» بيقول توصيل (بالعنوان) ولا استلام.</p>
    <div class="filter-row">
      <label for="ob">الفرع</label>
      <select id="ob">
        <option value="">كل الفروع (${ORDERS.length})</option>
        ${BRANCHES.map((b) => `<option value="${esc(b.id)}"${ORDER_BRANCH === b.id ? " selected" : ""}>${esc(b.name)}${b.orders ? " (" + b.orders + ")" : ""}</option>`).join("")}
      </select>
    </div>
    ${perBranch ? `<p class="muted" style="margin-bottom:12px">${perBranch}</p>` : ""}
    ${list.length ? `<table><thead><tr><th>التاريخ</th><th>الفرع</th><th>التسليم</th><th>العميل</th><th>الطلب</th><th>الإجمالي</th><th>الحالة</th><th></th></tr></thead><tbody>
    ${list.map((o) => `<tr>
      <td class="muted">${new Date(o.at).toLocaleString("ar-EG", { dateStyle: "short", timeStyle: "short" })}</td>
      <td><b>${esc(o.branchName || "—")}</b><div class="muted">${esc(o.governorate || "")}</div></td>
      <td>${o.fulfilment === "delivery" ? `<b>توصيل</b><div class="muted">${esc(o.address || "")}</div>` : '<span class="muted">استلام</span>'}</td>
      <td><b>${esc(o.name)}</b><div class="muted" dir="ltr">${esc(o.phone)}</div>${o.note ? `<div class="muted">${esc(o.note)}</div>` : ""}</td>
      <td class="muted">${o.items.map((i) => `${esc(i.name)} — ${esc(i.amountLabel || (i.qty + " ×"))}`).join("<br>")}</td>
      <td><b>${money(o.total)} ج.م</b></td>
      <td><span class="pill ${o.status === "done" ? "done" : o.status === "new" ? "new" : ""}">${statusLabel[o.status] || o.status}</span></td>
      <td style="white-space:nowrap">
        <button class="mini" data-st="${o.id}" data-v="${o.status === "done" ? "new" : "done"}">${o.status === "done" ? "رجّع جديد" : "تم"}</button>
        <button class="mini danger" data-odel="${o.id}">حذف</button>
      </td></tr>`).join("")}
    </tbody></table>` : '<div class="empty">مفيش طلبات لسه.</div>'}
  </div>`;
  $("#ob").onchange = (e) => { ORDER_BRANCH = e.target.value; render(); };
  el.querySelectorAll("[data-st]").forEach((b) => (b.onclick = async () => {
    try { await post("/orders/" + b.dataset.st, { status: b.dataset.v }, "PUT"); await loadAll(); render(); } catch (ex) { alert(ex.message); }
  }));
  el.querySelectorAll("[data-odel]").forEach((b) => (b.onclick = async () => {
    if (!confirm("تحذف الطلب؟")) return;
    try { await api("/orders/" + b.dataset.odel, { method: "DELETE" }); await loadAll(); render(); } catch (ex) { alert(ex.message); }
  }));
}

/* ----- categories ----- */
function categoriesView() {
  const el = $("#tab");
  const counts = {};
  PRODUCTS.forEach((p) => { counts[p.category] = (counts[p.category] || 0) + 1; });
  el.innerHTML = `<div class="panel">
    <h2>إضافة قسم</h2>
    <form id="cf" style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap">
      <div style="flex:1 1 240px"><label>اسم القسم</label><input name="name" required placeholder="مثال: مخبوزات"></div>
      <button class="btn" type="submit" style="width:auto;padding:11px 22px">إضافة</button>
    </form>
  </div>
  <div class="panel">
    <h2>الأقسام</h2>
    <p class="muted" style="margin-bottom:12px">لو غيّرت اسم قسم، كل الأصناف اللي فيه بتتنقل للاسم الجديد. مقدرش تمسح قسم فيه أصناف.</p>
    <table><thead><tr><th>القسم</th><th>عدد الأصناف</th><th></th></tr></thead><tbody>
    ${CATS.map((c) => `<tr>
      <td><b>${esc(c)}</b></td>
      <td>${counts[c] || 0}</td>
      <td style="white-space:nowrap">
        <button class="mini" data-cren="${esc(c)}">تغيير الاسم</button>
        <button class="mini danger" data-cdel="${esc(c)}">حذف</button>
      </td></tr>`).join("")}
    </tbody></table>
  </div>`;
  $("#cf").onsubmit = async (e) => {
    e.preventDefault();
    const name = new FormData(e.target).get("name");
    try { await post("/categories", { name }); await loadAll(); render(); } catch (ex) { alert(ex.message); }
  };
  el.querySelectorAll("[data-cren]").forEach((b) => (b.onclick = async () => {
    const old = b.dataset.cren;
    const name = prompt("الاسم الجديد للقسم:", old);
    if (!name || name.trim() === old) return;
    try { await post("/categories/" + encodeURIComponent(old), { name: name.trim() }, "PUT"); await loadAll(); render(); } catch (ex) { alert(ex.message); }
  }));
  el.querySelectorAll("[data-cdel]").forEach((b) => (b.onclick = async () => {
    if (!confirm("تحذف القسم «" + b.dataset.cdel + "»؟")) return;
    try { await api("/categories/" + encodeURIComponent(b.dataset.cdel), { method: "DELETE" }); await loadAll(); render(); } catch (ex) { alert(ex.message); }
  }));
}

/* ----- branches ----- */
function branchesView() {
  const el = $("#tab");
  el.innerHTML = `
    <div class="panel">
      <h2>إضافة فرع</h2>
      <form id="bf" class="grid2">
        <div><label>اسم الفرع</label><input name="name" required placeholder="فرع المنصورة"></div>
        <div><label>المحافظة</label><select name="governorate">${GOVS.map((g) => `<option>${esc(g)}</option>`).join("")}</select></div>
        <div class="full"><label>العنوان</label><input name="address" placeholder="الشارع والعلامة المميزة"></div>
        <div><label>واتساب الفرع (بالكود الدولي، أرقام بس)</label><input name="whatsapp" placeholder="201234567890" dir="ltr"></div>
        <div><label>الحالة</label><select name="active"><option value="1">شغال</option><option value="0">مقفول</option></select></div>
        <div class="full"><button class="btn" type="submit">إضافة الفرع</button></div>
      </form>
    </div>
    <div class="panel">
      <h2>الفروع</h2>
      <p class="muted" style="margin-bottom:12px">${BRANCHES.length ? "الفروع دي هي اللي بتظهر للعميل. أضف فروعك الحقيقية بعناوينها وأرقامها." : "مفيش فروع لسه — لحد ما تضيف فرع، كل الطلبات بتروح لرقم واتساب المتجر في الإعدادات."}</p>
      <div style="overflow-x:auto"><table><thead><tr><th>الفرع</th><th>المحافظة</th><th>العنوان</th><th>واتساب</th><th>الطلبات</th><th>الحالة</th><th></th></tr></thead><tbody>
      ${BRANCHES.map((b) => `<tr>
        <td><b>${esc(b.name)}</b></td>
        <td>${esc(b.governorate)}</td>
        <td class="muted">${esc(b.address || "")}</td>
        <td dir="ltr" class="muted">${esc(b.whatsapp || "—")}</td>
        <td>${b.orders || 0}</td>
        <td><span class="pill ${b.active === false ? "" : "done"}">${b.active === false ? "مقفول" : "شغال"}</span></td>
        <td style="white-space:nowrap">
          <button class="mini" data-bedit="${esc(b.id)}">تعديل</button>
          <button class="mini" data-btoggle="${esc(b.id)}">${b.active === false ? "تشغيل" : "إيقاف"}</button>
          <button class="mini danger" data-bdel="${esc(b.id)}">حذف</button>
        </td></tr>`).join("")}
      </tbody></table></div>
    </div>`;

  $("#bf").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd.entries());
    body.active = body.active === "1";
    try { await post("/branches", body); await loadAll(); render(); } catch (ex) { alert(ex.message); }
  };
  el.querySelectorAll("[data-btoggle]").forEach((b) => (b.onclick = async () => {
    const br = BRANCHES.find((x) => x.id === b.dataset.btoggle);
    try { await post("/branches/" + br.id, { active: br.active === false }, "PUT"); await loadAll(); render(); } catch (ex) { alert(ex.message); }
  }));
  el.querySelectorAll("[data-bdel]").forEach((b) => (b.onclick = async () => {
    if (!confirm("تحذف الفرع؟ الطلبات القديمة بتفضل في السجل.")) return;
    try { await api("/branches/" + b.dataset.bdel, { method: "DELETE" }); await loadAll(); render(); } catch (ex) { alert(ex.message); }
  }));
  el.querySelectorAll("[data-bedit]").forEach((b) => (b.onclick = () => editBranch(BRANCHES.find((x) => x.id === b.dataset.bedit))));
}

function editBranch(br) {
  const el = $("#tab");
  el.innerHTML = `<div class="panel">
    <h2>تعديل: ${esc(br.name)}</h2>
    <form id="ebf" class="grid2">
      <div><label>اسم الفرع</label><input name="name" value="${esc(br.name)}" required></div>
      <div><label>المحافظة</label><select name="governorate">${GOVS.map((g) => `<option${g === br.governorate ? " selected" : ""}>${esc(g)}</option>`).join("")}</select></div>
      <div class="full"><label>العنوان</label><input name="address" value="${esc(br.address || "")}"></div>
      <div><label>واتساب الفرع</label><input name="whatsapp" value="${esc(br.whatsapp || "")}" dir="ltr"></div>
      <div><label>الحالة</label><select name="active"><option value="1"${br.active === false ? "" : " selected"}>شغال</option><option value="0"${br.active === false ? " selected" : ""}>مقفول</option></select></div>
      <div class="full" style="display:flex;gap:10px">
        <button class="btn" type="submit">حفظ</button>
        <button class="btn" type="button" id="bcancel" style="background:#8a7f73">رجوع</button>
      </div>
    </form></div>`;
  $("#bcancel").onclick = render;
  $("#ebf").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd.entries());
    body.active = body.active === "1";
    try { await post("/branches/" + br.id, body, "PUT"); await loadAll(); render(); } catch (ex) { alert(ex.message); }
  };
}

/* ----- products ----- */
function imagePicker(prefix, current) {
  return `<div class="full img-field">
    <label>صورة المنتج</label>
    <div class="img-row">
      <div class="img-prev" id="${prefix}Prev">${current ? `<img src="${esc(current)}" alt="">` : '<span class="muted">مفيش صورة</span>'}</div>
      <div class="img-ctrl">
        <input name="img" id="${prefix}Url" placeholder="رابط صورة https://…" value="${current && !String(current).startsWith("data:") ? esc(current) : ""}" dir="ltr">
        <div class="img-btns">
          <label class="mini file">ارفع صورة من جهازك<input type="file" accept="image/*" id="${prefix}File" hidden></label>
          <button class="mini" type="button" id="${prefix}Clear">شيل الصورة</button>
        </div>
        <p class="note">الصورة بتتصغر أوتوماتيك لحجم صغير قبل الحفظ، عشان تتحمل بسرعة.</p>
      </div>
    </div>
  </div>`;
}

function wireImagePicker(prefix, onChange) {
  const url = document.getElementById(prefix + "Url");
  const prev = document.getElementById(prefix + "Prev");
  const file = document.getElementById(prefix + "File");
  let dataUrl = "";
  const paint = (src) => { prev.innerHTML = src ? `<img src="${esc(src)}" alt="">` : '<span class="muted">مفيش صورة</span>'; };
  if (url) url.oninput = () => { dataUrl = ""; paint(url.value.trim()); onChange(url.value.trim()); };
  if (file) file.onchange = () => {
    const f = file.files && file.files[0];
    if (!f) return;
    const img = new Image();
    const rd = new FileReader();
    rd.onload = () => { img.onload = () => {
      const W = 640, H = 480;
      const c = document.createElement("canvas");
      c.width = W; c.height = H;
      const ctx = c.getContext("2d");
      const s = Math.max(W / img.width, H / img.height);
      const w = img.width * s, h = img.height * s;
      ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
      dataUrl = c.toDataURL("image/jpeg", 0.78);
      if (dataUrl.length > 200000) dataUrl = c.toDataURL("image/jpeg", 0.6);
      paint(dataUrl); if (url) url.value = ""; onChange(dataUrl);
    }; img.src = rd.result; };
    rd.readAsDataURL(f);
  };
  const clr = document.getElementById(prefix + "Clear");
  if (clr) clr.onclick = () => { dataUrl = ""; if (url) url.value = ""; paint(""); onChange(""); };
  return () => dataUrl;
}

function productsView() {
  const el = $("#tab");
  el.innerHTML = `
    <div class="panel">
      <h2>إضافة منتج</h2>
      <form id="pf" class="grid2">
        <div><label>اسم المنتج</label><input name="name" required placeholder="مثال: زيت زيتون"></div>
        <div><label>سعر الوحدة (ج.م)</label><input name="price" required inputmode="decimal" placeholder="340"></div>
        <div><label>القسم</label><select name="category">${CATS.map((c) => `<option>${esc(c)}</option>`).join("")}</select></div>
        <div><label>النوع</label><select name="kind"><option>منتج</option><option>خدمة</option></select></div>
        <div><label>وحدة البيع</label><select name="unit"><option>كيلو</option><option>لتر</option><option>قطعة</option></select></div>
        <div><label>الخطوة (الكمية الصغرى)</label><input name="step" value="250" inputmode="numeric" placeholder="50 / 100 / 250"></div>
        <div class="full"><label>وصف قصير (اختياري)</label><input name="desc" placeholder="طماطم بلدي طازة"></div>
        ${imagePicker("new", "")}
        <div class="full"><button class="btn" type="submit">إضافة</button></div>
      </form>
    </div>
    <div class="panel">
      <h2>المنتجات</h2>
      ${PRODUCTS.length ? `<div style="overflow-x:auto"><table><thead><tr><th>صورة</th><th>المنتج</th><th>السعر</th><th>التصنيف</th><th>متاح</th><th></th></tr></thead><tbody>
      ${PRODUCTS.map((p) => `<tr>
        <td>${p.img ? `<img class="timg" src="${esc(p.img)}" alt="" loading="lazy">` : '<span class="muted">—</span>'}</td>
        <td><b>${esc(p.name)}</b><div class="muted">${esc(p.unit || "")}${p.desc ? " · " + esc(p.desc) : ""}</div></td>
        <td>${money(p.price)} ج.م <div class="muted">/ ${esc(p.unit || "")} · خطوة ${esc(p.step || 1)}</div></td>
        <td>${esc(p.category || "")}</td>
        <td><span class="pill ${p.available === false ? "" : "done"}">${p.available === false ? "مقفول" : "متاح"}</span></td>
        <td style="white-space:nowrap">
          <button class="mini" data-edit="${esc(p.id)}">تعديل</button>
          <button class="mini" data-toggle="${esc(p.id)}">${p.available === false ? "تشغيل" : "إيقاف"}</button>
          <button class="mini danger" data-del="${esc(p.id)}">حذف</button>
        </td></tr>`).join("")}
      </tbody></table></div>` : '<div class="empty">مفيش منتجات لسه.</div>'}
    </div>`;

  let newImg = "";
  wireImagePicker("new", (v) => { newImg = v; });
  $("#pf").onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target).entries());
    body.img = newImg || body.img || "";
    try { await post("/products", body); await loadAll(); render(); } catch (ex) { alert(ex.message); }
  };
  el.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
    if (!confirm("تحذف المنتج؟")) return;
    try { await api("/products/" + b.dataset.del, { method: "DELETE" }); await loadAll(); render(); } catch (ex) { alert(ex.message); }
  }));
  el.querySelectorAll("[data-toggle]").forEach((b) => (b.onclick = async () => {
    const p = PRODUCTS.find((x) => x.id === b.dataset.toggle);
    try { await post("/products/" + p.id, { available: p.available === false }, "PUT"); await loadAll(); render(); } catch (ex) { alert(ex.message); }
  }));
  el.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => editProduct(PRODUCTS.find((x) => x.id === b.dataset.edit))));
}

function editProduct(p) {
  const el = $("#tab");
  el.innerHTML = `<div class="panel">
    <h2>تعديل: ${esc(p.name)}</h2>
    <form id="ef" class="grid2">
      <div><label>الاسم</label><input name="name" value="${esc(p.name)}" required></div>
      <div><label>سعر الوحدة (ج.م)</label><input name="price" value="${esc(p.price)}" required inputmode="decimal"></div>
      <div><label>القسم</label><select name="category">${(CATS.includes(p.category) ? CATS : [p.category, ...CATS]).filter(Boolean).map((c) => `<option${c === p.category ? " selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
      <div><label>النوع</label><select name="kind"><option${p.kind === "خدمة" ? "" : " selected"}>منتج</option><option${p.kind === "خدمة" ? " selected" : ""}>خدمة</option></select></div>
      <div><label>وحدة البيع</label><select name="unit">${["كيلو", "لتر", "قطعة"].map((u) => `<option${u === p.unit ? " selected" : ""}>${u}</option>`).join("")}</select></div>
      <div><label>الخطوة</label><input name="step" value="${esc(p.step || 250)}" inputmode="numeric"></div>
      <div class="full"><label>الوصف</label><input name="desc" value="${esc(p.desc || "")}"></div>
      ${imagePicker("edit", p.img || "")}
      <div class="full" style="display:flex;gap:10px">
        <button class="btn" type="submit">حفظ</button>
        <button class="btn" type="button" id="cancel" style="background:#8a7f73">رجوع</button>
      </div>
    </form></div>`;
  let img = null;
  wireImagePicker("edit", (v) => { img = v; });
  $("#cancel").onclick = render;
  $("#ef").onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target).entries());
    if (img !== null) body.img = img;
    try { await post("/products/" + p.id, body, "PUT"); await loadAll(); render(); } catch (ex) { alert(ex.message); }
  };
}

/* ----- settings ----- */
function settingsView() {
  const el = $("#tab");
  el.innerHTML = `<div class="panel">
    <h2>إعدادات المتجر</h2>
    <form id="sf" class="grid2">
      <div><label>اسم المتجر</label><input name="shopName" value="${esc(SETTINGS.shopName || "")}"></div>
      <div><label>رقم واتساب احتياطي (لو فرع مالوش رقم)</label><input name="whatsapp" value="${esc(SETTINGS.whatsapp || "")}" placeholder="201234567890" dir="ltr"></div>
      <div class="full"><label>وصف قصير تحت الاسم</label><input name="tagline" value="${esc(SETTINGS.tagline || "")}"></div>
      <div class="full"><label>شريط إعلان في أول الصفحة</label><input name="announcement" value="${esc(SETTINGS.announcement || "")}"></div>
      <div class="full"><label>رسالة التوصيل (تظهر عند اختيار توصيل)</label><input name="deliveryNote" value="${esc(SETTINGS.deliveryNote || "")}" placeholder="الدليفري هيتواصل معاك على رقمك لتحديد الميعاد."></div>
      <div class="full"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="demo" style="width:auto" ${SETTINGS.demo ? "checked" : ""}> إظهار شارة «نسخة تجريبية» في الموقع</label></div>
      <div class="full"><button class="btn" type="submit">حفظ الإعدادات</button></div>
    </form>
    <p class="note">كل فرع ليه رقم واتساب خاص بيه في تبويب «الفروع». لو مفيش فروع أو الفرع مالوش رقم، الطلب بيروح للرقم اللي فوق. سيب الرقم فاضي وطلبك هيتسجل من غير ما يفتح واتساب.</p>
  </div>`;
  $("#sf").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = { shopName: fd.get("shopName"), tagline: fd.get("tagline"), whatsapp: fd.get("whatsapp"), announcement: fd.get("announcement"), deliveryNote: fd.get("deliveryNote"), demo: fd.get("demo") === "on" };
    try { await post("/settings", body, "PUT"); await loadAll(); render(); } catch (ex) { alert(ex.message); }
  };
}

boot();
