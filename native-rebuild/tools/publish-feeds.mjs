import {mkdir,writeFile} from 'node:fs/promises';
const api='https://api.github.com/repos/goutou-mm/Luludesk/';
async function request(path,data,method='POST'){
  const response=await fetch(api+path,{
    method:data?method:'GET',
    headers:{Authorization:'Bearer '+process.env.GH_TOKEN,'Content-Type':'application/json'},
    body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(30000)
  });
  if(!response.ok)throw Error(path+' '+response.status);
  return response.json();
}
const valid=x=>!x.draft&&!x.prerelease&&/^v\d+\.\d+\.\d+$/.test(x.tag_name);
const entry=x=>({tag_name:x.tag_name,body:(x.body||'').slice(0,6000),published_at:x.published_at});
const latest=await request('releases/latest');
if(!valid(latest))throw Error('Not a stable release');
const assets=latest.assets.filter(a=>a.state==='uploaded'&&/^Luludesk(Setup|Patch)-[\d.to-]+\.exe$/.test(a.name))
  .map(({name,size,digest})=>({name,size,digest}));
const setup=assets.find(a=>a.name==='LuludeskSetup-'+latest.tag_name.slice(1)+'.exe');
if(!setup?.digest)throw Error('Missing full installer');
const history=(await request('releases?per_page=50')).filter(valid).slice(0,10).map(entry);
const files={'latest.json':{...entry(latest),assets},'history.json':history};
await mkdir('feeds',{recursive:true});
const tree=[];
for(const [path,value] of Object.entries(files)){
  const content=JSON.stringify(value);
  await writeFile('feeds/'+path,content);
  tree.push({path,type:'blob',mode:'100644',content});
}
const branch='gh-pages';
const ref=(await request('git/matching-refs/heads/'+branch)).find(r=>r.ref==='refs/heads/'+branch);
const parent=ref?.object.sha;
const created=await request('git/trees',{tree});
if(!parent||(await request('git/commits/'+parent)).tree.sha!==created.sha){
  const commit=await request('git/commits',{message:'Publish update feed '+latest.tag_name,tree:created.sha,parents:parent?[parent]:[]});
  if(parent)await request('git/refs/heads/'+branch,{sha:commit.sha,force:false},'PATCH');
  else await request('git/refs',{ref:'refs/heads/'+branch,sha:commit.sha});
}
console.log(latest.tag_name,history.length,assets.length);
