import {mountAudio} from './audio.js';
import {glassComponents} from './glass-settings-protocol.js';
import {settingsFrame,settingsGroup} from './settings-frame.js';
import { createBridge } from "./bridge.js";
import { prepareInitialView } from "./startup.js";
import {mountSettingsSelect} from './settings-frame.js';
import {mountSettingsChoice} from './settings-choice.js';
import {mountSettingsRanges} from './settings-range.js';
import {mountInteractionMotion} from './interaction-motion.js';
import {
  initialState,
  reduce,
  createClockPreviewTimer,
  createVisibilityCleanup,
} from "./state.js";
import { mountTitlebar } from "./titlebar.js";
import {
  catalog,
  syncMusicDesktopControls,
  search,
  unavailablePage,
} from "./pages.js";
import {updateClockPreview} from './clock.js';
import {mountRadialShortcut} from './radial.js';
import {mountDockSummonShortcut,syncDockControls} from './dock.js';
import {islandStatus,syncIslandControls,validIslandHoverDelay,previewIslandHoverDelay} from './dynamic-island.js';
import {createComponentSettingsController} from './component-settings.js';
import {createComponentSettingsCommands} from './component-settings-commands.js';
import {islandStyleWidgets} from './island-styles.js';
import {mountExpandedWidgetPicker} from './expanded-widgets.js';
import {mountTodoBoards} from './todo-board.js';
import {mountIslandNotifications,syncIslandNotifications} from './island-notifications.js';
import {mountIslandTools} from './island-tools.js';
import {mountGlassSettings} from './glass-settings.js';
import { modules, widgets, localizedItem } from "./catalog.js";
import { isWindowDragTarget } from "./window-interaction.js";
import { mountMusicDrop } from "./music-drop.js";
import { mountApplicationSettings } from "./application-settings.js";
import {renderRelease} from './desktop-tools.js';
import { createNoticeController } from "./notice.js";
import { createLumeModalController } from "./lume-modal.js";
import { setLanguage, t } from "./localization.js";
import { initialMusicState, normalizeMusicState, applyMusicLyrics, applyMusicScore } from "./music-runtime-state.js";
import { DIAGNOSTICS_ENABLED, createDiagnosticsRecorder, buildDiagnosticReport, diagnosticReportText } from "./diagnostics.js";
import { RELEASE_VERSION } from "./release-version.js";
const bridge = createBridge();
const diagnosticsRecorder = createDiagnosticsRecorder({enabled:DIAGNOSTICS_ENABLED});
const announcedDiagnosticMismatches=new Set();
const announcedDiagnosticFaults=new Set();
const diagnostics = {
  ...diagnosticsRecorder,
  clear() {
    announcedDiagnosticMismatches.clear();
    announcedDiagnosticFaults.clear();
    diagnosticsRecorder.clear();
  },
  buildReport: options => buildDiagnosticReport({
    ...options,
    version: RELEASE_VERSION,
    events: diagnosticsRecorder.list(),
    health: diagnosticsRecorder.health(),
    native: diagnosticsRecorder.native(),
    mismatches: diagnosticsRecorder.mismatches(),
  }),
  text: diagnosticReportText,
};
const globalAlpha = () => Math.max(0,Math.min(100,Number(localStorage.getItem("global-transparency"))||0));
let state = initialState(),
  musicState = initialMusicState(),
  musicLyricsRequestKey = "",
  musicNativeVisible = null,
  musicViewState = null,
  musicDesktopState = {enabled:false,pending:false},
  musicDesktopPromise = null,
  musicDesktopController = null,
  musicRuntime = null,
  musicRuntimePromise = null,
  musicOpenGeneration = 0,
  unavailableTitle = "",
  tab = "settings",
  activeDropZone = "",
  applicationSettingsSection = "general",
  initialized = false;
const content = document.querySelector("#content"),
  app = document.querySelector("#app"),
  notice = document.querySelector("#notice");
const interactionMotion=mountInteractionMotion(app);
const notices = createNoticeController(notice);
function exitMusicFullscreen() {
  if(!state.fullscreen)return false;
  bridge.send('window','maximize');
  return true;
}
const unmountMusicDrop=mountMusicDrop(document,{
  isEnabled:()=>state.view==="music",
  onError:text=>showNotice(text==="一次最多导入 32 个音乐文件"
    ? t("一次最多导入 32 个音乐文件","You can import up to 32 music files at a time.") : text),
  onFiles:files=>{
    if (bridge.musicDropFiles(files)) notices.dismiss();
    else showNotice(t("无法接收拖入的音乐文件，请使用导入本地音乐或更新 WebView2 Runtime","Could not receive music files. Use Import local music or update WebView2 Runtime."));
  },
});
const visibilityCleanup=createVisibilityCleanup(
  () => {},
  generation=>bridge.lifecycle("cleanup",generation),
);
const sound=mountAudio(content,bridge);
const glass=mountGlassSettings(content,{send:(action,fields)=>bridge.glassSettings(action,fields),
  isLiquid:component=>state[component]?.material==='liquid-glass',
  isFrosted:component=>state[component]?.material==='frosted-glass'});
const componentCommands=createComponentSettingsCommands({getState:()=>state,request,
  send:(...command)=>bridge.send(...command),showNotice,resetGlass:component=>glass.reset(component)});
const unmountSelect=mountSettingsSelect(content,(id,value)=>componentCommands.select(id,value));
const unmountChoice=mountSettingsChoice(content);
const radialShortcut=mountRadialShortcut(content,{
  getState:()=>state,onShortcut:code=>request('radial','shortcut',code),
  onCaptureChange:active=>bridge.send('radial','capture',active),
});
const dockSummonShortcut=mountDockSummonShortcut(content,{
  getState:()=>state,onShortcut:code=>request('dock','summonShortcut',code),
  onCaptureChange:active=>bridge.send('dock','summonCapture',active),
});
const componentSettings=createComponentSettingsController({
  root:content,showNotice,
  afterSync:(scope,nextState)=>{
    if(scope==='radial'||scope==='all')radialShortcut.sync();
    if(scope==='dock'||scope==='all')dockSummonShortcut.sync();
    unmountChoice.refresh();
  },
});
// A per-style key such as "pulse.barWidth" becomes v1|spectrum|pulse|barWidth|N.
const unmountRanges=mountSettingsRanges(content,(scope,key,value)=>request(scope,...key.split('.'),value));
const todoBoards=mountTodoBoards(content,{bridge});
let islandNotificationTimeout=null;
function sendIslandNotificationCommand(command){
  const {action,...fields}=command;
  delete fields.version;delete fields.scope;
  if(action!=='snapshot'&&['loading','saving','unavailable'].includes(state.islandNotificationsStatus))return false;
  if(action==='snapshot'&&state.islandNotificationsStatus==='saving')return false;
  clearTimeout(islandNotificationTimeout);
  dispatch({type:'request',scope:'island-notifications',key:action});
  const sent=bridge.islandNotifications(action,fields);
  if(!sent){dispatch({type:'unavailable',scope:'island-notifications'});return false;}
  if(['loading','saving'].includes(state.islandNotificationsStatus))islandNotificationTimeout=setTimeout(()=>{
    islandNotificationTimeout=null;dispatch({type:'unavailable',scope:'island-notifications'});
  },5000);
  return true;
}
const unmountIslandNotifications=mountIslandNotifications(content,{getState:()=>state,send:sendIslandNotificationCommand});
const islandTools=mountIslandTools(content,{send:({version,scope,action,...fields})=>bridge.islandTools(action,fields)});
const unmountExpandedWidgets=mountExpandedWidgetPicker(content,{
  getState:()=>state,
  onChange:code=>request('dynamicIsland','expandedLayout',code),
});
function notify(title) {
  showNotice(t(`${title}暂未接入`,`${title} is not yet available`));
}
function showNotice(text, options) {
  notices.show(text, options);
}
const titlebar = mountTitlebar(
  document.querySelector("#titlebar"),
  bridge,
  notify,
  { onSettings: showApplicationSettings, onMusic: () => {
    tab="home";
    state={...state,islandStyleWidget:"music"};
    if(state.view==="dynamicIsland")render();
    else dispatch({type:"navigate",view:"dynamicIsland"});
    content.querySelector('[data-island-styles]')?.scrollIntoView({block:"nearest"});
  }, onLogout: () => applicationSettings.logout() },
);
const modal = createLumeModalController(document, {
  onLogin: () => showApplicationSettings("user"),
  onUpdateDownload: () => {
    const accepted = applicationSettings.downloadUpdate();
    if (!accepted)
      showNotice(t("暂时无法开始更新，请稍后重试","Could not start the update. Please try again."));
    return accepted;
  },
  onUpdateInstall: () => {
    const accepted = applicationSettings.installUpdate();
    if (!accepted)
      showNotice(t("暂时无法安装更新，请稍后重试","Could not install the update. Please try again."));
    return accepted;
  },
});
const applicationSettings = mountApplicationSettings(content, {
  onAbout: renderRelease,
  bridge,
  diagnostics,
  getDiagnosticsContext: () => ({
    language: document.documentElement.lang || "zh-CN",
    view: state.view,
  }),
  // Availability prompts use the native daily/version ledger; snapshots drive progress.
  onUpdateChange: (update, busy) => {
    modal.syncUpdate(update, busy, false);
  },
  onAccountBusyChange: (busy) => titlebar.setAccountBusy(busy),
  onBack: () => dispatch({ type: "back" }),
  onLanguage: (language) => {
    setLanguage(language);
    document.documentElement.lang = language;
    titlebar.setLanguage(language);
    modal.setLanguage(language);
    if (initialized && state.view !== "applicationSettings") render();
  },
});
document.addEventListener('click',event=>{
  if(event.target.closest?.('[data-icons-startup]'))showApplicationSettings('general');
});
function showApplicationSettings(section = "general") {
  applicationSettingsSection = ["general", "user", "diagnostics", "support", "about"].includes(section) ? section : "general";
  if (state.view === "applicationSettings") applicationSettings.show(applicationSettingsSection);
  else dispatch({ type: "navigate", view: "applicationSettings" });
}
function syncMusicDesktopState(value) {
  musicDesktopState = {...value,pending:false};
  syncMusicDesktopControls(content,musicDesktopState);
}
function ensureMusicDesktopController() {
  if (musicDesktopController) return Promise.resolve(musicDesktopController);
  if (!musicDesktopPromise) {
    musicDesktopPromise = import('./music-desktop.js').then(({createMusicDesktop}) => {
      const controller=createMusicDesktop({
        send:(action,fields)=>bridge.musicDesktop(action,fields),
        onChange:value=>syncMusicDesktopState(value),
        onError:error=>showNotice(error==='smtc'
          ? '系统媒体控制暂不可用，应用内播放不受影响' : '桌面音乐组件操作失败，请重试'),
      });
      if (musicDesktopState.type === 'music-desktop-state') controller.receive(musicDesktopState);
      musicDesktopController=controller;
      return controller;
    });
  }
  return musicDesktopPromise;
}
// Music immersive mode tucks the window bar away like fullscreen does, only on the music page.
let musicImmersive=false;
function syncTitlebarImmersive() {titlebar.setImmersive(state.view==="music"&&musicImmersive);}
function loadMusicRuntime() {
  if (musicRuntime) return Promise.resolve(musicRuntime);
  if (!musicRuntimePromise) {
    musicRuntimePromise = import('./music-entry.js').then(({createMusicRuntime}) => {
      const runtime=createMusicRuntime({
        bridge,content,showNotice,translate:t,
        syncDesktopControls:syncMusicDesktopState,onExitFullscreen:exitMusicFullscreen,
        onImmersiveChange:value=>{musicImmersive=value;syncTitlebarImmersive();},
        initialDesktopState:musicDesktopState,initialViewState:musicViewState,
      });
      runtime.setCloseAndNavigate(()=>dispatch({type:'music-leave'}));
      return runtime;
    });
  }
  return musicRuntimePromise;
}
function openMusicDesktopSettings() {
  musicViewState={...musicViewState,screen:'desktop'};
  musicRuntime?.setViewState(musicViewState);
  dispatch({type:'navigate',view:'music'});
}
function openMusicPage() {
  if (musicRuntime) {
    musicRuntime.render(musicState);
    updateVisibility();
    return Promise.resolve(true);
  }
  const generation=++musicOpenGeneration;
  return loadMusicRuntime().then(runtime=>{
    if(generation!==musicOpenGeneration || state.view!=='music') {
      runtime.dispose();
      return false;
    }
    musicRuntime=runtime;
    runtime.render(musicState);
    updateVisibility();
    return true;
  }).catch(error=>{
    if(generation===musicOpenGeneration) showNotice(t('音乐模块加载失败，请重试','Could not load the music module. Please try again.'));
    return false;
  });
}
function closeMusicPage() {
  ++musicOpenGeneration;
  if (musicRuntime) {
    musicViewState=musicRuntime.close(musicState) || musicViewState;
    musicRuntime.dispose();
    musicRuntime=null;
  }
  musicRuntimePromise=null;
  musicState = {...musicState,lyrics:[]};
  musicLyricsRequestKey = "";
  musicNativeVisible = null;
}
function requestMusicLyrics() {
  const track=musicState.current;
  if(!musicRuntime || state.view!=="music" || !musicState.pageVisible || !state.visible || document.hidden || !track) return;
  const key=`${musicState.session}:${track.id}:${track.source}`;
  if(key===musicLyricsRequestKey) return;
  if(bridge.music("loadLyrics",{session:musicState.session,id:track.id})) musicLyricsRequestKey=key;
}
function dispatch(event) {
  const previousState=state;
  state = reduce(state, event);
  glass.sync();  // The glass controls follow the component's material.
  if((event.type==='host'&&event.message.type==='island-notifications-state')||
     (['request','unavailable'].includes(event.type)&&event.scope==='island-notifications')){
    if(event.type==='host'&&state.islandNotificationsStatus!=='saving'){clearTimeout(islandNotificationTimeout);islandNotificationTimeout=null;}
    syncIslandNotifications(content,state);unmountChoice.refresh();return;
  }
  if((event.type==='host'&&event.message.type==='dynamicIsland-state') ||
     (['request','unavailable'].includes(event.type)&&event.scope==='dynamicIsland')) {
    syncIslandControls(content,state);
    if(['error','unavailable','recovered'].includes(state.dynamicIslandStatus) &&
      !content.querySelector('[data-settings-scope="dynamicIsland"]'))showNotice(islandStatus(state));
    return;
  }
  if(event.type==='host' && event.message.type==='music-desktop-state') {
    musicDesktopState=event.message;
    musicDesktopController?.receive(event.message);
    syncMusicDesktopControls(content,musicDesktopState);
    musicRuntime?.receive(event.message);
    return;
  }
  if(event.type==='host' && musicRuntime?.receive(event.message)) return;
  if (event.type === "host" && event.message.type === "music-state") {
    const previousKey=musicState.current ? `${musicState.session}:${musicState.current.id}:${musicState.current.source}` : "";
    musicState = normalizeMusicState(event.message, musicState);
    musicRuntime?.updateMusicState(musicState);
    if(previousKey!==`${musicState.session}:${musicState.current?.id || ""}:${musicState.current?.source || ""}`) musicLyricsRequestKey="";
    requestMusicLyrics();
    return;
  }
  if (event.type === "host" && event.message.type === "resource-snapshot") {
    return;
  }
  if (event.type === "host" && event.message.type === "music-score") {
    if(musicRuntime) {
      musicState=applyMusicScore(musicState,event.message);
      musicRuntime.updateMusicState(musicState);
    }
    return;
  }
  if (event.type === "host" && event.message.type === "music-lyrics") {
    if(musicRuntime) {
      musicState=applyMusicLyrics(musicState,event.message);
      musicRuntime.updateMusicState(musicState);
    }
    return;
  }
  if (componentSettings.receive(event,previousState,state)) {
    return;
  } else if (event.type === "host" && event.message.type === "window") {
    app.classList.toggle("fullscreen", state.fullscreen);
    titlebar.update(state.fullscreen);
  } else if(state!==previousState) render();
}
function syncNotesControls() {
  syncMusicDesktopControls(content, state.notes, "notes-toggle");
}
// The notes window is native; the card shows whether it or the desktop note is open.
function receiveNotes(message) {
  state = {...state, notes:{enabled:message.enabled || message.windowOpen, pending:false}};
  syncNotesControls();
}
function render() {
  if(state.view!=='audio')sound.hide();
  interactionMotion.capture();
  radialShortcut.cancel();
  dockSummonShortcut.cancel();
  if (state.view !== "music") closeMusicPage();
  if (state.view !== "applicationSettings") applicationSettings.hide();
  app.classList.toggle("fullscreen", state.fullscreen);
  titlebar.update(state.fullscreen);
  switch (state.view) {
    case "audio":
      content.innerHTML=sound.page(tab);
      break;
    case "applicationSettings":
      applicationSettings.show(applicationSettingsSection);
      break;
    case "home":
    case "desktopBeauty":
      content.innerHTML = catalog({...state,musicDesktop:musicDesktopState}, false);
      break;
    case "globalAppearance":
      content.innerHTML=settingsFrame({title:t('全局外观','Global appearance'),scope:'globalAppearance',tab:'settings',
        navigationPages:[['settings',t('设置','Settings'),'settings']],
        body:settingsGroup('<div class="material-previews">'+[['liquid-glass',t('液态玻璃','Liquid glass')],['frosted-glass',t('磨砂玻璃','Frosted glass')]].map(([id,label])=>'<button type="button" data-global-material="'+id+'" aria-pressed="'+(localStorage.getItem('global-material')===id)+'"><span class="material-sample"></span>'+label+'</button>').join('')+'</div>',t('组件玻璃材质','Component glass material'))+settingsGroup('<label class="global-alpha">'+t('玻璃透明度','Glass transparency')+' <output>'+globalAlpha()+'%</output><input type="range" min="0" max="100" value="'+globalAlpha()+'" data-global-transparency></label>')});
      break;
    case "widgets":
      content.innerHTML = catalog({...state,musicDesktop:musicDesktopState}, true);
      break;
    case "dynamicIsland":
      content.innerHTML = componentSettings.render(state.view,{...state,...islandTools.getState()},tab);
      break;
    case "music":
      dispatch({type:'navigate',view:'dynamicIsland'});return;
    case "search":
      content.innerHTML = search({...state,musicDesktop:musicDesktopState});
      break;
    default: {
      const page=componentSettings.render(state.view,state,tab);
      if(page!==undefined){content.innerHTML=page;break;}
      const item = [...modules, ...widgets].find(item => item.title === unavailableTitle);
      content.innerHTML = unavailablePage(item ? localizedItem(item).title
        : unavailableTitle === "此功能" ? t("此功能","This feature") : unavailableTitle);
    }
  }
  componentSettings.syncScopes(['radial','dock','dynamicIsland'],state);
  glass.sync();
  unmountChoice.refresh();
  titlebar.setSurface(state.view==="music"?"music":"panel");
  syncTitlebarImmersive();
  syncDropZone();
  updateVisibility();
}
function syncDropZone() {
  const next=state.view==="music"?"music":"none";
  if (next === activeDropZone) return;
  const action=next==="music"?"dropzone-music":"dropzone-none";
  if (bridge.send("window",action)) activeDropZone=next;
}
function updateClock() {
  updateClockPreview(
    content.querySelector(".clock-preview"),
    state.clock.style,
    new Date(),
    state.clock,
  );
}
// Timers exist only while their surface is visible; no polling while minimized.
const clockTimer = createClockPreviewTimer(updateClock);
function updateVisibility() {
  islandTools.setVisible(state.view==='dynamicIsland'&&tab==='tools'&&state.visible&&!document.hidden);
  const visible = document.visibilityState === "visible" && state.visible;
  if(!visible)radialShortcut.cancel();
  musicRuntime?.setVisible(visible,musicState);
  if(musicRuntime && musicNativeVisible!==visible) {
    musicNativeVisible=visible;
    if(!visible)musicLyricsRequestKey="";
    if(visible)requestMusicLyrics();
  }
  clockTimer.update({
    nativeVisible: state.visible,
    documentVisible: document.visibilityState === "visible",
    view: state.view,
    tab,
    previewOpen: !!content.querySelector(".clock-preview-disclosure")?.open,
  });
  app.classList.toggle("suspended", !visible);
}
function request(scope, key, ...values) {
  if ((scope === 'clock' ? state.status : state[`${scope}Status`]) === 'saving') return;
  if (['taskbar','minimize','radial','dock','dynamicIsland'].includes(scope) && state[`${scope}Status`]==='loading') return;
  if (bridge.send(scope, key, ...values))
    dispatch({ type: "request", scope, key, value:values[0] });
  else dispatch({ type: "unavailable", scope });
}
content.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button || button.disabled || button.getAttribute('aria-disabled')==='true') return;
  notices.dismiss();
  if (button.closest("[data-music-root]")) return;
  if (button.dataset.view) {
    tab = button.dataset.view === "todayTodo" ? "todo" : button.dataset.view === "dock" ? "dock" : "settings";
    dispatch({ type: "navigate", view: button.dataset.view });
  } else if (button.dataset.action === "back") {
    tab = "settings";
    dispatch({ type: "back" });
  } else if (button.dataset.globalMaterial) {
    const material=button.dataset.globalMaterial;
    if(!['liquid-glass','frosted-glass'].includes(material))return;
    const scopes=['clock','calendar','performance','pomodoro','countdown','moments','todayTodo','almanac','weather','organizer','radial','dock','dynamicIsland'];
    localStorage.setItem("global-material",material);
    for(const choice of content.querySelectorAll("[data-global-material]"))choice.setAttribute("aria-pressed",String(choice===button));
    const sent=scopes.filter(scope=>bridge.send(scope,'material',material)).length;
    showNotice(t(`已发送 ${sent}/${scopes.length} 项组件材质设置`,`Sent ${sent}/${scopes.length} component material changes`));
  } else if (button.dataset.open) {
    const id = button.dataset.open;
    if(id==="audio"){tab="settings";dispatch({type:"navigate",view:id});}
    else if(id==="globalAppearance")dispatch({type:"navigate",view:id});
    else if(id==="music")openMusicDesktopSettings();
    else if(id==="notes"){if(!bridge.notes("openWindow"))showNotice(t("便签暂不可用","Notes are unavailable"));}
    else if (["widgets", "clock", "calendar", "performance", "pomodoro", "countdown", "moments", "spectrum", "almanac", "todayTodo", "weather","organizer","icons","taskbar","minimize","radial","dock","dynamicIsland"].includes(id)) {
      if(id==="dynamicIsland")tab="home";
      else if(id==="todayTodo")tab="todo";
      else if(id==="dock")tab="dock";
      else tab="settings";
      dispatch({ type: "navigate", view: id });
    }
    else {
      unavailableTitle =
        [...modules, ...widgets].find((i) => i.id === id)?.title || "此功能";
      dispatch({ type: "navigate", view: "unavailable" });
    }
  } else if (button.dataset.action === "notes-toggle") {
    if (!state.notes.pending && bridge.notes("setActive", {value:!state.notes.enabled})) {
      state = {...state, notes:{...state.notes, pending:true}};
      syncNotesControls();
    }
  } else if(button.dataset.islandStyleWidget){
    if(islandStyleWidgets.includes(button.dataset.islandStyleWidget)){
      state={...state,islandStyleWidget:button.dataset.islandStyleWidget};syncIslandControls(content,state);
    }
  } else if(button.dataset.islandClockStyle){
    const style=button.dataset.islandClockStyle;
    if(['simple','progress','digital','date','flip','pixel'].includes(style)&&style!==(state.dynamicIsland.clockStyle??'simple'))request('dynamicIsland','clockStyle',style);
  } else if(button.dataset.islandCalendarStyle){
    const style=button.dataset.islandCalendarStyle;
    if(['default','chinese-almanac'].includes(style)&&style!==(state.dynamicIsland.calendarStyle??'default'))request('dynamicIsland','calendarStyle',style);
  } else if(button.dataset.islandCountdownStyle){
    const style=button.dataset.islandCountdownStyle;
    if(['standard','violet'].includes(style)&&style!==(state.dynamicIsland.countdownStyle??'standard'))request('dynamicIsland','countdownStyle',style);
  } else if (button.dataset.islandPreference) {
    const key=button.dataset.islandPreference;
    if(['material','size','animationSpeed','bounce'].includes(key)&&state.dynamicIsland[key]!==button.dataset.value)request('dynamicIsland',key,button.dataset.value);
  } else if (button.dataset.islandScreen!==undefined) {
    const screen=Number(button.dataset.islandScreen);
    if(Number.isInteger(screen)&&screen>=0&&screen<=64&&screen!==state.dynamicIsland.screen)request('dynamicIsland','screen',screen);
  } else if (button.dataset.islandExpansion) {
    const mode=button.dataset.islandExpansion;
    if(['click','hover'].includes(mode)&&state.dynamicIsland.hover!==(mode==='hover'))request('dynamicIsland','hover',mode==='hover');
  } else if (button.matches('button[data-island-shape]')) {
    if(button.dataset.islandShape!==state.dynamicIsland.shape)request('dynamicIsland','shape',button.dataset.islandShape);
  } else if (button.dataset.dockScreen!==undefined) {
    const screen=Number(button.dataset.dockScreen);
    if(Number.isInteger(screen)&&screen>=0&&screen<=state.dock.screenCount&&screen!==state.dock.screen)request('dock','screen',screen);
  } else if (button.dataset.dockRunningPreview!==undefined) {
    const preview=button.dataset.dockRunningPreview==='true';
    if(state.dock.showRunning&&preview!==state.dock.runningPreview)request('dock','runningPreview',preview);
  } else if (button.dataset.dockMaterial) {
    if(button.dataset.dockMaterial!==state.dock.material)request('dock','material',button.dataset.dockMaterial);
  } else if (button.dataset.dockPosition) {
    if(button.dataset.dockPosition!==state.dock.positionMode)request('dock','positionMode',button.dataset.dockPosition);
  } else if (componentCommands.action(button.dataset.action)) return;
  else if (button.dataset.action === "music-toggle")
    ensureMusicDesktopController().then(controller=>{
      controller.setEnabled(!musicDesktopState.enabled);
    });
  else if (button.dataset.action === "clear") {
    const input = button.closest("form").querySelector("input");
    input.value = "";
    input.focus();
    button.hidden = true;
  } else if (button.dataset.tab) {
    tab = button.dataset.tab;
    render();
    if(state.view==='dynamicIsland'&&tab==='notifications')sendIslandNotificationCommand({version:1,scope:'island-notifications',action:'snapshot'});
  }
});
content.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || !isWindowDragTarget(event.target)) return;
  if (bridge.send("window", "drag")) event.preventDefault();
}, true);
document.addEventListener("keydown",event=>{
  if(state.view==='music'&&event.key==='Escape'&&!event.defaultPrevented&&!event.repeat&&
    !document.querySelector('dialog[open]')&&exitMusicFullscreen()){
    event.preventDefault();
    return;
  }
});
content.addEventListener("input", (event) => {
  if(event.target.matches('[data-island-hover-delay]')){
    if(event.target.disabled||event.target.getAttribute('aria-disabled')==='true')syncIslandControls(content,state);
    else previewIslandHoverDelay(event.target,event.target.valueAsNumber);
    return;
  }
  if(componentCommands.input(event.target))return;
  if (event.target.matches(".SearchInput"))
    event.target.closest("form").querySelector(".SearchClear").hidden =
      !event.target.value;
});
content.addEventListener("submit", (event) => {
  if (!event.target.matches(".ModuleSearch")) return;
  event.preventDefault();
  const query = event.target.querySelector("input").value.trim();
  if (query) dispatch({ type: "navigate", view: "search", query });
});
content.addEventListener("change", (event) => {
  if(event.target.id==='dock-edge'){
    const edge=event.target.value;
    if(event.target.disabled||!['top','bottom','left','right'].includes(edge)){syncDockControls(content,state);return;}
    if(edge!==(state.dock.edge??'bottom'))request('dock','edge',edge);
    return;
  }
  if(event.target.matches('[data-island-hover-delay]')){
    const slider=event.target,value=slider.valueAsNumber;
    if(slider.disabled||slider.getAttribute('aria-disabled')==='true'||!validIslandHoverDelay(value)){syncIslandControls(content,state);return;}
    if(value!==(state.dynamicIsland.hoverDelayMs??300)){
      slider.dataset.submitted=String(value);request('dynamicIsland','hoverDelayMs',value);
    }
    return;
  }
  if(componentCommands.change(event.target))return;
});
// Native <details> toggle events do not bubble; capture also covers new pages.
content.addEventListener(
  "toggle",
  (event) => {
    if (event.target.matches(".clock-preview-disclosure")) updateVisibility();
  },
  true,
);
document.addEventListener("visibilitychange", updateVisibility);
const unsubscribe = bridge.subscribe((message) => {
  if(message.type==='audio-state'||message.type==='audio-meter'){sound.receive(message);return;}
  if(message.type==='visibility'&&message.visible&&state.view==='audio')bridge.audio('open');
  interactionMotion.capture();
  if(message.type==='island-tools-state') {
    state={...state,islandTools:message,islandToolsStatus:message.error?'error':'ready'};
    islandTools.receive(message);return;
  }
  if(message.type==='glass-settings-state'){glass.receive(message);return;}
  if(message.type==='dynamicIsland-preview')return;
  if(message.type==='todo-board-state'){todoBoards.receive(message);return;}
  if (DIAGNOSTICS_ENABLED) {
  const previousEvents=new Set(diagnosticsRecorder.list().map(event=>
    `${event.type}|${event.firstAt}|${JSON.stringify(event.details)}`));
  const previousNativeEvents=new Set(diagnosticsRecorder.native().events.map(event=>
    `${event.module||''}|${event.kind}|${event.firstAt||event.at}|${event.error||''}|${event.expected||''}|${event.actual||''}`));
  diagnosticsRecorder.record(message);
  const newLocalIssue=diagnosticsRecorder.list().find(event=>{
    const key=`${event.type}|${event.firstAt}|${JSON.stringify(event.details)}`;
    return !previousEvents.has(key) &&
      (event.details?.error||event.details?.catalogError||event.details?.kind==='effect-mismatch');
  });
  const newNativeIssue=diagnosticsRecorder.native().events.find(event=>{
    if(event.kind!=='error'&&event.kind!=='effect-mismatch')return false;
    const key=`${event.module||''}|${event.kind}|${event.firstAt||event.at}|${event.error||''}|${event.expected||''}|${event.actual||''}`;
    return !previousNativeEvents.has(key);
  });
  let showedMismatchNotice=false;
  if(message.type==='diagnostics-state'||message.type?.endsWith('-state')) {
    const current=diagnosticsRecorder.mismatches();
    const currentKeys=new Set(current.map(item=>JSON.stringify([item.component,item.expected,item.actual])));
    const newlyDetected=[];
    for(const mismatch of current) {
      const key=JSON.stringify([mismatch.component,mismatch.expected,mismatch.actual]);
      if(!announcedDiagnosticMismatches.has(key)) {
        announcedDiagnosticFaults.add([mismatch.component,'effect-mismatch',mismatch.expected,mismatch.actual].join('|'));
        newlyDetected.push(mismatch);
      }
      announcedDiagnosticMismatches.add(key);
    }
    if(newlyDetected.length) {
      showedMismatchNotice=true;
      const mismatch=newlyDetected[0];
      const component=({dock:'Dock',taskbar:t('任务栏','Taskbar'),wallpaper:t('壁纸','Wallpaper')})[mismatch.component]||mismatch.component;
      showNotice(newlyDetected.length>1
        ? t(`诊断发现 ${newlyDetected.length} 个效果不一致，包括 ${component}（当前状态：${mismatch.actual}）`,
          `Diagnostics found ${newlyDetected.length} effect mismatches, including ${component} (observed: ${mismatch.actual}).`)
        : t(`诊断发现 ${component} 已启用，但当前状态与预期不符（${mismatch.actual}）`,
          `Diagnostics found ${component} enabled, but its observed state differs from the expected effect (${mismatch.actual}).`));
    }
    for(const key of [...announcedDiagnosticMismatches])if(!currentKeys.has(key))announcedDiagnosticMismatches.delete(key);
    for(const key of [...announcedDiagnosticFaults]) {
      const parts=key.split('|');
      if(parts[1]==='effect-mismatch'&&!currentKeys.has(JSON.stringify([parts[0],parts[2],parts[3]])))
        announcedDiagnosticFaults.delete(key);
    }
  }
  const issue=newLocalIssue ? {
    module:newLocalIssue.type.replace(/-state$/,''),kind:newLocalIssue.details?.kind||'error',
    expected:newLocalIssue.details?.expected||'',actual:newLocalIssue.details?.actual||'',
    error:newLocalIssue.details?.error||newLocalIssue.details?.catalogError||newLocalIssue.details?.status||'',
  } : newNativeIssue;
  const issueKey=issue?(issue.kind==='effect-mismatch'
    ? [issue.module||'',issue.kind||'',issue.expected||'',issue.actual||''].join('|')
    : [issue.module||'',issue.kind||'',issue.expected||'',issue.actual||'',issue.error||''].join('|')):'';
  if(issue&&!showedMismatchNotice&&!announcedDiagnosticFaults.has(issueKey)) {
    announcedDiagnosticFaults.add(issueKey);
    showNotice(t('Luludesk 发现组件运行异常，诊断记录已保存。打开“诊断与维护”查看详情。',
      'Luludesk detected a component fault and saved diagnostic details. Open Diagnostics & maintenance to review them.'));
  }
  if(message.type==='diagnostics-state'&&diagnosticsRecorder.native().events.length===0&&
      diagnosticsRecorder.native().mismatches.length===0)announcedDiagnosticFaults.clear();
  }
  if (message.type === "app-update-notice") {
    if (message.manual !== true) return;
    notices.dismiss();
    modal.showUpdateResult(message);
    return;
  }
  if (message.type==="account-state") {
    modal.syncAccount(message.status === "signed-in");
  }
  if (message.type === "notes-state") {
    receiveNotes(message);
    return;
  }
  if (applicationSettings.handleMessage(message)) {
    if (message.type === "account-state") {
      titlebar.updateAccount(message);
    }
  } else if (message.type === "navigate") {
    if(message.page==="home"){
      notices.dismiss();
      modal.close();
      if(state.view!=="home" || state.history.length){
        state={...state,view:"home",history:[],query:"",musicReturn:null};
        render();
      }
      return;
    }
    if (message.page === "applicationSettings") {
      showApplicationSettings(message.section);
      return;
    }
    if(message.page==="music") {
      if(message.section==="desktop"){openMusicDesktopSettings();return;}
      dispatch({type:"navigate",view:"music"});
      return;
    }
    tab = message.page==="dynamicIsland" ? "home" : message.page==="todayTodo" ? "todo" : message.page==="dock" ? "dock" : "settings";
    if(message.page==='dynamicIsland'&&message.section)state={...state,islandStyleWidget:message.section};
    if (state.view !== message.page) {
      state = {...state, view:message.page, history:["icons","taskbar","minimize","radial","dock","dynamicIsland"].includes(message.page)?["home"]:["home","widgets"]};
      state.musicReturn=null;
    }
    render();
    if(message.page==='dynamicIsland'&&message.section)content.querySelector('[data-island-styles]')?.scrollIntoView({block:'nearest'});
    if(message.page==='radial'&&message.section==='shortcut')radialShortcut.start({waitForState:true});
  } else if (message.type === "visibility") {
    state = reduce(state, { type: "host", message });
    updateVisibility();
    if (!message.visible && state.visible === false &&
      state.visibilityGeneration === message.generation)
      visibilityCleanup.acknowledge(message.generation);
  } else dispatch({ type: "host", message });
});
window.addEventListener("beforeunload", () => {
  islandTools.dispose();glass.dispose();
  clearTimeout(islandNotificationTimeout);unmountIslandNotifications();
  interactionMotion.dispose();
  unmountExpandedWidgets();
  todoBoards.dispose();
  notices.dispose();
  modal.dispose();
  unmountMusicDrop();
  closeMusicPage();
  musicDesktopController?.dispose();
  unmountSelect();
  unmountChoice();
  unmountRanges();
  radialShortcut.dispose();
  clockTimer.dispose();
  applicationSettings.dispose();
  titlebar.dispose();
  unsubscribe();
});
render();
initialized = true;
prepareInitialView(content).then(() => {
  if (!bridge.send("ready")) dispatch({ type: "unavailable", scope:"all" });
  else applicationSettings.requestSnapshot();
}).catch(() => {
  // Keep the native startup deadline active; its visible error path handles
  // missing local assets instead of declaring an incomplete first page ready.
  showNotice(t("首页资源加载失败，请检查安装包内的界面资源。","Could not load home page resources. Check the UI resources in the installation package."));
});

content.addEventListener('input',event=>{
  if(event.target.matches('[data-global-transparency]'))event.target.parentElement.querySelector('output').textContent=event.target.value+'%';
});
content.addEventListener('change',event=>{
  if(!event.target.matches('[data-global-transparency]'))return;
  const value=event.target.valueAsNumber;
  if(!Number.isInteger(value)||value<0||value>100)return;
  localStorage.setItem('global-transparency',String(value));
  for(const component of glassComponents)bridge.glassSettings('set',{component,key:'transparency',value,final:true});
});
