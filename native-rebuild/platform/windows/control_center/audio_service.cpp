#include "audio_service.h"
#include "audio_gain.h"
#include "system_controls.h"
#include "platform/windows/local_settings_file_store.h"
#include "platform/windows/text_util.h"
#include "vendor/nlohmann/json.hpp"
#include <mmdeviceapi.h>
#include <endpointvolume.h>
#include <devicetopology.h>
#include <audiopolicy.h>
#include <audioclient.h>
#include <functiondiscoverykeys_devpkey.h>
#include <winrt/base.h>
#include <algorithm>
#include <cmath>
#include <filesystem>
#include <mutex>
#include <deque>
#include <thread>

namespace lume::platform::windows::control_center {
namespace {
using J=nlohmann::json;
using winrt::com_ptr;
using text::Utf8;
using text::Wide;
template<class T> com_ptr<T> activate(IMMDevice* d){
    com_ptr<T> result;
    if(d)d->Activate(__uuidof(T),CLSCTX_ALL,nullptr,result.put_void());
    return result;
}
com_ptr<IMMDevice> endpoint(EDataFlow flow,const std::string& id={}){
    com_ptr<IMMDeviceEnumerator> devices;
    com_ptr<IMMDevice> d;
    if(SUCCEEDED(CoCreateInstance(__uuidof(MMDeviceEnumerator),nullptr,CLSCTX_ALL,IID_PPV_ARGS(devices.put())))){
        if(id.empty())devices->GetDefaultAudioEndpoint(flow,eMultimedia,d.put());
        else devices->GetDevice(Wide(id).c_str(),d.put());
    }
    return d;
}
std::string identity(IMMDevice* d){
    LPWSTR id=nullptr;
    if(!d||FAILED(d->GetId(&id)))return {};
    auto value=Utf8(id);CoTaskMemFree(id);return value;
}
std::string label(IMMDevice* d){
    com_ptr<IPropertyStore> props;
    PROPVARIANT name{};
    std::string result;
    if(d&&SUCCEEDED(d->OpenPropertyStore(STGM_READ,props.put()))&&
        SUCCEEDED(props->GetValue(PKEY_Device_FriendlyName,&name))&&name.vt==VT_LPWSTR&&name.pwszVal)
        result=Utf8(name.pwszVal);
    PropVariantClear(&name);return result;
}
// Follow only the selected microphone's unbranched signal path. Ignore
// attenuators and ordinary master controls, even on localized drivers.
struct HardwareGain {
    com_ptr<IAudioVolumeLevel> control;
    float maximum=0,step=0,db=0;
    explicit HardwareGain(IMMDevice* mic){
        auto topology=activate<IDeviceTopology>(mic);
        com_ptr<IConnector> source,peer;
        if(!topology||FAILED(topology->GetConnector(0,source.put()))||FAILED(source->GetConnectedTo(peer.put())))return;
        auto part=peer.try_as<IPart>();
        for(int depth=0;part&&depth<24;++depth){
            com_ptr<IAudioVolumeLevel> level;
            float minimum=0;
            if(SUCCEEDED(part->Activate(CLSCTX_ALL,__uuidof(IAudioVolumeLevel),level.put_void()))&&level&&
               SUCCEEDED(level->GetLevelRange(0,&minimum,&maximum,&step))&&minimum==0&&maximum>=3&&
               maximum<=60&&step>0&&step<=30&&SUCCEEDED(level->GetLevel(0,&db))){
                control=level;return;
            }
            com_ptr<IPartsList> list;UINT count=0;
            if(FAILED(part->EnumPartsIncoming(list.put()))||!list||FAILED(list->GetCount(&count))||count!=1)return;
            part=nullptr;
            if(FAILED(list->GetPart(0,part.put())))return;
        }
    }
    bool Set(int value){
        if(!control||value<0||value>30||static_cast<float>(value)>maximum)return false;
        const float request=std::min(std::floor(std::min(30.f,maximum)/step),std::round(static_cast<float>(value)/step))*step;
        return SUCCEEDED(control->SetLevelUniform(request,nullptr))&&SUCCEEDED(control->GetLevel(0,&db));
    }
};
bool cable(const std::wstring& name){
    return name.find(L"CABLE Input")!=std::wstring::npos&&name.find(L"VB-Audio")!=std::wstring::npos;
}
// Never monitor the mic through speakers. An explicit start is required
// every session. Use shared-mode conversion on both sides of the cable.
struct Route {
    com_ptr<IAudioClient> input,output;
    com_ptr<IAudioCaptureClient> capture;
    com_ptr<IAudioRenderClient> render;
    UINT32 capacity=0;
    float envelope=0;
    std::string source,sink;
    ~Route(){if(input)input->Stop();if(output)output->Stop();}
    bool Start(IMMDevice* mic,const Choice& target){
        auto dest=endpoint(eRender,Utf8(target.id));
        source=identity(mic);sink=identity(dest.get());
        if(source.empty()||sink.empty()||!cable(Wide(label(dest.get())))||label(mic).find("CABLE Output")!=std::string::npos)return false;
        input=activate<IAudioClient>(mic);output=activate<IAudioClient>(dest.get());
        WAVEFORMATEX fmt{WAVE_FORMAT_IEEE_FLOAT,2,48000,384000,8,32,0};
        for(auto client:{input.get(),output.get()})
            if(!client||FAILED(client->Initialize(AUDCLNT_SHAREMODE_SHARED,AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM|
                AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY,800000,0,&fmt,nullptr)))return false;
        return SUCCEEDED(input->GetService(IID_PPV_ARGS(capture.put())))&&SUCCEEDED(output->GetService(IID_PPV_ARGS(render.put())))&&
            SUCCEEDED(output->GetBufferSize(&capacity))&&SUCCEEDED(output->Start())&&SUCCEEDED(input->Start());
    }
    bool Pump(int db,bool gate){
        UINT32 n=0;
        const float gain=audio_gain::scale(db);
        for(int packets=0;packets<16;++packets){
            if(FAILED(capture->GetNextPacketSize(&n)))return false;
            if(!n)return true;
            BYTE* data=nullptr;DWORD flags=0;
            if(FAILED(capture->GetBuffer(&data,&n,&flags,nullptr,nullptr)))return false;
            UINT32 used=0;BYTE* dst=nullptr;
            bool ok=SUCCEEDED(output->GetCurrentPadding(&used));
            if(ok&&used+n<=capacity){
                ok=SUCCEEDED(render->GetBuffer(n,&dst));
                if(ok){
                    const auto* samples=reinterpret_cast<const float*>(data);
                    auto* out=reinterpret_cast<float*>(dst);
                    for(UINT32 i=0;i<n;++i){
                        float x=(flags&AUDCLNT_BUFFERFLAGS_SILENT)?0.f:0.5f*(samples[2*i]+samples[2*i+1]);
                        out[i*2]=out[i*2+1]=audio_gain::process(x,gain,gate,envelope);
                    }
                    ok=SUCCEEDED(render->ReleaseBuffer(n,0));
                }
            }
            if(FAILED(capture->ReleaseBuffer(n))||!ok)return false;
        }
        return true;
    }
};
int percent(float v){return static_cast<int>(std::lround(v*100));}
J mixer(IMMDevice* device,const std::string& key,int level,bool& changed){
    J rows=J::array();
    auto manager=activate<IAudioSessionManager2>(device);
    com_ptr<IAudioSessionEnumerator> sessions;int count=0;
    if(!manager||FAILED(manager->GetSessionEnumerator(sessions.put()))||FAILED(sessions->GetCount(&count)))return rows;
    for(int i=0;i<count&&i<64;++i){
        com_ptr<IAudioSessionControl> s;
        if(FAILED(sessions->GetSession(i,s.put())))continue;
        auto info=s.try_as<IAudioSessionControl2>();auto volume=s.try_as<ISimpleAudioVolume>();
        DWORD pid=0;LPWSTR raw=nullptr;float v=0;
        if(!info||!volume||FAILED(info->GetProcessId(&pid))||FAILED(info->GetSessionInstanceIdentifier(&raw))||!raw)continue;
        auto id=Utf8(raw);CoTaskMemFree(raw);
        if(id.empty())continue;
        if(id==key&&level>=0)changed=SUCCEEDED(volume->SetMasterVolume(static_cast<float>(level)/100.f,nullptr));
        if(FAILED(volume->GetMasterVolume(&v)))continue;
        std::string name=pid?"PID "+std::to_string(pid):"Windows";
        if(HANDLE h=OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION,FALSE,pid)){
            wchar_t path[1024]{};DWORD size=1024;
            if(QueryFullProcessImageNameW(h,0,path,&size))name=std::filesystem::path(path).stem().u8string();
            CloseHandle(h);
        }
        rows.push_back({{"name",name},{"id",id},{"value",percent(v)}});
    }
    return rows;
}
}

struct AudioService::Worker {
    HANDLE signal=CreateEventW(nullptr,FALSE,FALSE,nullptr);
    std::atomic_bool stop{false},active{false};
    std::thread thread;
    std::mutex lock;
    std::deque<J> commands;
    std::pair<std::wstring,std::wstring> result;
    std::function<void()> wake;
    LocalSettingsFileStore files;
    std::string path;
    J prefs={{"phones",""},{"speakers",""},{"switchKey",""},{"muteKey",""},{"fallback",false},{"reconnect",false},{"gain",0},{"gate",false}};
    bool visible=false,wasOnline=false,initialized=false,previousPhones=false;
    std::string error,notice;
    std::unique_ptr<Route> route;
    com_ptr<IAudioMeterInformation> meter;
    ~Worker(){
        stop=true;SetEvent(signal);
        if(thread.joinable())thread.join();
        if(signal)CloseHandle(signal);
    }
    void Send(const J& state){
        {std::lock_guard guard(lock);
            if(!state.empty())result.first=Wide(state.dump(-1,' ',false,J::error_handler_t::replace));
            if(!notice.empty()){result.second=Wide(notice);notice.clear();}
        }
        wake();
    }
    bool Bind(int id,const std::string& key){
        return key.empty()||(key.size()==1&&key[0]>='A'&&key[0]<='Z'&&
            RegisterHotKey(nullptr,id,MOD_CONTROL|MOD_ALT|MOD_NOREPEAT,static_cast<UINT>(key[0])));
    }
    void Live(){active=route||prefs["switchKey"]!=""||prefs["muteKey"]!=""||prefs["fallback"]==true||prefs["reconnect"]==true;}
    J profiles=J::object();
    std::string sourceId;
    void Handle(J cmd){
        std::string op=cmd.value("action","");
        if(op=="hide"){visible=false;meter=nullptr;return;}
        if(op=="open")visible=true;
        if(op=="start"&&!visible)return;
        if(op!="tick")error.clear();
        auto state=AudioSnapshot();
        auto has=[&](const std::string& id){return !id.empty()&&std::any_of(state.outputs.begin(),state.outputs.end(),[&](const auto& item){return Utf8(item.id)==id;});};
        auto mic=endpoint(eCapture);
        const auto source=mic?identity(mic.get()):std::string{};
        if(source!=sourceId){
            sourceId=source;
            prefs["gain"]=0;prefs["gate"]=false;
            if(profiles.contains(source)){
                const auto& profile=profiles.at(source);
                if(profile.contains("gain")&&profile["gain"].is_number_integer()&&profile["gain"]>=0&&profile["gain"]<=30)
                    prefs["gain"]=profile["gain"];
                if(profile.contains("gate")&&profile["gate"].is_boolean())prefs["gate"]=profile["gate"];
            }
            if(op=="start"||cmd.value("key","")=="gain"||cmd.value("key","")=="gate"){
                error="麦克风已更换，请确认设置";op="tick";
            }
        }
        HardwareGain hardware(visible?mic.get():nullptr);
        auto mv=activate<IAudioEndpointVolume>(mic.get());
        auto out=endpoint(eRender);
        auto ov=activate<IAudioEndpointVolume>(out.get());
        auto cableIt=std::find_if(state.outputs.begin(),state.outputs.end(),[](const auto& o){return cable(o.name);});
        bool available=cableIt!=state.outputs.end()&&mic&&label(mic.get()).find("CABLE Output")==std::string::npos;
        if(route&&(!available||identity(mic.get())!=route->source||!has(route->sink))){
            route.reset();error=notice="设备已变更，麦克风增幅已停止";
        }
        const auto key=cmd.value("key","");
        const auto value=cmd.value("value",J(nullptr));
        const int level=value.is_number_integer()&&value>=0&&value<=100?value.get<int>():-1;
        bool ok=true;
        if(op=="config"){
            if(!prefs.contains(key)||(value.type()!=prefs[key].type()&&key!="gain"))return;
            if(key=="gain"&&(level<0||level>30))return;
            const auto old=prefs[key];
            const int hot=key=="switchKey"?1:key=="muteKey"?2:0;
            if(hot){
                if(hot==1&&value!=""&&(!has(prefs["phones"])||!has(prefs["speakers"]))){error="请先选择两个在线设备";ok=false;}
                if(ok)UnregisterHotKey(nullptr,hot);
                if(ok&&!Bind(hot,value)){Bind(hot,old);ok=false;error="快捷键已被占用";}
            }else if(key=="phones"||key=="speakers"){
                if(!has(value)||value==prefs[key=="phones"?"speakers":"phones"]){ok=false;error="请选择两个不同的在线设备";}
                initialized=false;
            }
            if(ok){
                prefs[key]=value;
                auto saved=prefs;
                saved["profiles"]=profiles;
                if(!source.empty())saved["profiles"][source]={{"gain",prefs["gain"]},{"gate",prefs["gate"]}};
                if(!files.Write(path,saved.dump())){
                    prefs[key]=old;error="设置保存失败";
                    if(hot){UnregisterHotKey(nullptr,hot);Bind(hot,old);}
                }else{
                    profiles=std::move(saved["profiles"]);
                    if(key=="gain"&&route)notice="麦克风增幅 +"+std::to_string(level)+" dB";
                }
            }
        }
        const std::string phones=prefs["phones"],speakers=prefs["speakers"];
        bool online=has(phones);
        const auto current=Utf8(state.output);
        std::string target;
        if(op=="switch")target=current==phones?speakers:phones;
        if(op=="phones")target=phones;
        if(op=="speakers")target=speakers;
        if(op=="tick"&&initialized&&online!=wasOnline){
            if(!online&&previousPhones&&prefs["fallback"]==true)target=speakers;
            if(online&&prefs["reconnect"]==true)target=phones;
            if(target.empty())notice=online?"耳机已连接":"耳机已断开";
        }
        if(!target.empty()||op=="switch"||op=="phones"||op=="speakers"){
            ok=has(target)&&SetOutput(Wide(target));
            state=AudioSnapshot();out=endpoint(eRender);ov=activate<IAudioEndpointVolume>(out.get());
            ok=ok&&Utf8(state.output)==target;
            if(ok)notice=std::string(target==phones?"耳机模式 · ":"扬声器模式 · ")+std::to_string(state.volume)+"%";
            else error="切换失败，请检查设备是否在线";
        }
        if(!state.outputs.empty()){initialized=true;wasOnline=online;previousPhones=online&&Utf8(state.output)==phones;}
        if(op=="hardware"){
            ok=hardware.Set(level);
            if(ok)notice="麦克风硬件增益 +"+std::to_string(std::lround(hardware.db))+" dB";
        }
        if(op=="micMute"){
            BOOL muted=FALSE;
            ok=mv&&SUCCEEDED(mv->GetMute(&muted))&&SUCCEEDED(mv->SetMute(!muted,nullptr));
            if(ok)notice=muted?"麦克风已开启":"麦克风已静音";
        }
        if(op=="start"&&!route){
            auto r=std::make_unique<Route>();
            if(available&&r->Start(mic.get(),*cableIt)){route=std::move(r);notice="麦克风增幅已开启";}
            else error="无法启动，请检查虚拟音频线和麦克风权限";
        }
        if(op=="stop"){route.reset();notice="麦克风增幅已停止";}
        if(level>=0){
            float scalar=static_cast<float>(level)/100.f;
            if(op=="mic")ok=mv&&SUCCEEDED(mv->SetMasterVolumeLevelScalar(scalar,nullptr));
            if(op=="volume"){ok=SetVolume(level);state=AudioSnapshot();}
            if(op=="left"||op=="right")ok=ov&&SUCCEEDED(ov->SetChannelVolumeLevelScalar(op=="left"?0:1,scalar,nullptr));
        }
        if(op=="mute"){ok=state.audioAvailable&&SetMute(!state.muted);state=AudioSnapshot();}
        Live();
        if(!ok&&error.empty())error="操作失败，请检查音频设备";
        if(!visible){if(!error.empty()&&op!="tick")notice=error;if(!notice.empty())Send({});return;}
        J devices=J::array();
        for(auto& o:state.outputs)devices.push_back({{"id",Utf8(o.id)},{"name",Utf8(o.name)}});
        float volume=0,left=0,right=0;BOOL muted=FALSE;UINT channels=0;
        bool hasMic=mv&&SUCCEEDED(mv->GetMasterVolumeLevelScalar(&volume))&&SUCCEEDED(mv->GetMute(&muted));
        bool stereo=ov&&SUCCEEDED(ov->GetChannelCount(&channels))&&channels==2&&
            SUCCEEDED(ov->GetChannelVolumeLevelScalar(0,&left))&&SUCCEEDED(ov->GetChannelVolumeLevelScalar(1,&right));
        meter=activate<IAudioMeterInformation>(mic.get());
        bool changed=false;
        auto apps=mixer(out.get(),op=="app"?key:"",level,changed);
        if(op=="app"&&!changed)error="应用音频会话已结束";
        Send({{"version",1},{"type","audio-state"},{"prefs",prefs},{"outputs",devices},{"output",Utf8(state.output)},
              {"volume",state.volume},{"muted",state.muted},{"micName",label(mic.get())},{"mic",hasMic?percent(volume):-1},
              {"micMute",muted!=FALSE},{"left",stereo?percent(left):-1},{"right",percent(right)},{"apps",apps},
              {"hardware",hardware.control?std::lround(hardware.db):-1L},
              {"hardwareMax",hardware.control?std::lround(std::min(30.f,hardware.maximum)):0L},
              {"available",available},{"routing",!!route},{"error",error}});
    }
    void Run(){
        if(FAILED(CoInitializeEx(nullptr,COINIT_MULTITHREADED)))return;
        std::string bytes;
        if(files.ReadBounded(path,32768,bytes)){
            auto saved=J::parse(bytes,nullptr,false);
            if(saved.contains("profiles")&&saved["profiles"].is_object())profiles=saved["profiles"];
            if(saved.is_object()){saved.erase("gain");saved.erase("gate");}
            for(auto& [k,v]:prefs.items())if(saved.contains(k)&&
              ((k=="gain"&&saved[k].is_number_integer()&&saved[k]>=0&&saved[k]<=30)||
               (k!="gain"&&saved[k].type()==v.type())))v=saved[k];
        }
        for(int i=1;i<=2;++i){
            auto& key=prefs[i==1?"switchKey":"muteKey"];
            if(!Bind(i,key)){key="";notice="音频快捷键冲突，请重新设置";}
        }
        Live();Send({});
        ULONGLONG next=0,peak=0;
        while(!stop){
            const bool watch=route||prefs["fallback"]==true||prefs["reconnect"]==true||prefs["phones"]!="";
            MsgWaitForMultipleObjects(1,&signal,FALSE,route?5:visible?90:watch?1000:INFINITE,QS_ALLINPUT);
            if(stop)break;
            std::deque<J> batch;
            {std::lock_guard guard(lock);batch.swap(commands);}
            MSG m{};
            while(PeekMessageW(&m,nullptr,0,0,PM_REMOVE))if(m.message==WM_HOTKEY)batch.push_back({{"action",m.wParam==1?"switch":"micMute"}});
            const auto now=GetTickCount64();
            if(route&&!route->Pump(prefs["gain"],prefs["gate"])){
                route.reset();notice=error="音频流中断，增幅已停止";batch.push_back({{"action","tick"}});
            }
            if((visible||watch)&&now>=next&&batch.empty())batch.push_back({{"action","tick"}});
            for(auto& command:batch){Handle(command);next=now+1000;}
            if(visible&&meter&&now>=peak){
                float v=0;peak=now+90;
                if(SUCCEEDED(meter->GetPeakValue(&v))){
                    std::lock_guard guard(lock);
                    if(result.first.empty()){result.first=L"{\"version\":1,\"type\":\"audio-meter\",\"peak\":"+std::to_wstring(percent(v))+L"}";wake();}
                }
            }
        }
        route.reset();meter=nullptr;
        UnregisterHotKey(nullptr,1);UnregisterHotKey(nullptr,2);
        CoUninitialize();
    }
};
AudioService::AudioService()=default;
AudioService::~AudioService()=default;
void AudioService::Start(std::function<void()> wake){
    const auto root=GetUserDataRootPath();
    if(root.empty())return;
    worker=std::make_unique<Worker>();
    worker->wake=std::move(wake);
    worker->path=(std::filesystem::u8path(root)/L"audio-controls.json").u8string();
    if(!worker->signal){worker.reset();return;}
    worker->thread=std::thread([w=worker.get()]{try{w->Run();}catch(...){w->active=false;}});
}
void AudioService::Stop(){worker.reset();}
bool AudioService::Active() const{return worker&&worker->active;}
void AudioService::Hide(){if(worker)Command(LR"({"version":1,"scope":"audio","action":"hide"})");}
bool AudioService::Command(std::wstring_view message){
    if(message.find(L"\"audio\"")==std::wstring_view::npos)return false;
    auto cmd=J::parse(Utf8(message),nullptr,false);
    if(!cmd.is_object()||cmd["scope"]!="audio")return false;
    if(!worker||cmd["version"]!=1||!cmd["action"].is_string()||
       (cmd.contains("key")&&!cmd["key"].is_string()))return true;
    std::lock_guard guard(worker->lock);
    if(worker->commands.size()<32)worker->commands.push_back(std::move(cmd));
    SetEvent(worker->signal);return true;
}
std::pair<std::wstring,std::wstring> AudioService::Drain(){
    if(!worker)return {};
    std::lock_guard guard(worker->lock);
    return std::exchange(worker->result,{});
}
}
