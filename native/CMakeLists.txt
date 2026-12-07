# G-STUDIO nativo (Mac): app JUCE que abre as telas atuais (a edição Mac/PC do build, dist-desktop/) dentro de uma janela,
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

# versão de teste (GS_AUTOTESTE=ON, em native/build-teste): outro nome e outro identificador, som mudo e um relatório
# do que funciona dentro do app (veja Source/Main.cpp). Usa o build de teste da edição Mac/PC (dist-test-desktop, com o gancho __gs).
option(GS_AUTOTESTE "Monta a versão de teste do app (muda, com relatório)" OFF)
if(GS_AUTOTESTE)
  # GS_SUFIXO: outra cópia da versão de teste, com nome e dados próprios, para não disputar com uma que já esteja aberta
  set(GS_SUFIXO "" CACHE STRING "Sufixo do nome da versão de teste")
  set(GS_NAME "G-STUDIO Teste${GS_SUFIXO}")
  string(TOLOWER "io.github.guismota.gstudio.teste${GS_SUFIXO}" GS_BUNDLE)
  string(REPLACE " " "" GS_BUNDLE "${GS_BUNDLE}")
  set(GS_WEB "${CMAKE_CURRENT_SOURCE_DIR}/../dist-test-desktop")
else()
  set(GS_NAME "G-STUDIO")
  set(GS_BUNDLE "io.github.guismota.gstudio")
  set(GS_WEB "${CMAKE_CURRENT_SOURCE_DIR}/../dist-desktop")
endif()

juce_add_gui_app(GStudio
  PRODUCT_NAME "${GS_NAME}"
  COMPANY_NAME "G-STUDIO"
  BUNDLE_ID "${GS_BUNDLE}"
  VERSION ${GS_VERSION}
  ICON_BIG "${CMAKE_CURRENT_SOURCE_DIR}/../public/logo-512.png"
  MICROPHONE_PERMISSION_ENABLED TRUE
  MICROPHONE_PERMISSION_TEXT "O G-STUDIO usa o microfone só quando você grava um som no Explorar."
  DOCUMENT_EXTENSIONS gstudio) # projetos .gstudio abrem no app com dois cliques (1.7.10)

target_sources(GStudio PRIVATE Source/Main.cpp)
if(APPLE)
  target_sources(GStudio PRIVATE Source/MacFileIcon.mm) # ícone do arquivo .gstudio no Finder (a prévia do projeto)
endif()

target_compile_definitions(GStudio PRIVATE
  JUCE_WEB_BROWSER=1
  JUCE_USE_CURL=0
  JUCE_APPLICATION_NAME_STRING="$<TARGET_PROPERTY:GStudio,JUCE_PRODUCT_NAME>"
  JUCE_APPLICATION_VERSION_STRING="$<TARGET_PROPERTY:GStudio,JUCE_VERSION>"
  GS_AUTOTESTE=$<BOOL:${GS_AUTOTESTE}>
  GS_COPIA_OUVIR=$<BOOL:${GS_SUFIXO}>) # cópia para o dono ouvir (ex.: "G-STUDIO Teste B4"): sem o teste automático antigo

target_link_libraries(GStudio
  PRIVATE juce::juce_gui_extra juce::juce_audio_devices juce::juce_audio_formats
  PUBLIC juce::juce_recommended_config_flags juce::juce_recommended_lto_flags juce::juce_recommended_warning_flags)

# as telas vão dentro do app: Contents/Resources/web (cópia nova a cada montagem, sem sobras de versões antigas)
if(NOT EXISTS "${GS_WEB}/index.html")
  message(FATAL_ERROR "Falta o build do site (${GS_WEB}). Rode antes: npm run build:desktop (ou GS_EDITION=desktop npx vite build --mode test, para a versão de teste)")
endif()
# roda em toda montagem (mesmo quando só as telas mudaram e o código nativo não)
# motor em C++ (B4 a C4d): os dados dos gêneros escolhidos pelo dono vão para web/motor (desde a C4d também no app de
# verdade, que toca no motor novo): House: Club; Deep: Noite; Ocean Drive: Neon; Acid House: 87; Acid Techno: Hipnose;
# Techno: Túnel; Afterparty: Pista; Afrohouse: Brasa; Drum & Bass: Pesada; MPEB: Tamborzão; Cumbia: Bailanta
set(GS_MOTOR_DADOS
  COMMAND ${CMAKE_COMMAND} -E make_directory "$<TARGET_BUNDLE_CONTENT_DIR:GStudio>/Resources/web/motor"
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/engine/data/house-novo.mjs" club > "$<TARGET_BUNDLE_CONTENT_DIR:GStudio>/Resources/web/motor/house.json"
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/engine/data/deep-novo.mjs" noite > "$<TARGET_BUNDLE_CONTENT_DIR:GStudio>/Resources/web/motor/deep.json"
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/engine/data/vice-novo.mjs" neon > "$<TARGET_BUNDLE_CONTENT_DIR:GStudio>/Resources/web/motor/vice.json"
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/engine/data/acid-novo.mjs" 87 > "$<TARGET_BUNDLE_CONTENT_DIR:GStudio>/Resources/web/motor/acid.json"
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/engine/data/acidt-novo.mjs" hipnose > "$<TARGET_BUNDLE_CONTENT_DIR:GStudio>/Resources/web/motor/acidtechno.json"
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/engine/data/techno-novo.mjs" tunel > "$<TARGET_BUNDLE_CONTENT_DIR:GStudio>/Resources/web/motor/techno.json"
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/engine/data/solomun-novo.mjs" pista > "$<TARGET_BUNDLE_CONTENT_DIR:GStudio>/Resources/web/motor/solomun.json"
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/engine/data/afro-novo.mjs" brasa > "$<TARGET_BUNDLE_CONTENT_DIR:GStudio>/Resources/web/motor/afro.json"
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/engine/data/dnb-novo.mjs" pesada > "$<TARGET_BUNDLE_CONTENT_DIR:GStudio>/Resources/web/motor/dnb.json"
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/engine/data/funk-novo.mjs" tamborzao > "$<TARGET_BUNDLE_CONTENT_DIR:GStudio>/Resources/web/motor/funk.json"
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/engine/data/cumbia-novo.mjs" bailanta > "$<TARGET_BUNDLE_CONTENT_DIR:GStudio>/Resources/web/motor/cumbia.json")
add_custom_target(GStudioWeb ALL
  COMMAND ${CMAKE_COMMAND} -E rm -rf "$<TARGET_BUNDLE_CONTENT_DIR:GStudio>/Resources/web"
  COMMAND ${CMAKE_COMMAND} -E copy_directory "${GS_WEB}" "$<TARGET_BUNDLE_CONTENT_DIR:GStudio>/Resources/web"
  COMMAND ${CMAKE_COMMAND} -E rm -f "$<TARGET_BUNDLE_CONTENT_DIR:GStudio>/Resources/web/.DS_Store"
  COMMAND ${CMAKE_COMMAND} -E copy_directory "${CMAKE_CURRENT_SOURCE_DIR}/fonts" "$<TARGET_BUNDLE_CONTENT_DIR:GStudio>/Resources/web/fonts"
  ${GS_MOTOR_DADOS}
  COMMENT "Copiando as telas e as fontes para dentro do app")
add_dependencies(GStudioWeb GStudio)
