import {isNewerThanCurrent,parseReleaseTag,RELEASE_VERSION} from './release-version.js';
// The baseline version comes from release-version.js. Never inline it here:
// a stale literal makes this panel announce a "new version" that the updater
// then rejects as already installed.
// The cache key carries the running version so an upgrade invalidates any
// answer cached by the previous build instead of showing it for up to a day.
const day=86400000, key='luludesk-github-release-v2@'+RELEASE_VERSION;
let latest='',message='',checking=false;
function newer(tag){
  return isNewerThanCurrent(tag);
}
function render(){
  const available=newer(latest);
  for(const el of document.querySelectorAll('[data-release-arrow],[data-release-download]'))el.hidden=!available;
  const download=document.querySelector('[data-release-download]');
  if(download)download.dataset.releaseDownload=available?latest:'';
  const status=document.querySelector('[data-release-status]');
  if(status)status.textContent=message || (available?'发现新版本 '+latest:'');
  const button=document.querySelector('[data-release-check]');
  if(button)button.disabled=checking;
}
async function check(manual=false){
  if(checking)return;
  try{
    const cached=JSON.parse(localStorage.getItem(key)||'null');
    if(cached && !manual && Date.now()-cached.time<day){
      latest=cached.tag;
      // Recompute the verdict against the running build instead of replaying
      // the message stored by whatever build wrote the cache.
      message=newer(latest)?'发现新版本 '+latest:'已是最新版本';
      render();return;
    }
  }catch{}
  checking=true;message='正在检查更新…';render();
  try{
    const response=await fetch('https://api.github.com/repos/goutou-mm/Luludesk/releases/latest',{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw Error();
    const release=await response.json();
    if(!parseReleaseTag(release.tag_name))throw Error();
    latest=release.tag_name;
    message=newer(latest)?'发现新版本 '+latest:'已是最新版本';
    try{localStorage.setItem(key,JSON.stringify({time:Date.now(),tag:latest}));}catch{}
  }catch{message='检查失败，请重试。';}
  finally{checking=false;render();}
}
document.addEventListener('click',event=>{
  if(event.target.closest('[data-release-check]'))void check(true);
  else if(event.target.closest('[data-titlebar-settings],[data-release-arrow],[data-settings-section]'))queueMicrotask(render);
});
window.addEventListener('DOMContentLoaded',render);
void check();
setInterval(()=>check(),day);
