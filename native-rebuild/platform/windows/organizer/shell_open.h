#pragma once
#include <windows.h>
#include <shellapi.h>
#include <objbase.h>
#include <shobjidl.h>
#include <string>
#include <filesystem>
#include <shlwapi.h>
#pragma comment(lib,"shlwapi.lib")

namespace lume::platform::windows {
// Called in the disposable helper, or on a dedicated Luludesk thread when the
// helper cannot start; never on the manager's UI thread. Explorer
// and Shell extension verbs can require an STA even for ordinary directories.
inline bool OpenShellTarget(const wchar_t* path,
    BOOL (WINAPI* execute)(SHELLEXECUTEINFOW*) = ShellExecuteExW) {
    if (!path || !*path) return false;
    const auto apartment = CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE);
    if (FAILED(apartment)) return false;
    struct Apartment { ~Apartment() { CoUninitialize(); } } lease;
    std::wstring target = path;
    const auto length = target.size();
    if (length >= 4 && _wcsicmp(target.c_str() + length - 4, L".lnk") == 0) {
        IShellLinkW* shortcut = nullptr;
        if (SUCCEEDED(CoCreateInstance(CLSID_ShellLink, nullptr, CLSCTX_INPROC_SERVER,
                IID_PPV_ARGS(&shortcut)))) {
            IPersistFile* file = nullptr;
            if (SUCCEEDED(shortcut->QueryInterface(IID_PPV_ARGS(&file)))) {
                if (SUCCEEDED(file->Load(target.c_str(), STGM_READ))) {
                    wchar_t resolved[MAX_PATH * 4]{};
                    if (SUCCEEDED(shortcut->GetPath(resolved, ARRAYSIZE(resolved), nullptr, 0)) && resolved[0]) {
                        const auto attributes = GetFileAttributesW(resolved);
                        if (attributes != INVALID_FILE_ATTRIBUTES && (attributes & FILE_ATTRIBUTE_DIRECTORY))
                            target = resolved;
                    }
                }
                file->Release();
            }
            shortcut->Release();
        }
    }
    SHELLEXECUTEINFOW request{};
    request.cbSize = sizeof(request);
    request.fMask = SEE_MASK_NOASYNC;
    request.lpVerb = L"open";
    request.lpFile = target.c_str();
    request.nShow = SW_SHOWNORMAL;
    // Pass raster files as documents to a known image application.
    std::wstring viewer, arguments;
    const auto ext = std::filesystem::path(target).extension().wstring();
    if ((!_wcsicmp(ext.c_str(), L".png") || !_wcsicmp(ext.c_str(), L".jpg") ||
         !_wcsicmp(ext.c_str(), L".jpeg") || !_wcsicmp(ext.c_str(), L".bmp")) &&
        target.size()>3 && target[1]==L':' && target[2]==L'\\' && target.find_first_of(L"\":",2)==target.npos) {
        wchar_t system[MAX_PATH]{};
        const UINT systemLength=GetSystemDirectoryW(system,MAX_PATH);
        if(systemLength && systemLength<MAX_PATH){
            viewer=std::wstring(system)+L"\\mspaint.exe";
            if(GetFileAttributesW(viewer.c_str())==INVALID_FILE_ATTRIBUTES){
                wchar_t local[MAX_PATH]{};
                const auto size=GetEnvironmentVariableW(L"LOCALAPPDATA",local,MAX_PATH);
                if(size && size<MAX_PATH)viewer=std::wstring(local)+L"\\Microsoft\\WindowsApps\\mspaint.exe";
            }
            arguments=L"\""+target+L"\"";
            request.lpFile=viewer.c_str();
            request.lpParameters=arguments.c_str();
            if(execute(&request)){if(request.hProcess)CloseHandle(request.hProcess);return true;}
            request.lpFile=target.c_str();
            request.lpParameters=nullptr;
        }
    }
    const bool opened = execute(&request) != FALSE;
    if (request.hProcess) CloseHandle(request.hProcess);
    return opened;
}
}
