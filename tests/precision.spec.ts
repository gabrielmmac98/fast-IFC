import { test, expect } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("restrições e arestas coplanares respeitam um referencial girado", async ({
  page,
}) => {
  await page.goto("http://localhost:3000");
  const result = await page.evaluate(async () => {
    const { projectMeasure, triangleEdges, workAxes } =
      await import("/src/precision.ts");
    const T = await import("/node_modules/three/build/three.module.js");
    const axes = workAxes(17),
      start = new T.Vector3(2, 3, 4),
      point = start
        .clone()
        .addScaledVector(axes.X, 4)
        .addScaledVector(axes.Y, 2)
        .addScaledVector(axes.Z, 3);
    const along = projectMeasure(start, point, new T.Vector3(0, 1, 0), "X", 17);
    const plane = projectMeasure(start, point, axes.Y, "face", 17);
    const ortho = projectMeasure(start, point, axes.Y, "ortho", 17);
    const edges = triangleEdges(
      [0, 0, 0, 4, 0, 0, 4, 3, 0, 0, 3, 0],
      [0, 1, 2, 0, 2, 3],
    );
    return {
      along: {
        length: start.distanceTo(along.point),
        dx: along.dx,
        dy: along.dy,
        dz: along.dz,
      },
      planeDistance: plane.point.clone().sub(start).dot(axes.Y),
      ortho: ortho.resolved,
      edges: [...edges],
    };
  });
  expect(result.along.length).toBeCloseTo(4, 8);
  expect(result.along.dy).toBeCloseTo(0, 8);
  expect(result.along.dz).toBeCloseTo(0, 8);
  expect(result.planeDistance).toBeCloseTo(0, 8);
  expect(result.ortho).toBe("X");
  expect(result.edges).toEqual([3, 6]);
});

test("snaps com cotas na tela, restrição, remoção e pivô por duplo clique", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://localhost:3000");
  await page
    .locator("input[accept='.ifc']")
    .setInputFiles("tests/rotated.ifc");
  await expect(page.locator("h1")).toHaveText("rotated", { timeout: 30000 });
  const box = (await page.locator(".viewport").boundingBox())!;
  await page.mouse.dblclick(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await expect(page.locator(".pivot-badge")).toContainText("Parede teste");
  await page.getByRole("button", { name: "Medir distância (M)" }).click();
  await page.locator("#measure-constraint").selectOption("Z");
  await page.mouse.click(box.x + box.width * 0.48, box.y + box.height * 0.45);
  await page.mouse.move(box.x + box.width * 0.53, box.y + box.height * 0.54);
  await page.mouse.click(box.x + box.width * 0.53, box.y + box.height * 0.54);
  await expect(page.locator(".dimension:not(.live)")).toHaveCount(1);
  await expect(page.locator(".dimension-value")).toContainText("m");
  await expect(page.locator(".dimension-value")).not.toContainText("ΔX");
  await expect(page.locator(".measurement-entry")).toContainText("ΔX");
  await expect(page.locator(".measurement-entry")).toContainText("projetada");
  await page.screenshot({ path: "test-results/screenshot-cotas-v2.png" });
  const radii = await page
    .locator(".measure-point")
    .evaluateAll((nodes) =>
      nodes.map((n) => n.getAttribute("r")).filter(Boolean),
    );
  expect(radii.every((r) => Number(r) <= 4)).toBeTruthy();
  const downloadPromise = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Configurações de exibição", exact: true })
    .click();
  await page.getByRole("button", { name: "Salvar imagem com cotas" }).click();
  const image = await downloadPromise;
  expect(image.suggestedFilename()).toBe("modelo-ifc-com-cotas.png");
  await page.getByRole("button", { name: "Excluir medição 1" }).click();
  await expect(page.locator(".dimension:not(.live)")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("face define alinhamento e corte, e qualidade muda a resolução em monitor 1x", async ({
  page,
}) => {
  await page.goto("http://localhost:3000");
  await page
    .locator("input[accept='.ifc']")
    .setInputFiles("tests/rotated.ifc");
  await expect(page.locator("h1")).toHaveText("rotated", { timeout: 30000 });
  await page
    .getByRole("button", { name: "Planos de corte (C)", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Alinhar pela parede", exact: true })
    .click();
  const box = (await page.locator(".viewport").boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await expect(page.locator(".alignment-hint")).toHaveCount(0);
  const angle = Number(
    await page
      .getByRole("spinbutton", { name: "Ângulo do alinhamento" })
      .inputValue(),
  );
  expect(Math.abs(angle % 90)).toBeGreaterThan(1);
  await page.getByRole("button", { name: "Criar corte pela face" }).click();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await expect(page.locator(".cut-badge")).toContainText("pela face");
  await expect(
    page.getByRole("slider", { name: "Posição do corte" }),
  ).toHaveValue("50");
  await page.getByRole("button", { name: "Remover corte" }).click();
  const canvas = page.locator(".viewport canvas");
  const width = () => canvas.evaluate((c: HTMLCanvasElement) => c.width);
  const ecoWidth = await width();
  const profiles = page.getByRole("combobox", {
    name: "Perfil de renderização",
  });
  await profiles.selectOption("balanced");
  await expect.poll(width).toBeGreaterThan(ecoWidth);
  const balancedWidth = await width();
  expect(balancedWidth / ecoWidth).toBeCloseTo(4 / 3, 1);
  await profiles.selectOption("high");
  await expect.poll(width).toBeGreaterThan(balancedWidth);
  await page.getByRole("button", { name: "Ativar tema escuro" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(profiles).toHaveValue("high");
});

test("15360 elementos são agrupados, com identidade e pavimentos preservados", async ({
  page,
}) => {
  test.setTimeout(120000);
  await page.goto("http://localhost:3000");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const at = Date.now();
  await page
    .locator("input[accept='.ifc']")
    .setInputFiles(join(tmpdir(), "ifc-stress-15360.ifc"));
  await expect(page.locator("h1")).toHaveText("ifc-stress-15360", {
    timeout: 90000,
  });
  await expect(page.locator(".model-badge")).toContainText("15360 elementos");
  await expect(page.locator(".floor-label")).toHaveCount(40);
  await page
    .getByRole("button", { name: "Configurações de exibição", exact: true })
    .click();
  await expect(page.locator(".render-stats")).toContainText("peças");
  console.log(
    "Carga sintética 15360 peças:",
    Date.now() - at,
    "ms;",
    await page.locator(".render-stats").innerText(),
  );
  const stats = await page.locator(".render-stats").innerText();
  const calls = Number(stats.match(/(\d+) chamadas/)?.[1]);
  expect(calls).toBeGreaterThan(0);
  expect(calls).toBeLessThan(100);
  expect(errors).toEqual([]);
  await page.screenshot({ path: "test-results/screenshot-stress-v2.png" });
});

test("snap real distingue vértice, aresta e diagonal; clipping ignora a superfície removida", async ({
  page,
}) => {
  await page.goto("http://localhost:3000");
  const result = await page.evaluate(async () => {
    const { Viewer } = await import("/src/engine.ts");
    const T = await import("/node_modules/three/build/three.module.js");
    const el = document.createElement("div");
    el.style.cssText =
      "position:fixed;top:0;left:0;width:800px;height:600px;z-index:99";
    document.body.appendChild(el);
    const v = new Viewer(el);
    v.clear();
    const geometry = new T.BufferGeometry();
    geometry.setAttribute(
      "position",
      new T.Float32BufferAttribute(
        [-2, -1.5, 0, 2, -1.5, 0, 2, 1.5, 0, -2, 1.5, 0],
        3,
      ),
    );
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.computeVertexNormals();
    const mesh = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({ side: T.DoubleSide }),
    );
    mesh.userData = { itemID: 1, floor: "Teste" };
    v.model.add(mesh);
    v.items = [
      { id: 1, name: "Retângulo", type: "Parede", floor: "Teste", mesh },
    ];
    v.reindex();
    v.fit();
    v.camera.position.set(0, 0, 10);
    v.controls.target.set(0, 0, 0);
    v.camera.aspect = 800 / 600;
    v.camera.updateProjectionMatrix();
    v.controls.update();
    v.camera.updateMatrixWorld();
    v.updateDepth();
    const probe = (point: any, dx = 0, dy = 0) => {
      const p = v.screen(point);
      return v.snap(
        new MouseEvent("mousemove", { clientX: p.x + dx, clientY: p.y + dy }),
      );
    };
    const vertex = probe(new T.Vector3(2, 1.5, 0), -2, 2),
      edge = probe(new T.Vector3(2, 0, 0), -2, 0),
      diagonal = probe(new T.Vector3(0, 0, 0));
    const markerPoint = vertex?.point.toArray();
    const back = mesh.clone();
    back.geometry = geometry.clone();
    back.material = mesh.material.clone();
    back.position.z = -1;
    back.userData = { itemID: 2, floor: "Teste" };
    v.model.add(back);
    v.model.updateMatrixWorld(true);
    v.cutState.active = true;
    v.clipping.set(new T.Vector3(0, 0, -1), -0.5);
    const hit = v.pick(new MouseEvent("click", { clientX: 400, clientY: 300 }));
    const pickedZ = hit?.point.z;
    const data = {
      vertex: vertex?.kind,
      edge: edge?.kind,
      diagonal: diagonal?.kind,
      markerPoint,
      pickedZ,
    };
    v.dispose();
    el.remove();
    return data;
  });
  expect(result.vertex).toBe("Vértice");
  expect(result.markerPoint).toEqual([2, 1.5, 0]);
  expect(result.edge).toBe("Aresta");
  expect(result.diagonal).toBe("Face");
  expect(result.pickedZ).toBeCloseTo(-1, 8);
});

test("mouse: esquerda orbita, botão do meio faz pan e roda aproxima", async ({
  page,
}) => {
  await page.goto("http://localhost:3000");
  await page.evaluate(async () => {
    const { Viewer } = await import("/src/engine.ts");
    const el = document.createElement("div");
    el.id = "nav-test";
    el.style.cssText =
      "position:fixed;top:0;left:0;width:800px;height:600px;z-index:99";
    document.body.appendChild(el);
    (window as any).navViewer = new Viewer(el);
  });
  const state = () =>
    page.evaluate(() => {
      const v = (window as any).navViewer;
      return {
        target: v.controls.target.toArray(),
        offset: v.camera.position.clone().sub(v.controls.target).toArray(),
        distance: v.camera.position.distanceTo(v.controls.target),
      };
    });
  const before = await state();
  await page.mouse.move(400, 300);
  await page.mouse.down({ button: "left" });
  await page.mouse.move(480, 340, { steps: 5 });
  await page.mouse.up({ button: "left" });
  const orbit = await state();
  expect(orbit.offset).not.toEqual(before.offset);
  expect(orbit.target).toEqual(before.target);
  await page.mouse.move(400, 300);
  await page.mouse.down({ button: "middle" });
  await page.mouse.move(470, 330, { steps: 5 });
  await page.mouse.up({ button: "middle" });
  const pan = await state();
  expect(pan.target).not.toEqual(orbit.target);
  pan.offset.forEach((n: number, i: number) =>
    expect(n).toBeCloseTo(orbit.offset[i], 6),
  );
  await page.mouse.wheel(0, -160);
  await expect
    .poll(async () => (await state()).distance)
    .toBeLessThan(pan.distance);
  await page.evaluate(() => {
    (window as any).navViewer.dispose();
    delete (window as any).navViewer;
    document.getElementById("nav-test")!.remove();
  });
});

test("corte pela face preserva a inclinação e passa pelo ponto escolhido", async ({
  page,
}) => {
  await page.goto("http://localhost:3000");
  const result = await page.evaluate(async () => {
    const { Viewer } = await import("/src/engine.ts");
    const T = await import("/node_modules/three/build/three.module.js");
    const el = document.createElement("div");
    el.style.cssText = "position:fixed;top:0;left:0;width:800px;height:600px";
    document.body.appendChild(el);
    const v = new Viewer(el);
    v.clear();
    const mesh = new T.Mesh(
      new T.PlaneGeometry(4, 3),
      new T.MeshBasicMaterial({ side: T.DoubleSide }),
    );
    mesh.rotation.x = Math.PI / 6;
    v.model.add(mesh);
    v.items = [
      { id: 1, name: "Face inclinada", type: "Laje", floor: "Teste", mesh },
    ];
    v.reindex();
    v.fit();
    v.camera.position.set(0, 0, 10);
    v.controls.target.set(0, 0, 0);
    v.camera.aspect = 800 / 600;
    v.camera.updateProjectionMatrix();
    v.controls.update();
    v.camera.updateMatrixWorld();
    v.mode = "cut-face";
    v.down = { x: 400, y: 300 };
    v.click(new MouseEvent("click", { clientX: 400, clientY: 300 }));
    const expected = new T.Vector3(0, -0.5, Math.sqrt(3) / 2);
    const result = {
      normal: v.facePlane?.normal.toArray(),
      error: v.facePlane ? 1 - Math.abs(v.facePlane.normal.dot(expected)) : 1,
      distance: v.clipping.distanceToPoint(new T.Vector3(0, 0, 0)),
      mode: v.cutState.axis,
    };
    v.dispose();
    el.remove();
    return result;
  });
  expect(result.error).toBeLessThan(1e-10);
  expect(result.distance).toBeCloseTo(0, 8);
  expect(result.mode).toBe("face");
  expect(Math.abs(result.normal![1])).toBeCloseTo(0.5, 8);
});

test("corte com furo, snap no contorno sem preenchimento e bordas independentes", async ({
  page,
}) => {
  await page.goto("http://localhost:3000");
  const result = await page.evaluate(async () => {
    const { Viewer } = await import("/src/engine.ts");
    const T = await import("/node_modules/three/build/three.module.js");
    const { MeshBVH } =
      await import("/node_modules/.vite/deps/three-mesh-bvh.js");
    const el = document.createElement("div");
    el.style.cssText = "position:fixed;top:0;left:0;width:800px;height:600px";
    document.body.appendChild(el);
    const viewer = new Viewer(el);
    viewer.clear();
    const shape = new T.Shape();
    shape.moveTo(-2, -2);
    shape.lineTo(2, -2);
    shape.lineTo(2, 2);
    shape.lineTo(-2, 2);
    shape.closePath();
    const hole = new T.Path();
    hole.moveTo(-1, -1);
    hole.lineTo(-1, 1);
    hole.lineTo(1, 1);
    hole.lineTo(1, -1);
    hole.closePath();
    shape.holes.push(hole);
    const geometry = new T.ExtrudeGeometry(shape, {
      depth: 2,
      bevelEnabled: false,
    });
    geometry.boundsTree = new MeshBVH(geometry, { indirect: true });
    const mesh = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({ side: T.DoubleSide }),
    );
    mesh.userData = { itemID: 1, floor: "Teste" };
    viewer.model.add(mesh);
    viewer.reindex();
    viewer.fit();
    viewer.camera.aspect = 800 / 600;
    viewer.camera.updateProjectionMatrix();
    viewer.camera.position.set(0, 0, 10);
    viewer.controls.target.set(0, 0, 1);
    viewer.controls.update();
    viewer.camera.updateMatrixWorld(true);
    viewer.cut(true, "Y", 50);
    viewer.updateSection();
    const pick = (point: number[]) => {
      const s = viewer.screen(new T.Vector3().fromArray(point));
      return viewer.snap(
        new MouseEvent("click", { clientX: s.x, clientY: s.y }),
      );
    };
    const filled = pick([1.5, 0, 1])?.kind;
    const center = pick([0, 0, 1])?.kind;
    viewer.setFill(false);
    viewer.setEdges(true);
    const edge = pick([2, 0, 1]);
    const corner = pick([2, 2, 1]);
    const layers = [viewer.sectionLayer.visible, viewer.edgeLayer.visible];
    const outlines = viewer.sectionOutline.children.length;
    viewer.toggleFloor("Teste");
    viewer.updateSection();
    const hidden = viewer.section.segments.length;
    viewer.dispose();
    el.remove();
    return {
      filled,
      center,
      edge: edge?.kind,
      corner: corner?.kind,
      edgeZ: edge?.point.z,
      layers,
      outlines,
      hidden,
    };
  });
  expect(result.filled).toBe("Corte · face");
  expect(result.center).toBeUndefined();
  expect(result.edge).toBe("Corte · aresta");
  expect(result.corner).toBe("Corte · vértice");
  expect(result.edgeZ).toBeCloseTo(1, 7);
  expect(result.layers).toEqual([false, true]);
  expect(result.outlines).toBeGreaterThan(0);
  expect(result.hidden).toBe(0);
});
