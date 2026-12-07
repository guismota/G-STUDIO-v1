// As versões da bateria do House (parada 1): A clássica, B quente, C moderna, D (A com B), E e F (D com o Kick mais limpo), G (pesada, Acid Techno), H (funk, MPEB). Só números; o som é feito em drums.h.
#pragma once
#include <array>
namespace gs {
enum Lane { KICK, CLAP, SNARE, HAT, OHAT, TOM, PERC, BASS, SUB, CHORD, PAD, ARP, LEAD, FX, NLANES };
constexpr int NDRUM = 7;
constexpr int T_SMP = NLANES, T_LOOP = NLANES + 1; // tipos só das linhas do Criar novo: som curto (gravado, importado ou do app) e loop gravado
constexpr int MAXL = 64; // linhas no motor: as 14 do gênero (o tipo é o número da linha) e até 50 criadas pelas telas (Livre, Criar novo), cada uma de um tipo; MAXL também é a dos One Shots
inline const char* laneName(int i) { static const char* n[] = { "kick", "clap", "snare", "hat", "ohat", "tom", "perc", "bass", "sub", "chord", "pad", "arp", "lead", "fx" }; return n[i]; }
struct Kit {
  const char* id; const char* name;
  struct { float f1, f0, f2, sweep, snap, hold, dec, drive, asym, click, clickHz, knock; } kick;
  struct { float fc, bw, tHi, noise, hp, lp, lpVel, dec, odec, width, smp, tick; } hat;
  struct { float f, q, f2, hi; int n; float gap, jit, dec, smp, palma, width, drive; } clap;
  struct { float f, f2, drop, dec, ndec, nhp, nlp, tone, noise, drive; } snare;
  struct { float bend, dec, over, skin, drive; } tom;
  struct { float rideFc, rideDec, ping, rideSmp, shakeF, shakeQ, rimDrive; } perc;
  struct { float ms, vel, accent, drift, late; bool choke; } human; // quanto a execução varia
  struct { std::array<float, NDRUM> send, pan; float rt, size, damp, pre, room, thr, ratio, atk, rel, make, drive; } mix;
  std::array<float, NDRUM + 3> trim; // dB, para cada som ficar no volume do motor atual (6 a 9: condução, chocalho, pandeiro, aro)
};
constexpr int NKITS = 8;
inline const Kit& kit(int i) {
  static const Kit K[NKITS] = {
    { "A", "Classica",
      { 50, 235, 88, .030f, .0045f, .045f, .42f, 1.5f, .05f, .55f, 3400, .25f },
      { 8600, 1.15f, .70f, 1.1f, 6200, 11000, 6500, .055f, .42f, .25f, 0, .5f },
      { 1250, 1.3f, 2500, .35f, 4, .0105f, .0012f, .25f, 0, 0, .35f, 1.3f },
      { 186, 331, .55f, .13f, .17f, 1300, 11000, .75f, .8f, 1.3f },
      { .62f, .34f, .18f, .16f, 1.2f }, { 7600, 1.5f, .10f, 0, 6800, 1.0f, 1.6f },
      { 2.2f, .07f, .5f, .5f, 1.5f, true },
      { { { .02f, .30f, .22f, .06f, .10f, .20f, .12f } }, { { 0, 0, -.05f, .12f, .12f, -.1f, -.2f } }, .45f, .8f, 6500, .006f, .55f, -16, 1.8f, .02f, .14f, 1.0f, .8f },
      { { 1.9f, 3.1f, 3.5f, -1.2f, -2.6f, -2.2f, -8.1f, -7.9f, -17.0f, -5.8f } } },
    { "B", "Quente",
      { 46, 190, 78, .042f, .006f, .060f, .50f, 2.4f, .16f, .32f, 2300, .45f },
      { 6900, 1.3f, .80f, 1.0f, 4300, 9800, 6000, .070f, .40f, .40f, .65f, .25f },
      { 1050, 1.0f, 2100, .22f, 3, .0125f, .0025f, .20f, .55f, .45f, .6f, 1.8f },
      { 172, 296, .48f, .16f, .20f, 850, 7200, .95f, .7f, 2.0f },
      { .75f, .46f, .30f, .24f, 1.9f }, { 5600, 1.9f, .07f, .8f, 5200, .8f, 2.2f },
      { 4.0f, .11f, .9f, 1.0f, 3.0f, false },
      { { { .04f, .42f, .34f, .13f, .18f, .34f, .24f } }, { { 0, .05f, -.1f, .2f, .16f, -.2f, -.3f } }, .75f, 1.15f, 4200, .010f, .7f, -19, 2.2f, .03f, .20f, 1.6f, 1.25f },
      { { 2.6f, 3.2f, -0.7f, -2.0f, -1.1f, -7.0f, -5.2f, -7.4f, -18.0f, -8.1f } } },
    { "C", "Moderna",
      { 52, 330, 105, .024f, .0035f, .075f, .36f, 2.0f, .02f, .75f, 4200, .12f },
      { 9600, 1.05f, .60f, 1.4f, 7400, 14500, 5000, .042f, .35f, .75f, 0, .9f },
      { 1500, 1.5f, 3200, .55f, 5, .0085f, .0010f, .14f, .25f, 0, .85f, 2.0f },
      { 205, 360, .6f, .10f, .14f, 1900, 14000, .6f, 1.0f, 1.8f },
      { .55f, .27f, .12f, .2f, 2.0f }, { 9000, 1.2f, .13f, 0, 7800, 1.3f, 2.4f },
      { 1.5f, .06f, .7f, .4f, 0, true },
      { { { 0, .34f, .24f, .07f, .12f, .22f, .16f } }, { { 0, 0, 0, .18f, -.18f, 0, -.25f } }, .35f, .65f, 9000, .012f, .6f, -18, 2.6f, .012f, .10f, 1.8f, 1.1f },
      { { 3.1f, -1.4f, 2.5f, -0.1f, -2.2f, -4.6f, -8.1f, -9.5f, -18.0f, -8.5f } } },
    { "D", "A com B", // o dono gostou da A e da B: bumbo e pratos da A, palmas, sala e soltura mais perto da B
      { 48, 222, 84, .034f, .005f, .050f, .46f, 1.9f, .10f, .48f, 3000, .34f },
      { 8000, 1.2f, .74f, 1.05f, 5600, 10600, 6300, .060f, .42f, .32f, .30f, .40f },
      { 1120, 1.1f, 2250, .27f, 4, .0115f, .0020f, .22f, .45f, .35f, .5f, 1.6f },
      { 180, 315, .52f, .145f, .185f, 1080, 9000, .85f, .75f, 1.65f },
      { .68f, .40f, .24f, .20f, 1.55f }, { 6600, 1.7f, .08f, .45f, 6000, .9f, 1.9f },
      { 3.2f, .09f, .75f, .8f, 2.2f, true },
      { { { .03f, .37f, .28f, .09f, .14f, .27f, .18f } }, { { 0, .03f, -.08f, .16f, .14f, -.15f, -.25f } }, .60f, 1.0f, 5200, .008f, .62f, -17.5f, 2.0f, .025f, .17f, 1.3f, 1.0f },
      { { 2.0f, 2.3f, 1.4f, -0.5f, -1.4f, -4.8f, -6.7f, -7.7f, -17.7f, -6.9f } } },
    { "E", "D com Kick limpo",
      { 48, 200, 80, .034f, .0055f, .052f, .46f, 1.2f, .04f, .26f, 2600, .18f },
      { 8000, 1.2f, .74f, 1.05f, 5600, 10600, 6300, .060f, .42f, .32f, .30f, .40f },
      { 1120, 1.1f, 2250, .27f, 4, .0115f, .0020f, .22f, .45f, .35f, .5f, 1.6f },
      { 180, 315, .52f, .145f, .185f, 1080, 9000, .85f, .75f, 1.65f },
      { .68f, .40f, .24f, .20f, 1.55f }, { 6600, 1.7f, .08f, .45f, 6000, .9f, 1.9f },
      { 3.2f, .09f, .75f, .8f, 2.2f, true },
      { { { .03f, .37f, .28f, .09f, .14f, .27f, .18f } }, { { 0, .03f, -.08f, .16f, .14f, -.15f, -.25f } }, .60f, 1.0f, 5200, .008f, .62f, -17.5f, 2.0f, .025f, .17f, .5f, .7f },
      { { 2.1f, 1.9f, 1.2f, -0.8f, -1.5f, -4.9f, -6.7f, -7.7f, -17.5f, -7.0f } } },
    { "F", "D com Kick bem limpo",
      { 48, 178, 74, .036f, .006f, .055f, .46f, .8f, .0f, .15f, 2200, .08f },
      { 8000, 1.2f, .74f, 1.05f, 5600, 10600, 6300, .060f, .42f, .32f, .30f, .40f },
      { 1120, 1.1f, 2250, .27f, 4, .0115f, .0020f, .22f, .45f, .35f, .5f, 1.6f },
      { 180, 315, .52f, .145f, .185f, 1080, 9000, .85f, .75f, 1.65f },
      { .68f, .40f, .24f, .20f, 1.55f }, { 6600, 1.7f, .08f, .45f, 6000, .9f, 1.9f },
      { 3.2f, .09f, .75f, .8f, 2.2f, true },
      { { { .03f, .37f, .28f, .09f, .14f, .27f, .18f } }, { { 0, .03f, -.08f, .16f, .14f, -.15f, -.25f } }, .60f, 1.0f, 5200, .008f, .62f, -17.5f, 2.0f, .025f, .17f, -.1f, .5f },
      { { 2.2f, 1.8f, 1.1f, -0.9f, -1.5f, -4.9f, -6.8f, -7.7f, -17.4f, -7.0f } } },
    { "G", "Pesada", // Acid Techno: bumbo grande e sujo, pratos metálicos e claros, mesa mais apertada
      { 41.2f, 260, 92, .03f, .004f, .03f, .52f, 2.8f, .10f, .8f, 4500, .2f },
      { 9400, .9f, .55f, 1.5f, 7600, 15000, 4500, .045f, .30f, .55f, 0, .9f },
      { 1150, 1.4f, 2800, .45f, 4, .0095f, .0012f, .18f, .2f, 0, .7f, 2.2f },
      { 175, 330, .62f, .11f, .15f, 2400, 13000, .55f, 1.1f, 2.0f },
      { .6f, .25f, .14f, .25f, 2.2f }, { 9200, 1.2f, .13f, 0, 8000, 1.3f, 2.6f },
      { 1.2f, .05f, .6f, .35f, 0, true },
      { { { 0, .3f, .2f, .05f, .1f, .2f, .14f } }, { { 0, 0, 0, .15f, -.15f, 0, -.2f } }, .3f, .6f, 9000, .010f, .55f, -20, 3.0f, .008f, .09f, 2.2f, 1.4f },
      { { 3.1f, -1.4f, 2.5f, -0.1f, -2.2f, -4.6f, -8.1f, -9.5f, -18.0f, -8.5f } } },
    { "H", "Funk", // MPEB (rodada 6): bumbo 808 longo e estourado (é o grave do funk), palma de mão de verdade, caixa curta tipo "tcha", chimbal seco, sala quase sem eco
      { 43.65f, 170, 72, .05f, .006f, .08f, 1.05f, 3.4f, .12f, .28f, 2200, .55f },
      { 8200, 1.1f, .6f, 1.4f, 7200, 13000, 5000, .028f, .20f, .30f, 0, .6f },
      { 1300, 1.0f, 2400, .30f, 3, .011f, .002f, .15f, .2f, 1.0f, .5f, 1.6f },
      { 205, 340, .5f, .085f, .09f, 2300, 12000, .45f, 1.2f, 2.3f },
      { .6f, .25f, .14f, .25f, 2.2f }, { 9200, 1.2f, .13f, 0, 8000, 1.3f, 2.6f },
      { 1.0f, .05f, .6f, .3f, 0, true },
      { { { 0, .08f, .05f, .02f, .03f, .08f, .05f } }, { { 0, 0, 0, .15f, -.15f, 0, -.2f } }, .3f, .5f, 9000, .008f, .4f, -18, 2.5f, .008f, .09f, 1.8f, 1.3f },
      { { 3.1f, -1.4f, 2.5f, -0.1f, -2.2f, -4.6f, -8.1f, -9.5f, -18.0f, -8.5f } } },
  };
  return K[i];
}
}
