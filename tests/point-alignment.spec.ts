import { expect, test } from "@playwright/test";

test("alinhamento sem metadados calcula rotação e translação por dois pares", async ({
  page,
}) => {
  await page.goto("http://localhost:3000");
  const result = await page.evaluate(async () => {
    const { alignCorrespondingPoints } =
      await import("/src/point-alignment.ts");
    const { northLabel } = await import("/src/north.ts");
    const pose: any = {
      position: [12, 2, 4],
      anchor: [1, 0, 0],
      angle: 30,
      visible: true,
    };
    const result = alignCorrespondingPoints(
      pose,
      [
        [10, 2, 4],
        [14, 2, 4],
      ],
      [
        [0, 3, 0],
        [0, 3, -4],
      ],
    );
    const t = (result.correction * Math.PI) / 180;
    const transform = (p: number[]) => {
      const x = p[0] - 10,
        z = p[2] - 4;
      return [
        x * Math.cos(t) + z * Math.sin(t),
        p[1] + 1,
        -x * Math.sin(t) + z * Math.cos(t),
      ];
    };
    let invalid = false;
    try {
      alignCorrespondingPoints(
        pose,
        [
          [0, 0, 0],
          [0, 2, 0],
        ],
        [
          [0, 0, 0],
          [1, 0, 0],
        ],
      );
    } catch {
      invalid = true;
    }
    return {
      ...result,
      a: transform([10, 2, 4]),
      b: transform([14, 2, 4]),
      invalid,
      label: northLabel({ north: { trueNorth: 180, gridNorth: null } }),
    };
  });
  expect(result.correction).toBeCloseTo(90);
  expect(result.pose.angle).toBeCloseTo(120);
  expect(result.pose.position[0]).toBeCloseTo(0);
  expect(result.pose.position[1]).toBeCloseTo(3);
  expect(result.pose.position[2]).toBeCloseTo(-2);
  expect(result.b[2]).toBeCloseTo(-4);
  expect(result.invalid).toBe(true);
  expect(result.label).toContain("0°");
});

test("o relatório permite alinhar por pontos quando os dois IFCs não têm norte", async ({
  page,
}) => {
  await page.goto("http://localhost:3000");
  await page
    .locator('input[accept=".ifc"]')
    .setInputFiles(["tests/cube.ifc", "tests/rotated.ifc"]);
  await expect(page.locator(".model-list button")).toHaveCount(2, {
    timeout: 30000,
  });
  await page.getByRole("button", { name: "Revisar nortes" }).click();
  const report = page.getByRole("dialog", { name: "Alinhamento dos nortes" });
  await report
    .getByLabel("Modelo de referência")
    .selectOption({ label: "cube.ifc" });
  await expect(report).toContainText("metadados compatíveis");
  await expect(
    report.getByRole("button", { name: "Alinhar agora", exact: true }),
  ).toBeDisabled();
  await report.getByText("Outras opções", { exact: true }).click();
  await report
    .getByRole("button", { name: "Alinhar por pontos correspondentes" })
    .click();
  const area = (await page.locator(".viewport").boundingBox())!;
  const click = async (x: number, y: number) =>
    page.mouse.click(area.x + area.width * x, area.y + area.height * y);
  await expect(page.locator(".alignment-hint")).toContainText("ponto 1");
  await click(0.48, 0.5);
  await expect(page.locator(".alignment-hint")).toContainText("ponto 2");
  await click(0.52, 0.5);
  await expect(page.locator(".alignment-hint")).toContainText(
    "correspondente 1",
  );
  await click(0.48, 0.5);
  await click(0.52, 0.5);
  await expect(page.locator(".alignment-hint")).toHaveCount(0);
  await expect(page.locator(".toast")).toContainText("Alinhamento aplicado");
});
