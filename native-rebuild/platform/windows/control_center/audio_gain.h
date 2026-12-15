#pragma once
#include <algorithm>
#include <cmath>

namespace audio_gain {
inline float scale(int db) { return std::pow(10.f, std::clamp(db,0,30)/20.f); }
inline float process(float x, float gain, bool gate, float& envelope) {
    if (!std::isfinite(x)) return 0;
    envelope=std::max(std::abs(x),envelope*.9997f);
    if(gate)x*=std::clamp((envelope-.002f)*200.f,0.f,1.f);
    const float y=x*gain;
    if(std::abs(y)<=.8f)return y;
    return std::copysign(.8f+.2f*std::tanh((std::abs(y)-.8f)*5.f),y);
}
}
