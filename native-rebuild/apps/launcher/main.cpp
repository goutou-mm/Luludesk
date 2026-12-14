#include <windows.h>
#include <cstdlib>
#include <filesystem>
#include <string>

int RunLauncher(int argc, wchar_t** argv) {
    (void)argc;
    (void)argv;
#ifndef LUME_NATIVE_TESTING
    // Old shortcuts may still target this executable. Let the shell handle
    // both first launch and activation of an existing tray instance.
    wchar_t module[32768]{};
    const auto length = GetModuleFileNameW(nullptr, module, 32768);
    if (!length || length >= 32768) return ERROR_BAD_PATHNAME;
    const auto folder = std::filesystem::path(module).parent_path();
    const auto shell = folder / L"LuludeskShell.exe";
    std::wstring command = L"\"" + shell.wstring() + L"\"";
    STARTUPINFOW startup{};
    startup.cb = sizeof(startup);
    PROCESS_INFORMATION process{};
    if (!CreateProcessW(shell.c_str(), command.data(), nullptr, nullptr, FALSE, 0,
                        nullptr, folder.c_str(), &startup, &process)) {
        const auto error = GetLastError();
        MessageBoxW(nullptr, L"无法启动 Luludesk，请检查安装目录内的 LuludeskShell.exe 或重新安装。",
                    L"Luludesk", MB_OK | MB_ICONERROR);
        return static_cast<int>(error);
    }
    AllowSetForegroundWindow(process.dwProcessId);
    CloseHandle(process.hThread);
    CloseHandle(process.hProcess);
#endif
    return 0;
}

#ifndef LUME_NATIVE_TESTING
#if defined(_MSC_VER)
int WINAPI wWinMain(HINSTANCE, HINSTANCE, PWSTR, int) {
    return RunLauncher(__argc, __wargv);
}
#else
int WINAPI WinMain(HINSTANCE, HINSTANCE, LPSTR, int) {
    return RunLauncher(0, nullptr);
}
#endif
#endif
