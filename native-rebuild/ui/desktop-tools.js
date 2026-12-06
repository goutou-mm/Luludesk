async function checkRelease() {
  try {
    const key='luludesk-release-last-check';
    if(Date.now()-Number(localStorage.getItem(key))<86400000)return;
    const response=await fetch('https://api.github.com/repos/goutou-mm/Luludesk/releases/latest',{credentials:'omit'});
    if(response.status===404){localStorage.setItem(key,Date.now());return;}
    if(!response.ok)return;
    const release=await response.json();
    const match=/^v?(\d+)\.(\d+)\.(\d+)$/.exec(release.tag_name);
    if(!match)return;
    const current=[1,0,2], next=match.slice(1).map(Number);
    const part=next.findIndex((n,i)=>n!==current[i]);
    localStorage.setItem(key,Date.now());
    if(part<0 || next[part]<current[part])return;
    const notice=document.createElement('aside');
    notice.setAttribute('role','status');
    notice.style.cssText='position:fixed;right:16px;bottom:16px;z-index:9999;background:Canvas;color:CanvasText;padding:12px';
    notice.textContent='Luludesk '+release.tag_name+' 已发布。请前往 GitHub 仓库的 Releases 页面下载。 ';
    const close=document.createElement('button');close.textContent='关闭';close.onclick=()=>notice.remove();
    notice.append(close);document.body.append(notice);
  } catch {}
}
checkRelease();
setInterval(checkRelease,86400000);