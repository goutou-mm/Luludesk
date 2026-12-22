#pragma once
#include <windows.h>
namespace lume::platform::windows {
// Layer changes can synthesize mouse moves under a stationary pointer.
struct PointerLift {
    static constexpr UINT_PTR Timer=0x78a1;
    static constexpr UINT Delay=2000;
    POINT last{};
    bool known=false,active=false;
    ULONGLONG until=0;
    bool Input(HWND host,UINT msg,HWND owner,LPARAM l){
        if(msg==WM_MOUSEMOVE){
            POINT pt{static_cast<short>(LOWORD(l)),static_cast<short>(HIWORD(l))};
            ClientToScreen(owner,&pt);
            if(known&&pt.x==last.x&&pt.y==last.y)return false;
            last=pt;known=true;
        }else if(msg!=WM_MOUSEWHEEL&&msg!=WM_MOUSEHWHEEL&&
                 (msg<WM_LBUTTONDOWN||msg>WM_MBUTTONDBLCLK))return false;
        until=GetTickCount64()+Delay;
        if(!active)active=SetTimer(host,Timer,Delay,nullptr)!=0;
        return active;
    }
    bool Expired(HWND host,bool busy){
        if(!active)return false;
        const auto now=GetTickCount64();
        if(busy)until=now+Delay;
        if(until>now&&SetTimer(host,Timer,static_cast<UINT>(until-now),nullptr))return false;
        KillTimer(host,Timer);active=false;return true;
    }
};
}
