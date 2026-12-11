import { test, expect } from '@playwright/test';

test('aceita o domínio da prévia e mantém outros domínios bloqueados', async ({ request }) => {
  const headers = {
    Host: '19390e197bc4819198c21c291bc8193e--3000--preview.chatgpt.site',
  };
  const page = await request.get('http://localhost:3000/', { headers });
  expect(page.status()).toBe(200);
  expect(await page.text()).toContain('IFC Flow');

  const wasm = await request.get('http://localhost:3000/web-ifc.wasm', { headers });
  expect(wasm.status()).toBe(200);
  expect(wasm.headers()['content-type']).toContain('application/wasm');

  const denied = await request.get('http://localhost:3000/', {
    headers: { Host: 'untrusted.example' },
  });
  expect(denied.status()).toBe(403);
});
