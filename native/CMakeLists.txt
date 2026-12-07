# G-STUDIO nativo (Mac e, desde a C5a, iPad): app JUCE que abre as telas atuais (a edição do build: dist-desktop/ no Mac,
# dist-ipad/ no iPad) dentro de uma janela, sem servidor e sem internet. Etapa 1 do plano do app nativo (Opção A, 2026-11-29).
# Montar: npm run app:mac   (faz o build do site e depois o app em native/build/)
#         npm run app:ipad  (iPad: tools/app-ipad.sh, projeto do Xcode em native/build-ipad/)
cmake_minimum_required(VERSION 3.22)

# a versão do app é a mesma do site: package.json, appVersion (x.y.z.w)
file(READ "${CMAKE_CURRENT_SOURCE_DIR}/../package.json" GS_PKG)
string(JSON GS_VERSION GET "${GS_PKG}" appVersion)

project(GStudio VERSION ${GS_VERSION} LANGUAGES C CXX)
set(CMAKE_CXX_STANDARD 17)
if(CMAKE_SYSTEM_NAME STREQUAL "iOS")
  # iPad (C5a): só iPad, deitado, tela cheia; a edição iPad do build (dist-ipad)
  set(GS_IOS TRUE)
  set(GS_ED "ipad")
  enable_language(OBJCXX)
  set(CMAKE_OSX_DEPLOYMENT_TARGET "16.0" CACHE STRING "iPadOS mínimo")
else()
  set(GS_IOS FALSE)
  set(GS_ED "desktop")
  set(CMAKE_OSX_DEPLOYMENT_TARGET "12.0" CACHE STRING "macOS mínimo")
endif()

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
  set(GS_WEB "${CMAKE_CURRENT_SOURCE_DIR}/../dist-test-${GS_ED}")
else()
  set(GS_NAME "G-STUDIO")
  set(GS_BUNDLE "io.github.guismota.gstudio")
  set(GS_WEB "${CMAKE_CURRENT_SOURCE_DIR}/../dist-${GS_ED}")
endif()

if(GS_IOS) # só iPad, deitado (as duas posições), tela cheia sem barra de status e sem dividir a tela com outro app
  set(GS_PLAT TARGETED_DEVICE_FAMILY 2 IPAD_SCREEN_ORIENTATIONS UIInterfaceOrientationLandscapeLeft UIInterfaceOrientationLandscapeRight
      STATUS_BAR_HIDDEN TRUE REQUIRES_FULL_SCREEN TRUE
      BLUETOOTH_PERMISSION_ENABLED TRUE BLUETOOTH_PERMISSION_TEXT "O G-STUDIO usa o Bluetooth só para conectar teclados e controladores MIDI sem fio." # C5c
      BACKGROUND_AUDIO_ENABLED TRUE) # C5b (dono, 2026-12-07): continua tocando com a tela bloqueada ou com outro app na frente
  # C5c: o .gstudio vira um tipo de arquivo do app (o app Arquivos e o AirDrop oferecem "abrir no G-STUDIO"); o iPad entrega
  # o arquivo (abrindo no lugar; o Main.cpp copia) e o Main.cpp a manda para a página, igual aos dois cliques no Finder
  set(GS_DOCS "<plist><dict>
    <key>UTExportedTypeDeclarations</key><array><dict>
      <key>UTTypeIdentifier</key><string>io.github.guismota.gstudio.projeto</string>
      <key>UTTypeDescription</key><string>Projeto do G-STUDIO</string>
      <key>UTTypeConformsTo</key><array><string>public.data</string><string>public.content</string></array>
      <key>UTTypeTagSpecification</key><dict><key>public.filename-extension</key><array><string>gstudio</string></array></dict>
    </dict></array>
    <key>CFBundleDocumentTypes</key><array><dict>
      <key>CFBundleTypeName</key><string>Projeto do G-STUDIO</string>
      <key>CFBundleTypeRole</key><string>Editor</string>
      <key>LSHandlerRank</key><string>Owner</string>
      <key>LSItemContentTypes</key><array><string>io.github.guismota.gstudio.projeto</string></array>
    </dict></array>
    <key>LSSupportsOpeningDocumentsInPlace</key><true/>
    <key>CFBundleLocalizations</key><array><string>pt-BR</string><string>en</string></array>
    <key>CFBundleAllowMixedLocalizations</key><true/>
  </dict></plist>")
  list(APPEND GS_PLAT PLIST_TO_MERGE "${GS_DOCS}")
  set(GS_DOCEXT "")
else()
  set(GS_PLAT "")
  set(GS_DOCEXT DOCUMENT_EXTENSIONS gstudio) # projetos .gstudio abrem no app com dois cliques (1.7.10)
endif()

juce_add_gui_app(GStudio
  PRODUCT_NAME "${GS_NAME}"
  COMPANY_NAME "G-STUDIO"
  BUNDLE_ID "${GS_BUNDLE}"
  VERSION ${GS_VERSION}
  ICON_BIG "${CMAKE_CURRENT_SOURCE_DIR}/../public/logo-512.png"
  MICROPHONE_PERMISSION_ENABLED TRUE
  MICROPHONE_PERMISSION_TEXT "O G-STUDIO usa o microfone só quando você grava um som no Explorar."
  ${GS_DOCEXT}
  ${GS_PLAT})

target_sources(GStudio PRIVATE Source/Main.cpp)
if(GS_IOS)
  set_source_files_properties(Source/Main.cpp PROPERTIES LANGUAGE OBJCXX)
elseif(APPLE)
  target_sources(GStudio PRIVATE Source/MacFileIcon.mm) # ícone do arquivo .gstudio no Finder (a prévia do projeto)
endif()

target_compile_definitions(GStudio PRIVATE
  JUCE_WEB_BROWSER=1
  JUCE_USE_CURL=0
  JUCE_CONTENT_SHARING=$<BOOL:${GS_IOS}> # iPad: salvar pela janela de compartilhar (Salvar em Arquivos, AirDrop)
  JUCE_APPLICATION_NAME_STRING="$<TARGET_PROPERTY:GStudio,JUCE_PRODUCT_NAME>"
  JUCE_APPLICATION_VERSION_STRING="$<TARGET_PROPERTY:GStudio,JUCE_VERSION>"
  GS_AUTOTESTE=$<BOOL:${GS_AUTOTESTE}>
  GS_COPIA_OUVIR=$<BOOL:${GS_SUFIXO}>) # cópia para o dono ouvir (ex.: "G-STUDIO Teste B4"): sem o teste automático antigo

target_link_libraries(GStudio
  PRIVATE juce::juce_gui_extra juce::juce_audio_devices juce::juce_audio_formats
  PUBLIC juce::juce_recommended_config_flags juce::juce_recommended_lto_flags juce::juce_recommended_warning_flags)
if(GS_IOS)
  target_link_libraries(GStudio PRIVATE "-framework CoreAudioKit") # C5c: janela do sistema para parear teclado MIDI por Bluetooth
endif()

# as telas vão dentro do app: Contents/Resources/web (cópia nova a cada montagem, sem sobras de versões antigas)
if(NOT EXISTS "${GS_WEB}/index.html")
  message(FATAL_ERROR "Falta o build do site (${GS_WEB}). Rode antes: npm run build:${GS_ED} (ou GS_EDITION=${GS_ED} npx vite build --mode test, para a versão de teste)")
endif()
# Mac: Contents/Resources/web; iPad: web, na raiz do app (no iPad o pacote não tem Contents)
if(GS_IOS)
  set(GS_WEBDIR "$<TARGET_BUNDLE_DIR:GStudio>/web")
else()
  set(GS_WEBDIR "$<TARGET_BUNDLE_CONTENT_DIR:GStudio>/Resources/web")
endif()
# roda em toda montagem (mesmo quando só as telas mudaram e o código nativo não)
# motor em C++ (B4 a C4d): os dados dos gêneros escolhidos pelo dono vão para web/motor (desde a C4d também no app de
# verdade, que toca no motor novo): House: Club; Deep: Noite; Ocean Drive: Neon; Acid House: 87; Acid Techno: Hipnose;
# Techno: Túnel; Afterparty: Pista; Afrohouse: Brasa; Drum & Bass: Pesada; MPEB: Tamborzão; Cumbia: Bailanta
set(GS_MOTOR_DADOS
  COMMAND ${CMAKE_COMMAND} -E make_directory "${GS_WEBDIR}/motor"
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/engine/data/house-novo.mjs" club > "${GS_WEBDIR}/motor/house.json"
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/engine/data/deep-novo.mjs" noite > "${GS_WEBDIR}/motor/deep.json"
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/engine/data/vice-novo.mjs" neon > "${GS_WEBDIR}/motor/vice.json"
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/engine/data/acid-novo.mjs" 87 > "${GS_WEBDIR}/motor/acid.json"
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/engine/data/acidt-novo.mjs" hipnose > "${GS_WEBDIR}/motor/acidtechno.json"
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/engine/data/techno-novo.mjs" tunel > "${GS_WEBDIR}/motor/techno.json"
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/engine/data/solomun-novo.mjs" pista > "${GS_WEBDIR}/motor/solomun.json"
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/engine/data/afro-novo.mjs" brasa > "${GS_WEBDIR}/motor/afro.json"
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/engine/data/dnb-novo.mjs" pesada > "${GS_WEBDIR}/motor/dnb.json"
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/engine/data/funk-novo.mjs" tamborzao > "${GS_WEBDIR}/motor/funk.json"
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/engine/data/cumbia-novo.mjs" bailanta > "${GS_WEBDIR}/motor/cumbia.json")
set(GS_COPIA_WEB
  COMMAND ${CMAKE_COMMAND} -E rm -rf "${GS_WEBDIR}"
  COMMAND ${CMAKE_COMMAND} -E copy_directory "${GS_WEB}" "${GS_WEBDIR}"
  COMMAND ${CMAKE_COMMAND} -E rm -f "${GS_WEBDIR}/.DS_Store"
  COMMAND ${CMAKE_COMMAND} -E copy_directory "${CMAKE_CURRENT_SOURCE_DIR}/fonts" "${GS_WEBDIR}/fonts"
  ${GS_MOTOR_DADOS})
if(GS_IOS)
  # no iPad a cópia é um passo do próprio app, antes da assinatura (mexer no pacote depois de assinado o iPad recusa)
  add_custom_command(TARGET GStudio POST_BUILD ${GS_COPIA_WEB} COMMENT "Copiando as telas e as fontes para dentro do app")
else()
  add_custom_target(GStudioWeb ALL ${GS_COPIA_WEB} COMMENT "Copiando as telas e as fontes para dentro do app")
  add_dependencies(GStudioWeb GStudio)
endif()
