#pragma once
#include "platform/windows/local_settings_file_store.h"
#include <windows.h>
#include <objbase.h>
#include <filesystem>
#include <string>

namespace lume::platform::windows::control_center {
// Never load external DLLs or infer routing just from an installation directory.
struct EqualizerApo {
    std::string mainFile,sideFile,guid,expected;
    bool active=false;
    int applied=0;
    using Path=std::filesystem::path;
    std::string include="Include: luludesk-mic.txt";
    static bool create(const Path& path,const std::string& data){
        HANDLE h=CreateFileW(path.c_str(),GENERIC_WRITE,0,nullptr,CREATE_NEW,FILE_ATTRIBUTE_NORMAL,nullptr);
        if(h==INVALID_HANDLE_VALUE)return false;
        DWORD written=0;
        bool ok=WriteFile(h,data.data(),static_cast<DWORD>(data.size()),&written,nullptr)&&
            written==data.size()&&FlushFileBuffers(h);
        CloseHandle(h);
        if(!ok)DeleteFileW(path.c_str());
        return ok;
    }
    static bool replace(LocalSettingsFileStore& files,const std::string& path,const std::string& original,const std::string& next){
        auto dest=std::filesystem::u8path(path);
        auto temp=dest.wstring()+L".luludesk.tmp";
        if(!create(temp,next))return false;
        std::string current;
        if(files.ReadBounded(path,65536,current)&&current==original&&
            MoveFileExW(temp.c_str(),dest.c_str(),MOVEFILE_REPLACE_EXISTING|MOVEFILE_WRITE_THROUGH))return true;
        DeleteFileW(temp.c_str());return false;
    }
    std::string added()const{return "\r\n# Luludesk microphone\r\n"+include+"\r\n";}
    bool setup(LocalSettingsFileStore& files,bool undo){
        if(mainFile.empty()||include=="Include: luludesk-mic.txt")return false;
        std::string main,old;
        if(!files.ReadBounded(mainFile,65536,main)||main.find('\0')!=std::string::npos)return false;
        auto side=std::filesystem::u8path(sideFile);
        auto backup=side;backup+=L".original";
        if(undo){
            if(active||!matches(files)||!files.ReadBounded(backup.u8string(),65536,old)||main!=old+added())return false;
            if(!replace(files,mainFile,main,old))return false;
            std::string check;
            if(files.ReadBounded(sideFile,1024,check)&&check==expected)DeleteFileW(side.c_str());
            if(files.ReadBounded(backup.u8string(),65536,check)&&check==old)DeleteFileW(backup.c_str());
            return true;
        }
        if(main.size()+added().size()>65536||main.find(guid)!=std::string::npos||!create(backup,main))return false;
        if(!create(side,profile(guid,0))){DeleteFileW(backup.c_str());return false;}
        if(!replace(files,mainFile,main,main+added())){
            DeleteFileW(side.c_str());DeleteFileW(backup.c_str());return false;
        }
        return true;
    }
    static std::wstring registry(const std::wstring& key,const wchar_t* name){
        wchar_t data[1024]{};
        DWORD bytes=sizeof(data);
        if(RegGetValueW(HKEY_LOCAL_MACHINE,key.c_str(),name,RRF_RT_REG_SZ,nullptr,data,&bytes)!=ERROR_SUCCESS)return {};
        return data;
    }
    static std::string profile(const std::string& id,int db){
        return "# Luludesk microphone preview\r\nDevice: "+id+
            "\r\nStage: capture\r\nChannel: all\r\nPreamp: "+std::to_string(db)+" dB\r\n";
    }
    bool matches(LocalSettingsFileStore& files)const{
        std::string main,side;
        if(mainFile.empty()||!files.ReadBounded(mainFile,65536,main)||
           !files.ReadBounded(sideFile,1024,side)||side!=expected)return false;
        auto pos=main.find(include);
        return pos!=std::string::npos&&(!pos||main[pos-1]=='\n')&&
            main.find(include,pos+1)==std::string::npos&&
            (pos+include.size()==main.size()||main[pos+include.size()]=='\r'||main[pos+include.size()]=='\n');
    }
    bool detect(LocalSettingsFileStore& files,const std::string& source){
        *this={};
        const std::string prefix="{0.0.1.00000000}.";
        if(source.size()!=prefix.size()+38||source.compare(0,prefix.size(),prefix))return false;
        guid=source.substr(prefix.size());
        const std::wstring id(guid.begin(),guid.end());
        GUID parsed{};
        if(FAILED(CLSIDFromString(id.c_str(),&parsed)))return false;
        auto fx=L"SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\MMDevices\\Audio\\Capture\\"+id+L"\\FxProperties";
        bool bound=false;
        for(int slot:{1,2,5,6,7}){
            auto name=L"{d04e05a6-594b-4fb6-a80d-01af5eed7d1d},"+std::to_wstring(slot);
            auto cls=registry(fx,name.c_str());
            if(FAILED(CLSIDFromString(cls.c_str(),&parsed)))continue;
            auto dll=registry(L"SOFTWARE\\Classes\\CLSID\\"+cls+L"\\InprocServer32",nullptr);
            if(!_wcsicmp(std::filesystem::path(dll).filename().c_str(),L"EqualizerAPO.dll"))bound=true;
        }
        if(!bound)return false;
        std::filesystem::path dir=registry(L"SOFTWARE\\EqualizerAPO",L"ConfigPath");
        if(!dir.is_absolute()||dir.native().rfind(L"\\\\",0)==0)return false;
        mainFile=(dir/L"config.txt").u8string();
        sideFile=(dir/L"luludesk-mic.txt").u8string();
        std::string side;
        if(!files.ReadBounded(sideFile,1024,side)||side.find("Device: "+guid+"\r\n")==std::string::npos){
            auto name="luludesk-mic-"+guid+".txt";
            include="Include: "+name;
            sideFile=(dir/name).u8string();
            if(!files.ReadBounded(sideFile,1024,side))return false;
        }
        for(int db=0;db<=30;++db){
            if(side==profile(guid,db)){
                expected=side;
                if(!matches(files))return false;
                applied=db;active=db!=0;return true;
            }
        }
        return false;
    }
    bool set(LocalSettingsFileStore& files,int db,bool enabled){
        if(db<0||db>30||expected.empty()||!matches(files))return false;
        auto next=profile(guid,enabled?db:0);
        if(next!=expected){
            auto target=std::filesystem::u8path(sideFile);
            auto tmp=target.wstring()+L"."+std::to_wstring(GetCurrentProcessId())+L".tmp";
            HANDLE h=CreateFileW(tmp.c_str(),GENERIC_WRITE,0,nullptr,CREATE_NEW,FILE_ATTRIBUTE_NORMAL,nullptr);
            if(h==INVALID_HANDLE_VALUE)return false;
            DWORD written=0;
            bool ok=WriteFile(h,next.data(),static_cast<DWORD>(next.size()),&written,nullptr)&&
                written==next.size()&&FlushFileBuffers(h);
            CloseHandle(h);
            if(!ok||!matches(files)||!MoveFileExW(tmp.c_str(),target.c_str(),MOVEFILE_REPLACE_EXISTING|MOVEFILE_WRITE_THROUGH)){
                DeleteFileW(tmp.c_str());return false;
            }
        }
        expected=next;active=enabled;applied=enabled?db:0;return true;
    }
};
}
