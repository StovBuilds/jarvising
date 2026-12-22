// Our own servers skip the usage count, so a check run from them never reaches it. This calls a tool as anyone else would,
// with stand-ins for the bindings the live jarvising.com has.
import { test, expect } from 'bun:test';
import { onRequest } from '../functions/mcp';

test('a tool call from an outside visitor is answered and counted once, without the IP or user agent', async () => {
  const O = 'https://jarvising.com', rows: unknown[][] = [];
  const index = { version: 1, postings: {}, site: { origin: O, title: 'Test', description: 'Test.' }, built: '2026-12-22', pages: [{ path: '/', title: 'Home', description: '', url: O + '/', section: 'home', updated: null, headings: [], markdown: null, fields: {}, text: 'Hello' }] };
  const env = {
    SITE_URL: O, ASSETS: { fetch: async () => Response.json(index) },
    SITE_EVENTS: { prepare: () => ({ bind: (...values: unknown[]) => ({ run: async () => { rows.push(values); } }) }) },
  };
  const visit = async (ip: string) => {
    const request = new Request(`${O}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', 'CF-Connecting-IP': ip, 'cf-ipcountry': 'GB', 'user-agent': 'Claude-User' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_pages', arguments: {} } }) });
    const res: Response = await onRequest({ request, env: env as never, waitUntil() {} });
    return await res.json() as { result?: { structuredContent?: { total: number } } };
  };
  expect((await visit('203.0.113.9')).result?.structuredContent?.total).toBe(1);
  expect(rows.length).toBe(1);
  expect(rows[0].slice(1)).toEqual(['mcp_call', '/mcp', 'GB', JSON.stringify({ tool: 'list_pages', client: 'claude', error: false })]);
  await visit('65.21.52.116');
  expect(rows.length).toBe(1); // our own calls are not counted
});
