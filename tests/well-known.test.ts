// /.well-known/ must never answer with the app page (or the HTML 404 page). A personal agent refuses /.well-known/poppy.json if
// /.well-known/oauth-protected-resource is not a 404 or JSON (Poppy spec 3.2).
import { readFileSync } from "node:fs";
import { expect, test } from "bun:test";
// @ts-ignore -- plain JS Pages Function
import { onRequest } from "../functions/_middleware.js";

const SHELL = "<!doctype html><html><body><div id=\"root\"></div></body></html>";
const html = () => new Response(SHELL, { headers: { "content-type": "text/html; charset=utf-8" } });
const json = () => new Response("{}", { headers: { "content-type": "application/json" } });
const run = (url: string, next: () => Response) => onRequest({ request: new Request(url), next: async () => next() });

test("an unknown /.well-known/ path is a real 404, not the app page", async () => {
  const res = await run("https://jarvising.com/.well-known/oauth-protected-resource", html);
  expect(res.status).toBe(404);
  expect(res.headers.get("content-type")).not.toContain("text/html");
});

test("a real /.well-known/ file passes through", async () => {
  const res = await run("https://jarvising.com/.well-known/poppy.json", json);
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toBe("application/json");
});

test("other paths keep the status and page Pages gives them", async () => {
  const res = await run("https://jarvising.com/nonexistent", () => new Response(SHELL, { status: 404, headers: { "content-type": "text/html; charset=utf-8" } }));
  expect(res.status).toBe(404);
  expect(await res.text()).toBe(SHELL);
});

// Without a 404.html at the site root, Pages serves the homepage with a 200 for every unknown path.
test("the site ships a 404 page that search engines leave out", () => {
  expect(readFileSync("public/404.html", "utf8")).toContain('<meta name="robots" content="noindex">');
});

test("non-canonical hosts still redirect", async () => {
  const res = await run("https://www.jarvising.com/.well-known/poppy.json", json);
  expect(res.status).toBe(301);
});
