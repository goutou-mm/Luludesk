import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mountApplicationSettings} from '../application-settings.js';
import {mountTitlebar} from '../titlebar.js';
import {setLanguage} from '../localization.js';
import {RELEASE_VERSION,RELEASE_VERSION_PARTS} from '../release-version.js';
const {JSDOM}=createRequire(import.meta.url)(process.argv[2]);
const dom=new JSDOM('<header></header><main></main>',{url:'https://lume.local/',pretendToBeVisual:true});
const {document,Event}=dom.window,host=document.querySelector('main'),commands=[],languages=[];
let sent=true,backs=0;
const bridge={applicationSettings:(action,fields={})=>{commands.push([action,fields]);return sent;},
  account:(action,fields={})=>{commands.push(['account',action,fields]);return sent;},
  diagnosticReport:(action,note='')=>{commands.push(['diagnostic-report',action,note]);return sent;},send:()=>true};
const titlebar=mountTitlebar(document.querySelector('header'),bridge,()=>{},{onSettings:section=>controller.show(section)});
// The module checks for updates before Settings exists. Keep the test offline.
const key='luludesk-github-release-v2@'+RELEASE_VERSION;
const tag='v'+(RELEASE_VERSION_PARTS[0]+1)+'.0.0';
globalThis.document=document;
globalThis.window=dom.window;
Object.defineProperty(globalThis,'localStorage',{value:dom.window.localStorage});
let refresh,requests=0,reply;
globalThis.setInterval=callback=>{refresh=callback;};
globalThis.fetch=async()=>{requests++;return {ok:true,json:async()=>reply};};
localStorage.setItem(key,JSON.stringify({time:Date.now(),tag,message:'old message'}));
const {renderRelease}=await import('../desktop-tools.js');
const controller=mountApplicationSettings(host,{bridge,onAbout:renderRelease,onBack:()=>backs++,onLanguage:language=>{
  languages.push(language);setLanguage(language);titlebar.setLanguage(language);
}});
const find=selector=>{const e=host.querySelector(selector);assert.ok(e,selector);return e;};
const snapshot=(revision,fields={})=>({version:1,type:'app-settings-state',revision,language:'zh-CN',uiTheme:'dark-violet',
  balancedMode:true,autostart:false,busy:false,error:'',update:{status:'idle',version:'',progress:0},...fields});
const change=(selector,value)=>{
  const e=find(selector);
  if(e.type==='checkbox')e.checked=value;else e.value=value;
  e.dispatchEvent(new Event('change',{bubbles:true}));
  return e;
};
try {
  controller.show();
  assert.deepEqual([...host.querySelectorAll('button[data-settings-section] svg')].map(e=>e.dataset.icon),
    ['sliders','message-exclamation','circle-info'],'开机启动并入通用页，保留问题反馈入口');
  assert.deepEqual([...host.querySelectorAll('button[data-settings-section]')].map(e=>e.dataset.settingsSection),
    ['general','support','about'],'开机启动不再占用独立导航项');
  assert.equal(host.firstElementChild.dataset.settingsSection,'general');
  assert.equal(host.querySelector('[data-setting="balancedMode"],[data-settings-action="chooseWallpaperDirectory"]'),null);
  assert.equal(find('[data-setting="autostart"]').checked,true,'新用户自启默认展示开启');
  assert.equal(find('[data-setting="autostart"]').disabled,true,'真实系统确认前不能操作自启');
  controller.handleMessage(snapshot(5));
  assert.equal(find('[data-setting="autostart"]').checked,false,'已有关闭快照覆盖新用户默认展示');
  assert.equal(controller.handleMessage({type:'wallpaper-state',revision:99}),false);
  const root=host.firstElementChild;
  const toggle=find('[data-setting="autostart"]');
  toggle.focus();
  change('[data-setting="autostart"]',true);
  assert.deepEqual(commands.at(-1),['autostart',{value:true}]);
  controller.handleMessage(snapshot(5));
  assert.equal(toggle.checked,true,'同 revision 保留待确认值');
  controller.handleMessage(snapshot(6,{busy:true}));
  assert.equal(toggle.checked,true);
  controller.handleMessage(snapshot(7,{error:'preferences-save'}));
  assert.equal(toggle.checked,false,'保存失败后恢复已确认值');
  assert.equal(document.activeElement,toggle);
  assert.equal(host.firstElementChild,root);
  assert.match(find('[data-settings-message]').textContent,/保存失败/);
  assert.equal(find('[data-setting="language"]').closest('.application-settings__field').nextElementSibling
    .querySelector('[data-setting="autostart"]')!==null,true,'开机启动紧接语言设置');
  assert.equal(host.querySelector('[data-setting="uiTheme"], [data-settings-text="uiTheme"]'),null);
  assert.equal(controller.handleMessage(snapshot(9,{uiTheme:'light-blue',balancedMode:false})),true);
  assert.equal(toggle.checked,false,'已保存云白的用户继续读取其他通用设置');
  assert.equal(host.querySelector('[data-support-note]'),null,'problem feedback keeps actions but removes the optional note field');
  const autostart=change('[data-setting="autostart"]',true);
  assert.deepEqual(commands.at(-1),['autostart',{value:true}]);
  controller.handleMessage(snapshot(10,{error:'startup-write',autostart:false,balancedMode:false}));
  assert.equal(autostart.checked,false);
  controller.show('general');
  change('[data-setting="language"]','en');
  assert.deepEqual(commands.at(-1),['language',{value:'en'}]);
  assert.equal(find('[data-settings-heading]').textContent,'General');
  assert.equal(document.querySelector('[data-titlebar-settings]').title,'Settings');
  controller.handleMessage(snapshot(11,{language:'zh-CN',balancedMode:false,error:'preferences-save'}));
  assert.equal(find('[data-settings-heading]').textContent,'通用');
  assert.equal(document.querySelector('[data-titlebar-settings]').title,'设置');
  change('[data-setting="language"]','en');
  controller.handleMessage(snapshot(12,{language:'en',balancedMode:false}));
  assert.equal(find('[data-settings-heading]').textContent,'General');
  assert.deepEqual(languages.slice(-3),['en','zh-CN','en']);
  change('[data-setting="language"]','zh-TW');
  controller.handleMessage(snapshot(13,{language:'zh-TW'}));
  assert.equal(find('[data-settings-heading]').textContent,'通用');
  assert.equal(find('[data-settings-text="language"]').textContent,'語言');
  controller.handleMessage(snapshot(14,{language:'zh-CN',uiTheme:'light-blue'}));
  controller.show('user');
  assert.equal(root.dataset.settingsSection,'general','旧用户页入口回到通用设置');
  assert.equal(host.querySelector('[data-settings-panel="user"]'),null);
  const panel=find('[data-settings-panel="general"]');
  panel.scrollTop=117;panel.dispatchEvent(new Event('scroll'));
  find('[data-settings-back]').click();
  assert.equal(backs,1);
  host.replaceChildren(document.createElement('div'));
  controller.show('general');
  assert.equal(host.firstElementChild,root,'主线程替换页面后复用原节点');
  assert.equal(find('[data-setting="autostart"]'),toggle);
  assert.equal(panel.scrollTop,117);
  const arrow=document.querySelector('[data-release-arrow]');
  assert.equal(arrow.hidden,false);
  assert.equal(requests,0,'有效版本缓存不需要网络');
  arrow.click();
  assert.equal(root.dataset.settingsSection,'about');
  const status=find('[data-release-status]'),check=find('[data-release-check]'),upgrade=find('[data-release-download]');
  assert.equal(status.textContent,'发现新版本 '+tag);
  assert.equal(upgrade.hidden,false);
  upgrade.click();
  assert.deepEqual(commands.at(-1),['diagnostic-report','open-release',tag]);
  controller.handleMessage(snapshot(15,{language:'en'}));
  assert.equal(upgrade.textContent,'Upgrade now');
  assert.equal(status.textContent,'New version available '+tag);
  sent=false;upgrade.click();sent=true;
  assert.match(status.textContent,/could not start the updater/i);
  const originalFetch=globalThis.fetch;
  const release=tag_name=>({tag_name,assets:[{name:'LuludeskSetup-'+tag_name.slice(1)+'.exe',size:1000}]});
  for(const line of [0,1,2]){
    const urls=[];
    globalThis.fetch=async url=>{
      urls.push(url);
      if(urls.length<=line)return {ok:false,status:403};
      return {ok:true,json:async()=>release(tag)};
    };
    check.click();await new Promise(setImmediate);
    assert.deepEqual(urls.map(url=>new URL(url).host),['goutou-mm.github.io','raw.githubusercontent.com','api.github.com'].slice(0,line+1));
    assert.equal(status.textContent,'New version available '+tag);
  }
  const history=find('[data-release-history]');
  globalThis.fetch=async()=>({ok:true,json:async()=>[{tag_name:tag,body:'<b>Saved notes</b>'}]});
  history.open=true;
  history.dispatchEvent(new window.Event('toggle'));await new Promise(setImmediate);
  assert.ok(history.textContent.includes('<b>Saved notes</b>'));
  delete history.dataset.loaded;
  globalThis.fetch=async()=>{throw Error('offline')};
  history.dispatchEvent(new window.Event('toggle'));await new Promise(setImmediate);
  assert.match(history.textContent,/Offline.*Saved notes/s);
  history.open=false;
  let limits=0;
  globalThis.fetch=async()=>{limits++;return {ok:false,status:429};};
  check.click();await new Promise(setImmediate);
  assert.equal(limits,3);
  assert.match(status.textContent,/Cannot reach/);
  globalThis.fetch=originalFetch;
  reply={tag_name:tag,prerelease:true};
  check.click();
  assert.equal(check.disabled,true);
  assert.equal(upgrade.disabled,true);
  assert.equal(status.textContent,'Checking for updates…');
  await new Promise(setImmediate);
  assert.equal(check.disabled,false);
  assert.equal(status.getAttribute('role'),'alert');
  assert.equal(upgrade.hidden,true);
  assert.equal(arrow.hidden,true);
  reply=release('v'+RELEASE_VERSION);
  check.click();
  await new Promise(setImmediate);
  assert.equal(status.textContent,'You are up to date');
  assert.equal(status.getAttribute('role'),'status');
  assert.equal(upgrade.hidden,true);
  for(const cached of [{time:Date.now(),tag:'invalid'},{time:Date.now()+86400000,tag},{time:0,tag}]){
    localStorage.setItem(key,JSON.stringify(cached));
    const count=requests;await refresh();
    assert.equal(requests,count+1,'无效、未来或过期缓存需要重新检查');
    assert.equal(arrow.hidden,true);
  }
  controller.show('general');
  status.textContent='';
  controller.show('about');
  assert.equal(status.textContent,'You are up to date','深链接进入关于页时同步状态');
  controller.handleMessage(snapshot(24,{update:{status:'available',version:'2.0',progress:0}}));
  for(const action of ['checkUpdate','downloadUpdate','installUpdate'])
    assert.equal(host.querySelector(`[data-settings-action="${action}"]`),null);
  controller.show('diagnostics');
  assert.equal(find('[data-settings-heading]').textContent,'通用');
  assert.equal(host.querySelector('[data-settings-section="diagnostics"]'),null,'诊断入口本版隐藏');
  assert.equal(find('[data-settings-panel="diagnostics"]').hidden,true,'深链接不会打开已禁用诊断页');
  controller.handleMessage(snapshot(25,{language:'en'}));
  assert.equal(find('[data-settings-heading]').textContent,'General');
  controller.handleMessage(snapshot(26,{language:'zh-CN'}));
  controller.show('support');
  assert.equal(find('[data-settings-heading]').textContent,'问题反馈');
  assert.equal(find('[data-settings-panel="support"]').hidden,false,'正式反馈页面允许通过导航打开');
  assert.equal(find('[data-settings-text="supportHelp"]').textContent,'解决方式请查看');
  const supportDocument=find('a[data-support-action="open-help"]');
  assert.equal(supportDocument.textContent,'Luludesk 问题跟踪');
  assert.equal(supportDocument.href,'https://github.com/goutou-mm/Luludesk/issues');
  supportDocument.click();
  assert.deepEqual(commands.at(-1),['diagnostic-report','open-help','']);
  controller.show('general');
  sent=false;
  change('[data-setting="autostart"]',true);
  assert.equal(toggle.checked,false);
  assert.match(find('[data-settings-message]').textContent,/宿主未连接/);
  const count=commands.length;
  controller.dispose();titlebar.dispose();
  assert.equal(controller.handleMessage(snapshot(30)),false);
  controller.show('general');
  assert.equal(host.children.length,0);
  toggle.dispatchEvent(new Event('change',{bubbles:true}));
  assert.equal(commands.length,count);
  const recovered=mountApplicationSettings(host,{bridge});
  recovered.handleMessage(snapshot(40,{language:'en',balancedMode:false,autostart:true,error:'balanced-runtime'}));
  assert.equal(find('[data-settings-heading]').textContent,'General','初次带错误快照仍包含已确认的语言');
  assert.equal(host.querySelector('[data-setting="balancedMode"]'),null);
  assert.equal(find('[data-setting="autostart"]').checked,true);
  assert.match(find('[data-settings-message]').textContent,/wallpaper.*policy/i);
  for(const [index,[error,pattern]] of [
    ['preferences-save',/保存失败/],['preferences-read',/读取失败/],
    ['autostart-write',/开机启动.*失败/],['balanced-runtime',/壁纸.*失败/],
    ['update-disabled',/不支持.*下载.*安装/],['update-incompatible',/不兼容/],
    ['update-tls',/验证/],['update-timeout',/超时/],
    ['preferences-load',/读取失败/],['startup-read',/开机启动.*失败/],['startup-write',/开机启动.*失败/],
    ['startup-rollback',/开机启动.*恢复失败/],['update-unavailable',/不支持.*下载.*安装/],
  ].entries()) {
    recovered.handleMessage(snapshot(41+index,{error}));
    assert.match(find('[data-settings-message]').textContent,pattern,error);
  }
  sent=true;
  recovered.show('autostart');
  assert.equal(find('[data-settings-heading]').textContent,'通用','retired startup deep link falls back to General');
  change('[data-setting="autostart"]',true);
  recovered.handleMessage(snapshot(60,{autostart:true,error:'startup-rollback'}));
  assert.equal(find('[data-setting="autostart"]').checked,true,'回滚失败时以 native 实际确认状态为准，不捏造回滚成功');
  recovered.handleMessage(snapshot(61,{autostart:true,error:'autostart-conflict'}));
  assert.equal(find('[data-setting="autostart"]').checked,true,'其他目录旧版命令仍在自启时不能假关闭');
  assert.match(find('[data-settings-message]').textContent,/启动项.*未.*更改|未.*更改.*启动项/);
  recovered.dispose();
  console.log('设置 DOM：自启归入通用、旧主题兼容、繁体切换、pending/错误回退、旧账号入口、更新缓存与重试、反馈回归通过。');
} finally {
  controller.dispose();titlebar.dispose();dom.window.close();
}
