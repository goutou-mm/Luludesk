#pragma once
#include "equalizer_apo.h"
#include <shellapi.h>
#include <winhttp.h>
#include <bcrypt.h>
#include <memory>
#include <atomic>
#include <thread>
#include <vector>

namespace lume::platform::windows::control_center {
struct EqualizerSetup {
    using Path=std::filesystem::path;
    struct Web {
        HINTERNET h;
        ~Web(){if(h)WinHttpCloseHandle(h);}
    };
    static bool verified(const Path& file,bool installer){
        std::string bytes;
        LocalSettingsFileStore files;
        if(!files.ReadBounded(file.u8string(),13000000,bytes)||bytes.empty())return false;
        BCRYPT_ALG_HANDLE alg=nullptr;
        if(BCryptOpenAlgorithmProvider(&alg,BCRYPT_SHA256_ALGORITHM,nullptr,0)<0)return false;
        unsigned char hash[32]{};
        auto status=BCryptHash(alg,nullptr,0,reinterpret_cast<PUCHAR>(bytes.data()),static_cast<ULONG>(bytes.size()),hash,32);
        BCryptCloseAlgorithmProvider(alg,0);
        if(status<0)return false;
        std::string digest;
        constexpr char hex[]="0123456789abcdef";
        for(auto byte:hash){digest+=hex[byte>>4];digest+=hex[byte&15];}
        return digest==(installer?"7403be7427bbe1936a40dded082829b6e217fc4f5990fee5cba501f0ae055afa":
                                  "3e9f638ead596084cf3484ab22822090fbe58979bbf18c16ac95828bb73d02ee");
    }
    static bool download(const Path& file){
        Web session{WinHttpOpen(L"Luludesk/Audio",WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,nullptr,nullptr,0)};
        if(!session.h)return false;
        WinHttpSetTimeouts(session.h,10000,15000,15000,30000);
        Web server{WinHttpConnect(session.h,L"downloads.sourceforge.net",443,0)};
        if(!server.h)return false;
        Web req{WinHttpOpenRequest(server.h,L"GET",L"/project/equalizerapo/1.4.2/EqualizerAPO-x64-1.4.2.exe",
            nullptr,nullptr,nullptr,WINHTTP_FLAG_SECURE)};
        if(!req.h||!WinHttpSendRequest(req.h,nullptr,0,nullptr,0,0,0)||!WinHttpReceiveResponse(req.h,nullptr))return false;
        DWORD status=0,size=sizeof(status);
        if(!WinHttpQueryHeaders(req.h,WINHTTP_QUERY_STATUS_CODE|WINHTTP_QUERY_FLAG_NUMBER,nullptr,&status,&size,nullptr)||status!=200)return false;
        std::string data;
        char buf[32768];
        for(;;){
            DWORD n=0;
            if(!WinHttpReadData(req.h,buf,sizeof(buf),&n))return false;
            if(!n)break;
            if(data.size()+n>11980366)return false;
            data.append(buf,n);
        }
        return data.size()==11980366&&EqualizerApo::create(file,data)&&verified(file,true);
    }
    static bool launch(const Path& file,bool installer){
        if(!file.is_absolute()||file.native().rfind(L"\\",0)==0)return false;
        HANDLE pinned=CreateFileW(file.c_str(),GENERIC_READ,FILE_SHARE_READ,nullptr,OPEN_EXISTING,FILE_ATTRIBUTE_NORMAL,nullptr);
        if(pinned==INVALID_HANDLE_VALUE)return false;
        if(!verified(file,installer)){CloseHandle(pinned);return false;}
        auto dir=file.parent_path();
        auto result=ShellExecuteW(nullptr,L"runas",file.c_str(),installer?L"/S":nullptr,dir.c_str(),SW_SHOWNORMAL);
        CloseHandle(pinned);
        return reinterpret_cast<INT_PTR>(result)>32;
    }
    static Path selector(){
        return Path(EqualizerApo::registry(L"SOFTWARE\\EqualizerAPO",L"InstallPath"))/L"DeviceSelector.exe";
    }
    struct Job {
        std::atomic<int> status{0};
        Path file;
        std::string source;
        bool launched=false;
        ~Job(){
            if(!launched&&!file.empty()){
                DeleteFileW(file.c_str());
                RemoveDirectoryW(file.parent_path().c_str());
            }
        }
    };
    std::shared_ptr<Job> job;
    bool busy()const{return job&&job->status==0;}
    bool begin(const std::string& source){
        if(job)return false;
        GUID id{};wchar_t name[48]{};
        if(FAILED(CoCreateGuid(&id))||!StringFromGUID2(id,name,48))return false;
        std::error_code ec;
        auto dir=std::filesystem::temp_directory_path(ec)/name;
        if(ec||!std::filesystem::create_directory(dir,ec))return false;
        job=std::make_shared<Job>();
        job->source=source;
        job->file=dir/L"EqualizerAPO-x64-1.4.2.exe";
        std::thread([state=job]{
            try{state->status=download(state->file)?1:-1;}catch(...){state->status=-1;}
        }).detach();
        return true;
    }
};
}
