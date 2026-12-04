import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const repo=process.env.GITHUB_REPOSITORY,tag=process.env.GITHUB_REF_NAME,token=process.env.GH_TOKEN;
const pkg=JSON.parse(readFileSync('package.json','utf8'));
assert.equal(repo,'jinxiao123580-hub/dsh-articlereading');assert.equal(tag,'v'+pkg.version);assert.ok(token,'workflow token missing');
const headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'dsh-articlereading-release'};
async function call(path,body){const response=await fetch('https://api.github.com/repos/'+repo+path,{method:body?'POST':'GET',headers:{...headers,'content-type':'application/json'},...body?{body:JSON.stringify(body)}:{}});if(!response.ok)throw Error('GitHub release HTTP '+response.status);return response.json();}
let release;try{release=await call('/releases/tags/'+encodeURIComponent(tag));}catch{release=await call('/releases',{tag_name:tag,name:tag,prerelease:true,body:readFileSync('docs/RELEASE_NOTES.md','utf8')});}
const name=pkg.name+'-'+pkg.version+'.tgz',bytes=readFileSync(name),sum=createHash('sha256').update(bytes).digest('hex');
for(const [asset,data,type] of [[name,bytes,'application/gzip'],['SHA256SUMS',Buffer.from(sum+'  '+name+'\n'),'text/plain']]){
 if(release.assets?.some(a=>a.name===asset))continue;
 const url=new URL(release.upload_url.replace(/\{.*$/,''));url.searchParams.set('name',asset);
 const response=await fetch(url,{method:'POST',headers:{...headers,'content-type':type},body:data});if(!response.ok)throw Error('Asset upload HTTP '+response.status);
}
console.log(release.html_url);
