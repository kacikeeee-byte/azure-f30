/* Azure F30: o que há no tanque. Mistura de etanol, adaptação da central depois de trocar de combustível e qual compensa.
   A mistura é uma conta pelos abastecimentos registrados; quando a central mede o etanol, vale a medida dela. */
import { ouve, emite } from '../nucleo/eventos.js';
import { ler, guardar, apagar, aj, F30 } from '../nucleo/armazem.js';
import { le, ligado, ehDemo, con } from '../nucleo/estado.js';
import { media, mediana } from '../nucleo/util.js';

/** O que se compra na bomba. `e`: parte de etanol. 1 é o etanol de posto, que leva uns 5% de água. */
export const BOMBA = {
  comum: { n: 'Gasolina comum', e: 0.32, g: 'g' },
  premium: { n: 'Gasolina premium', e: 0.25, g: 'g' },
  etanol: { n: 'Etanol', e: 1, g: 'e' },
};
/** Só se compara igual com igual: 'g' gasolina, 'e' etanol, 'm' mistura no meio do caminho. */
export const grupo = e => (e == null ? null : e <= 0.45 ? 'g' : e >= 0.75 ? 'e' : 'm');
export const NOME_G = { g: 'gasolina', e: 'etanol', m: 'mistura' };

/* ---------- mistura no tanque ---------- */
let mist = ler('mistTanque');
export const misturaTanque = () => (ehDemo() ? null : mist);
/** Mistura depois de abastecer. Com o tanque cheio, o que havia antes é a capacidade menos o que entrou: a conta não
    depende do consumo medido. Devolve { e, r: litros que havia, est } ou null se não dá para saber. */
export function mistura({ tq, l, cheio, resta, e, antes, suposto }) {
  const r = cheio ? Math.max(0, tq - l) : resta;
  if (r == null || !(l > 0)) return null;
  return { e: (r * antes + l * e) / (r + l), r, est: !!suposto && r / (r + l) > 0.05 };
}
/** Registra o que entrou. Devolve o que o abastecimento precisa guardar. */
export function registra({ l, cheio, c, resta }) {
  const usual = (BOMBA[aj.comb] || BOMBA.comum).e,
    antes = mist ? mist.e : usual,
    m = mistura({ tq: aj.tanque || 60, l, cheio, resta, e: BOMBA[c].e, antes, suposto: !mist || mist.est });
  if (!m) return { c };
  const eraDe = mist;
  poeMistura({ e: m.e, d: Date.now(), est: m.est });
  comecaAdaptar(antes, m.e);
  return { c, e: +m.e.toFixed(3), r: m.r, ...(eraDe ? { ea: eraDe.e } : {}) };
}
export function poeMistura(m) {
  mist = m;
  if (m) guardar('mistTanque', m);
  else apagar('mistTanque');
  emite('ajustes', 'mistura');
}
/** Apagou o último abastecimento: a mistura volta a ser a de antes dele. */
export function desfaz(a) {
  if (a.e == null) return;
  poeMistura(a.ea == null ? null : { e: a.ea, d: Date.now() });
  apagar('adapta');
  ad = null;
}

/* ---------- adaptação ---------- */
/* Trocou o combustível: a central leva alguns quilômetros para reaprender a mistura e, nesse tempo, corrige muito.
   Acaba quando a correção longa para de andar, ou em 80 km, para não esconder um defeito de verdade. */
const MUDA = 0.12,
  KM_MIN = 15,
  KM_MAX = 80;
let ad = ler('adapta'),
  soma = [0, 0],
  passo = 0;
export const adaptando = () => (ad && !ad.fim && !ehDemo() ? ad : null);
export const ultimaAdaptacao = () => (ehDemo() ? null : ad);
export function comecaAdaptar(de, para) {
  if (Math.abs(para - de) < MUDA) return false;
  ad = { d: Date.now(), de, para, km: 0, am: [] };
  soma = [0, 0];
  passo = 0;
  guardar('adapta', ad);
  return true;
}
/** Anda a adaptação. `lt`: correção longa média do último quilômetro, ou null. Devolve true quando termina. */
export function andaAdaptar(a, lt) {
  a.km++;
  if (lt != null) a.am.push(+lt.toFixed(1));
  const u = a.am.slice(-6),
    firme = a.km >= KM_MIN && u.length === 6 && Math.max(...u) - Math.min(...u) <= 1.5;
  if (!firme && a.km < KM_MAX) return false;
  a.fim = firme ? 'estavel' : 'limite';
  return true;
}
let ant = 0,
  medidas = [];
ouve('segundo', () => {
  const t = performance.now(),
    dt = Math.min(3, (t - (ant || t)) / 1000);
  ant = t;
  if (!F30 || !ligado() || ehDemo() || con.fonte === 'replay' || (le('r') || 0) < 400) return;
  /* a central mede o etanol: percebe a troca mesmo sem abastecimento registrado */
  const e = le('etanol');
  if (e != null) {
    medidas.push(e / 100);
    if (medidas.length >= 60) {
      const m = mediana(medidas),
        g = ler('etCentral');
      medidas = [];
      if (g == null || Math.abs(m - g) >= 0.03) guardar('etCentral', +m.toFixed(3));
      if (g != null && !adaptando()) comecaAdaptar(g, m);
    }
  }
  const a = adaptando();
  if (!a) return;
  passo += ((le('v') || 0) * dt) / 3600;
  const lt = le('ltft1');
  if (lt != null) {
    soma[0] += lt * dt;
    soma[1] += dt;
  }
  if (passo < 1) return;
  passo -= 1;
  andaAdaptar(a, soma[1] ? soma[0] / soma[1] : null);
  soma = [0, 0];
  guardar('adapta', a);
});

/* ---------- qual compensa ---------- */
/* Energia por litro, em MJ: gasolina comum 28,7 e etanol de posto 20,7. É a queda de rendimento esperada, 72%. */
export const PELA_ENERGIA = 20.7 / 28.7;
/** Trechos entre dois tanques cheios: { km, l, e } com a mistura média queimada neles. */
export function trechos(ab = ler('abast', [])) {
  const L = [...ab].sort((a, b) => a.km - b.km),
    R = [];
  let u = null,
    l = 0,
    es = [];
  for (const a of L) {
    if (u) l += a.l;
    if (a.cheio) {
      const km = u ? a.km - u.km : 0;
      if (u && km >= 80 && l > 0 && es.every(x => x != null)) R.push({ km, l, e: media(es) });
      u = a;
      l = 0;
      es = [a.e];
    } else es.push(a.e);
  }
  return R;
}
const kmlDe = (L, g, minimo) => {
  const M = L.filter(x => grupo(x.e) === g),
    km = M.reduce((s, x) => s + x.km, 0),
    l = M.reduce((s, x) => s + x.l, 0);
  return km >= minimo && l > 0 ? km / l : null;
};
/** Consumo deste carro com cada combustível: { g, e, razao, fonte }.
    fonte 'bomba': medido entre tanques cheios. 'central': litros que a central informa. 'conta': falta um dos dois lados,
    e ele sai da energia do combustível. A conta pelo medidor de ar não serve aqui: ela já supõe a mistura. */
export function rendimento(ab = ler('abast', []), vs = ler('viagens', [])) {
  const T = trechos(ab),
    V = vs.filter(v => v.lf && v.et != null && v.litros > 0).map(v => ({ km: v.kmc ?? v.dist, l: v.litros, e: v.et })),
    b = { g: kmlDe(T, 'g', 80), e: kmlDe(T, 'e', 80) },
    c = { g: kmlDe(V, 'g', 50), e: kmlDe(V, 'e', 50) };
  for (const [x, fonte] of [
    [b, 'bomba'],
    [c, 'central'],
  ])
    if (x.g && x.e) return { ...x, razao: x.e / x.g, fonte };
  const g = b.g ?? c.g,
    e = b.e ?? c.e;
  return {
    g: g ?? (e && e / PELA_ENERGIA),
    e: e ?? (g && g * PELA_ENERGIA),
    razao: PELA_ENERGIA,
    fonte: 'conta',
    sabe: g ? 'g' : e ? 'e' : null,
  };
}
/** { melhor: 'g', 'e' ou 'tanto', limite: preço em que o etanol empata, cem: { g, e } reais por 100 km ou null } */
export function compensa(pg, pe, R) {
  if (!(pg > 0) || !(pe > 0)) return null;
  const limite = pg * R.razao;
  return {
    limite,
    melhor: Math.abs(pe / limite - 1) < 0.02 ? 'tanto' : pe < limite ? 'e' : 'g',
    cem: R.g && R.e ? { g: (100 / R.g) * pg, e: (100 / R.e) * pe } : null,
  };
}
