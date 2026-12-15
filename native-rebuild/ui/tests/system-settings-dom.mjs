// 通过 LUME_JSDOM_PATH 或首个参数加载既有 jsdom 依赖，不随产品发布。
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {installStartupBrowserApis} from './startup-dom.mjs';
const {JSDOM}=createRequire(import.meta.url)(process.env.LUME_JSDOM_PATH || process.argv[2]);
const dom=new JSDOM('<div id="app"><header id="titlebar"></header><main id="content"></main><div id="notice" hidden></div></div>',
  {url:'https://lume.local/',pretendToBeVisual:true});
globalThis.window=dom.window;
globalThis.document=dom.window.document;
// Keep periodic refreshes owned by the window so closing it also stops them.
globalThis.setInterval=window.setInterval.bind(window);
globalThis.clearInterval=window.clearInterval.bind(window);
globalThis.fetch=async()=>({ok:false});
const finishStartup=installStartupBrowserApis(dom.window);
globalThis.matchMedia=()=>({matches:true});
const callbacks=new Set(),commands=[];
window.chrome={webview:{
  addEventListener:(_,fn)=>callbacks.add(fn),removeEventListener:(_,fn)=>callbacks.delete(fn),
  postMessage:value=>commands.push(value),
}};
const receive=data=>callbacks.forEach(fn=>fn({data}));
const taskbar=(fields={})=>receive({
  version:1,type:'taskbar-state',enabled:false,running:false,transparentTaskbar:true,autoHideTaskbar:true,
  hideBehavior:'auto-hide',applying:false,pendingRecovery:false,taskbars:0,mode:'classic',error:'',loadStatus:'loaded',revision:0,...fields,
});
const minimize=(fields={})=>receive({
  version:1,type:'minimize-state',enabled:false,running:false,durationMs:450,restore:true,launch:false,
  multiMonitor:false,unhideTaskbar:true,unhideDurationMs:450,engine:'modern',x64:false,x86:false,
  hosts:0,hooks:0,workers:0,entries:0,pendingCleanup:0,systemError:0,error:'',loadStatus:'loaded',result:'snapshot',saved:false,...fields,
});
const find=selector=>{
  const element=document.querySelector(selector);
  assert.ok(element,`Expected settings control ${selector}`);return element;
};
const click=selector=>find(selector).click();
const status=()=>find('.status').textContent;
try {
  await import('../app.js?system-settings-dom');
  await finishStartup(commands);
  click('[data-open="audio"]');
  assert.equal(commands.at(-1).scope,'audio');
  const audio={version:1,type:'audio-state',outputs:[{id:'usb',name:'USB <audio>'},{id:'hdmi',name:'HDMI'}],
    prefs:{phones:'usb',speakers:'hdmi',switchKey:'S',muteKey:'M',gain:3,gate:false,fallback:false,reconnect:false},
    output:'usb',volume:50,muted:false,micName:'USB Mic',mic:90,micMute:false,apps:[{id:'unique',name:'Player',value:40}],
    available:false,routing:false,left:60,right:50,error:''};
  receive(audio);
  assert.equal(find('[data-key="phones"]').value,'usb');
  const record='[data-record="switchKey"]';
  const press=(key,keyCode,mods={})=>window.dispatchEvent(new window.KeyboardEvent('keydown',{key,keyCode,...mods}));
  assert.equal(find(record).textContent,'Ctrl + Alt + S');
  click(record);press('q',81,{altKey:true});
  assert.equal(commands.at(-1).key,'switchKey');
  assert.equal(commands.at(-1).value,'1:81');
  click(record);press('F6',117);
  assert.equal(commands.at(-1).value,'0:117');
  const beforeCancel=commands.length;
  click(record);press('F12',123);press('Escape',27);
  assert.equal(commands.length,beforeCancel);
  click(record);press('Backspace',8);
  assert.equal(commands.at(-1).value,'');
  click('[data-sound="switch"]');
  assert.equal(commands.at(-1).action,'switch');
  click('[data-tab="mic"]');
  const eq={...audio,inputs:[{id:'mic-test',name:'USB Mic'}],inputId:'mic-test',eqInstalled:false};
  receive(eq);
  const picker=find('[data-key="input"]');
  picker.value='mic-test';picker.dispatchEvent(new window.Event('change',{bubbles:true}));
  assert.equal(commands.at(-1).value,'mic-test');
  const beforeInstall=commands.length;
  click('[data-sound="eq-confirm"]');
  assert.equal(commands.length,beforeInstall);
  click('[data-sound="eq-cancel"]');
  assert.equal(commands.length,beforeInstall);
  click('[data-sound="eq-confirm"]');
  click('[data-sound="eq-install"]');
  assert.equal(commands.at(-1).action,'eq-install');
  assert.equal(commands.at(-1).key,'mic-test');
  receive({...eq,eqBusy:true});
  assert.equal(document.querySelector('[data-sound="eq-install"]'),null);
  receive({...eq,eqInstalled:true});
  click('[data-sound="eq-selector"]');
  assert.equal(commands.at(-1).action,'eq-selector');
  receive({...eq,eqInstalled:true,eqBound:true});
  click('[data-sound="eq-link"]');
  assert.equal(commands.at(-1).action,'eq-link');
  receive({...eq,eqInstalled:true,eqBound:true,equalizerApo:true,eqUndo:true});
  click('[data-sound="eq-undo"]');
  assert.equal(commands.at(-1).action,'eq-undo');
  receive(audio);
  assert.equal(find('[data-sound="start"]').disabled,true);
  receive({...audio,available:true});
  assert.equal(find('[data-sound="start"]').disabled,false);
  assert.match(find('[data-audio-panel]').textContent,/CABLE Output/);
  receive({...audio,available:true,nativeGain:true});
  assert.doesNotMatch(find('[data-audio-panel]').textContent,/CABLE Output/);
  receive({...audio,available:true,equalizerApo:true});
  assert.match(find('[data-audio-panel]').textContent,/Equalizer APO/);
  assert.equal(document.querySelector('[data-key="gate"]'),null);
  click('[data-sound="start"]');
  assert.equal(commands.at(-1).action,'start');
  receive({version:1,type:'audio-meter',peak:42});
  assert.equal(find('meter').value,42);
  click('[data-sound="micMute"]');
  assert.equal(commands.at(-1).action,'micMute');
  click('[data-tab="apps"]');
  const appLevel=find('[data-sound="app"]');
  appLevel.value='52';appLevel.dispatchEvent(new window.Event('change',{bubbles:true}));
  assert.deepEqual(commands.at(-1),{version:1,scope:'audio',action:'app',key:'unique',value:52});
  click('[data-action="back"]');
  assert.equal(commands.at(-1).action,'hide');
  taskbar();minimize();
  // The desktop modules now appear on the initial page.
  const taskbarToggle=find('.Card [data-action="taskbar-toggle"]');
  taskbarToggle.focus();taskbarToggle.click();
  assert.equal(commands.at(-1),'v1|taskbar|enabled|true');
  assert.equal(taskbarToggle.getAttribute('aria-checked'),'true','requested position responds in the same event');
  assert.equal(taskbarToggle.getAttribute('aria-busy'),'true');
  assert.equal(taskbarToggle.getAttribute('aria-disabled'),'true');
  assert.equal(document.activeElement,taskbarToggle,'pending must retain the focused switch');
  const count=commands.length;taskbarToggle.click();assert.equal(commands.length,count,'pending switch cannot submit twice');
  taskbar({applying:true,enabled:true});
  assert.equal(taskbarToggle.getAttribute('aria-checked'),'true','applying snapshot preserves immediate feedback');
  assert.equal(document.activeElement,taskbarToggle);
  taskbar();
  assert.equal(taskbarToggle.getAttribute('aria-disabled'),'true','old snapshot does not complete the operation');
  taskbar({revision:1,enabled:true,running:true,effectStatus:'applied',hideApplied:true,effectiveAutoHide:true});
  assert.equal(taskbarToggle.getAttribute('aria-checked'),'true');
  assert.equal(taskbarToggle.getAttribute('aria-disabled'),'false');
  assert.equal(document.activeElement,taskbarToggle);
  click('[data-open="taskbar"]');
  assert.ok(find('[data-settings-scope="taskbar"]'));
  assert.equal(find('[data-action="taskbar-toggle"]').getAttribute('aria-checked'),'true');
  assert.match(status(),/已应用/);
  click('[data-action="taskbar-autoHide"]');
  assert.equal(commands.at(-1),'v1|taskbar|autoHide|false');
  assert.equal(status(),'');
  assert.equal(find('.status').hidden,true);
  assert.doesNotMatch(status(),/已应用/);
  assert.equal(find('[data-action="taskbar-autoHide"]').getAttribute('aria-checked'),'false');
  taskbar({revision:2,enabled:true,error:'apply-auto-hide',pendingRecovery:true});
  assert.equal(find('[data-action="taskbar-autoHide"]').getAttribute('aria-checked'),'true','failure restores the actual preference');
  assert.match(status(),/自动隐藏/);
  assert.doesNotMatch(status(),/尚未完全恢复/,'只在关闭功能时展示未完成恢复提示');
  assert.equal(find('.status').getAttribute('role'),'alert');
  assert.doesNotMatch(status(),/已应用|保存成功/);
  click('[data-action="taskbar-transparent"]');
  assert.equal(commands.at(-1),'v1|taskbar|transparent|false');
  taskbar({revision:3,enabled:true,running:true,transparentTaskbar:false,hideApplied:true,effectiveAutoHide:true});
  click('[data-action="taskbar-reset"]');assert.equal(commands.at(-1),'v1|taskbar|reset');
  taskbar({revision:4,enabled:true,running:true,autoHideTaskbar:false,effectStatus:'applied'});
  click('[data-tab="details"]');
  assert.match(find('.settings-body').textContent,/关闭/);
  receive({version:1,type:'navigate',page:'taskbar'});
  assert.ok(find('[data-action="taskbar-transparent"]'));
  const master=find('[data-action="taskbar-toggle"]');
  master.focus();master.click();
  assert.equal(commands.at(-1),'v1|taskbar|enabled|false');
  assert.equal(master.getAttribute('aria-checked'),'false');
  assert.equal(master.getAttribute('aria-busy'),'true');
  assert.equal(find('[data-action="taskbar-transparent"]').getAttribute('aria-disabled'),'true');
  taskbar({revision:5,autoHideTaskbar:false});
  assert.match(status(),/任务栏美化已关闭/);
  assert.equal(document.activeElement,master);
  master.click();
  assert.equal(commands.at(-1),'v1|taskbar|enabled|true');
  taskbar({revision:6,enabled:true,running:true,autoHideTaskbar:false,effectStatus:'pending'});
  assert.match(status(),/等待背景透明效果确认/);
  assert.doesNotMatch(status(),/已应用/);
  taskbar({revision:7,enabled:true,running:true,autoHideTaskbar:false,effectStatus:'applied'});
  assert.equal(master.getAttribute('aria-checked'),'true');
  assert.equal(master.getAttribute('aria-busy'),'false');
  click('[data-action="back"]');
  assert.equal(find('.Card [data-action="taskbar-toggle"]').getAttribute('aria-checked'),'true');

  // The animation module has no home card but its deep link remains supported.
  assert.equal(document.querySelector('[data-open="minimize"]'),null);
  receive({version:1,type:'navigate',page:'minimize'});
  assert.ok(find('[data-settings-scope="minimize"]'));
  const duration=find('#minimize-durationMs');
  duration.focus();duration.value='900';
  duration.dispatchEvent(new window.Event('change',{bubbles:true}));
  assert.equal(commands.at(-1),'v1|minimize|durationMs|900');
  assert.equal(document.activeElement,duration);
  assert.equal(duration.readOnly,true);
  minimize();assert.equal(duration.value,'900','unrelated snapshot must keep the submitted draft while pending');
  assert.equal(document.activeElement,duration);
  minimize({durationMs:900,saved:true,result:'applied'});
  assert.equal(duration.value,'900');assert.equal(duration.readOnly,false);
  assert.equal(document.activeElement,duration);
  duration.value='901';minimize({durationMs:900});
  assert.equal(duration.value,'901','idle runtime snapshots must preserve an in-progress keyboard draft');
  duration.value='49';duration.dispatchEvent(new window.Event('change',{bubbles:true}));
  assert.equal(duration.value,'900');assert.match(find('#notice').textContent,/50.*2000/);
  for(const [key,value] of [['restore',false],['launch',true],['multiMonitor',true],['unhideTaskbar',false]]) {
    click(`[data-action="minimize-${key}"]`);
    assert.equal(commands.at(-1),`v1|minimize|${key}|${value}`);
    minimize({durationMs:900,[key]:value,saved:true,result:'applied'});
  }
  const unhide=find('#minimize-unhideDurationMs');
  unhide.focus();unhide.value='0';unhide.dispatchEvent(new window.Event('change',{bubbles:true}));
  assert.equal(commands.at(-1),'v1|minimize|unhideDurationMs|0');
  minimize({durationMs:900,unhideDurationMs:0,saved:true,result:'applied'});
  click('#minimize-engine');
  click('[data-select-owner="minimize-engine"][data-select-value="classic"]');
  assert.equal(commands.at(-1),'v1|minimize|engine|classic');
  const engine=find('#minimize-engine');
  assert.equal(document.activeElement,engine,'select retains focus while awaiting native confirmation');
  assert.equal(engine.getAttribute('aria-disabled'),'true');
  assert.equal(find('#minimize-engine-options').hidden,true);
  const beforeBlockedSelect=commands.length;
  engine.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));
  assert.equal(find('#minimize-engine-options').hidden,true);
  find('[data-select-owner="minimize-engine"][data-select-value="modern"]').dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  assert.equal(commands.length,beforeBlockedSelect);
  const tab=new window.KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true});engine.dispatchEvent(tab);
  assert.equal(tab.defaultPrevented,false,'pending controls do not trap focus');
  minimize({durationMs:900,engine:'classic',saved:true,result:'applied'});
  assert.match(engine.textContent,/经典样式/);assert.equal(document.activeElement,engine);
  minimize({error:'missing-host',systemError:2,result:'applied'});
  assert.equal(document.querySelector('[data-action="minimize-toggle"]'),null);
  assert.match(status(),/32 位.*64 位/);assert.match(status(),/2/);
  assert.doesNotMatch(status(),/已保存|已应用|运行中/);
  taskbar({revision:8,enabled:true,running:true,autoHideTaskbar:false,effectStatus:'applied'});
  assert.match(status(),/32 位.*64 位/,'unrelated host messages preserve the error');
  click('[data-action="minimize-reset"]');assert.equal(commands.at(-1),'v1|minimize|reset');
  minimize({saved:true,result:'applied'});
  click('[data-tab="details"]');assert.match(find('.settings-body').textContent,/实验/);
  receive({version:1,type:'navigate',page:'minimize'});
  assert.ok(find('#minimize-durationMs'));
  click('[data-action="back"]');
  assert.ok(find('[data-open="taskbar"]'));
  click('[data-action="taskbar-toggle"]');
  taskbar({revision:9,enabled:false,pendingRecovery:true,error:'recovery'});
  assert.match(find('#notice').textContent,/恢复/);
  assert.doesNotMatch(find('#notice').textContent,/已应用|保存成功/);
  console.log('系统设置 DOM 回归通过：卡片启停、准确命令、异步确认、真实失败、草稿与焦点保留、重复输入阻断和重置返回。');
} finally {
  window.dispatchEvent(new window.Event('beforeunload'));
  assert.equal(callbacks.size,0);
  dom.window.close();
}
