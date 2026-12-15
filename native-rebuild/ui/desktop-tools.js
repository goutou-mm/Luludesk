import {isNewerThanCurrent,parseReleaseTag,RELEASE_VERSION} from './release-version.js';
import {t} from './localization.js';
// The baseline version comes from release-version.js. Never inline it here:
// a stale literal makes this panel announce a "new version" that the updater
// then rejects as already installed.
// The cache key carries the running version so an upgrade invalidates any
// answer cached by the previous build instead of showing it for up to a day.
const day=86400000, key='luludesk-github-release-v2@'+RELEASE_VERSION;
let latest='',checking=false,failed='';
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
    if(age>=0 && age<day && validTag(cached.tag))return cached.tag;
  }catch{}
  return '';
}
export function renderRelease(){
  const available=newer(latest);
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
    try{localStorage.setItem(key,JSON.stringify({time:Date.now(),tag:latest}));}catch{}
  }catch(error){
    latest='';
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
