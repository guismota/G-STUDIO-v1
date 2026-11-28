// Dicionário: Termos de Uso e Política de Privacidade (abertos em "Antes de começar" e em Ajustes).
// Um item por seção, com a marcação HTML junto. O português é o texto original e vale em caso de diferença:
// a frase que diz isso aparece só em inglês, logo abaixo do resumo (doc.t.sum e doc.p.sum).
// Os títulos dos documentos são cfg.terms e cfg.privacy (src/i18n/settings.js).
const TX_DOCS={
 'doc.meta':{pt:'Versão {v} · {date} · versão de testes',en:'Version {v} · {date} · test version'},
 // Termos de Uso
 'doc.t.sum':{pt:`<div class="dvbox"><b>Resumo:</b> esta é uma versão de testes fechada e confidencial do G-STUDIO. O acesso é pessoal e por convite. Você não pode divulgar, compartilhar, copiar nem comercializar o app. Ele pode ter falhas e perder dados. O que você cria com ele é seu.</div>`,
  en:`<div class="dvbox"><b>Summary:</b> this is a closed, confidential test version of G-STUDIO. Access is personal and by invitation only. You may not promote, share, copy or sell the app. It may have bugs and lose data. What you create with it is yours.</div>
<p class="dvm">This is a translation. The original text is in Portuguese and, in case of any difference, the Portuguese version prevails.</p>`},
 'doc.t.1':{pt:`<h4>1. Aceitação</h4><p>Estes Termos de Uso valem para o uso do G-STUDIO (o “app”). Ao tocar em “Aceitar e continuar”, você declara que leu e concorda com estes Termos e com a Política de Privacidade. Se não concordar, não use o app.</p>`,
  en:`<h4>1. Acceptance</h4><p>These Terms of Use apply to your use of G-STUDIO (the “app”). By tapping “Accept and continue”, you confirm that you have read and agree to these Terms and to the Privacy Policy. If you do not agree, do not use the app.</p>`},
 'doc.t.2':{pt:`<h4>2. Versão de testes fechada e confidencial</h4><p>Esta é uma versão de testes (beta fechado), liberada só para pessoas convidadas. Enquanto ela for de testes:</p>
<ul><li>o acesso é pessoal e intransferível: não passe o link, o app instalado ou o acesso para outras pessoas;</li>
<li>não divulgue o app nem as suas funções: não publique prints, vídeos, gravações de tela, transmissões ou descrições dele em redes sociais, sites, grupos ou qualquer lugar público, a não ser com autorização do G-STUDIO;</li>
<li>não venda, alugue, sublicencie, distribua nem explore comercialmente o app, no todo ou em parte;</li>
<li>não copie, modifique, faça engenharia reversa nem extraia o código, os sons, as artes, as capas ou o design do app;</li>
<li>o acesso pode ser suspenso ou encerrado a qualquer momento, sem aviso.</li></ul>`,
  en:`<h4>2. Closed and confidential test version</h4><p>This is a test version (closed beta), released only to invited people. While it remains a test version:</p>
<ul><li>access is personal and non-transferable: do not pass the link, the installed app or your access on to other people;</li>
<li>do not promote the app or its features: do not post screenshots, videos, screen recordings, live streams or descriptions of it on social media, websites, groups or any public place, unless G-STUDIO authorizes it;</li>
<li>do not sell, rent, sublicense, distribute or commercially exploit the app, in whole or in part;</li>
<li>do not copy, modify, reverse engineer or extract the code, sounds, artwork, covers or design of the app;</li>
<li>access may be suspended or ended at any time, without notice.</li></ul>`},
 'doc.t.3':{pt:`<h4>3. O que é o app</h4><p>O G-STUDIO é um estúdio de loops para montar cenas, aplicar efeitos e tocar ao vivo. Por ser uma versão de testes, funções podem mudar, sair ou voltar sem aviso, e versões novas podem não abrir projetos feitos em versões antigas.</p>`,
  en:`<h4>3. What the app is</h4><p>G-STUDIO is a loop studio to build scenes, apply effects and play live. Because this is a test version, features may change, be removed or come back without notice, and new versions may not open projects made in older versions.</p>`},
 'doc.t.4':{pt:`<h4>4. Sem garantias</h4><p>O app é oferecido “no estado em que se encontra”, sem garantia de funcionamento, de disponibilidade ou de que esteja livre de erros. Ele pode travar, falhar ou perder dados. Seus projetos ficam só no seu aparelho, então faça backup com frequência em Configurações, Dados. Evite depender só do app em situações importantes, como uma apresentação ao vivo, sem ter um plano B.</p>`,
  en:`<h4>4. No warranties</h4><p>The app is provided “as is”, with no guarantee that it will work, be available or be free of errors. It may freeze, fail or lose data. Your projects are stored only on your device, so back them up often in Settings, Data. Avoid relying only on the app in important situations, such as a live performance, without a plan B.</p>`},
 'doc.t.5':{pt:`<h4>5. Propriedade do app</h4><p>O app, o código, o nome, a marca, o design, as capas e os sons sintetizados pertencem ao G-STUDIO. Estes Termos não transferem nenhum desses direitos para você, só a permissão de usar o app durante o teste. As amostras de áudio de terceiros usadas no app são de domínio público (CC0) e estão listadas em Configurações, Créditos.</p>`,
  en:`<h4>5. Ownership of the app</h4><p>The app, its code, name, brand, design, covers and synthesized sounds belong to G-STUDIO. These Terms do not transfer any of these rights to you, only the permission to use the app during the test. The third-party audio samples used in the app are in the public domain (CC0) and are listed in Settings, Credits.</p>`},
 'doc.t.6':{pt:`<h4>6. O que você cria é seu</h4><p>Os projetos, as músicas, as cenas e as gravações que você faz com o app são seus. Você pode usar o áudio que exportar como quiser, inclusive comercialmente. Isso não muda a regra da seção 2: divulgar a sua música é livre, mas mostrar o app em si (telas, vídeos de uso, funções) não é, enquanto ele for de testes.</p>
<p>Se você importar ou gravar sons de terceiros, a responsabilidade pelos direitos sobre eles é sua.</p>`,
  en:`<h4>6. What you create is yours</h4><p>The projects, music, scenes and recordings you make with the app are yours. You can use the audio you export however you like, including commercially. This does not change the rule in section 2: you are free to promote your music, but not to show the app itself (screens, videos of it in use, features) while it remains a test version.</p>
<p>If you import or record third-party sounds, you are responsible for the rights to them.</p>`},
 'doc.t.7':{pt:`<h4>7. Uso adequado</h4><p>Não use o app para violar direitos de outras pessoas nem para nada ilegal.</p>`,
  en:`<h4>7. Proper use</h4><p>Do not use the app to violate the rights of others or for anything illegal.</p>`},
 'doc.t.8':{pt:`<h4>8. Sugestões</h4><p>Sugestões, ideias e relatos de problemas que você mandar podem ser usados livremente para melhorar o app, sem obrigação de pagamento ou de crédito.</p>`,
  en:`<h4>8. Feedback</h4><p>Suggestions, ideas and bug reports you send may be used freely to improve the app, with no obligation to pay you or give you credit.</p>`},
 'doc.t.9':{pt:`<h4>9. Responsabilidade</h4><p>Na medida máxima permitida pela lei, o G-STUDIO não se responsabiliza por perda de dados, de projetos ou de gravações, nem por danos causados pelo uso ou pela impossibilidade de uso do app. Nada nestes Termos exclui direitos que a lei garanta a você e que não possam ser afastados.</p>`,
  en:`<h4>9. Liability</h4><p>To the fullest extent permitted by law, G-STUDIO is not liable for any loss of data, projects or recordings, or for damages caused by the use of, or the inability to use, the app. Nothing in these Terms excludes rights that the law guarantees you and that cannot be waived.</p>`},
 'doc.t.10':{pt:`<h4>10. Saída e encerramento</h4><p>Você pode parar de usar o app quando quiser. Para apagar tudo, use Configurações, Apagar tudo, ou apague os dados do site ou o app do aparelho.</p>`,
  en:`<h4>10. Leaving and termination</h4><p>You can stop using the app whenever you want. To erase everything, use Settings, Erase everything, or clear the website data or delete the app from your device.</p>`},
 'doc.t.11':{pt:`<h4>11. Mudanças nestes Termos</h4><p>Estes Termos podem mudar. Quando isso acontecer, o app vai mostrar a nova versão e pedir que você aceite de novo para continuar.</p>`,
  en:`<h4>11. Changes to these Terms</h4><p>These Terms may change. When that happens, the app will show the new version and ask you to accept it again to continue.</p>`},
 'doc.t.12':{pt:`<h4>12. Lei aplicável</h4><p>Estes Termos seguem as leis da República Federativa do Brasil.</p>`,
  en:`<h4>12. Governing law</h4><p>These Terms are governed by the laws of the Federative Republic of Brazil.</p>`},
 'doc.t.13':{pt:`<h4>13. Contato</h4><p>Dúvidas, problemas ou pedido para sair do teste: fale direto com quem te convidou para o teste.</p>`,
  en:`<h4>13. Contact</h4><p>Questions, problems or a request to leave the test: contact the person who invited you to the test directly.</p>`},
 // Política de Privacidade
 'doc.p.sum':{pt:`<div class="dvbox"><b>Resumo:</b> o G-STUDIO não tem conta, não coleta dados pessoais e não tem servidor próprio. Tudo o que você faz fica guardado só no seu aparelho.</div>`,
  en:`<div class="dvbox"><b>Summary:</b> G-STUDIO has no accounts, does not collect personal data and has no server of its own. Everything you do is stored only on your device.</div>
<p class="dvm">This is a translation. The original text is in Portuguese and, in case of any difference, the Portuguese version prevails.</p>`},
 'doc.p.1':{pt:`<h4>1. O que o G-STUDIO coleta</h4><p>Nada. O app não pede nome, e-mail, telefone nem cadastro, e não envia os seus dados ou o que você cria para nenhum servidor do G-STUDIO.</p>`,
  en:`<h4>1. What G-STUDIO collects</h4><p>Nothing. The app does not ask for your name, email, phone number or any sign-up, and it does not send your data or what you create to any G-STUDIO server.</p>`},
 'doc.p.2':{pt:`<h4>2. O que fica guardado no seu aparelho</h4><p>Para funcionar, o app guarda no armazenamento do navegador ou do app instalado, no próprio aparelho:</p>
<ul><li>projetos, cenas, loops editados e gêneros criados por você;</li><li>sons importados e gravações feitas pelo microfone;</li><li>configurações, histórico dos gêneros usados e o seu aceite destes documentos.</li></ul>
<p>O G-STUDIO não tem acesso a esses dados. Eles só saem do aparelho quando você mesmo exporta um backup ou compartilha uma gravação.</p>`,
  en:`<h4>2. What is stored on your device</h4><p>To work, the app stores the following in the storage of the browser or of the installed app, on the device itself:</p>
<ul><li>projects, scenes, edited loops and genres you created;</li><li>imported sounds and microphone recordings;</li><li>settings, the history of genres you played and your acceptance of these documents.</li></ul>
<p>G-STUDIO has no access to this data. It only leaves your device when you export a backup or share a recording yourself.</p>`},
 'doc.p.3':{pt:`<h4>3. Microfone</h4><p>O microfone só é usado quando você toca em gravar no Explorar, e o sistema pede a sua permissão antes. O áudio gravado fica no aparelho.</p>`,
  en:`<h4>3. Microphone</h4><p>The microphone is only used when you tap record in Explore, and the system asks for your permission first. The recorded audio stays on your device.</p>`},
 'doc.p.4':{pt:`<h4>4. Arquivos</h4><p>O app só abre os arquivos que você escolher para importar. Ao exportar ou compartilhar, o arquivo vai para onde você mandar, pelo menu do próprio sistema.</p>`,
  en:`<h4>4. Files</h4><p>The app only opens the files you choose to import. When you export or share, the file goes wherever you send it, through the system's own menu.</p>`},
 'doc.p.5':{pt:`<h4>5. Serviços de terceiros</h4><p>O app é hospedado no GitHub Pages (GitHub, Inc.) e carrega fontes do Google Fonts (Google). Quando você abre o app, o seu aparelho se conecta a esses serviços, que podem registrar dados técnicos, como endereço IP, tipo de navegador e horário de acesso, conforme as políticas de privacidade deles. O G-STUDIO não recebe nem guarda esses dados.</p>`,
  en:`<h4>5. Third-party services</h4><p>The app is hosted on GitHub Pages (GitHub, Inc.) and loads fonts from Google Fonts (Google). When you open the app, your device connects to these services, which may log technical data, such as IP address, browser type and time of access, under their own privacy policies. G-STUDIO does not receive or store this data.</p>`},
 'doc.p.6':{pt:`<h4>6. O que o app não faz</h4><p>Não usa cookies de rastreamento, não tem ferramentas de análise ou de métricas, não mostra anúncios e não vende nem compartilha dados.</p>`,
  en:`<h4>6. What the app does not do</h4><p>It does not use tracking cookies, has no analytics or metrics tools, shows no ads and does not sell or share data.</p>`},
 'doc.p.7':{pt:`<h4>7. Seus direitos</h4><p>A Lei Geral de Proteção de Dados (Lei 13.709/2018) garante a você direitos sobre os seus dados pessoais. Como o G-STUDIO não guarda dados seus, não há nada conosco para consultar, corrigir ou apagar: você controla tudo no próprio aparelho. Para fazer backup ou apagar tudo, use Configurações, Dados.</p>`,
  en:`<h4>7. Your rights</h4><p>Brazil's General Data Protection Law (LGPD, Law No. 13,709/2018) gives you rights over your personal data. Since G-STUDIO does not keep any of your data, there is nothing held by us to access, correct or delete: you control everything on your own device. To back up or erase everything, use Settings, Data.</p>`},
 'doc.p.8':{pt:`<h4>8. Segurança</h4><p>Os dados ficam protegidos pela segurança do seu próprio aparelho. Quem tiver acesso a ele consegue abrir o app e os seus projetos.</p>`,
  en:`<h4>8. Security</h4><p>Your data is protected by the security of your own device. Anyone with access to it can open the app and your projects.</p>`},
 'doc.p.9':{pt:`<h4>9. Mudanças nesta Política</h4><p>Se esta Política mudar, o app vai mostrar a nova versão e pedir que você aceite de novo.</p>`,
  en:`<h4>9. Changes to this Policy</h4><p>If this Policy changes, the app will show the new version and ask you to accept it again.</p>`},
 'doc.p.10':{pt:`<h4>10. Contato</h4><p>Dúvidas sobre privacidade: fale direto com quem te convidou para o teste.</p>`,
  en:`<h4>10. Contact</h4><p>Privacy questions: contact the person who invited you to the test directly.</p>`},
};
export { TX_DOCS };
