#pragma once
#include <atomic>
#include <windows.h>
namespace lume::platform::windows::island_volume {
inline std::atomic<DWORD> worker{0};
inline std::atomic<int> level{-1};
inline std::atomic_bool muted{false}, hover{false};
inline constexpr UINT message=WM_APP+0x55e;
enum Command { Read, Set, Step, Toggle, GlobalStep };
inline bool Post(Command op,int value=0){
    auto id=worker.load();
    return id && PostThreadMessageW(id,message,op,value);
}
}
