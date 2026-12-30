/** Puts test pictures side by side: node blender/sheet.mjs <folder> <out.jpg> <views…> */
import sharp from 'sharp'; const [dir, out, ...v] = process.argv.slice(2), W = 800, H = 450, c = v.length > 1 ? 2 : 1;
await sharp({ create:{ width:W * c, height:H * Math.ceil(v.length / c), channels:3, background:'#fff' } }).composite(await Promise.all(v.map(async (n, i) => ({ input:await sharp(`${dir}/${n}.png`).resize(W, H).toBuffer(), left:i % c * W, top:Math.floor(i / c) * H })))).jpeg({ quality:88 }).toFile(out);
