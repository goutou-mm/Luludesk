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
  let recording=null,confirmInstall=false;
  const names={32:'Space',37:'←',38:'↑',39:'→',40:'↓',106:'Num *',107:'Num +',109:'Num −',110:'Num .',111:'Num /'};
  function display(key){
    if(!key)return t('点击录制','Record');
    if(/^[A-Z]$/.test(key))return 'Ctrl + Alt + '+key;
    const [mods,vk]=key.split(':').map(Number);
    const label=names[vk]||(vk>=112?'F'+(vk-111):vk>=96?'Num '+(vk-96):String.fromCharCode(vk));
    return [mods&2?'Ctrl':'',mods&1?'Alt':'',mods&4?'Shift':'',label].filter(Boolean).join(' + ');
  }
  function cancel(){
    if(!recording)return;
    recording.textContent=display(last?.prefs[recording.dataset.record]);
    recording=null;
  }
  window.addEventListener('blur',cancel);
  root.addEventListener('focusout',e=>{if(e.target===recording)cancel();});
  window.addEventListener('keydown',e=>{
    if(!recording)return;
    e.preventDefault();e.stopImmediatePropagation();
    if(e.repeat||['Shift','Alt','Control','Meta'].includes(e.key))return;
    const key=recording.dataset.record;
    if(e.key==='Escape'||e.key==='Tab'){cancel();return;}
    const mods=Number(e.altKey)+2*Number(e.ctrlKey)+4*Number(e.shiftKey);
    const vk=e.keyCode;
    const clear=e.key==='Backspace';
    if(!clear&&(e.metaKey||vk===123||!(vk>=112&&vk<=135||mods&&(names[vk]||vk>=48&&vk<=57||vk>=65&&vk<=90||vk>=96&&vk<=105)))){
      recording.textContent=t('请换一个组合键','Try another shortcut');return;
    }
    cancel();pending=true;
    send('config',key,clear?'':mods+':'+vk);
  },true);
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
    const shortcut=(id,name)=>row(name,`<button type="button" data-record="${id}" aria-label="${h(name)}">${h(display(p[id]))}</button>`);
    const hint='<p>'+t('点击录制，按 Esc 取消，Backspace 清除。支持组合键和单独的功能键（F12 除外）。','Click to record. Esc cancels, Backspace clears. F12 is reserved.')+'</p>';
    const find=id=>m.outputs.find(o=>o.id===id);
    const phones=t('耳机','Headphones'), speakers=t('扬声器','Speakers');
    const device=(id,title)=>select(id,title,m.outputs,p[id]&&!find(p[id])?t('设备离线','Offline'):'');
    const mic=t('麦克风','Microphone');
    const problem=(m.routing&&tab!=='mic'?row(t('麦克风增幅中','Microphone boost active'),button('stop',t('停止增幅','Stop'))):'')+(m.error?`<p role="alert">${h(m.error)}</p>`:'');
    const inputs=Array.isArray(m.inputs)?m.inputs:[];
    const source=typeof m.inputId==='string'?m.inputId:'';
    const pick=Array.isArray(m.inputs)?select('input',t('控制的麦克风','Microphone to control'),inputs,
      p.input&&!inputs.some(x=>x.id===p.input)?t('设备离线，选择此项恢复系统默认','Offline · reset to default'):t('跟随系统默认','System default')):'';
    function setup(){
      if(typeof m.eqInstalled!=='boolean'||m.nativeGain||!source||!inputs.some(x=>x.id===source))return '';
      const group=body=>settingsGroup(body,t('原麦克风增强','Original microphone enhancement'));
      if(m.equalizerApo)return m.eqUndo?group(row('Equalizer APO',button('eq-undo',t('撤销配置','Restore configuration'),m.routing))+
        '<p>'+t('停止增幅后可恢复关联前的配置。不会卸载组件。','Stop boost before restoring. The component stays installed.')+'</p>'):'';
      if(m.eqBusy)return group('<p role="status">'+t('正在下载并校验 Equalizer APO，请保持页面打开…','Downloading and checking Equalizer APO. Keep this page open…')+'</p>');
      if(!m.eqInstalled)return group(row('Equalizer APO 1.4.2',button(confirmInstall?'eq-install':'eq-confirm',
        confirmInstall?t('同意并安装','Agree and install'):t('设置增强','Set up'),m.routing))+
        (confirmInstall?'<p>'+t('将从 SourceForge 下载并静默安装第三方组件，需要管理员确认。组件会改变 Windows 受保护音频路径，部分受版权保护的内容可能无法播放。安装后可能需要选择设备或重启。','Downloads and silently installs a third-party component from SourceForge with administrator approval. It changes protected audio settings and may prevent DRM playback. Device selection or restart may be required.')+'</p>'+button('eq-cancel',t('取消','Cancel')):'')+
        button('eq-site',t('官方下载页','Official download'),m.routing));
      if(!m.eqBound)return group(row(t('关联麦克风','Link microphone'),button('eq-selector',t('打开设备选择器','Device selector'),m.routing))+
        '<p>'+t('在「捕获设备」中只勾选下方麦克风，不要选择同名播放设备。确认后返回此页，程序会自动检测。','Under Capture devices, select only this microphone. Return here for automatic detection.')+'</p><strong>'+h(m.micName)+'</strong>');
      return group(row(m.micName,button('eq-link',t('备份并接入','Back up and connect'),m.routing))+
        '<p>'+t('保留现有均衡设置，为此麦克风添加独立增幅配置。已有滤镜会继续生效。','Adds a separate gain profile for this microphone. Existing filters remain active.')+'</p>');
    }
    if(tab==='mic')return problem+(pick?settingsGroup(pick+'<p>'+t('只影响 Luludesk 的控制目标，不更改 Windows 默认输入。','Does not change the Windows default input.')+'</p>',t('输入设备','Input device')):'')+setup()+settingsGroup(m.mic<0?t('没有可用的麦克风','No microphone available'):
      row(m.micName,button('micMute',m.micMute?t('取消静音','Unmute'):t('静音','Mute')))+
      row(t('输入电平','Input level'),`<meter aria-label="${mic}" min="0" max="100" value="${peak}"></meter>`)+slider('mic',t('输入音量','Input volume'),m.mic),mic)+
      (Number.isInteger(m.hardware)&&m.hardware>=0&&Number.isInteger(m.hardwareMax)&&m.hardwareMax>0?
       settingsGroup(slider('hardware',t('硬件增益','Hardware gain'),m.hardware,'',m.hardwareMax),t('直接作用于麦克风','Microphone boost')):'')+
      settingsGroup(row(m.equalizerApo?t('原麦克风增幅','Microphone boost'):t('软件增幅','Software boost'),button(m.routing?'stop':'start',m.routing?t('停止增幅','Stop'):t('开启增幅','Start'),!m.available&&!m.routing))+
      slider('config',t('额外增益','Extra gain'),p.gain,'gain',30,!m.available)+ (m.equalizerApo?'':check('gate',t('低电平噪声门','Noise gate')))+
      `<p>${m.equalizerApo?t('Equalizer APO · 通话应用直接选择原麦克风。建议从 +3 dB 开始，过高可能失真。关闭增幅恢复至 0 dB。','Equalizer APO · Use the original microphone. Start at +3 dB to avoid clipping. Stop to restore 0 dB.'):m.nativeGain===true?t('使用系统麦克风增强。通话应用中直接选择原麦克风，建议从 +3 dB 开始。','Use your original microphone in calls. Start at +3 dB.'):m.available?t('开启后，在通话应用中选择 CABLE Output。内置软限幅，建议从 +3 dB 开始。退出程序后停止。','Choose CABLE Output in your call app. Soft limiting is enabled. Start at +3 dB. Processing stops on exit.'):t('未检测到系统增强组件。使用兼容模式需连接物理麦克风并安装 VB-CABLE。','System enhancement unavailable. Compatibility mode requires a physical microphone and VB-CABLE.')}</p>`,t('语音处理','Voice processing'))+
      settingsGroup(shortcut('muteKey',t('切换麦克风静音','Toggle microphone mute'))+
        shortcut('boostKey',t('开启或停止麦克风增幅','Start or stop microphone boost'))+
        shortcut('upKey',t('增幅 +1 dB','Gain +1 dB'))+shortcut('downKey',t('增幅 −1 dB','Gain −1 dB'))+hint,t('全局快捷键','Global shortcut'));
    if(tab==='apps')return problem+settingsGroup(m.apps.map(o=>slider('app',o.name,o.value,o.id)).join('')||t('播放音频后，应用会出现在这里。','Play audio to see apps here.'),t('当前输出设备','Current output'));
    const next=m.output===p.phones?'speakers':'phones';
    return problem+settingsGroup(row(find(m.output)?.name||t('无输出设备','No output'),button('mute',m.muted?t('取消静音','Unmute'):t('静音','Mute'),!find(m.output)))+
      slider('volume',t('输出音量','Output volume'),m.volume,'',100,!find(m.output))+
      (m.left>=0?slider('left',t('左声道','Left'),m.left)+slider('right',t('右声道','Right'),m.right):''),t('正在使用','Current output'))+
      settingsGroup(device('phones',phones)+device('speakers',speakers)+
      row(t('切换播放和通话设备','Switch playback and calls'),button('switch',t('切换到','Switch to ')+(next==='phones'?phones:speakers),!p.phones||!p.speakers||!find(p[next])))+
      shortcut('switchKey',t('切换快捷键','Toggle shortcut'))+
      shortcut('phonesKey',t('切换到耳机','Switch to headphones'))+shortcut('speakersKey',t('切换到扬声器','Switch to speakers'))+hint+
      check('fallback',t('耳机断开时切至扬声器','Use speakers when disconnected'))+
      check('reconnect',t('耳机连接时自动切换','Use headphones on reconnect')),t('快速切换','Quick switch'))+
      settingsGroup(shortcut('volumeUp',t('提高音量','Volume up'))+shortcut('volumeDown',t('降低音量','Volume down'))+
        shortcut('volumeMute',t('扬声器静音','Toggle output mute'))+
        select('wheelMods',t('全局滚轮调音','Global volume wheel'),['Alt','Ctrl','Ctrl + Alt','Shift','Alt + Shift','Ctrl + Shift','Ctrl + Alt + Shift'].map((name,i)=>({id:String(i+1),name:name+' + '+t('滚轮','Wheel')})),t('关闭','Off'))+
        select('volumeStep',t('每次调节','Volume step'),['1','2','5','10'].map(id=>({id,name:id+'%'})))+
        check('volumeHover',t('悬停灵动岛时滚轮调音','Scroll over island to adjust volume'))+hint,t('系统音量','System volume'));
  }
  const draw=()=>{
    const el=panel();
    if(recording||!el||dragging||!last){pending=true;return;}
    const focus=el.contains(document.activeElement)?document.activeElement:null;
    if(focus?.tagName==='SELECT'){pending=true;return;} pending=false;
    const key=focus?.dataset.key,action=focus?.dataset.sound;
    el.innerHTML=body(last);
    if(action)Array.from(el.querySelectorAll('[data-sound]')).find(x=>x.dataset.sound===action&&x.dataset.key===key)?.focus({preventScroll:true});
  };
  root.addEventListener('click',e=>{
    const rec=e.target.closest('[data-record]');
    if(rec){cancel();rec.focus();recording=rec;rec.textContent=t('请按快捷键…','Press shortcut…');return;}
    const b=e.target.closest('button[data-sound]');
    if(!b||b.disabled)return;
    const op=b.dataset.sound;
    if(op==='eq-confirm'||op==='eq-cancel'){confirmInstall=op==='eq-confirm';draw();return;}
    if(op.startsWith('eq-')){
      if(op==='eq-install'&&!confirmInstall)return;
      confirmInstall=false;pending=true;b.disabled=true;send(op,last.inputId);return;
    }
    send(op);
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
    hide(){cancel();confirmInstall=false;if(open){open=false;last=null;dragging=false;send('hide');}},
    page(section){cancel();
      tab=['mic','apps'].includes(section)?section:'settings';
      open=true;send('open');
      const pages=[['settings',t('输出设备','Output'),'settings'],['mic',t('麦克风','Microphone'),'settings'],['apps',t('应用混音','App mixer'),'settings']];
      return settingsFrame({title:t('音频控制','Audio'),scope:'audio',tab,navigationPages:pages,pageTitle:pages.find(x=>x[0]===tab)[1],body:'<div data-audio-panel>'+body(last)+'</div>'});
    },
    receive(m){
      if(!open)return;
      if(m.type==='audio-meter'){peak=m.peak;const bar=panel()?.querySelector('meter');if(bar)bar.value=peak;return;}
      if(last?.inputId!==m.inputId)confirmInstall=false;
      const same=JSON.stringify(last)===JSON.stringify(m);last=m;
      if(pending||!same||m.error)draw();
    }
  };
}
