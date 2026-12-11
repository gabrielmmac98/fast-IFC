import {expect,test} from "@playwright/test";

test("distância é editada na cota, preservando direção e posição do campo até Enter",async({page})=>{
  await page.goto("http://localhost:3000");
  await page.locator('input[accept=".ifc"]').setInputFiles("tests/cube.ifc");
  await page.getByRole("button",{name:"Selecionar modelo cube.ifc",exact:true}).click();
  const pos=page.getByRole("spinbutton",{name:"Posição X",exact:true});
  const before=Number(await pos.inputValue());
  const area=(await page.locator(".viewport").boundingBox())!;
  const x=area.x+area.width*.5,y=area.y+area.height*.5;
  await page.locator(".floating-toolbar").getByRole("button",{name:"Mover IFC",exact:true}).click();
  await expect(page.locator(".move-model-panel input")).toHaveCount(0);
  await page.mouse.click(x,y);await page.mouse.move(x+120,y-15);
  await page.keyboard.press("x");
  const input=page.getByLabel("Distância do movimento");
  await expect(input).toBeVisible();
  await expect(input).toHaveAttribute("placeholder",/\d+\.\d+ m/);
  await expect(page.locator(".dimension.live .dimension-value")).toHaveCount(0);
  const field=page.locator(".move-distance-inline");
  const box=(await field.boundingBox())!;
  const line=await page.locator(".dimension.live>line").evaluate((el)=>({
    x:(Number(el.getAttribute("x1"))+Number(el.getAttribute("x2")))/2,
    y:(Number(el.getAttribute("y1"))+Number(el.getAttribute("y2")))/2,
  }));
  expect(Math.abs(box.x+box.width/2-(area.x+line.x))).toBeLessThan(3);
  expect(Math.abs(box.y+box.height/2-(area.y+line.y))).toBeLessThan(20);
  await page.keyboard.type("0,05m");
  await expect(input).toBeFocused();await expect(input).toHaveValue("0,05m");
  const locked=(await field.boundingBox())!;
  expect(locked.x).toBeCloseTo(box.x,0);expect(locked.y).toBeCloseTo(box.y,0);
  await input.evaluate((element: HTMLInputElement) => element.blur());
  await page.mouse.move(x-120,y+60);
  const afterPointer=(await field.boundingBox())!;
  expect(afterPointer.x).toBeCloseTo(locked.x,0);expect(afterPointer.y).toBeCloseTo(locked.y,0);
  await page.screenshot({path:"screenshot-inline-move.png"});
  await input.press("Enter");
  await expect(field).toHaveCount(0);
  await expect.poll(async()=>Number(await pos.inputValue())-before).toBeCloseTo(.05,3);
  await expect(page.locator(".dimension:not(.live)")).toHaveCount(0);

  const moved=await pos.inputValue();
  await page.locator(".floating-toolbar").getByRole("button",{name:"Mover IFC",exact:true}).click();
  await page.mouse.click(x,y);await page.mouse.move(x+90,y);
  await input.fill("inválido");
  await expect(field.getByRole("alert")).toBeVisible();
  await input.press("Enter");
  await expect(pos).toHaveValue(moved);
  await input.press("Escape");
  await expect(field).toHaveCount(0);
  await expect(pos).toHaveValue(moved);
});
