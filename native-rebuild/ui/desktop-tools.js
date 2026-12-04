document.addEventListener('click', event => {
  if (!event.target.closest('[data-translate-tool]')) return;
  const dialog = document.createElement('dialog');
  dialog.innerHTML = '<form method="dialog"><button>关闭</button></form><h2>文本翻译</h2><select aria-label="翻译方向"><option value="en|zh">英文 → 中文</option><option value="zh|en">中文 → 英文</option></select><p><textarea aria-label="原文" placeholder="输入原文"></textarea></p><button type="button" data-local>本地翻译</button> <button type="button" data-online>发送至 MyMemory 免费翻译</button><p role="status"></p>';
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove(), {once:true});
  dialog.showModal();
  let revision = 0;
  dialog.addEventListener('click', async event => {
    if (!event.target.matches('[data-local],[data-online]')) return;
    const id = ++revision;
    const status = dialog.querySelector('[role=status]');
    const text = dialog.querySelector('textarea').value.trim();
    const [sourceLanguage,targetLanguage] = dialog.querySelector('select').value.split('|');
    if (!text) {status.textContent='请输入原文。';return;}
    status.textContent='正在翻译…';
    let translator;
    try {
      let result;
      if (event.target.matches('[data-local]')) {
        if (!globalThis.Translator) throw Error('当前 WebView2 未提供本地翻译，可选择在线翻译。');
        translator = await globalThis.Translator.create({sourceLanguage,targetLanguage});
        result = await translator.translate(text);
      } else {
        if (new TextEncoder().encode(text).length > 500) throw Error('在线翻译每次最多 500 字节，请分段。');
        const params = new URLSearchParams({q:text,langpair:sourceLanguage+'|'+targetLanguage});
        const response = await fetch('https://api.mymemory.translated.net/get?'+params,{credentials:'omit'});
        if (response.status === 429) throw Error('免费翻译接口暂时限流，请稍后重试。');
        if (!response.ok) throw Error('在线翻译暂时不可用。');
        const data = await response.json();
        if (Number(data.responseStatus)!==200) throw Error('在线翻译暂时不可用或已达到免费额度。');
        result = data.responseData.translatedText;
      }
      if(id===revision)status.textContent=result;
    } catch(error) {if(id===revision)status.textContent=error.message;}
    finally {translator?.destroy();}
  });
});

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
    const current=[1,0,0], next=match.slice(1).map(Number);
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