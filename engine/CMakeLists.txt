# Engine modules
add_subdirectory(core)
add_subdirectory(math)
add_subdirectory(physics)
add_subdirectory(rendering)
add_subdirectory(audio)
add_subdirectory(animation)
add_subdirectory(terrain)
add_subdirectory(input)
add_subdirectory(platform)

if(VYRKAL_BUILD_EDITOR)
    add_subdirectory(editor)
endif()

# Engine aggregate library
add_library(vyrkal_engine INTERFACE)
target_link_libraries(vyrkal_engine INTERFACE
    vyrkal_core
    vyrkal_math
    vyrkal_physics
    vyrkal_rendering
    vyrkal_audio
    vyrkal_animation
    vyrkal_terrain
    vyrkal_input
    vyrkal_platform
)
if(VYRKAL_BUILD_EDITOR)
    target_link_libraries(vyrkal_engine INTERFACE vyrkal_editor)
endif()
