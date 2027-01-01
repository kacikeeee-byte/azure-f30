/* Azure F30: cada puxada do turbo e quanto o calor da admissão custa. */
import { ouve } from '../nucleo/eventos.js';
import { ler, guardar, F30 } from '../nucleo/armazem.js';
import { le, ligado, ehDemo, con } from '../nucleo/estado.js';
import { fx } from '../nucleo/util.js';
import { partEtanol } from './motor.js';
import { grupo } from './flex.js';
import { avisa } from './vigias.js';

/* ---------- puxada ---------- */
/** A puxada de agora ou a última: { p: pico em bar, r: rotação do pico, d }. */
export const pux = { ativa: false, p: null, r: null, d: 0, t0: 0 };
ouve('origem', () => Object.assign(pux, { ativa: false, p: null, r: null, d: 0 }));
ouve('dado', k => {
  if (!F30 || k !== 'map' || !ligado()) return;
  const tb = le('turbo'),
    ac = le('acel') ?? 0;
  if (tb == null) return;
  if (!pux.ativa) {
    if (ac < 60 || tb < 0.15) return;
    Object.assign(pux, { ativa: true, p: tb, r: le('r'), d: Date.now(), t0: performance.now() });
  } else if (ac < 40) pux.ativa = false;
  else if (tb > pux.p) Object.assign(pux, { p: tb, r: le('r') });
});

/* ---------- calor ---------- */
/* Com o ar mais quente a central atrasa a ignição para o motor não bater pino, e aí falta força. A referência é este
   mesmo carro, no mesmo giro e com o mesmo combustível, com o ar frio: não existe número de fábrica para isso. */
export const FRIO = 45,
  QUENTE = 55;
const VISTAS = 6;
let C = ler('calor') || {},
  mudou = 0;
const giro = r => Math.round(r / 500) * 500;
/** Junta uma leitura de pé no fundo. */
export function junta(T, { et, r, ad, av }) {
  const q = ad <= FRIO ? 'f' : ad >= QUENTE ? 'q' : null;
  if (!q) return;
  const g = (T[grupo(et)] ||= {}),
    b = (g[giro(r)] ||= { f: [0, 0], q: [0, 0] })[q];
  b[0] += av;
  b[1]++;
  if (b[1] > 200) {
    b[0] /= 2;
    b[1] /= 2;
  }
}
/** Graus de avanço a menos em relação ao ar frio no mesmo giro, ou null sem referência. */
export function perda(T, { et, r, av }) {
  const b = ((T[grupo(et)] || {})[giro(r)] || {}).f;
  return b && b[1] >= VISTAS ? b[0] / b[1] - av : null;
}
/** [{ r, f, q, p }] para a tela: avanço com ar frio e quente em cada giro. */
export const tabelaCalor = (T, g) =>
  Object.entries(T[g] || {})
    .map(([r, b]) => ({
      r: +r,
      f: b.f[1] >= VISTAS ? b.f[0] / b.f[1] : null,
      q: b.q[1] >= VISTAS ? b.q[0] / b.q[1] : null,
    }))
    .map(x => ({ ...x, p: x.f != null && x.q != null ? x.f - x.q : null }))
    .sort((a, b) => a.r - b.r);
const DE_MENTIRA = {
  g: Object.fromEntries(
    [2500, 3000, 3500, 4000, 4500, 5000].map((r, i) => [r, { f: [(9 + i * 1.7) * 20, 20], q: [(5.6 + i * 1.5) * 20, 20] }]),
  ),
};
export const calor = () => (ehDemo() ? DE_MENTIRA : C);
/** Leitura ao vivo: { p: graus a menos, ad } durante a puxada, ou null. */
export let agora = null;
let seguidas = 0,
  caem = 0;
ouve('quarto', () => {
  agora = null;
  if (!F30 || !ligado() || con.fonte === 'replay') return;
  const r = le('r'),
    ad = le('adm'),
    av = le('avanco'),
    et = partEtanol();
  /* 1 segundo de pé no fundo: antes disso o avanço ainda é o da troca de marcha ou da pisada */
  const vale = pux.ativa && performance.now() - pux.t0 > 1000 && (le('acel') ?? 0) > 80 && r >= 2250 && r <= 5750;
  seguidas = vale ? seguidas + 1 : 0;
  if (!vale || ad == null || av == null) return;
  const p = perda(calor(), { et, r, av });
  if (p != null) agora = { p, ad };
  if (ehDemo()) return;
  junta(C, { et, r, ad, av });
  if (Date.now() - mudou > 5000) {
    mudou = Date.now();
    guardar('calor', C);
  }
  caem = p != null && p >= 4 && ad >= QUENTE ? caem + 1 : 0;
  if (caem === 4)
    avisa(
      'calor',
      'av',
      'Menos força por causa do calor',
      `Com o ar de admissão a ${fx(ad)} °C, a central usa ${fx(p)}° a menos de avanço do que com o ar frio neste giro. É proteção normal num dia quente ou depois de várias puxadas. Se acontecer com o tempo fresco, vale olhar o intercooler.`,
      { denovo: 60, curto: 'Ar quente na admissão. Dê um tempo.', i: 'ar', quieto: true },
    );
});
export function zeraCalor() {
  C = {};
  guardar('calor', C);
}
