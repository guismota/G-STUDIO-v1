# Telas só do app de iPad

Pasta do app de iPad (edição `ipad`) e também do site (`web`), que segue o iPad. Começa vazia: enquanto uma tela não existir aqui, o app usa a comum, em `src/`.

- `ui/<arquivo>.js`: substitui `src/ui/<arquivo>.js` só neste app. Copie o comum, mantenha os imports como estão
  (`'../app/all.js'`) e os mesmos nomes oferecidos (exports), e mude o que precisar.
- `styles/app.css`: estilo só deste app, carregado depois de todo o CSS comum.
- `html/<parte>.html`: substitui o pedaço do `index.html` entre `<!--gs:parte parte-->` e `<!--/gs:parte parte-->`.

Nada de motor, gêneros, sons, MIDI, traduções, dados salvos ou formato do `.gstudio` aqui: isso é base comum, e o
build reprova. Antes de copiar uma tela grande, prefira separá-la em pedaços em `src/ui/` e copiar só o pedaço que
muda (cada cópia faz uma correção precisar ser feita duas vezes). Detalhes em `docs/arquitetura.md`.
