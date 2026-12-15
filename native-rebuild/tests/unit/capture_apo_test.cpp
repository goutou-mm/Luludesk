#include <windows.h>
#include <audioenginebaseapo.h>
#include <audioengineextensionapo.h>
#include <mmdeviceapi.h>
#include <audioclient.h>
#include <functiondiscoverykeys_devpkey.h>
#include <string>
#include <winrt/base.h>
#include <cmath>
#include <cstdio>
#include "platform/windows/control_center/capture_contract.h"
#define VERIFY(test) do{if(!(test)){printf("Failed at %d: %s\n",__LINE__,#test);return 1;}}while(0)
int main(int argc,char** argv){
    bool live=argc==2&&std::string(argv[1])=="--live-soul-ring";
    winrt::init_apartment();
    auto dll=LoadLibraryExW(L"lume-capture-apo.dll",nullptr,LOAD_LIBRARY_SEARCH_APPLICATION_DIR|LOAD_LIBRARY_SEARCH_SYSTEM32);
    VERIFY(dll);
    auto create=reinterpret_cast<decltype(&DllGetClassObject)>(GetProcAddress(dll,"DllGetClassObject"));
    auto unload=reinterpret_cast<decltype(&DllCanUnloadNow)>(GetProcAddress(dll,"DllCanUnloadNow"));
    VERIFY(create&&unload&&unload()==S_OK);
    for(WORD channels:{1,2}){
        winrt::com_ptr<IClassFactory> factory;
        VERIFY(SUCCEEDED(create(captureId,IID_PPV_ARGS(factory.put()))));
        winrt::com_ptr<IAudioProcessingObject> apo;
        VERIFY(SUCCEEDED(factory->CreateInstance(nullptr,IID_PPV_ARGS(apo.put()))));
        VERIFY(unload()==S_FALSE);
        APOInitBaseStruct init{sizeof(APOInitBaseStruct),captureId};
        VERIFY(SUCCEEDED(apo->Initialize(sizeof(init),reinterpret_cast<BYTE*>(&init))));
        WAVEFORMATEX fmt{WAVE_FORMAT_IEEE_FLOAT,channels,48000,192000u*channels,WORD(channels*4),32,0};
        winrt::com_ptr<IAudioMediaType> format;
        VERIFY(SUCCEEDED(CreateAudioMediaType(&fmt,sizeof(fmt),format.put())));
        alignas(16) float samples[960]{.02f,-.02f};
        APO_CONNECTION_DESCRIPTOR d{APO_CONNECTION_BUFFER_TYPE_EXTERNAL,reinterpret_cast<UINT_PTR>(samples),480,format.get(),APO_CONNECTION_DESCRIPTOR_SIGNATURE};
        auto* desc=&d;
        auto config=apo.as<IAudioProcessingObjectConfiguration>();
        auto rt=apo.as<IAudioProcessingObjectRT>();
        auto control=apo.as<ICaptureGain>();
        VERIFY(SUCCEEDED(config->LockForProcess(1,&desc,1,&desc)));
        APO_CONNECTION_PROPERTY prop{};
        prop.pBuffer=d.pBuffer;prop.u32ValidFrameCount=480;prop.u32BufferFlags=BUFFER_VALID;
        prop.u32Signature=APO_CONNECTION_PROPERTY_SIGNATURE;
        auto* p=&prop;
        rt->APOProcess(1,&p,1,&p);
        VERIFY(samples[0]==.02f);
        VERIFY(control->SetGain(31,FALSE,TRUE)==E_INVALIDARG);
        auto listener=apo.as<IAudioProcessingObjectNotifications>();
        winrt::com_ptr<IPropertyStore> props;
        VERIFY(SUCCEEDED(PSCreateMemoryPropertyStore(IID_PPV_ARGS(props.put()))));
        APO_NOTIFICATION event{};
        event.type=APO_NOTIFICATION_TYPE_SYSTEM_EFFECTS_PROPERTY_CHANGE;
        auto& change=event.audioSystemEffectsPropertyChange;
        change.propertyStoreContext=captureId;
        change.propertyStoreType=AUDIO_SYSTEMEFFECTS_PROPERTYSTORE_TYPE_USER;
        change.propertyStore=props.get();
        change.propertyKey=captureSettings;
        VERIFY(SUCCEEDED(WriteCaptureSettings(props.get(),20,false,true)));
        listener->HandleNotification(&event);
        rt->APOProcess(1,&p,1,&p);
        VERIFY(std::abs(samples[0]-.2f)<.0001f&&std::abs(samples[1]+.2f)<.0001f);
        if(live&&channels==2){
            winrt::com_ptr<IMMDeviceEnumerator> devices;
            VERIFY(SUCCEEDED(CoCreateInstance(__uuidof(MMDeviceEnumerator),nullptr,CLSCTX_ALL,IID_PPV_ARGS(devices.put()))));
            winrt::com_ptr<IMMDevice> mic;
            VERIFY(SUCCEEDED(devices->GetDefaultAudioEndpoint(eCapture,eMultimedia,mic.put())));
            winrt::com_ptr<IPropertyStore> store;
            VERIFY(SUCCEEDED(mic->OpenPropertyStore(STGM_READ,store.put())));
            PROPVARIANT name{};
            VERIFY(SUCCEEDED(store->GetValue(PKEY_Device_FriendlyName,&name)));
            bool expected=name.vt==VT_LPWSTR&&wcsstr(name.pwszVal,L"Soul Ring Clip");
            PropVariantClear(&name);
            VERIFY(expected);
            winrt::com_ptr<IAudioClient> client;
            VERIFY(SUCCEEDED(mic->Activate(__uuidof(IAudioClient),CLSCTX_ALL,nullptr,client.put_void())));
            VERIFY(SUCCEEDED(client->Initialize(AUDCLNT_SHAREMODE_SHARED,AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM,800000,0,&fmt,nullptr)));
            winrt::com_ptr<IAudioCaptureClient> reader;
            VERIFY(SUCCEEDED(client->GetService(IID_PPV_ARGS(reader.put()))));
            VERIFY(SUCCEEDED(client->Start()));
            double before=0,after=0;
            unsigned frames=0;
            const auto end=GetTickCount64()+3000;
            while(GetTickCount64()<end){
                Sleep(4);
                BYTE* bytes=nullptr;UINT32 n=0;DWORD flags=0;
                auto hr=reader->GetBuffer(&bytes,&n,&flags,nullptr,nullptr);
                if(hr==AUDCLNT_S_BUFFER_EMPTY)continue;
                VERIFY(SUCCEEDED(hr));
                if(!(flags&AUDCLNT_BUFFERFLAGS_SILENT)){
                    for(UINT32 offset=0;offset<n;offset+=480){
                        const auto len=std::min<UINT32>(480,n-offset);
                        memcpy(samples,bytes+8*offset,len*8);
                        prop.u32ValidFrameCount=len;
                        rt->APOProcess(1,&p,1,&p);
                        for(UINT32 i=0;i<len*2;++i){
                            float x=reinterpret_cast<float*>(bytes)[2*offset+i];
                            if(std::abs(x)<.08f){before+=x*x;after+=samples[i]*samples[i];}
                        }
                        frames+=len;
                    }
                }
                VERIFY(SUCCEEDED(reader->ReleaseBuffer(n)));
            }
            client->Stop();
            VERIFY(before>0);
            printf("Soul Ring Clip frames=%u linear region gain=%.2f dB\n",frames,10*std::log10(after/before));
            VERIFY(frames>48000&&std::abs(after/before-100)<.01);
        }
        VERIFY(SUCCEEDED(WriteCaptureSettings(props.get(),10,true,false)));
        listener->HandleNotification(&event);
        samples[0]=.04f;
        rt->APOProcess(1,&p,1,&p);
        VERIFY(samples[0]==.04f);
        VERIFY(SUCCEEDED(WriteCaptureSettings(props.get(),20,false,true)));
        change.propertyStoreContext=GUID_NULL;
        listener->HandleNotification(&event);
        rt->APOProcess(1,&p,1,&p);
        VERIFY(samples[0]==.04f);
        change.propertyStoreContext=captureId;
        listener->HandleNotification(&event);
        rt->APOProcess(1,&p,1,&p);
        VERIFY(std::abs(samples[0]-.4f)<.00001f);
        PROPVARIANT bad{};bad.vt=VT_UI4;bad.ulVal=95;
        VERIFY(SUCCEEDED(props->SetValue(captureSettings,bad)));
        VERIFY(SUCCEEDED(props->Commit()));
        listener->HandleNotification(&event);
        samples[0]=.03f;
        rt->APOProcess(1,&p,1,&p);
        VERIFY(samples[0]==.03f);
        VERIFY(SUCCEEDED(config->UnlockForProcess()));
    }
    VERIFY(unload()==S_OK);
    FreeLibrary(dll);
    puts("APO DLL mono/stereo 48k, bypass, +20 dB and unload passed");
}
