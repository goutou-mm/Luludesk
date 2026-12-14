import {isNewerThanCurrent,parseReleaseTag,RELEASE_VERSION} from './release-version.js';
import {t} from './localization.js';
// The baseline version comes from release-version.js. Never inline it here:
// a stale literal makes this panel announce a "new version" that the updater
// then rejects as already installed.
// The cache key carries the running version so an upgrade invalidates any
// answer cached by the previous build instead of showing it for up to a day.
const day=86400000, key='luludesk-github-release-v2@'+RELEASE_VERSION;
let latest='',checking=false,failed=false;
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
      failed?t('检查失败，请重试。','Could not check for updates. Please try again.'):
      available?t('发现新版本 ','New version available ')+latest:
      t('已是最新版本','You are up to date');
    status.setAttribute('role',failed?'alert':'status');
    if(status.textContent!==message)status.textContent=message;
  }
  const button=document.querySelector('[data-release-check]');
  if(button)button.disabled=checking;
}
async function check(manual=false){
  if(checking)return;
  failed=false;
  const cached=manual?'':cachedTag();
  if(cached){
    latest=cached;
    renderRelease();return;
  }
  checking=true;renderRelease();
  try{
    const response=await fetch('https://api.github.com/repos/goutou-mm/Luludesk/releases/latest',{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw Error();
    const release=await response.json();
    if(release.draft || release.prerelease || !validTag(release.tag_name))throw Error();
    latest=release.tag_name;
    try{localStorage.setItem(key,JSON.stringify({time:Date.now(),tag:latest}));}catch{}
  }catch{latest='';failed=true;}
  finally{checking=false;renderRelease();}
}
document.addEventListener('click',event=>{
  if(event.target.closest('[data-release-check]'))void check(true);
});
window.addEventListener('DOMContentLoaded',renderRelease);
void check();
setInterval(()=>check(),day);
