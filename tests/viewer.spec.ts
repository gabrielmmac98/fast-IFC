import { test, expect } from "@playwright/test";
test("navegação, corte, seleção, privacidade e responsividade", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://localhost:3000");
  await expect(
    page.getByRole("heading", { name: "Novo trabalho", level: 1, exact: true }),
  ).toBeVisible();
  await expect(page.locator(".viewport canvas")).toBeVisible();
  await expect(page.getByText("Nenhum modelo aberto")).toBeVisible();
  await expect(page.locator(".model-badge")).toContainText("0 elementos");
  await page.locator('input[accept=".ifc"]').setInputFiles("tests/cube.ifc");
  await expect(page.locator("h1")).toHaveText("cube");
  await page.screenshot({ path: "test-results/screenshot-desktop.png" });
  await page
    .getByRole("button", { name: "Planos de corte (C)", exact: true })
    .click();
  await page.getByRole("switch").click();
  await page.getByRole("slider", { name: "Posição do corte" }).fill("35");
  await expect(page.locator(".cut-badge")).toContainText("35%");
  await page.getByRole("button", { name: "Remover corte" }).click();
  await expect(page.locator(".cut-badge")).toHaveCount(0);
  await page.getByRole("button", { name: "Ocultar Terreo" }).click();
  await expect(
    page.getByRole("button", { name: "Mostrar Terreo" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Mostrar Terreo" }).click();
  await page.getByRole("button", { name: "Propriedades", exact: true }).click();
  await page.locator(".floor-label").filter({ hasText: "Terreo" }).click();
  await page.locator(".category").first().click();
  await expect(page.locator(".eyebrow")).toHaveText("ELEMENTO SELECIONADO");
  await page.getByRole("button", { name: "Medir distância (M)" }).click();
  await expect(page.locator(".mode-hint")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".mode-hint")).toHaveCount(0);
  await page.getByRole("button", { name: "Ajuda", exact: true }).click();
  await expect(page.locator(".help-modal")).toBeVisible();
  await page.getByRole("button", { name: "Vamos explorar" }).click();
  await expect(page.locator(".help-modal")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/screenshot-mobile.png" });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
  expect(errors).toEqual([]);
});
test("importa IFC2X3 real em worker e mede uma superfície", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://localhost:3000");
  await page.locator('input[accept=".ifc"]').setInputFiles("tests/cube.ifc");
  await expect(
    page.getByRole("heading", { name: "cube", level: 1, exact: true }),
  ).toBeVisible({ timeout: 30000 });
  await expect(page.locator(".version")).toHaveText("IFC2X3");
  await expect(page.locator(".model-badge")).toContainText("1 elementos");
  await page.getByRole("button", { name: "Medir distância (M)" }).click();
  const box = await page.locator(".viewport").boundingBox();
  if (!box) throw Error("viewport missing");
  await page.mouse.click(box.x + box.width * 0.48, box.y + box.height * 0.5);
  await page.mouse.click(box.x + box.width * 0.53, box.y + box.height * 0.5);
  await expect(page.locator(".measurement")).toHaveCount(1);
  expect(errors).toEqual([]);
});
test("IFC4 em milímetros e erro de importação preservando o modelo", async ({
  page,
}) => {
  await page.goto("http://localhost:3000");
  await page
    .locator('input[accept=".ifc"]')
    .setInputFiles("tests/millimeters.ifc");
  await expect(page.locator("h1")).toHaveText("millimeters", {
    timeout: 30000,
  });
  await expect(page.locator(".version")).toHaveText("IFC4");
  await page.locator(".floor-label").filter({ hasText: "Terreo" }).click();
  await page.locator(".category").first().click();
  await expect(page.locator("dl").last()).toContainText("4.00");
  await expect(page.locator("dl").last()).toContainText("3.00");
  await page
    .locator('input[accept=".ifc"]')
    .setInputFiles({
      name: "invalido.ifc",
      mimeType: "text/plain",
      buffer: Buffer.from("arquivo invalido"),
    });
  await expect(page.locator(".toast")).toContainText("Não foi possível abrir", {
    timeout: 30000,
  });
  await expect(page.locator("h1")).toHaveText("millimeters");
});
