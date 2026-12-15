#pragma once
#include <unknwn.h>
#include <propsys.h>
inline constexpr CLSID captureId{0x94308ea5,0x48ee,0x4c98,{0x91,0x1d,0x23,0x9e,0x8d,0x54,0xa3,0x81}};
inline constexpr PROPERTYKEY captureSettings{captureId,2};
inline constexpr PROPERTYKEY captureVersion{captureId,3};
inline HRESULT WriteCaptureSettings(IPropertyStore* store,int db,bool gate,bool enabled){
    if(!store||db<0||db>30)return E_INVALIDARG;
    PROPVARIANT v{};
    v.vt=VT_UI4;v.ulVal=ULONG(db)|(gate?32u:0u)|(enabled?64u:0u);
    auto hr=store->SetValue(captureSettings,v);
    return FAILED(hr)?hr:store->Commit();
}
struct __declspec(uuid("80FEE915-CF80-4204-A07C-2AE5C30A394F")) ICaptureGain: IUnknown {
    virtual HRESULT STDMETHODCALLTYPE SetGain(int db,BOOL gate,BOOL enabled)=0;
};
