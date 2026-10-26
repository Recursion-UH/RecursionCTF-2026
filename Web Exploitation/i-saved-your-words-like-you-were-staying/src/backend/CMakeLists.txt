cmake_minimum_required(VERSION 3.24)
project(elola_backend CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

find_package(httplib REQUIRED)
find_package(nlohmann_json REQUIRED)
find_package(OpenSSL REQUIRED)

add_executable(elola
  src/main.cpp
  src/services/auth_store.cpp
  src/services/note_store.cpp
  src/services/markdown.cpp
  src/services/theme_compiler.cpp
  src/services/studio.cpp
  src/controllers/page_controller.cpp
  src/controllers/auth_controller.cpp
  src/controllers/account_controller.cpp
  src/controllers/notes_controller.cpp
  src/controllers/theme_controller.cpp
  src/controllers/webhook_controller.cpp
  src/controllers/view_controller.cpp
  src/views/templates.cpp)

target_include_directories(elola PRIVATE src)
target_link_libraries(elola PRIVATE
  httplib::httplib
  nlohmann_json::nlohmann_json
  OpenSSL::Crypto)
