/* Refreshes the /cssmend/ demo from the cssmend project next to this one:
     node tools/cssmend-data.mjs ../cssmend
   The CSS shown on the page is what the tool really wrote in its last benchmark run. Nothing is edited by hand. */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const from = path.resolve(process.argv[2] ?? '../cssmend');
const PICK = [['team', 'blind', 'team-member-rows'], ['sidebar', 'holdout', 'dashboard-sidebar'], ['table', 'blind', 'invoices-table'], ['product', 'holdout', 'product-card'], ['tabs', 'blind', 'account-tabs-ar'], ['toolbar', 'blind', 'document-toolbar']];
const out = [];
for (const [id, set, name] of PICK) {
  const { pages } = await import(pathToFileURL(path.join(from, 'bench', `${set}.js`)).href);
  const r = JSON.parse(fs.readFileSync(path.join(from, 'bench/out', `${set}-${name}.json`), 'utf8'));
  out.push({ id, html: pages.find(p => p.name === name).html, css: r.css, fixed: r.pass, tried: r.tried });
}
fs.writeFileSync('src/data/cssmend.json', JSON.stringify(out, null, 1) + '\n');
const probe = fs.readFileSync(path.join(from, 'src/probe.js'), 'utf8').replace('export function probe', 'function probe')
  // The page only needs the stress and the measuring. The part that finds fixes stays in the tool.
  .replace(/\r/g, '').replace(/\n  \/\*\* Where everything you can see[\s\S]*$/, '\n}');
if (/T\.ideas|rulesFor/.test(probe) || !/T\.measure/.test(probe)) throw new Error('probe.js changed: check where the measuring part ends');
fs.writeFileSync('public/assets/cssmend/probe.js', `/* The part of cssmend that runs inside a page: it stresses the text and measures what breaks. */\n(() => {\n${probe}\nprobe();\n})();\n`);
console.log(out.map(p => `${p.id}: ${p.fixed ? 'fixed' : 'not fixed'}, ${p.tried} ideas`).join('\n'));
