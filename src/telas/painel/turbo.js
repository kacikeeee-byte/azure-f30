/* Modo Turbo, só na F30: a pressão manda. O relógio grande marca o pico da puxada e o rodapé diz se o motor já pode ser exigido. */
import { limita, fx, milhar } from '../../nucleo/util.js';
import { le, ligado } from '../../nucleo/estado.js';
import { elmAtual } from '../../carro/conexao.js';
import { giroTroca, marcha } from '../../carro/motor.js';
import { pux, agora as calorAgora } from '../../carro/turbo.js';
import { Grande, escala } from './relogio.js';
import { Race } from './race.js';
import { Mola } from './anel.js';
import { Barrinha, noLugar } from './barrinha.js';

const semOleo = () => !!elmAtual() && elmAtual().sup.size > 0 && !elmAtual().sup.has('5C');
const PADRAO = () => ({ u0: semOleo() ? 'agua' : 'oleo', u1: 'adm', u2: 'avanco' });
/** O motor já pode ser exigido? O óleo esquenta depois da água; sem ele, a água dá uma ideia. */
export function pronto() {
  const o = le('oleo'),
    a = le('agua');
  if (o != null) return o >= 80 ? ['ok', 'Óleo pronto'] : ['fr', `Óleo a ${fx(o)} °C, espere 80`];
  if (a != null) return a >= 90 ? ['ok', 'Motor quente'] : ['fr', `Água a ${fx(a)} °C, espere 90`];
  return ['', ''];
}
export class Turbo {
  constructor(pai, { ret, t, escuro }) {
    Object.assign(this, { ret, t, escuro });
    pai.insertAdjacentHTML(
      'beforeend',
      `<div class="tb ${ret ? 'ep' : 'dt'}"><span class="rcf" aria-hidden="true"><canvas></canvas></span><div class="tbr"></div><button class="tbv" data-ac="detalhe" data-d="v" aria-label="Velocidade, ver detalhes"><b>—</b><small>km/h</small></button><button class="tbg" data-ac="detalhe" data-d="r" aria-label="Marcha e rotação, ver detalhes"><b>—</b></button><button class="tbp" data-ir="diagnostico/tendencia/pb"><small>Pico da puxada</small><b>—</b></button><p class="tbs"></p><div class="tbt"></div></div>`,
    );
    this.el = pai.lastElementChild;
    const q = c => this.el.querySelector(c);
    this.f = q('.rcf canvas');
    this.lugar = q('.tbr');
    this.els = { vel: q('.tbv b'), mar: q('.tbg b'), pico: q('.tbp b'), est: q('.tbs') };
    this.tx = {};
    this.mola = new Mola(0, 14);
    this.g = new Grande(this.lugar, { canal: 'turbo', centro: 'turbo', t, escuro });
    this.g.el.insertAdjacentHTML('beforeend', '<i class="pk" aria-hidden="true"></i>');
    this.pk = this.g.el.querySelector('.pk');
    const p = PADRAO();
    this.it = Object.keys(p).map(l => new Barrinha(q('.tbt'), { lugar: l, k: noLugar(l, p[l]) }));
  }
  canais() {
    return ['r', 'v', 'turbo', 'acel', 'avanco', 'adm', 'oleo', ...this.it.map(i => i.k)];
  }
  poe({ w, h }) {
    this.el.style.setProperty('--h', h + 'px');
    this.el.style.setProperty('--w', w + 'px');
    const d = (this.d = Math.min(3, window.devicePixelRatio || 1)),
      c = this.f,
      L = this.lugar,
      m = Math.min(L.clientWidth, L.clientHeight);
    c.width = Math.round(c.clientWidth * d);
    c.height = Math.round(c.clientHeight * d);
    this.g.poe({ x: (L.clientWidth - m) / 2, y: (L.clientHeight - m) / 2, d: m });
    this.sig = '';
    this.quadro(0, performance.now());
  }
  t1(k, v) {
    if (this.tx[k] !== v) this.els[k].textContent = this.tx[k] = v;
  }
  quadro(dt, agora, varre) {
    const r = le('r');
    let mexe = this.mola.anda(varre != null ? varre : limita((r ?? 0) / 7000, 0, 1), dt, 0.001);
    /* a faixa de giro é a mesma do Race */
    Race.prototype.faixa.call(this, varre);
    mexe = this.g.quadro(dt, agora, varre) || mexe;
    const tr = r != null && r >= giroTroca();
    if (tr !== this.troca) {
      this.troca = tr;
      this.el.classList.toggle('troca', tr);
    }
    if (agora - (this.nT || 0) > 95 || !dt) {
      this.nT = agora;
      const m = marcha(),
        tem = pux.p != null && ligado(),
        e = escala('turbo'),
        [st, tx] = calorAgora && calorAgora.p >= 3 ? ['av', `Calor tirando ${fx(calorAgora.p)}° de avanço`] : pronto();
      this.t1('vel', fx(le('v')));
      this.t1('mar', m == null ? '–' : String(m));
      this.t1('pico', tem ? `${fx(pux.p, 2)} bar${pux.r ? ` a ${milhar(Math.round(pux.r / 50) * 50)} rpm` : ''}` : '—');
      this.t1('est', tx);
      if (st !== this.st) this.els.est.className = 'tbs ' + (this.st = st);
      this.pk.hidden = !tem;
      if (tem) this.pk.style.transform = `rotate(${(135 + 270 * limita((pux.p - e.min) / (e.max - e.min), 0, 1)).toFixed(1)}deg)`;
      for (const i of this.it) i.pinta();
    }
    return mexe;
  }
}
