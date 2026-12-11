import { expect, test } from "@playwright/test";

test("a janela aprova o fechamento após cancelar, descartar ou salvar explicitamente", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.assign(window, {
      closeCount: 0,
      pickerResult: "",
      ifcFlowWindowReady: async () => {},
      ifcFlowApproveClose: async () => {
        (window as any).closeCount++;
      },
      chooseIFCFlowSaveFile: async (_name: string) =>
        (window as any).pickerResult,
    });
  });
  await page.goto("http://localhost:3000");
  const close = () =>
    page.evaluate(() =>
      window.dispatchEvent(new Event("ifcflow-close-request")),
    );
  const count = () => page.evaluate(() => (window as any).closeCount as number);
  await close();
  await expect.poll(count).toBe(1);

  await page.locator('input[accept=".ifc"]').setInputFiles("tests/cube.ifc");
  await expect(page.locator("h1")).toHaveText("cube", { timeout: 20_000 });
  await close();
  const dialog = page.getByRole("alertdialog", {
    name: "Salvar antes de sair?",
  });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(dialog).toHaveCount(0);
  expect(await count()).toBe(1);

  await close();
  await dialog.getByRole("button", { name: "Salvar e sair" }).click();
  await expect(
    dialog.getByRole("button", { name: "Salvar e sair" }),
  ).toBeEnabled();
  expect(await count()).toBe(1);
  await dialog.getByRole("button", { name: "Sair sem salvar" }).click();
  await expect.poll(count).toBe(2);
  await dialog.getByRole("button", { name: "Cancelar" }).click();

  await page.route("**/__ifcflow_save", (route) => {
    expect(route.request().headers()["x-ifcflow-save"]).toBe("selected-file");
    expect(route.request().postDataBuffer()?.subarray(0, 4).toString()).toBe(
      "IFCF",
    );
    return route.fulfill({ status: 204 });
  });
  await page.evaluate(() => {
    (window as any).pickerResult = "selected-file";
  });
  await close();
  await dialog.getByRole("button", { name: "Salvar e sair" }).click();
  await expect.poll(count).toBe(3);
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await close();
  await expect.poll(count).toBe(4);
  await expect(dialog).toHaveCount(0);
});

test("Novo trabalho preserva a cena ao cancelar e limpa após salvar ou descartar", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "showSaveFilePicker", { value: undefined });
  });
  await page.goto("http://localhost:3000");
  const newWork = page.getByRole("button", {
    name: "Novo trabalho",
    exact: true,
  });
  const dialog = page.getByRole("alertdialog", {
    name: "Salvar antes de iniciar um novo trabalho?",
  });
  const importModel = async () => {
    await page.locator('input[accept=".ifc"]').setInputFiles("tests/cube.ifc");
    await expect(page.locator("h1")).toHaveText("cube", { timeout: 20_000 });
  };
  await importModel();
  await newWork.click();
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(page.locator("h1")).toHaveText("cube", { timeout: 20_000 });

  await newWork.click();
  await dialog.getByRole("button", { name: "Salvar e iniciar novo" }).click();
  const saveDialog = page.getByRole("dialog", { name: "Salvar trabalho como" });
  await saveDialog
    .getByRole("button", { name: "Cancelar", exact: true })
    .click();
  await expect(dialog).toBeVisible();
  await expect(page.locator("h1")).toHaveText("cube", { timeout: 20_000 });
  await dialog.getByRole("button", { name: "Salvar e iniciar novo" }).click();
  const download = page.waitForEvent("download");
  await saveDialog.getByRole("button", { name: "Baixar trabalho" }).click();
  expect((await download).suggestedFilename()).toBe("cube.ifcflow");
  await expect(page.getByText("Nenhum modelo aberto")).toBeVisible();
  await expect(dialog).toHaveCount(0);

  await importModel();
  await newWork.click();
  await dialog.getByRole("button", { name: "Descartar alterações" }).click();
  await expect(page.getByText("Nenhum modelo aberto")).toBeVisible();
  await expect(page.locator(".model-badge")).toContainText("0 elementos");
});
