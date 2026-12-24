import {isNewerThanCurrent,parseReleaseTag,RELEASE_VERSION} from './release-version.js';
import {t} from './localization.js';
// The baseline version comes from release-version.js. Never inline it here:
// a stale literal makes this panel announce a "new version" that the updater
// then rejects as already installed.
// The cache key carries the running version so an upgrade invalidates any
// answer cached by the previous build instead of showing it for up to a day.
const day=86400000, key='luludesk-github-release-v2@'+RELEASE_VERSION;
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
    if(age>=0 && age<day && validTag(cached.tag)){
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
document.addEventListener('toggle',async event=>{
  const box=event.target;
  if(!box.matches?.('[data-release-history]')||!box.open||box.dataset.loaded)return;
  const out=box.querySelector('div');
  out.textContent=t('正在加载…','Loading…');
  try{
    const response=await fetch(releases+'?per_page=10',{credentials:'omit',signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw Error();
    const rows=(await response.json()).filter(item=>item&&!item.draft&&!item.prerelease&&validTag(item.tag_name));
    out.replaceChildren();
    for(const item of rows){
      const p=document.createElement('p');
      p.textContent=item.tag_name+'\n'+releaseBody(item);
      out.append(p);
    }
    box.dataset.loaded='1';
  }catch{out.textContent=t('加载失败，收起后可重试','Close and reopen to retry');}
},true);
async function requestTag(list){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),8000);
  try{
    const response=await fetch(releases+(list?'?per_page=10':'/latest'),{
      credentials:'omit',cache:'no-store',signal:controller.signal});
    if(!response.ok)throw Error(String(response.status));
    const data=await response.json();
    const release=list && Array.isArray(data)
      ? data.find(item=>item && !item.draft && !item.prerelease && validTag(item.tag_name))
      : data;
    if(!release || release.draft || release.prerelease || !validTag(release.tag_name))throw Error('invalid');
    const version=release.tag_name.replace(/^v/,'');
    const patch='LuludeskPatch-'+RELEASE_VERSION+'-to-'+version+'.exe';
    const assets=Array.isArray(release.assets)?release.assets:[];
    const asset=assets.find(a=>a?.name===patch)||assets.find(a=>a?.name==='LuludeskSetup-'+version+'.exe');
    const size=asset&&Number.isFinite(asset.size)&&newer(release.tag_name)
      ?' · '+(asset.name===patch?t('增量包','Delta'):t('完整包','Full'))+' '+(asset.size/1048576).toFixed(1)+' MB':'';
    details=release.tag_name+size+'\n'+releaseBody(release);
    return release.tag_name;
  }finally{clearTimeout(timer);}
}
function limited(error){return ['403','429'].includes(error.message);}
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
    try{latest=await requestTag(false);}
    catch(error){
      if(limited(error))throw error;
      latest=await requestTag(true);
    }
    try{localStorage.setItem(key,JSON.stringify({time:Date.now(),tag:latest,details}));}catch{}
  }catch(error){
    latest='';details='';
    failed=limited(error)?t('GitHub 暂时限制了请求，请稍后重试。','GitHub request limit reached. Try again later.'):
      error.name==='AbortError'?t('连接 GitHub 超时，请检查网络后重试。','GitHub timed out. Check your connection and retry.'):
      error.message==='invalid'||error.name==='SyntaxError'?t('未获取到有效的正式版信息。','No valid stable release found.'):
      t('无法连接 GitHub，请检查网络或代理设置。','Cannot reach GitHub. Check your network or proxy.');
  }
  finally{checking=false;renderRelease();}
}
document.addEventListener('click',event=>{
  if(event.target.closest('[data-release-check]'))void check(true);
});
window.addEventListener('DOMContentLoaded',renderRelease);
void check();
setInterval(()=>check(),day);
