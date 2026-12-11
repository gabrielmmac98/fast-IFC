import { expect, test } from "@playwright/test";

test("cores individuais permanecem nos perfis e cortes, com restauração e visibilidade", async ({ page }) => {
  await page.goto("http://localhost:3000");
  const result = await page.evaluate(async () => {
    const { Viewer } = await import("/src/engine.ts");
    const T = await import("/node_modules/.vite/deps/three.js");
    const el = document.createElement("div");
    el.style.cssText = "position:fixed;width:800px;height:600px";
    document.body.appendChild(el);
    const viewer = new Viewer(el);
    viewer.clear();
    const originals: number[][] = [];
    for (const [i, id] of ["structure", "plumbing", "architecture"].entries()) {
      const geometry = new T.BoxGeometry(2, 2, 2);
      const colors = new Float32Array(geometry.getAttribute("position").count * 3).fill(0.4);
      geometry.setAttribute("color", new T.BufferAttribute(colors, 3));
      const mesh = new T.Mesh(geometry, viewer.makeMaterial(true));
      // Identical element IDs in different models must produce separate closed sections.
      mesh.userData = { modelId: id, itemID: 1, floor: "Level" };
      mesh.position.x = i * 4;
      viewer.model.add(mesh);
      viewer.modelPoses.set(id, { position: [i * 4, 0, 0], anchor: [0, 0, 0], angle: 0, visible: true });
      originals.push([...colors]);
    }
    viewer.reindex();
    viewer.fit();
    viewer.setModelColor("structure", "#ff0000");
    viewer.setModelColor("plumbing", "#0000ff");
    viewer.setModelColor("architecture", "#ffff00");
    const surfaces = () => viewer.model.children.map((mesh) => ({
      color: mesh.material.color.getHexString(), vertexColors: mesh.material.vertexColors,
    }));
    const initial = surfaces();
    viewer.quality("high");
    const high = surfaces();
    const highTypes = viewer.model.children.map((mesh) => mesh.material.type);
    viewer.quality("balanced");
    const balanced = surfaces();
    viewer.cut(true, "Z", 50);
    viewer.updateSection();
    const caps = () => viewer.sectionLayer.children.map((mesh) => ({
      color: mesh.material.color.getHexString(), count: mesh.geometry.getAttribute("position").count,
    }));
    const horizontal = caps();
    viewer.reverse = true;
    viewer.cut(true, "Z", 50);
    viewer.updateSection();
    const reversed = caps();
    viewer.facePlane = new T.Plane(new T.Vector3(0, 1, 1).normalize(), 0);
    viewer.cut(true, "face", 50);
    viewer.updateSection();
    const oblique = caps();
    viewer.setFill(false);
    const fillHidden = !viewer.sectionLayer.visible;
    viewer.setFill(true);
    viewer.setModelColor("structure");
    viewer.updateSection();
    const restored = { surfaces: surfaces(), caps: caps() };
    viewer.transformModel("plumbing", { position: [4, 0, 0], anchor: [0, 0, 0], angle: 0, visible: false });
    viewer.updateSection();
    const hidden = caps();
    const untouched = viewer.model.children.every((mesh, i) =>
      [...mesh.geometry.getAttribute("color").array].every((value, j) => value === originals[i][j]),
    );
    viewer.dispose();
    el.remove();
    return { initial, high, highTypes, balanced, horizontal, reversed, oblique, fillHidden, restored, hidden, untouched };
  });
  const expected = ["ff0000", "0000ff", "ffff00"];
  expect(result.initial.map((m) => m.color)).toEqual(expected);
  expect(result.initial.every((m) => !m.vertexColors)).toBe(true);
  expect(result.high).toEqual(result.initial);
  expect(result.highTypes).toEqual(Array(3).fill("MeshStandardMaterial"));
  expect(result.balanced).toEqual(result.initial);
  for (const caps of [result.horizontal, result.reversed, result.oblique]) {
    expect(caps.map((m) => m.color)).toEqual(expected);
    expect(caps.every((m) => m.count > 0)).toBe(true);
  }
  expect(result.fillHidden).toBe(true);
  expect(result.restored.surfaces[0]).toEqual({ color: "ffffff", vertexColors: true });
  expect(result.restored.caps.map((m) => m.color)).toEqual(["b5aa91", "0000ff", "ffff00"]);
  expect(result.hidden.map((m) => m.color)).toEqual(["b5aa91", "ffff00"]);
  expect(result.untouched).toBe(true);
});

test("três disciplinas exibem cores distintas no corte pela interface", async ({ page }) => {
  test.setTimeout(60_000);
  const { readFile } = await import("node:fs/promises");
  await page.goto("http://localhost:3000");
  const buffer = await readFile("tests/cube.ifc");
  const names = ["Estrutural.ifc", "Hidráulico.ifc", "Arquitetônico.ifc"];
  await page.locator('input[accept=".ifc"]').setInputFiles(names.map((name) => ({
    name, buffer, mimeType: "application/octet-stream",
  })));
  const colors = ["#ff0000", "#0000ff", "#ffff00"];
  for (const [i, name] of names.entries()) {
    await page.getByRole("button", { name: `Selecionar modelo ${name}`, exact: true }).click();
    await page.getByRole("spinbutton", { name: "Posição X", exact: true }).fill(String(i * 6));
    await page.getByRole("button", { name: "Aplicar posição e rotação", exact: true }).click();
    await page.getByLabel("Cor do modelo", { exact: true }).fill(colors[i]);
    await page.getByRole("button", { name: "Aplicar cor", exact: true }).click();
  }
  await page.getByRole("button", { name: "Redefinir vista", exact: true }).click();
  await page.getByRole("button", { name: "Planos de corte (C)", exact: true }).click();
  await page.getByRole("switch").click();
  await page.getByRole("slider", { name: "Posição do corte" }).fill("50");
  await page.getByRole("checkbox", { name: "Mostrar plano de referência" }).uncheck();
  // Inspect the rendered WebGL pixels, including the actual fill surfaces.
  await expect.poll(async () => page.locator(".viewport canvas").evaluate((canvas: HTMLCanvasElement) => {
    const copy = document.createElement("canvas");
    copy.width = canvas.width;
    copy.height = canvas.height;
    const context = copy.getContext("2d")!;
    context.drawImage(canvas, 0, 0);
    const data = context.getImageData(0, 0, copy.width, copy.height).data;
    const counts = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = data.subarray(i, i + 3);
      if (r > 100 && r > g * 2 && r > b * 2) counts[0]++;
      if (b > 100 && b > r * 2 && b > g * 2) counts[1]++;
      if (r > 100 && g > 100 && r > b * 2 && g > b * 2) counts[2]++;
    }
    return counts.every((count) => count > 50);
  })).toBe(true);
  await page.screenshot({ path: "screenshot-disciplines.png" });
});
