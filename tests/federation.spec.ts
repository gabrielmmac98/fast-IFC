import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("federação IFC, norte, posicionamento e restauração do trabalho", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://localhost:3000");
  const input = page.locator('input[accept=".ifc"]');
  const projectInput = page.locator('input[accept=".ifcflow"]');
  const source = await readFile("tests/cube.ifc", "utf8");
  const withNorth = (name: string, direction: string) => ({
    name,
    mimeType: "application/octet-stream",
    buffer: Buffer.from(
      source
        .replace("#9,$);", "#9,#40);")
        .replace(
          "ENDSEC;\nEND-ISO",
          `#40=IFCDIRECTION((${direction}));\nENDSEC;\nEND-ISO`,
        ),
    ),
  });
  const first = withNorth("A.ifc", "0.,1.");
  const second = withNorth("B.ifc", "1.,0.");
  await page.getByRole("button", { name: "Opções de importação" }).click();
  await page
    .getByRole("checkbox", { name: "Alinhar pelo norte do IFC" })
    .check();
  await page.getByRole("button", { name: "Opções de importação" }).click();
  await input.setInputFiles(first);
  await expect(page.locator("h1")).toHaveText("A", { timeout: 30_000 });

  // Whole-model picking and ordinary measurement both use the primary viewport.
  const area = (await page.locator(".viewport").boundingBox())!;
  await page.getByRole("button", { name: "Selecionar modelo inteiro" }).click();
  await page.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.5);
  await expect(page.locator(".placement-panel")).toContainText("A.ifc");
  await page.getByRole("button", { name: "Definir âncora" }).click();
  await page.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.5);
  await expect(page.locator(".model-anchor")).toHaveCount(1);
  await page.getByRole("button", { name: "Medir distância (M)" }).click();
  await page.mouse.click(
    area.x + area.width * 0.48,
    area.y + area.height * 0.5,
  );
  await page.mouse.click(
    area.x + area.width * 0.53,
    area.y + area.height * 0.5,
  );
  await expect(page.locator(".dimension:not(.live)")).toHaveCount(1);

  await input.setInputFiles([second, { ...first, name: "C.ifc" }]);
  await expect(page.locator(".model-list button")).toHaveCount(3, {
    timeout: 45_000,
  });
  await expect(page.locator(".model-badge")).toContainText("3 elementos");
  await expect(page.locator(".dimension:not(.live)")).toHaveCount(1);
  await page
    .getByRole("button", { name: "Selecionar modelo B.ifc", exact: true })
    .click();
  await expect(
    page.getByRole("spinbutton", { name: "Rotação do modelo" }),
  ).toHaveValue("90");
  await page.getByRole("spinbutton", { name: "Posição X" }).fill("10");
  await page.getByRole("button", { name: "Aplicar posição e rotação" }).click();
  await expect(page.getByRole("spinbutton", { name: "Posição X" })).toHaveValue(
    "10",
  );

  const grip = page.getByRole("button", { name: "Mover barra de ferramentas" });
  const toolbar = page.locator(".floating-toolbar");
  const originalGrip = (await grip.boundingBox())!;
  const x = originalGrip.x + originalGrip.width / 2;
  const y = originalGrip.y + originalGrip.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 24, y + 52, { steps: 4 });
  await page.mouse.up();
  expect((await grip.boundingBox())!.y).toBeGreaterThan(originalGrip.y + 20);
  const originalTop = await toolbar.evaluate(
    (element) => getComputedStyle(element).top,
  );
  await page.getByRole("button", { name: "Planos de corte (C)" }).click();
  await page.getByRole("switch").click();
  await page.getByRole("slider", { name: "Posição do corte" }).fill("75");
  const saved = info.outputPath("trabalho.ifcflow");
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salvar trabalho" }).click();
  await (await pending).saveAs(saved);
  const raw = await readFile(saved);
  const header = JSON.parse(raw.toString("utf8", 8, 8 + raw.readUInt32BE(4)));
  expect(header.models[0].pose.anchor.some((coordinate: number) => Math.abs(coordinate) > .01)).toBe(true);
  expect(header.settings.measurements).toHaveLength(1);

  await page.reload();
  await projectInput.setInputFiles(saved);
  await expect(page.locator(".model-list button")).toHaveCount(3, {
    timeout: 45_000,
  });
  await expect(page.locator(".dimension:not(.live)")).toHaveCount(1);
  await expect(page.locator(".cut-badge")).toContainText("75%");
  expect(
    await toolbar.evaluate((element) => getComputedStyle(element).top),
  ).toBe(originalTop);
  await page
    .getByRole("button", { name: "Selecionar modelo B.ifc", exact: true })
    .click();
  await expect(page.getByRole("spinbutton", { name: "Posição X" })).toHaveValue(
    "10",
  );
  await expect(
    page.getByRole("spinbutton", { name: "Rotação do modelo" }),
  ).toHaveValue("90");
  await page
    .getByRole("button", { name: "Ocultar modelo", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Mostrar modelo", exact: true }),
  ).toBeVisible();
  await projectInput.setInputFiles({
    name: "danificado.ifcflow",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("inválido"),
  });
  await expect(page.locator(".toast")).toContainText("Não foi possível abrir");
  await expect(page.locator(".model-list button")).toHaveCount(3);
  expect(errors).toEqual([]);
});
