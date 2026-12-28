import {isNewerThanCurrent,parseReleaseTag,RELEASE_VERSION} from './release-version.js';
import {t} from './localization.js';
// The baseline version comes from release-version.js. Never inline it here:
// a stale literal makes this panel announce a "new version" that the updater
// then rejects as already installed.
// The cache key carries the running version so an upgrade invalidates any
// answer cached by the previous build instead of showing it for the remainder of the cache interval.
const refreshInterval=6*60*60*1000, key='luludesk-github-release-v2@'+RELEASE_VERSION;
let details='',latest='',checking=false,failed='';
function newer(tag){
  return isNewerThanCurrent(tag);
}
function validTag(tag){
  return typeof tag==='string' && parseReleaseTag(tag)?.every(Number.isSafeInteger);
}
function cachedTag(){
  try{
    const cached=JSON.parse(localStorage.getItem(key)||'null');
    const age=Number.isFinite(cached?.time)?Date.now()-cached.time:Infinity;
    if(age>=0 && age<refreshInterval && validTag(cached.tag)){
      details=typeof cached.details==='string'?cached.details:'';
      return cached.tag;
    }
  }catch{}
  return '';
}
export function renderRelease(){
  const available=newer(latest);
  const notes=document.querySelector('[data-release-notes]');
  if(notes){
    notes.hidden=!details;
    notes.textContent=details;
  }
  const arrow=document.querySelector('[data-release-arrow]');
  if(arrow)arrow.hidden=!available;
  const download=document.querySelector('[data-release-download]');
  if(download){
    download.hidden=!available;
    download.disabled=checking;
    download.dataset.releaseDownload=available?latest:'';
  }
  const status=document.querySelector('[data-release-status]');
  if(status){
    const message=checking?t('正在检查更新…','Checking for updates…'):
      failed?failed:
      available?t('发现新版本 ','New version available ')+latest:
      t('已是最新版本','You are up to date');
    status.dataset.current=String(!!latest&&!available&&!checking&&!failed);
    status.setAttribute('role',failed?'alert':'status');
    if(status.textContent!==message)status.textContent=message;
  }
  const button=document.querySelector('[data-release-check]');
  if(button)button.disabled=checking;
}
const releases='https://api.github.com/repos/goutou-mm/Luludesk/releases';
function releaseBody(item){
  return (typeof item.body==='string'?item.body:'').slice(0,6000).replace(/^#{1,6}\s+/gm,'').replace(/\*\*/g,'').trim()||t('暂无更新说明','No release notes');
}
const hosts=['https://goutou-mm.github.io/Luludesk/','https://raw.githubusercontent.com/goutou-mm/Luludesk/gh-pages/'];
const historyKey='luludesk-release-history-v1';
function stable(row){
  return row && !row.draft && !row.prerelease && validTag(row.tag_name);
}
async function readFeed(history,manual=false){
  const suffix=manual?'?t='+Date.now():'';
  const urls=hosts.map(host=>host+(history?'history':'latest')+'.json'+suffix);
  urls.push(releases+(history?'?per_page=10':'/latest'));
  for(const url of urls){
    try{
      const response=await fetch(url,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(5000)});
      if(!response.ok)continue;
      const data=await response.json();
      if(history){
        const rows=Array.isArray(data)?data.filter(stable).slice(0,10):[];
        if(rows.length)return rows.map(item=>({tag_name:item.tag_name,body:releaseBody(item)}));
      }else if(stable(data)){
        const v=data.tag_name.replace(/^v/,'');
        if(!Array.isArray(data.assets)||!data.assets.some(asset=>asset?.name==='LuludeskSetup-'+v+'.exe'&&asset.size>0))continue;
        return data;
      }
    }catch{}
  }
  throw Error('offline');
}
function showHistory(out,rows){
  out.replaceChildren();
  for(const item of rows){
    const p=document.createElement('p');
    p.textContent=item.tag_name+'\n'+releaseBody(item);
    out.append(p);
  }
}
document.addEventListener('toggle',async event=>{
  const box=event.target;
  if(!box.matches?.('[data-release-history]')||!box.open||box.dataset.loaded==='pending')return;
  const age=Date.now()-Number(box.dataset.loaded);
  if(age>=0&&age<5*60*1000)return;
  const out=box.querySelector('div');
  box.dataset.loaded='pending';
  let cached=[];
  try{
    const data=JSON.parse(localStorage.getItem(historyKey));
    if(Array.isArray(data))cached=data.filter(stable).slice(0,10);
  }catch{}
  if(cached.length)showHistory(out,cached);
  else out.textContent=t('正在加载…','Loading…');
  try{
    const rows=await readFeed(true,true);
    showHistory(out,rows);
    try{localStorage.setItem(historyKey,JSON.stringify(rows));}catch{}
    box.dataset.loaded=String(Date.now());
  }catch{
    delete box.dataset.loaded;
    if(cached.length)out.prepend(t('离线 · 已保存的更新历史','Offline · Saved history'));
    else out.textContent=t('加载失败，收起后可重试','Close and reopen to retry');
  }
},true);
async function requestTag(manual){
    const release=await readFeed(false,manual);
    const version=release.tag_name.replace(/^v/,'');
    const patch='LuludeskPatch-'+RELEASE_VERSION+'-to-'+version+'.exe';
    const assets=Array.isArray(release.assets)?release.assets:[];
    const asset=assets.find(a=>a?.name===patch)||assets.find(a=>a?.name==='LuludeskSetup-'+version+'.exe');
    const size=asset&&Number.isFinite(asset.size)&&newer(release.tag_name)
      ?' · '+(asset.name===patch?t('增量包','Delta'):t('完整包','Full'))+' '+(asset.size/1048576).toFixed(1)+' MB':'';
    details=release.tag_name+size+'\n'+releaseBody(release);
    return release.tag_name;
 }
async function check(manual=false){
  if(checking)return;
  failed='';
  const cached=manual?'':cachedTag();
  if(cached){
    latest=cached;
    renderRelease();return;
  }
  checking=true;renderRelease();
  try{
    const previous=latest;
    latest=await requestTag(manual);
    const history=document.querySelector('[data-release-history]');
    if(history && previous!==latest && history.dataset.loaded!=='pending'){
      delete history.dataset.loaded;
      if(history.open)history.dispatchEvent(new window.Event('toggle'));
    }
    try{localStorage.setItem(key,JSON.stringify({time:Date.now(),tag:latest,details}));}catch{}
  }catch{
    latest='';details='';
    failed=t('暂时无法连接更新服务，请检查网络后重试。','Cannot reach the update service. Check your network and retry.');
  }
  finally{checking=false;renderRelease();}
}
document.addEventListener('click',event=>{
  if(event.target.closest('[data-release-check]'))void check(true);
});
window.addEventListener('DOMContentLoaded',renderRelease);
void check();
setInterval(()=>check(),refreshInterval);
