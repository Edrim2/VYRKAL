add_library(vyrkal_math STATIC
    src/vector3.cpp
    src/matrix4.cpp
    src/quaternion.cpp
)

target_include_directories(vyrkal_math PUBLIC
    ${CMAKE_CURRENT_SOURCE_DIR}/include
)
