export function descendants(categories,id){const ids=new Set([id]);let changed=true;while(changed){changed=false;for(const c of categories)if(ids.has(c.parentId)&&!ids.has(c.id)){ids.add(c.id);changed=true;}}return ids;}
export function filterLibrary(papers,categories,{category='all',query='',sort='recent'}={}){
 const set=descendants(categories,category),terms=query.normalize('NFKC').toLowerCase().split(/\s+/).filter(Boolean);
 let rows=papers.filter(p=>category==='all'||category==='starred'&&p.starred||category==='unfiled'&&!(p.categoryIds||[]).length||(p.categoryIds||[]).some(id=>set.has(id)));
 rows=rows.filter(p=>terms.every(t=>[p.title,p.name,p.chineseTitle,p.summary,...(p.keywords||[])].join(' ').normalize('NFKC').toLowerCase().includes(t)));
 return rows.sort((a,b)=>sort==='title'?(a.title||a.name).localeCompare(b.title||b.name):String(b.createdAt||'').localeCompare(String(a.createdAt||''))||a.name.localeCompare(b.name));
}

export function readingWorkspace(snapshot,current,paperPath){
 const currentCwd=snapshot.byId?.[current]?.cwd;if(currentCwd)return currentCwd;
 const active=Object.values(snapshot.byId||{}).find(row=>row.cwd&&row.retainedBy?.mainView);if(active)return active.cwd;
 const normalized=String(paperPath||'').replaceAll('\\','/');
 if(!/^(?:[A-Za-z]:\/|\/)/.test(normalized))throw Error('论文路径无效，无法建立阅读工作区。');
 const parent=normalized.slice(0,normalized.lastIndexOf('/'));return /^[A-Za-z]:$/.test(parent)?parent+'/':parent||'/';
}

export function waitForReadingSurface(source,sessionId,{timeout=5000,frame=callback=>requestAnimationFrame(callback)}={}){
 return new Promise((resolve,reject)=>{let dispose,scheduled=false,done=false;const timer=setTimeout(()=>finish(Error('阅读会话尚未就绪，请点击打开论文重试。')),timeout);
  const finish=error=>{if(done)return;done=true;clearTimeout(timer);dispose?.();error?reject(error):resolve();};
  const check=()=>{if(done||scheduled||source.getSnapshot()!==sessionId)return;scheduled=true;frame(()=>frame(()=>{scheduled=false;if(source.getSnapshot()===sessionId)finish();else check();}));};
  dispose=source.subscribe(check);check();
 });
}
