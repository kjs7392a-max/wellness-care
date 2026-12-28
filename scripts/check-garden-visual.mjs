import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const dest='garden-visual-check';
await mkdir(dest,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const page=await browser.newPage({viewport:{width:1365,height:875},deviceScaleFactor:1});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text())});
await page.goto('http://127.0.0.1:3010/garden-v2-preview',{waitUntil:'domcontentloaded',timeout:60000});
await page.locator('canvas').first().waitFor({timeout:15000});
await page.waitForTimeout(13000);
await page.screenshot({path:dest+'/village-entry.png'});
const ready=await page.getByText('마음정원에 들어가고 있어요.').count();
console.log('loading still shown?',ready);
const buttons=await page.locator('nav button').allTextContents();
console.log('destination buttons',buttons);
const church=page.locator('nav button').filter({hasText:'교회'}).first();
if(await church.isVisible()){
 await church.click();
 await page.waitForTimeout(32000);
 await page.screenshot({path:dest+'/church-interior.png'});
 // Pan the interior camera; render must change without a server reload.
 const canvas=page.locator('canvas').first();
 const box=await canvas.boundingBox();
 if(box){
  const x=box.x+box.width*.5,y=box.y+box.height*.5;
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x+230,y-60,{steps:14});await page.mouse.up();
  await page.waitForTimeout(1400);
  await page.screenshot({path:dest+'/church-rotated.png'});
 }
}
console.log('browser errors',errors.slice(0,20));
console.log('webgl support:',await page.evaluate(()=>{const c=document.createElement('canvas');return !!(c.getContext('webgl2')||c.getContext('webgl'))}));
await browser.close();
if(errors.some(e=>/Cannot read properties|TypeError|WebGLRenderer: Error/.test(e)))process.exitCode=1;
