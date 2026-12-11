import { chromium, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const app = spawn(process.execPath, [fileURLToPath(new URL('../delivery/Fast-IFC-Local-v2.5.1/iniciar.mjs', import.meta.url)), '--no-open'], { stdio: ['ignore', 'pipe', 'inherit'] });
let browser;
try {
  const url = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error('Servidor local nao iniciou.')), 10000);
    app.once('error', err => { clearTimeout(timeout); reject(err); });
    app.once('exit', code => { clearTimeout(timeout); reject(Error(`Servidor encerrou: ${code}`)); });
    app.stdout.on('data', chunk => { const match = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/); if (match) { clearTimeout(timeout); resolve(match[0]); } });
  });
  browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  const external = [], errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => { if (new URL(route.request().url()).hostname !== '127.0.0.1') { external.push(route.request().url()); return route.abort(); } return route.continue(); });
  await page.goto(url);
  await expect(page.locator('h1')).toHaveText('Novo trabalho');
  await page.locator('input[accept=".ifc"]').setInputFiles(fileURLToPath(new URL('../tests/millimeters.ifc', import.meta.url)));
  await expect(page.locator('h1')).toHaveText('millimeters', { timeout: 30000 });
  await expect(page.locator('.version')).toHaveText('IFC4');
  await page.getByRole('button', { name: 'Medir distância (M)' }).click();
  const box = await page.locator('.viewport').boundingBox();
  await page.mouse.click(box.x + box.width * .48, box.y + box.height * .5);
  await page.mouse.click(box.x + box.width * .53, box.y + box.height * .5);
  await expect(page.locator('.measurement')).toHaveCount(1);
  await page.getByRole('button', { name: 'Planos de corte (C)', exact: true }).click();
  await page.getByRole('switch').click();
  await page.getByRole('slider', { name: 'Posição do corte' }).fill('50');
  await expect(page.locator('.cut-badge')).toContainText('50%');
  assert.deepEqual(external, [], 'O pacote local deve funcionar sem requisicoes externas.');
  assert.deepEqual(errors, [], 'Erros no navegador.');
  await expect(page.locator('.dimension:not(.live)')).toHaveCount(1);
  await expect(page.locator('.dimension-value')).toContainText(' m');
  console.log('OK: pacote de producao local, sem acesso externo, importacao IFC4, medicao e corte.');
} finally {
  await browser?.close();
  app.kill();
  await once(app, 'exit').catch(() => {});
}
