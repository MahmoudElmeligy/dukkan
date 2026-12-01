import core from "./core.mjs";
import { secure, buildCsp, Limiter } from "./sec.mjs";

const inner = {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) return core(req, env, ctx);
    const res = await env.ASSETS.fetch(req);
    if (res.status !== 404) return res;
    if (!/\.[a-z0-9]+$/i.test(url.pathname)) {
      const alt = new URL(req.url);
      alt.pathname = url.pathname.replace(/\/$/, "") + ".html";
      const r2 = await env.ASSETS.fetch(new Request(alt.toString(), req));
      if (r2.status !== 404) return r2;
    }
    return res;
  },
};

// admin product forms send an uploaded image as a data URL (up to ~240 KB)
export default secure(inner, {
  csp: buildCsp([]),
  maxBody: 30000,
  bodyFor: (path, method) => (/^\/api\/products(\/|$)/.test(path) && method !== "GET" ? 400000 : 30000),
});
export { Limiter };
