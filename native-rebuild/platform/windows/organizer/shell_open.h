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
    // Open local raster images in Photos through its image-viewing protocol.
    // Keep the original file and its provenance metadata intact.
    std::wstring photoUri;
    const auto extension = std::filesystem::path(target).extension().wstring();
    const bool raster = !_wcsicmp(extension.c_str(), L".png") || !_wcsicmp(extension.c_str(), L".jpg") ||
                        !_wcsicmp(extension.c_str(), L".jpeg") || !_wcsicmp(extension.c_str(), L".bmp");
    if (raster && target.size()>3 && target[1]==L':' && target[2]==L'\\' && target.find(L':',2)==target.npos) {
        std::wstring escaped(target.size()*12+16,L'\0');
        DWORD count=static_cast<DWORD>(escaped.size());
        if(SUCCEEDED(UrlEscapeW(target.c_str(),escaped.data(),&count,URL_ESCAPE_SEGMENT_ONLY|URL_ESCAPE_PERCENT|URL_ESCAPE_AS_UTF8))){
            photoUri=L"ms-photos:viewer?fileName="+escaped.substr(0,count);
            request.lpFile=photoUri.c_str();
            if(execute(&request)){if(request.hProcess)CloseHandle(request.hProcess);return true;}
            request.lpFile=target.c_str();
        }
    }
    const bool opened = execute(&request) != FALSE;
    if (request.hProcess) CloseHandle(request.hProcess);
    return opened;
}
}
