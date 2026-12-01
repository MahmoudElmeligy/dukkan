import { SEED } from "./seed.js";
import { rl, signToken, verifyToken, cookieOf, checkAdminPassword } from "./sec.mjs";

const KEY = "shop:v4";

/* ---------- helpers ---------- */
function json(o, status = 200, headers = {}) {
  return new Response(JSON.stringify(o), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}
const uid = (p) => p + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const clean = (v, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const money = (n) => Math.round(num(n) * 100) / 100;
const wa = (v) => clean(v, 20).replace(/[^\d]/g, "");

function imgValue(v) {
  const s = clean(v, 240000);
  if (!s) return "";
  if (s.startsWith("/img/")) return s.slice(0, 120);
  if (/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(s)) return s;
  if (/^https:\/\/[^\s"'<>\\]{4,480}$/.test(s)) return s;
  return null; // invalid
}

async function load(env) {
  let d = await env.SHOP_DATA.get(KEY, "json");
  if (!d) {
    d = {
      settings: { ...SEED.settings, categories: [...(SEED.settings.categories || [])] },
      branches: [],
      products: SEED.products.map((p) => ({ ...p })),
      orders: [],
    };
    await env.SHOP_DATA.put(KEY, JSON.stringify(d));
  }
  d.settings ||= {};
  d.products ||= [];
  d.orders ||= [];
  if (!Array.isArray(d.branches)) d.branches = [];
  if (!Array.isArray(d.audit)) d.audit = [];
  if (!Array.isArray(d.settings.categories) || !d.settings.categories.length)
    d.settings.categories = ["بقالة", "خضار وفاكهة", "عطارة", "حلويات", "ألبان", "منظفات", "خدمات"];
  return d;
}
const save = (env, d) => env.SHOP_DATA.put(KEY, JSON.stringify(d));

/* ---------- admin audit trail: fixed labels only, no personal data ---------- */
const AUDIT_MAX = 500;
function audit(d, type, what, ok = true, n) {
  d.audit ||= [];
  const now = Date.now();
  const last = d.audit[0];
  if (last && last.type === type && last.what === what && now - Date.parse(last.t) < 60000) return false;
  const e = { t: new Date().toISOString(), type, what };
  if (ok === false) e.ok = false;
  if (Number.isFinite(n)) e.n = n;
  d.audit.unshift(e);
  if (d.audit.length > AUDIT_MAX) d.audit.length = AUDIT_MAX;
  return true;
}


/* ---------- auth ---------- */
const cookie = cookieOf;
const makeToken = (env, d) => signToken(env, "admin", "root", 4, Number(d && d.adminGen) || 0);
async function isAdmin(req, env) {
  return await verifyToken(env, cookie(req, "dk_s"), "admin");
}

/* ---------- public views ---------- */
const publicSettings = (s) => ({
  shopName: s.shopName || "",
  tagline: s.tagline || "",
  announcement: s.announcement || "",
  demo: !!s.demo,
  deliveryNote: s.deliveryNote || "",
  categories: Array.isArray(s.categories) ? s.categories : [],
});
const publicBranch = (b) => ({ id: b.id, name: b.name, governorate: b.governorate, address: b.address });

function orderText(shopName, branch, items, total, customer, fulfilment) {
  const lines = [`طلب جديد من ${shopName || "المتجر"}` + (branch ? ` — ${branch.name}` : "")];
  items.forEach((it) => lines.push(`• ${it.name} — ${it.amountLabel} = ${it.line} ج.م`));
  lines.push(`الإجمالي: ${total} ج.م`);
  lines.push(`الاسم: ${customer.name}`);
  lines.push(`الموبايل: ${customer.phone}`);
  lines.push(fulfilment === "delivery" ? `توصيل — العنوان: ${customer.address}` : "استلام من المحل");
  if (customer.note) lines.push(`ملاحظات: ${customer.note}`);
  if (branch) lines.push(`الفرع: ${branch.name}` + (branch.address ? ` — ${branch.address}` : ""));
  if (fulfilment === "delivery") lines.push("مطلوب: الدليفري يتواصل مع العميل على الرقم اللي فوق.");
  return lines.join("\n");
}

/* ---------- router ---------- */
export default async function core(req, env) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, "") || "/";
  const m = req.method;
  const ip = req.headers.get("cf-connecting-ip") || "local";
  const adminTok = await isAdmin(req, env);
  const adminNow = async () => {
    if (!adminTok) return false;
    const dd = await load(env);
    return adminTok.gen === (Number(dd.adminGen) || 0);
  };
  const MAX_ORDERS = 600;

  try {
    if (path === "/config" && m === "GET") {
      const d = await load(env);
      return json({ ...publicSettings(d.settings), currency: "ج.م" });
    }

    if (path === "/shop" && m === "GET") {
      const d = await load(env);
      const branches = d.branches.filter((b) => b.active !== false).map(publicBranch);
      const products = d.products.filter((p) => p.available !== false);
      return json({ settings: publicSettings(d.settings), branches, products, currency: "ج.م" });
    }

    if (path === "/products" && m === "GET") {
      const d = await load(env);
      const list = d.products.filter((p) => p.available !== false);
      return json({ products: list, count: list.length });
    }

    if (path === "/branches" && m === "GET") {
      const d = await load(env);
      return json({ branches: d.branches.filter((b) => b.active !== false).map(publicBranch) });
    }

    if (path === "/orders" && m === "POST") {
      if (await rl(env, ip + "|order", 12, 3600e3) || await rl(env, "order-all", 300, 3600e3)) return json({ error: "محاولات كتير. جرب بعد شوية." }, 429);
      let b = {};
      try { b = await req.json(); } catch { return json({ error: "الطلب مش مظبوط" }, 400); }
      const name = clean(b.name, 60);
      const phone = wa(b.phone);
      const note = clean(b.note, 300);
      const address = clean(b.address, 200);
      const fulfilment = b.fulfilment === "delivery" ? "delivery" : "pickup";
      if (name.length < 2) return json({ error: "اكتب اسمك" }, 400);
      if (fulfilment === "delivery" && address.length < 6) return json({ error: "اكتب العنوان بالتفصيل عشان الدليفري يوصلك" }, 400);
      if (!/^01\d{9}$/.test(phone)) return json({ error: "رقم الموبايل لازم ١١ رقم ويبدأ بـ ٠١" }, 400);
      if (await rl(env, "order-ph|" + phone, 5, 3600e3)) return json({ error: "محاولات كتير. جرب بعد شوية." }, 429);
      const wanted = Array.isArray(b.items) ? b.items.slice(0, 40) : [];
      if (!wanted.length) return json({ error: "السلة فاضية" }, 400);

      const d = await load(env);
      const branch = b.branchId ? d.branches.find((x) => x.id === b.branchId && x.active !== false) : null;
      if (b.branchId && !branch) return json({ error: "الفرع اللي اخترته مش متاح" }, 400);

      const items = [];
      const seen = new Set();
      for (const w of wanted) {
        if (!w || typeof w.id !== "string" || seen.has(w.id)) continue;
        seen.add(w.id);
        const p = d.products.find((x) => x.id === w.id);
        if (!p || p.available === false) continue;
        const steps = Math.max(1, Math.min(200, Math.round(num(w.steps ?? w.qty) || 1)));
        const step = num(p.step) || 1;
        const base = p.unit === "كيلو" || p.unit === "لتر" ? 1000 : 1;
        const amount = (steps * step) / base;
        const amountLabel = p.unit === "قطعة" ? `${steps * step} قطعة` : `${steps * step} ${p.stepLabel || (p.unit === "لتر" ? "مل" : "جم")}`;
        items.push({ id: p.id, name: p.name, unit: p.unit, price: p.price, steps, amount, amountLabel, line: money(p.price * amount) });
      }
      if (!items.length) return json({ error: "المنتجات اللي في السلة مش متاحة" }, 400);

      const total = money(items.reduce((s, it) => s + it.line, 0));
      if (total > 100000) return json({ error: "الطلب كبير. قسّمه على أكتر من طلب أو كلمنا." }, 400);
      const order = {
        id: uid("o"), at: new Date().toISOString(), name, phone, note, address, fulfilment, items, total, status: "new",
        branchId: branch ? branch.id : "", branchName: branch ? branch.name : "", governorate: branch ? branch.governorate : "",
      };
      d.orders.unshift(order);
      if (d.orders.length > MAX_ORDERS) d.orders.length = MAX_ORDERS;
      await save(env, d);

      return json({
        ok: true,
        id: order.id,
        total,
        branch: branch ? publicBranch(branch) : null,
        whatsapp: (branch && branch.whatsapp) || d.settings.whatsapp || "",
        text: orderText(d.settings.shopName, branch, items, total, { name, phone, note, address }, fulfilment),
        message: "سجلنا طلبك عند الفرع. كمّل على واتساب عشان يتأكد.",
      });
    }

    if (path === "/login" && m === "POST") {
      if (await rl(env, "login-ip|" + ip, 6, 15 * 60e3, true) || await rl(env, "login-all", 40, 3600e3, true)) return json({ error: "محاولات كتير. جرب بعد شوية." }, 429);
      let b = {};
      try { b = await req.json(); } catch {}
      const pass = typeof b.password === "string" ? b.password : "";
      if (!(await checkAdminPassword(env, pass))) {
        try { const df = await load(env); if (audit(df, "login_fail", "admin", false)) await save(env, df); } catch {}
        return json({ error: "كلمة السر غلط" }, 401);
      }
      const dl = await load(env);
      audit(dl, "login_ok", "admin");
      await save(env, dl);
      const token = await makeToken(env, dl);
      return json({ ok: true }, 200, { "set-cookie": `dk_s=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=14400` });
    }

    if (path === "/logout" && m === "POST") {
      try { const d = await load(env); if (audit(d, "logout", "admin")) await save(env, d); } catch {}
      return json({ ok: true }, 200, { "set-cookie": "dk_s=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0" });
    }

    if (path === "/me" && m === "GET") return json({ admin: await adminNow() });

    if (path === "/logout-all" && m === "POST") {
      if (!(await adminNow())) return json({ error: "مش مسموح" }, 401);
      const d = await load(env);
      d.adminGen = (Number(d.adminGen) || 0) + 1;
      audit(d, "logout_all", "admin");
      await save(env, d);
      return json({ ok: true }, 200, { "set-cookie": "dk_s=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0" });
    }

    /* ----- admin only below ----- */
    if (path.startsWith("/") && ["POST", "PUT", "DELETE"].includes(m) && !(await adminNow()) && path !== "/orders")
      return json({ error: "مش مسموح" }, 401);
    if (m === "GET" && !["/config", "/shop", "/products", "/branches", "/me"].includes(path) && !(await adminNow()))
      return json({ error: "مش مسموح" }, 401);

    if (path === "/admin/audit" && m === "GET") {
      const d = await load(env);
      if (audit(d, "read", "audit")) await save(env, d);
      return json({ audit: (d.audit || []).slice(0, 200) });
    }

    if (path === "/admin/products" && m === "GET") {
      const d = await load(env);
      if (audit(d, "read", "products")) await save(env, d);
      return json({ products: d.products });
    }

    if (path === "/products" && m === "POST") {
      const b = await req.json().catch(() => ({}));
      const name = clean(b.name, 80);
      if (name.length < 2) return json({ error: "اسم المنتج قصير" }, 400);
      const img = imgValue(b.img);
      if (img === null) return json({ error: "رابط الصورة لازم يبدأ بـ https أو يكون صورة مرفوعة" }, 400);
      const d = await load(env);
      const p = {
        id: uid("p"),
        name,
        price: money(b.price),
        unit: clean(b.unit, 30) || "قطعة",
        category: clean(b.category, 30) || "عام",
        desc: clean(b.desc, 200),
        unit: ["كيلو", "لتر", "قطعة"].includes(b.unit) ? b.unit : "كيلو",
        step: Math.max(1, Math.min(1000, Math.round(num(b.step) || 250))),
        stepLabel: clean(b.stepLabel, 10) || "جم",
        kind: b.kind === "خدمة" ? "خدمة" : "منتج",
        img: img || "",
        available: b.available !== false,
      };
      d.products.unshift(p);
      audit(d, "create", "product");
      await save(env, d);
      return json({ ok: true, product: p });
    }

    if (path.startsWith("/products/") && (m === "PUT" || m === "DELETE")) {
      const id = path.split("/")[2];
      const d = await load(env);
      const i = d.products.findIndex((p) => p.id === id);
      if (i < 0) return json({ error: "المنتج مش موجود" }, 404);
      if (m === "DELETE") {
        d.products.splice(i, 1);
        audit(d, "delete", "product");
        await save(env, d);
        return json({ ok: true });
      }
      const b = await req.json().catch(() => ({}));
      const p = d.products[i];
      let img = p.img;
      if (b.img !== undefined) {
        const v = imgValue(b.img);
        if (v === null) return json({ error: "رابط الصورة لازم يبدأ بـ https أو يكون صورة مرفوعة" }, 400);
        img = v;
      }
      d.products[i] = {
        ...p,
        name: b.name !== undefined ? clean(b.name, 80) || p.name : p.name,
        price: b.price !== undefined ? money(b.price) : p.price,
        unit: b.unit !== undefined ? clean(b.unit, 30) : p.unit,
        category: b.category !== undefined ? clean(b.category, 30) : p.category,
        desc: b.desc !== undefined ? clean(b.desc, 200) : p.desc,
        unit: b.unit !== undefined && ["كيلو", "لتر", "قطعة"].includes(b.unit) ? b.unit : p.unit,
        step: b.step !== undefined ? Math.max(1, Math.min(1000, Math.round(num(b.step) || 1))) : p.step,
        stepLabel: b.stepLabel !== undefined ? clean(b.stepLabel, 10) : p.stepLabel,
        kind: b.kind !== undefined ? (b.kind === "خدمة" ? "خدمة" : "منتج") : p.kind,
        img,
        available: b.available !== undefined ? !!b.available : p.available,
      };
      audit(d, "edit", "product");
      await save(env, d);
      return json({ ok: true, product: d.products[i] });
    }

    /* ----- categories ----- */
    if (path === "/categories" && m === "POST") {
      const b = await req.json().catch(() => ({}));
      const name = clean(b.name, 30);
      if (name.length < 2) return json({ error: "اسم القسم قصير" }, 400);
      const d = await load(env);
      if (d.settings.categories.includes(name)) return json({ error: "القسم موجود بالفعل" }, 400);
      d.settings.categories.push(name);
      audit(d, "create", "category");
      await save(env, d);
      return json({ ok: true, categories: d.settings.categories });
    }

    if (path.startsWith("/categories/") && (m === "PUT" || m === "DELETE")) {
      const oldName = decodeURIComponent(path.split("/")[2] || "");
      const d = await load(env);
      const i = d.settings.categories.indexOf(oldName);
      if (i < 0) return json({ error: "القسم مش موجود" }, 404);
      if (m === "DELETE") {
        const used = d.products.filter((p) => p.category === oldName).length;
        if (used) return json({ error: `فيه ${used} صنف في القسم ده. انقلهم لقسم تاني أو امسحهم الأول.` }, 400);
        d.settings.categories.splice(i, 1);
        audit(d, "delete", "category");
        await save(env, d);
        return json({ ok: true, categories: d.settings.categories });
      }
      const b = await req.json().catch(() => ({}));
      const name = clean(b.name, 30);
      if (name.length < 2) return json({ error: "اسم القسم قصير" }, 400);
      if (name !== oldName && d.settings.categories.includes(name)) return json({ error: "فيه قسم بنفس الاسم" }, 400);
      d.settings.categories[i] = name;
      d.products.forEach((p) => { if (p.category === oldName) p.category = name; });
      audit(d, "edit", "category");
      await save(env, d);
      return json({ ok: true, categories: d.settings.categories });
    }

    /* ----- branches ----- */
    if (path === "/admin/branches" && m === "GET") {
      const d = await load(env);
      if (audit(d, "read", "branches")) await save(env, d);
      const counts = {};
      d.orders.forEach((o) => { if (o.branchId) counts[o.branchId] = (counts[o.branchId] || 0) + 1; });
      return json({ branches: d.branches.map((b) => ({ ...b, orders: counts[b.id] || 0 })) });
    }

    if (path === "/branches" && m === "POST") {
      const b = await req.json().catch(() => ({}));
      const name = clean(b.name, 60);
      const gov = clean(b.governorate, 40);
      if (name.length < 2) return json({ error: "اسم الفرع قصير" }, 400);
      if (gov.length < 2) return json({ error: "اكتب المحافظة" }, 400);
      const number = wa(b.whatsapp);
      if (number && (number.length < 8 || number.length > 15)) return json({ error: "رقم واتساب الفرع لازم بالكود الدولي، مثلا 201234567890" }, 400);
      const d = await load(env);
      const branch = { id: uid("b"), name, governorate: gov, address: clean(b.address, 160), whatsapp: number, active: b.active !== false };
      d.branches.push(branch);
      audit(d, "create", "branch");
      await save(env, d);
      return json({ ok: true, branch });
    }

    if (path.startsWith("/branches/") && (m === "PUT" || m === "DELETE")) {
      const id = path.split("/")[2];
      const d = await load(env);
      const i = d.branches.findIndex((b) => b.id === id);
      if (i < 0) return json({ error: "الفرع مش موجود" }, 404);
      if (m === "DELETE") {
        d.branches.splice(i, 1);
        audit(d, "delete", "branch");
        await save(env, d);
        return json({ ok: true });
      }
      const b = await req.json().catch(() => ({}));
      const br = d.branches[i];
      let number = br.whatsapp;
      if (b.whatsapp !== undefined) {
        number = wa(b.whatsapp);
        if (number && (number.length < 8 || number.length > 15)) return json({ error: "رقم واتساب الفرع لازم بالكود الدولي" }, 400);
      }
      d.branches[i] = {
        ...br,
        name: b.name !== undefined ? clean(b.name, 60) || br.name : br.name,
        governorate: b.governorate !== undefined ? clean(b.governorate, 40) || br.governorate : br.governorate,
        address: b.address !== undefined ? clean(b.address, 160) : br.address,
        whatsapp: number,
        active: b.active !== undefined ? !!b.active : br.active,
      };
      audit(d, "edit", "branch");
      await save(env, d);
      return json({ ok: true, branch: d.branches[i] });
    }

    if (path === "/orders" && m === "GET") {
      const d = await load(env);
      if (audit(d, "read", "orders")) await save(env, d);
      const br = url.searchParams.get("branch");
      const list = br ? d.orders.filter((o) => o.branchId === br) : d.orders;
      return json({ orders: list });
    }

    if (path.startsWith("/orders/") && (m === "PUT" || m === "DELETE")) {
      const id = path.split("/")[2];
      const d = await load(env);
      const i = d.orders.findIndex((o) => o.id === id);
      if (i < 0) return json({ error: "الطلب مش موجود" }, 404);
      if (m === "DELETE") {
        d.orders.splice(i, 1);
        audit(d, "delete", "order");
        await save(env, d);
        return json({ ok: true });
      }
      const b = await req.json().catch(() => ({}));
      if (["new", "done", "cancel"].includes(b.status)) d.orders[i].status = b.status;
      audit(d, "edit", "order");
      await save(env, d);
      return json({ ok: true, order: d.orders[i] });
    }

    if (path === "/settings" && m === "GET") {
      const d = await load(env);
      if (audit(d, "read", "settings")) await save(env, d);
      return json({ settings: d.settings });
    }

    if (path === "/settings" && m === "PUT") {
      const b = await req.json().catch(() => ({}));
      const d = await load(env);
      const s = d.settings;
      if (b.shopName !== undefined) s.shopName = clean(b.shopName, 60);
      if (b.tagline !== undefined) s.tagline = clean(b.tagline, 120);
      if (b.announcement !== undefined) s.announcement = clean(b.announcement, 160);
      if (b.whatsapp !== undefined) {
        const w = wa(b.whatsapp);
        if (w && (w.length < 8 || w.length > 15)) return json({ error: "رقم الواتساب لازم يكون بالكود الدولي، مثلا 201234567890" }, 400);
        s.whatsapp = w;
      }
      if (b.deliveryNote !== undefined) s.deliveryNote = clean(b.deliveryNote, 200);
      if (Array.isArray(b.categories)) s.categories = b.categories.map((c) => clean(c, 30)).filter(Boolean).slice(0, 40);
      if (b.demo !== undefined) s.demo = !!b.demo;
      audit(d, "settings", "shop");
      await save(env, d);
      return json({ ok: true, settings: s });
    }

    return json({ error: "مش موجود" }, 404);
  } catch (e) {
    return json({ error: "حصلت مشكلة في السيرفر" }, 500);
  }
}
