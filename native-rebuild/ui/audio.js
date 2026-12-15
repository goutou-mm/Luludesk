import {escapeHTML as h} from './dom.js';
import {settingsFrame,settingsGroup} from './settings-frame.js';
import {t} from './localization.js';

export function validAudio(m){
  if(m?.version!==1)return false;
  if(m.type==='audio-meter')return Number.isInteger(m.peak)&&m.peak>=0&&m.peak<=100;
  const str=v=>typeof v==='string', num=v=>Number.isInteger(v)&&v>=-1&&v<=100;
  const rows=r=>Array.isArray(r)&&r.length<=64&&r.every(o=>str(o?.name)&&str(o.id));
  return m.type==='audio-state'&&rows(m.outputs)&&rows(m.apps)&&m.apps.every(o=>num(o.value))&&
    [m.error,m.output,m.micName,m.prefs?.phones,m.prefs?.speakers,m.prefs?.switchKey,m.prefs?.muteKey].every(str)&&
    [m.mic,m.volume,m.left,m.right,m.prefs.gain].every(num)&&
    [m.routing,m.available,m.micMute,m.muted,m.prefs.gate,m.prefs.fallback,m.prefs.reconnect].every(x=>typeof x==='boolean');
}
export function mountAudio(root,bridge){
  let pending=false,open=false,last=null,peak=0,tab='settings',dragging=false;
  const send=(action,key='',value=null)=>bridge.audio(action,{key,value});
  const panel=()=>root.querySelector('[data-audio-panel]');
  const row=(name,body)=>`<div class="setting-row"><span>${h(name)}</span>${body}</div>`;
  const button=(id,name,disabled=false)=>`<button type="button" data-sound="${id}" ${disabled?'disabled':''}>${h(name)}</button>`;
  const slider=(id,name,value,key='',max=100,disabled=false)=>row(name,`<div class="sound-slider"><input aria-label="${h(name)}" type="range" min="0" max="${max}" data-sound="${id}" data-key="${h(key)}" value="${value}" ${disabled?'disabled':''}><output>${value}${max!==100?' dB':'%'}</output></div>`);
  function body(m){
    if(!m)return t('正在读取音频设备…','Reading audio devices…');
    const p=m.prefs;
    const select=(id,name,items,empty)=>row(name,`<select aria-label="${h(name)}" data-sound="config" data-key="${id}"><option value="" ${empty?'':'disabled'}>${empty||t('选择设备','Choose a device')}</option>${items.map(o=>`<option value="${h(o.id)}" ${o.id===p[id]?'selected':''}>${h(o.name)}</option>`).join('')}</select>`);
    const check=(id,name)=>row(name,`<input type="checkbox" aria-label="${h(name)}" data-sound="config" data-key="${id}" ${p[id]?'checked':''}>`);
    const keys=Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ',id=>({id,name:'Ctrl + Alt + '+id}));
    const find=id=>m.outputs.find(o=>o.id===id);
    const phones=t('耳机','Headphones'), speakers=t('扬声器','Speakers');
    const device=(id,title)=>select(id,title,m.outputs,p[id]&&!find(p[id])?t('设备离线','Offline'):'');
    const mic=t('麦克风','Microphone');
    const problem=(m.routing&&tab!=='mic'?row(t('麦克风增幅中','Microphone boost active'),button('stop',t('停止增幅','Stop'))):'')+(m.error?`<p role="alert">${h(m.error)}</p>`:'');
    if(tab==='mic')return problem+settingsGroup(m.mic<0?t('没有可用的麦克风','No microphone available'):
      row(m.micName,button('micMute',m.micMute?t('取消静音','Unmute'):t('静音','Mute')))+
      row(t('输入电平','Input level'),`<meter aria-label="${mic}" min="0" max="100" value="${peak}"></meter>`)+slider('mic',t('输入音量','Input volume'),m.mic),mic)+
      (Number.isInteger(m.hardware)&&m.hardware>=0&&Number.isInteger(m.hardwareMax)&&m.hardwareMax>0?
       settingsGroup(slider('hardware',t('硬件增益','Hardware gain'),m.hardware,'',m.hardwareMax),t('直接作用于麦克风','Microphone boost')):'')+
      settingsGroup(row(t('软件增幅','Software boost'),button(m.routing?'stop':'start',m.routing?t('停止增幅','Stop'):t('开启增幅','Start'),!m.available&&!m.routing))+
      slider('config',t('额外增益','Extra gain'),p.gain,'gain',30,!m.available)+check('gate',t('低电平噪声门','Noise gate'))+
      `<p>${m.available?t('开启后，在通话应用中选择 CABLE Output。内置软限幅，建议从 +3 dB 开始。退出程序后停止。','Choose CABLE Output in your call app. Soft limiting is enabled. Start at +3 dB. Processing stops on exit.'):t('需连接物理麦克风并安装 VB-CABLE。此功能只向虚拟音频线输出，不改变原麦克风的增益。','Requires a physical microphone and VB-CABLE. Only the virtual output is amplified.')}</p>`,t('语音处理','Voice processing'))+
      settingsGroup(select('muteKey',t('切换麦克风静音','Toggle microphone mute'),keys,t('未启用','Off')),t('全局快捷键','Global shortcut'));
    if(tab==='apps')return problem+settingsGroup(m.apps.map(o=>slider('app',o.name,o.value,o.id)).join('')||t('播放音频后，应用会出现在这里。','Play audio to see apps here.'),t('当前输出设备','Current output'));
    const next=m.output===p.phones?'speakers':'phones';
    return problem+settingsGroup(row(find(m.output)?.name||t('无输出设备','No output'),button('mute',m.muted?t('取消静音','Unmute'):t('静音','Mute'),!find(m.output)))+
      slider('volume',t('输出音量','Output volume'),m.volume,'',100,!find(m.output))+
      (m.left>=0?slider('left',t('左声道','Left'),m.left)+slider('right',t('右声道','Right'),m.right):''),t('正在使用','Current output'))+
      settingsGroup(device('phones',phones)+device('speakers',speakers)+
      row(t('切换播放和通话设备','Switch playback and calls'),button('switch',t('切换到','Switch to ')+(next==='phones'?phones:speakers),!p.phones||!p.speakers||!find(p[next])))+
      select('switchKey',t('全局快捷键','Global shortcut'),keys,t('未启用','Off'))+
      check('fallback',t('耳机断开时切至扬声器','Use speakers when disconnected'))+
      check('reconnect',t('耳机连接时自动切换','Use headphones on reconnect')),t('快速切换','Quick switch'));
  }
  const draw=()=>{
    const el=panel();
    if(!el||dragging||!last){pending=true;return;}
    const focus=el.contains(document.activeElement)?document.activeElement:null;
    if(focus?.tagName==='SELECT'){pending=true;return;} pending=false;
    const key=focus?.dataset.key,action=focus?.dataset.sound;
    el.innerHTML=body(last);
    if(action)Array.from(el.querySelectorAll('[data-sound]')).find(x=>x.dataset.sound===action&&x.dataset.key===key)?.focus({preventScroll:true});
  };
  root.addEventListener('click',e=>{
    const b=e.target.closest('button[data-sound]');
    if(b&&!b.disabled)send(b.dataset.sound);
  });
  root.addEventListener('pointerdown',e=>{if(e.target.matches('input[type=range][data-sound]'))dragging=true;});
  for(const ev of ['pointerup','pointercancel'])document.addEventListener(ev,()=>{dragging=false;});
  root.addEventListener('input',e=>{
    const el=e.target;
    if(el.matches('input[type=range][data-sound]'))el.nextElementSibling.textContent=el.value+(el.max!=='100'?' dB':'%');
  });
  root.addEventListener('change',e=>{
    const el=e.target;
    if(!el.dataset.sound)return;
    if(el.tagName==='SELECT')el.blur();
    pending=true;send(el.dataset.sound,el.dataset.key,el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value);
  });
  return {
    hide(){if(open){open=false;last=null;dragging=false;send('hide');}},
    page(section){
      tab=['mic','apps'].includes(section)?section:'settings';
      open=true;send('open');
      const pages=[['settings',t('输出设备','Output'),'settings'],['mic',t('麦克风','Microphone'),'settings'],['apps',t('应用混音','App mixer'),'settings']];
      return settingsFrame({title:t('音频控制','Audio'),scope:'audio',tab,navigationPages:pages,pageTitle:pages.find(x=>x[0]===tab)[1],body:'<div data-audio-panel>'+body(last)+'</div>'});
    },
    receive(m){
      if(!open)return;
      if(m.type==='audio-meter'){peak=m.peak;const bar=panel()?.querySelector('meter');if(bar)bar.value=peak;return;}
      const same=JSON.stringify(last)===JSON.stringify(m);last=m;
      if(pending||!same||m.error)draw();
    }
  };
}
