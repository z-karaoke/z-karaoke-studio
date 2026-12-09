import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas';
import fs from 'node:fs';
import { drawCover, drawStageBackground, drawLyrics, logoRect } from '/home/user/zks/src/shared/draw.js';
const F='/home/user/zks/assets/fonts/';
GlobalFonts.registerFromPath(F+'Rubik-Black.ttf','Rubik Black');
GlobalFonts.registerFromPath(F+'LilitaOne-Regular.ttf','Lilita One');
GlobalFonts.registerFromPath(F+'KaushanScript-Regular.ttf','Kaushan Script');
const logo = await loadImage('/home/user/zks/assets/brand/logo-vertical.png');
for (const [W,H] of [[1920,1080],[1080,1920]]) {
  const c=createCanvas(W,H); const ctx=c.getContext('2d');
  drawCover(ctx,W,H,{title:'Te Amo y Más',artist:'Grupo 5',logo});
  fs.writeFileSync(`/tmp/cover_${W}.png`, c.toBuffer('image/png'));
}
