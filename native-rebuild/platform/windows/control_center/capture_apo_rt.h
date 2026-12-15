#pragma once
#include <windows.h>
#include <audioenginebaseapo.h>
#include <winrt/base.h>
#include <atomic>
#include "audio_gain.h"

namespace lume::audio {
// Prototype for negotiated 48 kHz float capture, one mono or stereo connection.
// No COM registration or endpoint modification in the prototype host.
struct CaptureRT : winrt::implements<CaptureRT, IAudioProcessingObjectRT> {
    explicit CaptureRT(UINT32 channels):channels_(channels){}
    void Configure(int db,bool gate,bool enabled){
        gain_.store(audio_gain::scale(db));
        gate_.store(gate);
        enabled_.store(enabled);
    }
    UINT32 STDMETHODCALLTYPE CalcInputFrames(UINT32 n) noexcept override{return n;}
    UINT32 STDMETHODCALLTYPE CalcOutputFrames(UINT32 n) noexcept override{return n;}
    void STDMETHODCALLTYPE APOProcess(UINT32 ni,APO_CONNECTION_PROPERTY** in,
                                      UINT32 no,APO_CONNECTION_PROPERTY** out) noexcept override{
        if(no!=1||!out||!out[0])return;
        auto& dst=*out[0];
        if(ni!=1||!in||!in[0]||!channels_||channels_>2){
            dst.u32ValidFrameCount=0;dst.u32BufferFlags=BUFFER_INVALID;return;
        }
        const auto src=*in[0];
        dst.u32ValidFrameCount=src.u32ValidFrameCount;
        dst.u32BufferFlags=src.u32BufferFlags;
        if(src.u32BufferFlags!=BUFFER_VALID){env_[0]=env_[1]=0;return;}
        const auto* x=reinterpret_cast<const float*>(src.pBuffer);
        auto* y=reinterpret_cast<float*>(dst.pBuffer);
        if(!x||!y){dst.u32ValidFrameCount=0;dst.u32BufferFlags=BUFFER_INVALID;return;}
        const auto gain=gain_.load();
        const bool gate=gate_.load(),enabled=enabled_.load();
        for(UINT32 i=0;i<src.u32ValidFrameCount;++i)
            for(UINT32 ch=0;ch<channels_;++ch,++x,++y)
                *y=enabled?audio_gain::process(*x,gain,gate,env_[ch]):*x;
    }
private:
    UINT32 channels_;
    float env_[2]{};
    std::atomic<float> gain_{1.f};
    std::atomic<bool> gate_{false},enabled_{false};
};
}
