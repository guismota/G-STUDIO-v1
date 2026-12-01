# Programa de firmeza do motor (parte B3): roda o motor na placa de som e manda só SILÊNCIO. Nunca toca som, sem janela.
cmake_minimum_required(VERSION 3.22)
project(GSFirmeza VERSION 1.0.0 LANGUAGES C CXX)
set(CMAKE_CXX_STANDARD 17)
add_subdirectory("${CMAKE_CURRENT_SOURCE_DIR}/../../build/_deps/juce-src" juce)
juce_add_gui_app(GSFirmeza PRODUCT_NAME "GSFirmeza" COMPANY_NAME "G-STUDIO" BUNDLE_ID "io.github.guismota.gstudio.firmeza" VERSION 1.0.0 IPAD_SCREEN_ORIENTATIONS UIInterfaceOrientationLandscapeLeft UIInterfaceOrientationLandscapeRight PLIST_TO_MERGE "<plist><dict><key>LSUIElement</key><true/></dict></plist>")
target_sources(GSFirmeza PRIVATE firmeza.cpp)
target_compile_definitions(GSFirmeza PRIVATE JUCE_WEB_BROWSER=0 JUCE_USE_CURL=0)
target_link_libraries(GSFirmeza PRIVATE juce::juce_gui_basics juce::juce_audio_devices PUBLIC juce::juce_recommended_config_flags)
