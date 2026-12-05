cmake_minimum_required(VERSION 3.20)
project(VYRKAL LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

# Build options
option(VYRKAL_BUILD_TESTS "Build tests" ON)
option(VYRKAL_BUILD_EDITOR "Build editor" ON)

# Engine modules
add_subdirectory(engine)

# Game
add_subdirectory(game)

# Tests
if(VYRKAL_BUILD_TESTS)
    enable_testing()
    add_subdirectory(tests)
endif()
