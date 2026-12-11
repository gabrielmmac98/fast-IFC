import {readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const original=await readFile(new URL('../tests/cube.ifc',import.meta.url),'utf8');
const base=original.slice(0,original.indexOf('#29='));
let next=100;const lines=[];
const add=value=>{const id=next++;lines.push(`#${id}=${value};`);return id;};
const guid=i=>'0'+i.toString(16).padStart(21,'0');
const real=n=>Number.isInteger(n)?`${n}.`:String(n);
const c=Math.cos(17*Math.PI/180),s=Math.sin(17*Math.PI/180);
const direction=add(`IFCDIRECTION((${c},${s},0.))`);
for(let floor=0;floor<40;floor++){
 const storey=add(`IFCBUILDINGSTOREY('${guid(next)}',#5,'Teste pavimento ${String(floor).padStart(2,'0')}',$,$,#16,$,$,.ELEMENT.,${real(floor*3.2)})`);
 add(`IFCRELAGGREGATES('${guid(next)}',#5,$,$,#18,(#${storey}))`);
 const elements=[];
 for(let j=0;j<384;j++){
  const point=add(`IFCCARTESIANPOINT((${real(j%24*4.2)},${real(Math.floor(j/24)*.55)},${real(floor*3.2)}))`);
  const axis=add(`IFCAXIS2PLACEMENT3D(#${point},#7,#${direction})`);
  const place=add(`IFCLOCALPLACEMENT($,#${axis})`);
  elements.push(add(`IFCWALLSTANDARDCASE('${guid(next)}',#5,'Parede teste ${floor}-${j}',$,$,#${place},#28,$)`));
 }
 add(`IFCRELCONTAINEDINSPATIALSTRUCTURE('${guid(next)}',#5,$,$,(${elements.map(i=>'#'+i).join(',')}),#${storey})`);
}
await writeFile(join(tmpdir(),'ifc-stress-15360.ifc'),base+lines.join('\n')+'\nENDSEC;\nEND-ISO-10303-21;\n');
await writeFile(new URL('../tests/rotated.ifc',import.meta.url),original.replace('#8=IFCDIRECTION((1.,0.,0.));',`#8=IFCDIRECTION((${c},${s},0.));`).replace('#16=IFCLOCALPLACEMENT($,#9);','#31=IFCAXIS2PLACEMENT3D(#6,#7,$);\n#16=IFCLOCALPLACEMENT($,#31);'));
console.log('Gerados IFCs sintéticos: parede girada e 15.360 peças / 40 pavimentos.');
