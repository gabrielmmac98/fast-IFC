import { expect, test } from "@playwright/test";

test("âncora e destino exibem snaps e confirmam o mesmo ponto, incluindo faces de corte", async ({ page }) => {
  await page.goto("http://localhost:3000");
  const result = await page.evaluate(async () => {
    const { Viewer } = await import("/src/engine.ts");
    const T = await import("/node_modules/.vite/deps/three.js");
    const el = document.createElement("div");
    el.style.cssText = "position:fixed;top:0;left:0;width:800px;height:600px;z-index:99";
    document.body.appendChild(el);
    const v = new Viewer(el);
    v.clear();
    const geometry = new T.PlaneGeometry(4,3);
    for (const [i,id] of ["source","target"].entries()) {
      const mesh = new T.Mesh(geometry.clone(),v.makeMaterial(false));
      mesh.position.z = i;
      mesh.userData = {itemID:i+1, modelId:id, floor:"Floor"};
      v.model.add(mesh);
      v.items.push({id:i+1,name:id,type:"Wall",floor:"Floor",modelId:id,mesh});
    }
    v.reindex(); v.fit();
    v.camera.position.set(0,0,10); v.controls.target.set(0,0,0);
    v.camera.aspect = 800/600; v.camera.updateProjectionMatrix();
    v.controls.update(); v.camera.updateMatrixWorld(); v.updateDepth();
    const confirmed: {id?:string; point:number[]}[] = [];
    v.onAnchorPick = (id,point) => confirmed.push({id,point});
    const eventAt = (point,dx=0,dy=0) => {
      const p = v.screen(new T.Vector3().fromArray(point));
      return {clientX:p.x+dx,clientY:p.y+dy};
    };
    const preview = (at) => {
      v.move(new PointerEvent("pointermove",at)); v.drawOverlay();
      return {kind:v.overlay.dataset.snap, point:v.hover?.point.toArray(), hud:v.hud.textContent,
        shape:v.overlay.querySelector(".snap-marker")?.tagName,
        guides:v.overlay.querySelectorAll(".anchor-preview").length,
        display:v.hud.style.display, model:v.hover?.modelId};
    };
    const click = (at) => {v.down={x:at.clientX,y:at.clientY};v.click(new MouseEvent("click",at));};
    v.mode="anchor"; v.anchorModelId="source"; v.anchorAction="Âncora";
    const atVertex = eventAt([2,1.5,0],-2,2);
    const vertex=preview(atVertex); click(atVertex);
    v.anchorModelId=null; v.anchorAction="Destino"; v.anchorPreviewFrom=[2,1.5,0];
    const atEdge=eventAt([2,0,1],-2,0);
    const edge=preview(atEdge); click(atEdge);
    const face=preview(eventAt([0.6,0.2,1]));
    const empty=preview({clientX:1,clientY:1}); click({clientX:1,clientY:1});
    const noHitCount=confirmed.length;
    const targetAt=eventAt([0,0,1]);
    v.down={x:targetAt.clientX-30,y:targetAt.clientY};v.click(new MouseEvent("click",targetAt));
    const dragCount=confirmed.length;
    // A cut face can be selected even when its original surface has been removed.
    v.disposeGroup(v.model); v.items=[]; v.reindex();
    for (const [i,id] of ["source","target"].entries()) {
      const mesh=new T.Mesh(new T.BoxGeometry(4,3,2),v.makeMaterial(false));
      mesh.position.z=i*0.3;
      mesh.userData={itemID:i+1,modelId:id,floor:"Floor"};
      v.model.add(mesh);
    }
    v.reindex();v.updateBounds();
    v.cut(true,"Y",50);v.updateSection();
    v.anchorModelId="source";v.anchorPreviewFrom=null;
    const atCap=eventAt([0,0,v.clipping.coplanarPoint(new T.Vector3()).z]);
    const cap=preview(atCap);click(atCap);
    v.mode="select"; v.drawOverlay();
    const cleaned={markers:v.overlay.querySelectorAll(".snap-marker").length,guides:v.overlay.querySelectorAll(".anchor-preview").length,hud:v.hud.textContent,measures:v.marks.length};
    v.dispose();el.remove();
    return {vertex,edge,face,empty,noHitCount,dragCount,cap,confirmed,cleaned};
  });
  expect(result.vertex.kind).toBe("Vértice");
  expect(result.vertex.shape).toBe("rect");
  expect(result.vertex.display).toBe("block");
  expect(result.vertex.hud).toContain("Âncora · X 2.000");
  expect(result.vertex.model).toBe("source");
  expect(result.confirmed[0]).toEqual({id:"source",point:result.vertex.point});
  expect(result.edge.kind).toBe("Aresta");
  expect(result.edge.shape).toBe("path");
  expect(result.edge.hud).toContain("Destino");
  expect(result.edge.guides).toBe(1);
  expect(result.confirmed[1].id).toBe("target");
  result.confirmed[1].point.forEach((value,i) => expect(value).toBeCloseTo(result.edge.point![i],9));
  expect(result.face.kind).toBe("Face");
  expect(result.face.shape).toBe("circle");
  expect(result.empty.kind).toBe("");
  expect(result.noHitCount).toBe(2);
  expect(result.dragCount).toBe(2);
  expect(result.cap.kind).toBe("Corte · face");
  expect(result.confirmed[2].id).toBe("source");
  result.confirmed[2].point.forEach((value,i) => expect(value).toBeCloseTo(result.cap.point![i],9));
  expect(result.cleaned).toEqual({markers:0,guides:0,hud:"",measures:0});
});

test("fluxo real mostra prévia para definir âncora e mover, e Esc cancela sem alterar posição", async ({page}) => {
  await page.goto("http://localhost:3000");
  await page.locator('input[accept=".ifc"]').setInputFiles("tests/cube.ifc");
  await page.getByRole("button",{name:"Selecionar modelo cube.ifc",exact:true}).click();
  const area=(await page.locator(".viewport").boundingBox())!;
  const at={x:area.x+area.width*0.5,y:area.y+area.height*0.5};
  const overlay=page.locator(".precision-overlay");
  await page.getByRole("button",{name:"Definir âncora",exact:true}).click();
  await page.mouse.move(at.x,at.y);
  await expect(overlay.locator(".snap-marker")).toHaveCount(1);
  await expect(page.locator(".precision-hud")).toContainText("Âncora");
  await page.mouse.click(at.x,at.y);
  await expect(page.locator(".alignment-hint")).toHaveCount(0);
  await expect(overlay.locator(".model-anchor")).toHaveCount(1);
  const before=await page.getByRole("spinbutton",{name:"Posição X",exact:true}).inputValue();
  await page.getByRole("button",{name:"Levar âncora ao ponto",exact:true}).click();
  await page.mouse.move(at.x+30,at.y);
  await expect(overlay.locator(".anchor-preview")).toHaveCount(1);
  await expect(overlay.locator(".snap-marker")).toHaveCount(1);
  await expect(page.locator(".precision-hud")).toContainText("Destino");
  await page.screenshot({path:"screenshot-anchor-preview.png"});
  await page.keyboard.press("Escape");
  await expect(overlay.locator(".anchor-preview")).toHaveCount(0);
  await expect(page.getByRole("spinbutton",{name:"Posição X",exact:true})).toHaveValue(before);
  await page.getByRole("button",{name:"Levar âncora ao ponto",exact:true}).click();
  await page.mouse.move(at.x+30,at.y);
  await page.mouse.click(at.x+30,at.y);
  await expect(page.getByRole("spinbutton",{name:"Posição X",exact:true})).not.toHaveValue(before);
  await expect(overlay.locator(".snap-marker")).toHaveCount(0);
  await expect(overlay.locator(".anchor-preview")).toHaveCount(0);
  await expect(overlay.locator(".dimension:not(.live)")).toHaveCount(0);
});
