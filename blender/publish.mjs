/** Files finished pictures in blender/pictures (the website no longer shows them): node blender/publish.mjs <folder with PNGs> <review data folder>
 *  Reads, never changes, the review: until the newest NC Tower submission is approved, the website calls the pictures drafts. */
import sharp from 'sharp'; import fs from 'node:fs'; import { DatabaseSync } from 'node:sqlite';
const [dir, review] = process.argv.slice(2), order = ['avenue', 'evening', 'street', 'restaurant', 'office', 'sky', 'above'];
const db = new DatabaseSync(review + '/review.db', { readOnly:true }), last = db.prepare('select id, file_name, status from submission order by id desc limit 1').get(); db.close(); if (!last) throw new Error('no submission in ' + review);
const have = order.filter(n => fs.existsSync(`${dir}/${n}.png`)); fs.mkdirSync('blender/pictures', { recursive:true });
await Promise.all(have.map(async n => { await sharp(`${dir}/${n}.png`).webp({ quality:84 }).toFile(`blender/pictures/${n}.webp`); await sharp(`${dir}/${n}.png`).resize(320).webp({ quality:76 }).toFile(`blender/pictures/${n}-s.webp`); }));
fs.writeFileSync('blender/pictures/images.json', JSON.stringify({ images:have, approved:last.status === 'approved' })); console.log(have.length, 'pictures;', last.file_name, 'is', last.status);
