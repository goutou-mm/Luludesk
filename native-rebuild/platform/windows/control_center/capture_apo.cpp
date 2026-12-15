#include "capture_apo_rt.h"
#include "capture_contract.h"
#include <baseaudioprocessingobject.h>
#include <audioengineextensionapo.h>
#include <new>

namespace {
const CRegAPOProperties<1> properties(captureId,L"Luludesk Capture",L"Luludesk",1,0,
    __uuidof(IAudioProcessingObject),static_cast<APO_FLAG>(APO_FLAG_DEFAULT|APO_FLAG_INPLACE));
std::atomic<long> live{0};
struct Counted {
    std::atomic<ULONG> refs{1};
    Counted(){++live;}
    ~Counted(){--live;}
};
struct Capture final: Counted,CBaseAudioProcessingObject,IAudioSystemEffects,ICaptureGain,IAudioProcessingObjectNotifications {
    winrt::com_ptr<IMMDevice> endpoint;
    std::atomic<ULONG> settings{0};
    ULONG applied=~0u;
    winrt::com_ptr<lume::audio::CaptureRT> processor;
    Capture():CBaseAudioProcessingObject(properties){}
    ULONG STDMETHODCALLTYPE AddRef() override{return ++refs;}
    ULONG STDMETHODCALLTYPE Release() override{auto n=--refs;if(!n)delete this;return n;}
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID iid,void** p) override{
        if(!p)return E_POINTER;
        *p=nullptr;
        if(iid==IID_IUnknown||iid==__uuidof(IAudioProcessingObject))*p=static_cast<IAudioProcessingObject*>(this);
        else if(iid==__uuidof(IAudioProcessingObjectRT))*p=static_cast<IAudioProcessingObjectRT*>(this);
        else if(iid==__uuidof(IAudioProcessingObjectConfiguration))*p=static_cast<IAudioProcessingObjectConfiguration*>(this);
        else if(iid==__uuidof(IAudioSystemEffects))*p=static_cast<IAudioSystemEffects*>(this);
        else if(iid==__uuidof(ICaptureGain))*p=static_cast<ICaptureGain*>(this);
        else if(iid==__uuidof(IAudioProcessingObjectNotifications))*p=static_cast<IAudioProcessingObjectNotifications*>(this);
        else return E_NOINTERFACE;
        AddRef();return S_OK;
    }
    HRESULT STDMETHODCALLTYPE SetGain(int db,BOOL gate,BOOL enabled) override{
        if(!m_bIsLocked||!processor)return E_UNEXPECTED;
        if(db<0||db>30)return E_INVALIDARG;
        settings=ULONG(db)|(gate?32u:0u)|(enabled?64u:0u);
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE GetApoNotificationRegistrationInfo(APO_NOTIFICATION_DESCRIPTOR** list,DWORD* n) override{
        if(!list||!n)return E_POINTER;
        *list=nullptr;*n=0;
        if(!endpoint)return S_OK;
        auto* d=static_cast<APO_NOTIFICATION_DESCRIPTOR*>(CoTaskMemAlloc(sizeof(APO_NOTIFICATION_DESCRIPTOR)));
        if(!d)return E_OUTOFMEMORY;
        *d={};d->type=APO_NOTIFICATION_TYPE_SYSTEM_EFFECTS_PROPERTY_CHANGE;
        d->audioSystemEffectsPropertyChange.propertyStoreContext=captureId;
        endpoint.copy_to(&d->audioSystemEffectsPropertyChange.device);
        *list=d;*n=1;return S_OK;
    }
    void STDMETHODCALLTYPE HandleNotification(APO_NOTIFICATION* event) override{
        if(!event||event->type!=APO_NOTIFICATION_TYPE_SYSTEM_EFFECTS_PROPERTY_CHANGE)return;
        const auto& change=event->audioSystemEffectsPropertyChange;
        if(change.propertyStoreContext!=captureId||change.propertyStoreType!=AUDIO_SYSTEMEFFECTS_PROPERTYSTORE_TYPE_USER||
           !IsEqualPropertyKey(change.propertyKey,captureSettings))return;
        PROPVARIANT v{};
        ULONG next=0;
        if(change.propertyStore&&SUCCEEDED(change.propertyStore->GetValue(captureSettings,&v))&&
           v.vt==VT_UI4&&v.ulVal<128&&(v.ulVal&31)<=30)next=v.ulVal;
        PropVariantClear(&v);settings.store(next);
    }
    HRESULT STDMETHODCALLTYPE Initialize(UINT32 size,BYTE* data) override{
        if(m_bIsInitialized)return APOERR_ALREADY_INITIALIZED;
        if(!data||size<sizeof(APOInitBaseStruct))return E_INVALIDARG;
        APOInitBaseStruct init{};
        memcpy(&init,data,sizeof(init));
        if(init.cbSize!=size||init.clsid!=captureId)return E_INVALIDARG;
        if(size==sizeof(APOInitSystemEffects3)){
            const auto* info=reinterpret_cast<const APOInitSystemEffects3*>(data);
            UINT total=0;
            if(!info->InitializeForDiscoveryOnly&&info->pDeviceCollection&&
               SUCCEEDED(info->pDeviceCollection->GetCount(&total))&&total)
                info->pDeviceCollection->Item(total-1,endpoint.put());
        }
        m_bIsInitialized=true;return S_OK;
    }
    HRESULT STDMETHODCALLTYPE LockForProcess(UINT32 ni,APO_CONNECTION_DESCRIPTOR** in,
        UINT32 no,APO_CONNECTION_DESCRIPTOR** out) override{
        if(!m_bIsInitialized)return APOERR_NOT_INITIALIZED;
        auto hr=CBaseAudioProcessingObject::LockForProcess(ni,in,no,out);
        if(FAILED(hr))return hr;
        const auto channels=GetSamplesPerFrame();
        if(channels<1||channels>2||GetBytesPerSampleContainer()!=4||GetFramesPerSecond()!=48000){
            CBaseAudioProcessingObject::UnlockForProcess();return APOERR_FORMAT_NOT_SUPPORTED;
        }
        applied=~0u;
        try{processor=winrt::make_self<lume::audio::CaptureRT>(channels);}
        catch(...){CBaseAudioProcessingObject::UnlockForProcess();return E_OUTOFMEMORY;}
        return S_OK;
    }
    void STDMETHODCALLTYPE APOProcess(UINT32 ni,APO_CONNECTION_PROPERTY** in,
        UINT32 no,APO_CONNECTION_PROPERTY** out) override{
        if(processor){
            const auto value=settings.load();
            if(applied!=value){
                processor->Configure(value&31,(value&32)!=0,(value&64)!=0);
                applied=value;
            }
            processor->APOProcess(ni,in,no,out);
        }
    }
};
struct Factory final: Counted,IClassFactory {
    ULONG STDMETHODCALLTYPE AddRef() override{return ++refs;}
    ULONG STDMETHODCALLTYPE Release() override{auto n=--refs;if(!n)delete this;return n;}
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID iid,void** p) override{
        if(!p)return E_POINTER;
        *p=nullptr;
        if(iid!=IID_IUnknown&&iid!=IID_IClassFactory)return E_NOINTERFACE;
        *p=static_cast<IClassFactory*>(this);AddRef();return S_OK;
    }
    HRESULT STDMETHODCALLTYPE CreateInstance(IUnknown* outer,REFIID iid,void** p) override{
        if(!p)return E_POINTER;
        *p=nullptr;if(outer)return CLASS_E_NOAGGREGATION;
        try{auto* obj=new Capture;auto hr=obj->QueryInterface(iid,p);obj->Release();return hr;}
        catch(...){return E_OUTOFMEMORY;}
    }
    HRESULT STDMETHODCALLTYPE LockServer(BOOL lock) override{live+=lock?1:-1;return S_OK;}
};
}
#pragma comment(linker,"/export:DllCanUnloadNow")
#pragma comment(linker,"/export:DllGetClassObject")
STDAPI DllCanUnloadNow(){return live==0?S_OK:S_FALSE;}
STDAPI DllGetClassObject(REFCLSID id,REFIID iid,void** p){
    if(!p)return E_POINTER;
    *p=nullptr;if(id!=captureId)return CLASS_E_CLASSNOTAVAILABLE;
    auto* factory=new(std::nothrow) Factory;
    if(!factory)return E_OUTOFMEMORY;
    auto hr=factory->QueryInterface(iid,p);factory->Release();return hr;
}
