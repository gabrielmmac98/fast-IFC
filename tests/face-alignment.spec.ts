import { expect, test } from "@playwright/test";

test("faces de elementos em batches alinham centros e orientação independentemente do clique", async ({ page }) => {
  await page.goto("http://localhost:3000");
  const result = await page.evaluate(async () => {
    const T = await import("/node_modules/.vite/deps/three.js");
    const { alignmentFace, alignCorrespondingFaces } = await import("/src/face-alignment.ts");
    const { Viewer } = await import("/src/engine.ts");
    // Two separated planar panels share an element ID. Only the connected hit
    // surface may contribute; a different element in the same batch is excluded.
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute([
      0,0,0, 4,0,0, 4,3,0, 0,0,0, 4,3,0, 0,3,0,
      10,0,0, 14,0,0, 14,3,0, 10,0,0, 14,3,0, 10,3,0,
      20,0,0, 24,0,0, 24,3,0, 20,0,0, 24,3,0, 20,3,0,
    ], 3));
    const source = new T.Mesh(geometry);
    source.userData = { modelId: "moving", ids: new Uint32Array([1,1,1,1,2,2]), ranges: [{id:1,start:0,count:12},{id:2,start:12,count:6}] };
    const pose = { angle: 37, position: [12,2,4], anchor: [1,0,0], visible: true };
    const targetPose = { angle: 105, position: [-3,5,8], anchor: [0,0,0], visible: true };
    const matrix = (pose) => {
      const m = new T.Matrix4().makeRotationY(T.MathUtils.degToRad(pose.angle));
      return m.setPosition(new T.Vector3().fromArray(pose.position).sub(new T.Vector3().fromArray(pose.anchor).applyMatrix4(m)));
    };
    source.matrixAutoUpdate = false;
    source.matrix.copy(matrix(pose)); source.updateMatrixWorld(true);
    const target = source.clone(); target.userData = {...source.userData, modelId:"fixed"};
    target.matrix.copy(matrix(targetPose)); target.updateMatrixWorld(true);
    const hit = (mesh, point, faceIndex = 0) => ({object:mesh, faceIndex, face:{normal:new T.Vector3(0,0,1)}, point: new T.Vector3().fromArray(point).applyMatrix4(mesh.matrixWorld)});
    const a = alignmentFace(hit(source,[3,0.2,0]), [source,target]);
    const alternate = alignmentFace(hit(source,[0.2,2,0],1), [source,target]);
    const b = alignmentFace(hit(target,[1,1,0],1), [source,target]);
    const aligned = alignCorrespondingFaces(pose, a, b);
    const newCenter = new T.Vector3(2,1.5,0).applyMatrix4(matrix(aligned.pose));
    const newNormal = new T.Vector3(0,0,1).applyNormalMatrix(new T.Matrix3().getNormalMatrix(matrix(aligned.pose)));
    let sameModel = false, horizontal = false;
    try { alignCorrespondingFaces(pose,a,a); } catch {sameModel=true;}
    try { alignmentFace({...hit(source,[1,1,0]),face:{normal:new T.Vector3(0,1,0)}},[source]); } catch {horizontal=true;}
    return { correction:aligned.correction, angle:aligned.pose.angle, centerError:newCenter.distanceTo(new T.Vector3().fromArray(b.center)), normalError:newNormal.distanceTo(new T.Vector3().fromArray(b.normal)), sameModel, horizontal, count:a.positions.length, clickError:new T.Vector3().fromArray(a.center).distanceTo(new T.Vector3().fromArray(alternate.center)) };
  });
  expect(result.correction).toBeCloseTo(68,8);
  expect(result.angle).toBeCloseTo(105,8);
  expect(result.centerError).toBeLessThan(1e-8);
  expect(result.normalError).toBeLessThan(1e-8);
  expect(result.clickError).toBeLessThan(1e-8);
  expect(result.count).toBe(18);
  expect(result.sameModel).toBe(true);
  expect(result.horizontal).toBe(true);
});

test("dois cliques em faces alinham IFCs reais, com desfazer e cancelamento", async ({ page }) => {
  await page.goto("http://localhost:3000");
  await expect(page.locator(".avatar")).toHaveCount(0);
  await page.locator('input[accept=".ifc"]').setInputFiles(["tests/cube.ifc","tests/rotated.ifc"]);
  await page.getByRole("button",{name:"Selecionar modelo rotated.ifc",exact:true}).click();
  await page.getByRole("spinbutton",{name:"Posição X",exact:true}).fill("8");
  await page.getByRole("spinbutton",{name:"Posição Z",exact:true}).fill("2");
  await page.getByRole("button",{name:"Aplicar posição e rotação",exact:true}).click();
  await page.getByLabel("IFC de referência para faces").selectOption({label:"cube.ifc"});
  await page.getByRole("button",{name:"Alinhar por faces",exact:true}).click();
  const area = (await page.locator(".viewport").boundingBox())!;
  const click = () => page.mouse.click(area.x+area.width*0.5,area.y+area.height*0.5);
  await expect(page.locator(".alignment-hint")).toContainText("1/2");
  await click();
  await expect(page.locator(".alignment-hint")).toContainText("2/2");
  await click();
  await expect(page.locator(".alignment-hint")).toHaveCount(0);
  await expect(page.locator(".toast")).toContainText("Alinhamento por faces aplicado");
  await expect(page.getByRole("spinbutton",{name:"Rotação do modelo"})).toHaveValue("343");
  await expect(page.getByRole("spinbutton",{name:"Posição X",exact:true})).not.toHaveValue("8");
  await page.screenshot({path:"screenshot-face-alignment.png"});
  await page.getByRole("button",{name:"Desfazer alinhamento",exact:true}).click();
  await expect(page.getByRole("spinbutton",{name:"Rotação do modelo"})).toHaveValue("0");
  await expect(page.getByRole("spinbutton",{name:"Posição X",exact:true})).toHaveValue("8");
  await expect(page.getByRole("spinbutton",{name:"Posição Z",exact:true})).toHaveValue("2");
  await page.getByRole("button",{name:"Alinhar por faces",exact:true}).click();
  await click();
  await page.getByRole("button",{name:"Cancelar alinhamento por faces"}).click();
  await expect(page.getByRole("spinbutton",{name:"Posição X",exact:true})).toHaveValue("8");
  await page.getByRole("button",{name:"Alinhar por faces",exact:true}).click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".alignment-hint")).toHaveCount(0);
});
