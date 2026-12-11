import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("federação IFC, norte, posicionamento e restauração do trabalho", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, "showSaveFilePicker", { value: undefined });
  });
  await page.goto("http://localhost:3000");
  const input = page.locator('input[accept=".ifc"]');
  const projectInput = page.locator('input[accept=".fastifc,.ifcflow"]');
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
  await page.getByRole("button", { name: "Selecionar modelo A.ifc" }).click();
  await page.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.5);
  await expect(page.locator(".eyebrow")).toHaveText("ELEMENTO SELECIONADO");
  await page.getByRole("button", { name: "Selecionar modelo A.ifc" }).click();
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

  await input.setInputFiles([
    second,
    { ...first, name: "C.ifc", buffer: Buffer.from(source) },
  ]);
  await expect(page.locator(".model-list button")).toHaveCount(3, {
    timeout: 45_000,
  });
  await expect(page.locator(".model-badge")).toContainText("3 elementos");
  await expect(page.locator(".dimension:not(.live)")).toHaveCount(1);
  const north = page.getByRole("dialog", { name: "Alinhamento dos nortes" });
  await expect(north).toContainText("Rotação aplicada de 90°");
  await expect(north).toContainText("Norte não informado no IFC");
  await north
    .getByRole("button", { name: "Fechar revisão", exact: true })
    .click();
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

  await page.getByLabel("Cor do modelo", { exact: true }).fill("#0000ff");
  await page.getByRole("button", { name: "Selecionar modelo A.ifc", exact: true }).click();
  await page.getByRole("button", { name: "Aplicar cor", exact: true }).click();
  await page.getByRole("button", { name: "Restaurar cores IFC" }).click();
  await expect(page.locator(".model-color-swatch")).toHaveCount(1);
  await page.getByRole("button", { name: "Aplicar cor", exact: true }).click();
  await expect(page.locator(".model-color-swatch")).toHaveCount(2);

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
  await page.screenshot({ path: "screenshot-model-colors.png" });
  const saved = info.outputPath("trabalho.fastifc");
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salvar trabalho" }).click();
  await page.getByLabel("Nome do arquivo").fill("Projeto coordenado");
  await page.getByRole("button", { name: "Baixar trabalho" }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe("Projeto coordenado.fastifc");
  await download.saveAs(saved);
  const raw = await readFile(saved);
  const header = JSON.parse(raw.toString("utf8", 8, 8 + raw.readUInt32BE(4)));
  expect(
    header.models[0].pose.anchor.some(
      (coordinate: number) => Math.abs(coordinate) > 0.01,
    ),
  ).toBe(true);
  expect(header.settings.measurements).toHaveLength(1);
  expect(header.models.map((m) => m.color)).toEqual(["#ff0000", "#0000ff", undefined]);

  await page.reload();
  // Legacy extension remains accepted after the product rename.
  await projectInput.setInputFiles({ name: "legado.ifcflow", mimeType: "application/octet-stream", buffer: raw });
  await expect(page.locator(".model-list button")).toHaveCount(3, {
    timeout: 45_000,
  });
  await expect(page.locator(".dimension:not(.live)")).toHaveCount(1, { timeout: 15_000 });
  await expect(page.locator(".cut-badge")).toContainText("75%");
  await expect(page.locator(".model-color-swatch")).toHaveCount(2);
  expect(
    await toolbar.evaluate((element) => getComputedStyle(element).top),
  ).toBe(originalTop);
  await page
    .getByRole("button", { name: "Selecionar modelo B.ifc", exact: true })
    .click();
  await expect(page.getByLabel("Cor do modelo", { exact: true })).toHaveValue("#0000ff");
  await expect(page.getByRole("spinbutton", { name: "Posição X" })).toHaveValue("10");
  await expect(page.getByRole("spinbutton", { name: "Rotação do modelo" })).toHaveValue("90");
  await page
    .getByRole("button", { name: "Ocultar modelo", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Mostrar modelo", exact: true }),
  ).toBeVisible();
  await projectInput.setInputFiles({
    name: "danificado.fastifc",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("inválido"),
  });
  await expect(page.locator(".toast")).toContainText("Não foi possível abrir");
  await expect(page.locator(".model-list button")).toHaveCount(3);
  expect(errors).toEqual([]);
});

test("o IFC ativo muda pela árvore e a janela 3D seleciona apenas seus elementos", async ({
  page,
}) => {
  await page.goto("http://localhost:3000");
  const buffer = await readFile("tests/cube.ifc");
  await page
    .locator('input[accept=".ifc"]')
    .setInputFiles(
      ["A.ifc", "B.ifc"].map((name) => ({
        name,
        mimeType: "application/octet-stream",
        buffer,
      })),
    );
  const first = page.getByRole("button", { name: "Selecionar modelo A.ifc" });
  const second = page.getByRole("button", { name: "Selecionar modelo B.ifc" });
  await second.click({ timeout: 30_000 });
  await page
    .getByRole("button", { name: "Ocultar modelo", exact: true })
    .click();
  const canvas = (await page.locator(".viewport").boundingBox())!;
  await page.mouse.click(
    canvas.x + canvas.width / 2,
    canvas.y + canvas.height / 2,
  );
  await expect(page.locator(".toast")).toContainText(
    "ative o modelo na estrutura",
  );
  await expect(second).toHaveAttribute("aria-pressed", "true");
  await first.click();
  await page.mouse.click(
    canvas.x + canvas.width / 2,
    canvas.y + canvas.height / 2,
  );
  await expect(page.locator(".eyebrow")).toHaveText("ELEMENTO SELECIONADO");
  await expect(first).toHaveAttribute("aria-pressed", "true");
});

test("MapConversion usa norte de grade apenas quando o EPSG é comum", async ({
  page,
}) => {
  await page.goto("http://localhost:3000");
  const source = await readFile("tests/millimeters.ifc", "utf8");
  const fixture = (name: string, epsg: string, direction: string) => ({
    name,
    mimeType: "application/octet-stream",
    buffer: Buffer.from(
      source.replace(
        "ENDSEC;\nEND-ISO",
        `#400=IFCPROJECTEDCRS('EPSG:${epsg}',$,$,$,$,$,$);\n#401=IFCMAPCONVERSION(#10,#400,0.,0.,0.,${direction},1.);\nENDSEC;\nEND-ISO`,
      ),
    ),
  });
  await page.getByRole("button", { name: "Opções de importação" }).click();
  await page
    .getByRole("checkbox", { name: "Alinhar pelo norte do IFC" })
    .check();
  await page.getByRole("button", { name: "Opções de importação" }).click();
  await page
    .locator('input[accept=".ifc"]')
    .setInputFiles([
      fixture("Grade A.ifc", "31983", "1.,0."),
      fixture("Grade B.ifc", "31983", "0.,1."),
      fixture("Outra grade.ifc", "31982", "0.,1."),
    ]);
  const report = page.getByRole("dialog", { name: "Alinhamento dos nortes" });
  const rows = report.getByRole("listitem");
  await expect(rows.filter({ hasText: "Grade B.ifc" })).toContainText(
    "Rotação aplicada de 90°",
    { timeout: 30_000 },
  );
  await expect(rows.filter({ hasText: "Grade B.ifc" })).toContainText(
    "EPSG:31983",
  );
  await expect(rows.filter({ hasText: "Outra grade.ifc" })).toContainText(
    "Sem referência de norte compatível",
  );
});
