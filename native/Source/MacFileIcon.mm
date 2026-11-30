// Ícone do arquivo no Finder (1.7.10): o projeto .gstudio salvo pelo app ganha a prévia da sessão como ícone, como
// os projetos do Logic. Usa o ícone próprio do arquivo (NSWorkspace setIcon), então funciona sem extensão do sistema;
// o ícone fica no próprio arquivo e se perde se ele passar por algo que não guarda esses dados (WhatsApp, e-mail).
#include <juce_core/juce_core.h>
#import <AppKit/AppKit.h>

namespace gstudio
{
bool setFileIcon (const juce::File& file, const void* png, size_t size); // declarada também em Main.cpp

bool setFileIcon (const juce::File& file, const void* png, size_t size)
{
    if (png == nullptr || size == 0 || ! file.existsAsFile())
        return false;

    @autoreleasepool
    {
        NSData* data = [NSData dataWithBytes: png length: size];
        NSImage* image = [[NSImage alloc] initWithData: data];
        if (image == nil)
            return false;

        NSString* path = [NSString stringWithUTF8String: file.getFullPathName().toRawUTF8()];
        const BOOL ok = [[NSWorkspace sharedWorkspace] setIcon: image forFile: path options: 0];
       #if ! __has_feature (objc_arc)
        [image release];
       #endif
        return ok == YES;
    }
}
} // namespace gstudio
