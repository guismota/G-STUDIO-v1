# G-STUDIO nativo (Mac): app JUCE que abre as telas atuais (o build do site, dist/) dentro de uma janela,
# sem servidor e sem internet. Etapa 1 do plano do app nativo (Opção A, aprovada em 2026-11-29).
# Montar: npm run app:mac   (faz o build do site e depois o app em native/build/)
cmake_minimum_required(VERSION 3.22)

# a versão do app é a mesma do site: package.json, appVersion (x.y.z.w)
file(READ "${CMAKE_CURRENT_SOURCE_DIR}/../package.json" GS_PKG)
string(JSON GS_VERSION GET "${GS_PKG}" appVersion)

project(GStudio VERSION ${GS_VERSION} LANGUAGES C CXX)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_OSX_DEPLOYMENT_TARGET "12.0" CACHE STRING "macOS mínimo")

# JUCE 9 (versão fixa), baixado do GitHub oficial na primeira montagem; fica em native/build, fora do git
include(FetchContent)
FetchContent_Declare(JUCE
  GIT_REPOSITORY https://github.com/juce-framework/JUCE.git
  GIT_TAG 9.0.6
  GIT_SHALLOW TRUE)
FetchContent_MakeAvailable(JUCE)

juce_add_gui_app(GStudio
  PRODUCT_NAME "G-STUDIO"
  COMPANY_NAME "G-STUDIO"
  BUNDLE_ID "io.github.guismota.gstudio"
  VERSION ${GS_VERSION}
  ICON_BIG "${CMAKE_CURRENT_SOURCE_DIR}/../public/logo-512.png"
  MICROPHONE_PERMISSION_ENABLED TRUE
  MICROPHONE_PERMISSION_TEXT "O G-STUDIO usa o microfone só quando você grava um som no Explorar.")

target_sources(GStudio PRIVATE Source/Main.cpp)

target_compile_definitions(GStudio PRIVATE
  JUCE_WEB_BROWSER=1
  JUCE_USE_CURL=0
  JUCE_APPLICATION_NAME_STRING="$<TARGET_PROPERTY:GStudio,JUCE_PRODUCT_NAME>"
  JUCE_APPLICATION_VERSION_STRING="$<TARGET_PROPERTY:GStudio,JUCE_VERSION>")

target_link_libraries(GStudio
  PRIVATE juce::juce_gui_extra
  PUBLIC juce::juce_recommended_config_flags juce::juce_recommended_lto_flags juce::juce_recommended_warning_flags)

# as telas vão dentro do app: Contents/Resources/web (cópia nova a cada montagem, sem sobras de versões antigas)
set(GS_WEB "${CMAKE_CURRENT_SOURCE_DIR}/../dist")
if(NOT EXISTS "${GS_WEB}/index.html")
  message(FATAL_ERROR "Falta o build do site (dist/). Rode antes: npm run build")
endif()
add_custom_command(TARGET GStudio POST_BUILD
  COMMAND ${CMAKE_COMMAND} -E rm -rf "$<TARGET_BUNDLE_CONTENT_DIR:GStudio>/Resources/web"
  COMMAND ${CMAKE_COMMAND} -E copy_directory "${GS_WEB}" "$<TARGET_BUNDLE_CONTENT_DIR:GStudio>/Resources/web"
  COMMAND ${CMAKE_COMMAND} -E rm -f "$<TARGET_BUNDLE_CONTENT_DIR:GStudio>/Resources/web/.DS_Store"
  COMMENT "Copiando as telas (dist/) para dentro do app")
