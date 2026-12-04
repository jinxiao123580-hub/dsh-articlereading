import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const cli=process.env.npm_execpath;
if(!cli)throw Error('Run npm run check:package');
const result=JSON.parse(execFileSync(process.execPath,[cli,'pack','--dry-run','--json','--ignore-scripts'],{encoding:'utf8'}))[0];
for(const entry of result.files){
 const path=entry.path;
 assert.ok(!/(^|\/)(node_modules|data|papers|translation-cache|\.git)(\/|$)|\.pdf$|(^|\/)\.env(?:\.|$)/i.test(path),'private/runtime file: '+path);
 if(/\.(?:js|json|ya?ml|mjs|md|css|txt)$/.test(path)){
  const text=readFileSync(path,'utf8');
  assert.ok(!/(?:[A-Z]:[\\/](?:Users[\\/]|AI项目总库)|(?:ghp_|github_pat_|sk-)[A-Za-z0-9_]{20,})/i.test(text),'machine-specific path or credential pattern: '+path);
 }
}
const pkg=JSON.parse(readFileSync('package.json','utf8')),manifest=JSON.parse(readFileSync('dsh.plugin.json','utf8'));
assert.equal(pkg.name,'dsh-articlereading');assert.equal(manifest.id,pkg.name);assert.equal(manifest.version,pkg.version);
const patch=readFileSync('cordis.patch.yml','utf8');assert.ok(!patch.includes('stateFile:'));assert.match(patch,/id: dsh-articlereading/);
assert.ok(result.files.some(x=>x.path==='lib/client.js'));assert.ok(result.files.some(x=>x.path==='licenses/Apache-2.0.txt'));
console.log(JSON.stringify({pass:true,files:result.files.length,unpackedBytes:result.unpackedSize,package:pkg.name,version:pkg.version}));
