#pragma once
#include <atomic>
#include <functional>
#include <memory>
#include <string>
#include <utility>

namespace lume::platform::windows::control_center {
class AudioService {
    struct Worker;
    std::unique_ptr<Worker> worker;
public:
    AudioService();
    ~AudioService();
    void Start(std::function<void()> wake, std::string settingsRoot={});
    void Stop();
    void Hide();
    bool Active() const;
    bool Command(std::wstring_view message);
    std::pair<std::wstring,std::wstring> Drain();
};
}
