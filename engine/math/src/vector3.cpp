#include "vyrkal/math/vector3.hpp"
#include <cmath>

namespace vyrkal::math {

float Vec3::length() const {
    return std::sqrt(x*x + y*y + z*z);
}

Vec3 Vec3::normalized() const {
    float len = length();
    if (len < 1e-8f) return Vec3(0,0,0);
    return {x/len, y/len, z/len};
}

} // namespace vyrkal::math
