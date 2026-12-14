import { GEAR_ICON_PATH, MUSIC_ICON_PATH, WALLPAPER_ICON_PATH } from "./icons.js";
import {localizeChinese} from './localization.js';
const icon = (path) =>
  `<svg class="svg-inline--fa" viewBox="0 0 512 512" aria-hidden="true"><path fill="currentColor" d="${path}"/></svg>`;
const labels={
  'zh-CN':{login:'登录',loginTitle:'登录 Luludesk',menu:'打开账户菜单',account:'Luludesk 账户菜单',user:'用户设置',logout:'退出登录',
    restoring:'正在恢复...',authorizing:'登录中...',cancel:'取消登录',working:'正在处理...',fallback:'Luludesk 用户',
    settings:'设置',update:'有新版本，查看更新',music:'灵动岛音乐样式',wallpaper:'壁纸',minimize:'最小化',maximize:'全屏',restore:'还原',close:'关闭',vip:'VIP 会员'},
  en:{login:'Sign in',loginTitle:'Sign in to Luludesk',menu:'Open account menu',account:'Luludesk account menu',user:'User settings',logout:'Sign out',
    restoring:'Restoring...',authorizing:'Signing in...',cancel:'Cancel sign-in',working:'Working...',fallback:'Luludesk user',
    settings:'Settings',update:'New version available. View update',music:'Island music styles',wallpaper:'Wallpaper',minimize:'Minimize',maximize:'Fullscreen',restore:'Restore',close:'Close',vip:'VIP member'},
};
labels['zh-TW']=Object.fromEntries(Object.entries(labels['zh-CN']).map(([key,value])=>[
  key,localizeChinese(value,'zh-TW'),
]));

/**
 * update(fullscreen) 保持旧接口；setSurface('music'|'panel') 更新共享入口。
 * updateAccount(snapshot) 只接受公开确认快照；setLanguage('zh-CN'|'en')。
 * onSettings(section) 负责主页面导航；onMusic() 负责打开音乐页；onLogin/onLogout 若提供则替代默认 bridge.account 调用，
 * 应同步返回 true/false（可直接传账号控制器 login/logout），不得重复发送。取消始终经 bridge。
 * setAccountBusy(boolean) 接收组合层传入的账号忙碌状态，不读取其他组件的 DOM。
 * 不主动订阅快照；dispose() 幂等释放文档/窗口事件及 DOM。
 */
export function mountTitlebar(host, bridge, unavailable=()=>{}, callbacks={}) {
  const doc=host.ownerDocument,win=doc.defaultView;
  host.innerHTML = `<div data-lume-shared-titlebar data-visible="true"><div class="lume-titlebar__drag"></div><div class="lume-titlebar__controls">
    <button type="button" class="lume-titlebar__button lume-titlebar__launcher" data-release-arrow hidden aria-label="更新 Luludesk" title="更新 Luludesk">↑</button>
    <button type="button" class="lume-titlebar__button lume-titlebar__launcher" data-titlebar-settings>${icon(GEAR_ICON_PATH)}</button>
    <button type="button" class="lume-titlebar__button lume-titlebar__launcher" data-titlebar-music>${icon(MUSIC_ICON_PATH)}</button>${[
    ["minimize", "最小化", "\uE921"],
    ["maximize", "全屏", "\uE922"],
    ["close", "关闭", "\uE8BB"],
  ]
    .map(
      ([action, label, glyph]) =>
        `<button type="button" class="lume-titlebar__button lume-titlebar__window lume-titlebar__${action}" data-window="${action}" aria-label="${label}"><span class="lume-titlebar__window-glyph" aria-hidden="true">${glyph}</span></button>`,
    )
    .join("")}</div></div>`;
  const root=host.firstElementChild,$=selector=>root.querySelector(selector);
  let fullscreen=false,immersive=false,hovered=false,disposed=false,language='zh-CN',surface='panel';
  const listeners=[];
  const listen=(target,type,fn)=>{target.addEventListener(type,fn);listeners.push(()=>target.removeEventListener(type,fn));};
  const visible = () => {
    if(disposed)return;
    // Fullscreen and music immersive mode tuck the bar away until the pointer reaches it.
    // Focus keeps it up only when it came from the keyboard: a clicked button keeps
    // focus after the click (the maximize button does, as the window goes fullscreen).
    let keyboard=false;try{keyboard=!!root.querySelector(':focus-visible');}catch{keyboard=root.contains(doc.activeElement);}
    const show = (!fullscreen && !immersive) || hovered || keyboard;
    root.dataset.visible = String(show);
    root.querySelectorAll('.lume-titlebar__button').forEach(b=>{b.tabIndex=show?0:-1;});
  };
  function sync() {
    if(disposed)return;
    const t=labels[language];root.lang=language;
    for(const [selector,key] of [['[data-release-arrow]','update'],['[data-titlebar-settings]','settings'],
      ['[data-window="minimize"]','minimize'],['[data-window="maximize"]',fullscreen?'restore':'maximize'],['[data-window="close"]','close']]) {
      $(selector).title=t[key];$(selector).setAttribute('aria-label',t[key]);
    }
    const launcher=$('[data-titlebar-music]'),launcherLabel=surface==='music'?t.wallpaper:t.music;
    launcher.innerHTML=icon(surface==='music'?WALLPAPER_ICON_PATH:MUSIC_ICON_PATH);
    launcher.title=launcherLabel;launcher.setAttribute('aria-label',launcherLabel);
    $('[data-window="maximize"] span').textContent=fullscreen?'\uE923':'\uE922';
    visible();
  }
  listen(host,"pointerenter",()=>{hovered=true;visible();});
  listen(host,"pointerleave",()=>{hovered=false;visible();});
  listen(root,'focusin',visible);
  listen(root,'focusout',()=>queueMicrotask(visible));
  listen(root,"click", (event) => {
    const button = event.target.closest("button");
    if (!button || !root.contains(button) || button.closest('[hidden]') || button.disabled || button.getAttribute('aria-disabled')==='true') return;
    if(button.hasAttribute('data-release-arrow')) { callbacks.onSettings?.('about'); }
    else if(button.hasAttribute('data-titlebar-settings')) {
      if(callbacks.onSettings)callbacks.onSettings('general');else unavailable(labels[language].settings);
    } else if(button.hasAttribute('data-titlebar-music')) {  if(callbacks.onMusic) callbacks.onMusic(); else unavailable(labels[language].music); }
    else if(button.dataset.window) {bridge?.send?.("window", button.dataset.window);}
  });
  listen($('.lume-titlebar__drag'),"pointerdown",(event) => {
      if (event.button === 0 && !fullscreen) {
        event.preventDefault();
        bridge?.send?.("window", "drag");
      }
  });
  listen(doc,'keydown',event=>{
    if(event.key==='F6' && (fullscreen||immersive) && !root.contains(doc.activeElement)) {
      const target=root.querySelector('.lume-titlebar__button:not([hidden]):not(:disabled)');
      if(target){event.preventDefault();target.focus({preventScroll:true});visible();}
    }
  });
  listen(doc,'mousemove',event=>{
    if(!fullscreen&&!immersive)return;
    const rect=root.getBoundingClientRect();
    hovered=event.clientX>=rect.left && event.clientX<=rect.right && event.clientY>=rect.top && event.clientY<=rect.bottom;
    visible();
  });
  listen(win,'blur',()=>{hovered=false;});
  sync();
  return {
    update(expanded) {
      if(disposed)return;
      fullscreen=!!expanded;sync();
    },
    setSurface(value) {if(disposed)return;surface=value==='music'?'music':'panel';sync();},
    setImmersive(value) {if(disposed)return;immersive=!!value;visible();},
    updateAccount(){return false;},
    setLanguage(value) {if(disposed)return;language=['en','zh-TW'].includes(value)?value:'zh-CN';sync();},
    setAccountBusy(){},
    dispose() {
      if(disposed)return;
disposed=true;
      listeners.forEach(remove=>remove());root.remove();
    },
  };
}
