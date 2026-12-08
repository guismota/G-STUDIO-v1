// Dicionário: tela inicial (cabeçalho, faixa que corre, destaque, fileiras e cards) e as frases dos gêneros.
// As frases dos gêneros também ficam em src/genres/<gênero>.js (home.desc), que os testes comparam com a 1.7.8.1;
// um teste confere que o português daqui é igual ao de lá.
const TX_HOME={
 // cabeçalho (index.html)
 'home.live':{pt:'Sinal ao vivo',en:'Live signal'},
 'home.explore':{pt:'Explorar',en:'Explore'},
 'home.exploreAria':{pt:'Explorar sons',en:'Explore sounds'},
 'home.projects':{pt:'Projetos',en:'Projects'},
 // faixa que corre embaixo do cabeçalho (as frases que já estão em inglês ficam como estão)
 'home.tape1':{pt:'Você está ouvindo G-STUDIO',en:"You're listening to G-STUDIO"},
 'home.tape2':{pt:'Transmitindo de algum lugar',en:'Broadcasting from somewhere'},
 'home.tape3':{pt:'Não mexa na antena',en:"Don't touch the antenna"},
 'home.tape4':{pt:'Sinal fraco, grave forte',en:'Weak signal, heavy bass'},
 'home.tape5':{pt:'Frequência pirata',en:'Pirate frequency'},
 // Criar novo
 'home.new':{pt:'Criar novo',en:'Create new'},
 'home.newWipe':{pt:'Criar <em>novo</em>',en:'Create <em>new</em>'},
 'home.newCh':{pt:'Novo',en:'New'},
 'home.beta':{pt:'Em testes',en:'Beta'},
 // destaque e fileiras
 'home.last':{pt:'Tocado por último',en:'Last played'},
 'home.start':{pt:'Comece por aqui',en:'Start here'},
 'home.byYou1':{pt:'Criado por você · 1 som',en:'Created by you · 1 sound'},
 'home.byYouN':{pt:'Criado por você · {n} sons',en:'Created by you · {n} sounds'},
 'home.myProjects':{pt:'Seus projetos',en:'Your projects'},
 'home.classics':{pt:'Clássicos',en:'Classics'},
 'home.yours':{pt:'Seu espaço',en:'Your space'},
 'home.preview':{pt:'Ouvir prévia',en:'Play preview'},
 'home.enter':{pt:'Entrar',en:'Open'},
 'home.rowBack':{pt:'Voltar',en:'Back'},
 'home.rowNext':{pt:'Avançar',en:'Next'},
 'home.proLocked':{pt:'Exclusivo do plano PRO',en:'PRO plan only'},
 'home.proOpen':{pt:'PRO liberado',en:'PRO unlocked'},
 'home.previewSoon':{pt:'Prévia no forno. Já já sai',en:'Preview still baking. Coming soon'},
 'home.wipe':{pt:'Início',en:'Home'},
 'home.myCover':{pt:'MEU',en:'MY'}, // capa de gênero criado sem nome
 'home.sideA':{pt:'LADO A',en:'SIDE A'}, // selo do disco no destaque (desenhado)
 // frases dos gêneros (card de destaque)
 'genre.house.desc':{pt:'Groove clássico pra mexer o ombro',en:'Classic groove to get your shoulders moving'},
 'genre.deep.desc':{pt:'Olho fechado, copo na mão',en:'Eyes closed, feel the beat'},
 'genre.acid.desc':{pt:'303 gritando desde 1987',en:'303 screaming since 1987'},
 'genre.techno.desc':{pt:'Escuro, repetitivo e lindo',en:'Dark, repetitive and beautiful'},
 'genre.acidtechno.desc':{pt:'Rápido demais pro seu vizinho',en:'Too fast for your neighbors'},
 'genre.funk.desc':{pt:'Música popular eletrônica brasileira',en:'Brazilian popular electronic music'},
 'genre.dnb.desc':{pt:'Quebrada rápida, grave sujo e um pé no garage',en:'Fast breaks, dirty bass'},
 'genre.solomun.desc':{pt:'Baixo rolando, riff metálico e Ibiza às 6h',en:'IBIZA 6AM'},
 'genre.afro.desc':{pt:'Tambores, coro e pôr do sol',en:'Drums, a choir and the sunset'},
 'genre.vice.desc':{pt:'Crie a soundtrack para roubar um banco ou dar um rolê de conversível pela orla.',en:'Create a soundtrack for a heist or for driving in Miami.'},
 'genre.cumbia.desc':{pt:'Duelo de teclados, güiro raspando e o baile inteiro pulando até o sol nascer.',en:'Dueling keyboards, a scraping güiro and the whole party jumping until sunrise.'},
};
export { TX_HOME };
