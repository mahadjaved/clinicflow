/** The API plus the built website, for production. In development Vite serves the website. */
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { compress } from "hono/compress";

export function createSite(api: Hono<any, any, any>, dist: string, publicUrl: string) {
  const site = new Hono();
  const csp = [
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "font-src https://fonts.gstatic.com",
    "img-src 'self' data: https:", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join("; ");

  site.use(compress());
  site.route("/", api);
  site.all("/api/*", (c) => c.json({ error: "Not found." }, 404));
  site.use(async (c, next) => {
    c.header("Content-Security-Policy", csp);
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Referrer-Policy", "strict-origin-when-cross-origin");
    if (publicUrl.startsWith("https:")) c.header("Strict-Transport-Security", "max-age=31536000");
    // File names in /assets change with their content, so they can be kept forever.
    c.header("Cache-Control", c.req.path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache");
    await next();
    if (c.res.status === 404) c.res.headers.set("Cache-Control", "no-cache");
  });
  site.get("*", serveStatic({ root: dist }));
  site.get("/assets/*", (c) => c.notFound());
  site.get("*", serveStatic({ root: dist, path: "index.html" }));
  return site;
}
