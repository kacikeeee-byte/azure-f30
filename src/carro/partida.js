/* Azure F30: cada partida a frio. Quanto demorou para pegar, até onde a bateria caiu e como ficou a lenta. */
import { ouve, emite } from '../nucleo/eventos.js';
import { ler, guardar, F30 } from '../nucleo/armazem.js';
import { le, ehDemo, con } from '../nucleo/estado.js';
import { media } from '../nucleo/util.js';
import { rodizio } from './conexao.js';
import { partEtanol } from './motor.js';

/** Acima disto não é partida a frio: o Start/Stop religa o motor quente o tempo todo. */
export const FRIA = 45;
const PEGOU = 500;

/** Recebe { t (s), r, u (V), v, ag } em ordem. Devolve o registro quando a lenta termina de ser medida. */
export class Partida {
  constructor() {
    this.zera();
  }
  zera() {
    Object.assign(this, { fase: 'nada', n: 0, z: 0, ag: null, u0: null, umin: null, lt: [] });
  }
  recebe({ t, r, u, v = 0, ag }) {
    const dt = t - (this.t ?? t);
    this.t = t;
    if (this.fase === 'nada' || this.fase === 'pronta') {
      if (r < 50) {
        this.n++;
        this.z = t;
        if (ag != null) this.ag = ag;
        if (u != null) this.u0 = u;
        this.fase = this.n >= 4 && this.ag != null ? 'pronta' : 'nada';
        return null;
      }
      if (this.fase === 'nada') {
        this.n = 0;
        return null;
      }
      /* começou a girar em algum ponto entre as duas leituras */
      this.ini = (this.z + t) / 2;
      this.furo = t - this.z;
      this.umin = u ?? null;
      this.fase = 'girando';
    }
    if (this.fase === 'girando') {
      this.furo = Math.max(this.furo, dt);
      if (u != null) this.umin = Math.min(this.umin ?? u, u);
      if (r >= PEGOU) {
        this.tp = t - this.ini;
        this.pegou = t;
        this.fase = 'lenta';
      } else if (r < 50 && t - this.ini > 1) this.zera();
      else if (t - this.ini > 20) this.zera();
      return null;
    }
    const s = t - this.pegou;
    if (r < 300) {
      this.zera();
      return null;
    }
    /* os primeiros 4 segundos são o giro subindo e assentando */
    if (s > 4 && v < 2) this.lt.push(r);
    if (s < 20 && v < 5) return null;
    const m = this.lt.length > 10 ? media(this.lt) : null,
      R = {
        /* a central emudece em alguns carros ao girar: com um buraco grande o tempo não vale */
        tp: this.furo <= 0.6 ? +this.tp.toFixed(2) : null,
        m: +Math.max(0.1, this.furo / 2).toFixed(2),
        ag: this.ag,
        u0: this.u0,
        umin: this.umin,
        lr: m && Math.round(m),
        ld: m && +Math.sqrt(media(this.lt.map(x => (x - m) ** 2))).toFixed(1),
      };
    this.zera();
    return R;
  }
}
const P = new Partida();
ouve('origem', () => P.zera());
ouve('conexao', () => {
  if (con.estado === 'off') P.zera();
});
ouve('dado', k => {
  if (!F30 || k !== 'r' || con.estado !== 'on' || ehDemo() || con.fonte === 'replay') return;
  const ag = le('agua'),
    R = P.recebe({ t: performance.now() / 1000, r: le('r'), u: le('vm'), v: le('v') ?? 0, ag });
  /* com a ignição ligada e o motor parado, a tensão da central entra em todo pedido: a queda da partida dura pouco */
  rodizio.partida = ['pronta', 'girando'].includes(P.fase) && (P.ag ?? 99) <= FRIA;
  if (!R || R.ag > FRIA) return;
  const x = { d: Date.now(), ...R, ext: le('ext'), et: +partEtanol().toFixed(2) };
  guardar('partidas', [x, ...ler('partidas', [])].slice(0, 60));
  emite('partida', x);
});
