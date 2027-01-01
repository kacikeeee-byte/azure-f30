/* Telas só da F30: etanol ou gasolina, perda de força por calor e partidas a frio. */
import { $, fx, real, quando, milhar } from '../nucleo/util.js';
import { ouve } from '../nucleo/eventos.js';
import { aj, ler, F30 } from '../nucleo/armazem.js';
import { ehDemo, le } from '../nucleo/estado.js';
import { partEtanol } from '../carro/motor.js';
import {
  BOMBA,
  grupo,
  NOME_G,
  misturaTanque,
  poeMistura,
  adaptando,
  ultimaAdaptacao,
  rendimento,
  compensa,
} from '../carro/flex.js';
import { calor, tabelaCalor, zeraCalor, FRIO, QUENTE } from '../carro/turbo.js';
import { FRIA } from '../carro/partida.js';
import { passado } from '../carro/guardian.js';
import { tela, abre } from './rotas.js';
import { acao, botao, linha, lista, secao, campo, numero, segs, vazio, diz, folha, fechaFolha, mudaAj, confirma } from './ui.js';
import { traca } from './grafico.js';
import { nums } from './carro.js';

/** Combustível que está valendo, em uma palavra. */
export const nomeMistura = () => {
  const e = partEtanol();
  return `${fx(e * 100)}% etanol`;
};
/* a demonstração tem preços e consumo dela, para não misturar com os do carro */
const DEMO = { g: 10.4, e: 7.6, razao: 7.6 / 10.4, fonte: 'bomba' };
const precos = () => (ehDemo() ? { comum: 6.19, etanol: 4.29 } : aj.precos || {});
const rende = () => (ehDemo() ? DEMO : rendimento());
/** { t, d } para a linha da aba Carro. */
export function resumoFlex() {
  const p = precos(),
    x = compensa(p.comum ?? p.premium, p.etanol, rende());
  return x ? { e: 'etanol', g: 'gasolina', tanto: 'tanto faz' }[x.melhor] : 'informar preços';
}
const FONTE = {
  bomba: 'Medido no seu carro, com os litros da bomba entre tanques cheios.',
  central: 'Medido no seu carro, com os litros que a central informa em cada viagem.',
};
function textoFonte(R) {
  if (ehDemo()) return 'Números de exemplo. No carro eles saem dos seus abastecimentos.';
  if (FONTE[R.fonte]) return FONTE[R.fonte];
  const falta = R.sabe === 'g' ? 'etanol' : 'gasolina';
  return R.sabe
    ? `O consumo com ${NOME_G[R.sabe]} foi medido no seu carro. O com ${falta} ainda é estimativa, pela energia do combustível: 72%. Rode um tanque cheio só com ${falta} e registre para o número virar medida.`
    : 'Estimativa pela energia do combustível: o etanol rende 72% da gasolina comum. Registre os abastecimentos de tanque cheio e o app passa a usar o consumo do seu carro.';
}
function adaptacao() {
  const a = adaptando();
  if (a)
    return `<p class="msg av">A central está se adaptando à nova mistura: ${fx(a.km)} km até agora. Até terminar, o app não avisa de mistura pobre ou rica por desvios pequenos e deixa estas viagens fora da tendência.</p>`;
  const u = ultimaAdaptacao();
  return u && u.fim
    ? `<p class="ds">${u.fim === 'estavel' ? `Última adaptação: a correção parou de andar depois de ${fx(u.km)} km.` : `Na última troca, depois de ${fx(u.km)} km a correção ainda variava. Os avisos de mistura voltaram ao normal.`}</p>`
    : '';
}
if (F30)
  tela('carro/flex', {
    titulo: 'Etanol ou gasolina',
    html: () => {
      const p = precos(),
        pg = p.comum ?? p.premium,
        R = rende(),
        x = compensa(pg, p.etanol, R),
        m = misturaTanque(),
        mede = !ehDemo() && le('etanol') != null,
        e = partEtanol();
      const topo = x
        ? `<div class="heroi"><h2>${x.melhor === 'tanto' ? 'Tanto faz hoje' : x.melhor === 'e' ? 'Etanol compensa' : 'Gasolina compensa'}</h2><p>Com a gasolina a ${real(pg)}, o etanol vale a pena até <b>${real(x.limite)}</b> o litro. Ele está a ${real(p.etanol)}.</p></div>${x.cem ? nums([['100 km com gasolina', real(x.cem.g)], ['100 km com etanol', real(x.cem.e)]]) : ''}`
        : '<div class="heroi"><h2>Qual compensa hoje?</h2><p>Escreva o preço dos dois no posto. O app compara pelo consumo do seu carro, e não pela regra dos 70%.</p></div>';
      return `${topo}<div class="bts">${botao(x ? 'Mudar preços' : 'Informar preços', 'mudaPrecos', { tipo: x ? 'sec' : 'pri' })}</div>
      ${secao(
        'Consumo com cada um',
        `${R.g ? nums([['Gasolina', fx(R.g, 1), 'km/l'], ['Etanol', fx(R.e, 1), 'km/l'], ['Rende', fx(R.razao * 100), '%']]) : ''}<p class="ds">${textoFonte(R)}</p>`,
      )}
      ${secao(
        'No tanque agora',
        `<div class="heroi"><div class="gd">${fx(e * 100)}<small>% de etanol</small></div>${segs(e)}</div>${adaptacao()}<p class="ds">${
          ehDemo()
            ? 'Exemplo.'
            : mede
            ? 'Medido pela central do carro.'
            : m
              ? `Conta pelos abastecimentos.${m.est ? ' Ainda é aproximada: o app não sabia o que havia no tanque antes do primeiro.' : ''}`
              : `Suposto pelo combustível escolhido em Ajustes. Registre um abastecimento e o app calcula a mistura.`
        } A gasolina comum já traz 32% de etanol.</p>`,
      )}<div class="bts">${botao('Abasteci', 'abasteci', { tipo: 'pri', i: 'bomba' })}${mede || ehDemo() ? '' : botao('Corrigir mistura', 'corrigeMist')}</div>`;
    },
    depois: () => ouve('ajustes', () => abre()),
  });
acao({
  mudaPrecos() {
    const p = precos();
    folha(
      'Preço no posto',
      `<div class="dois">${campo('pxG', 'Gasolina, por litro', { tipo: 'num', v: p.comum ? fx(p.comum, 2) : '', dica: '6,19' })}${campo('pxE', 'Etanol, por litro', { tipo: 'num', v: p.etanol ? fx(p.etanol, 2) : '', dica: '4,29' })}</div><div class="bts">${botao('Comparar', 'salvaPrecos', { tipo: 'pri' })}</div>`,
    );
  },
  salvaPrecos() {
    const g = numero('pxG'),
      e = numero('pxE');
    if (!(g > 0) || !(e > 0) || g > 30 || e > 30) {
      diz('Escreva o preço dos dois, em reais por litro.');
      return;
    }
    fechaFolha();
    if (ehDemo()) {
      diz('Na demonstração os preços são fixos.');
      return;
    }
    mudaAj('precos', { ...aj.precos, comum: g, etanol: e });
  },
  corrigeMist() {
    folha(
      'O que há no tanque?',
      `<p class="ds">Use se você abasteceu sem registrar.</p><div class="bts">${botao('Só gasolina', 'poeMist', { dado: '0.32' })}${botao('Meio a meio', 'poeMist', { dado: '0.66' })}${botao('Só etanol', 'poeMist', { dado: '1' })}</div>`,
    );
  },
  poeMist(e, d) {
    fechaFolha();
    poeMistura({ e: +d, d: Date.now(), est: true });
    diz('Mistura corrigida.');
  },
});
/** Escolha do combustível no formulário de abastecimento. O preço acompanha o último pago por aquele. */
export function campoCombustivel() {
  const ult = [...ler('abast', [])].reverse().find(a => a.c),
    c = ult ? ult.c : BOMBA[aj.comb] ? aj.comb : 'comum';
  return {
    c,
    p: (aj.precos || {})[c],
    html: `<label class="cp"><span>Combustível</span><select id="abQ">${Object.entries(BOMBA)
      .map(([k, b]) => `<option value="${k}"${k === c ? ' selected' : ''}>${b.n}</option>`)
      .join('')}</select></label>`,
  };
}
export const ligaCombustivel = () => {
  const s = $('#abQ');
  if (s)
    s.onchange = () => {
      const p = (aj.precos || {})[s.value];
      $('#abP').value = p ? fx(p, 2) : '';
    };
};

/* ---------- calor ---------- */
if (F30)
  tela('diagnostico/calor', {
    titulo: 'Perda por calor',
    html: () => {
      const g = grupo(partEtanol()),
        T = tabelaCalor(calor(), g),
        L = T.filter(x => x.p != null),
        pior = L.length ? L.reduce((a, b) => (b.p > a.p ? b : a)) : null,
        como = `<p class="ds">Quando o ar chega quente ao motor, a central atrasa a ignição para ele não bater pino, e o motor perde força. O app guarda o avanço em cada giro com o pé no fundo e compara o ar frio, até ${FRIO} °C, com o quente, acima de ${QUENTE} °C.</p><p class="ds">A referência é este mesmo carro com o mesmo combustível, porque não existe número de fábrica para isso. Combustível ruim também atrasa a ignição. Por isso o resultado é indício, não diagnóstico.</p>`;
      if (!pior)
        return `${vazio(
          'Ainda sem comparação',
          `Faltam puxadas com ${T.some(x => x.f != null) ? 'o ar quente' : 'o ar frio'} e ${NOME_G[g]} no tanque. O app junta os dados sozinho quando você pisa fundo por mais de um segundo.`,
        )}${secao('Como funciona', como)}`;
      return `<div class="heroi"><div class="gd">${fx(Math.max(0, pior.p), 1)}<small>° a menos de avanço</small></div><p>${pior.p >= 1 ? `É a maior perda, a ${milhar(pior.r)} rpm, com ${NOME_G[g]}.` : 'O calor não está tirando avanço.'}</p></div>
      <p class="mut" style="margin-top:20px">Avanço da ignição por rotação, em graus</p><canvas class="gf" id="caG"></canvas><div class="lg-t"><span style="--c:var(--s1)">ar frio</span><span style="--c:var(--s2)">ar quente</span></div>
      ${secao('Em cada giro', lista(L.map(x => linha({ t: `${milhar(x.r)} rpm`, d: `${fx(x.f, 1)}° com ar frio, ${fx(x.q, 1)}° com ar quente`, v: `${x.p > 0 ? '−' : '+'}${fx(Math.abs(x.p), 1)}°` }))))}${secao('Como funciona', como)}${ehDemo() ? '' : `<div class="bts">${botao('Começar de novo', 'zeraCalor', { tipo: 'txt' })}</div>`}`;
    },
    depois: () => {
      const c = $('#caG');
      if (!c) return null;
      const L = tabelaCalor(calor(), grupo(partEtanol())).filter(x => x.p != null),
        S = [L.map(x => [x.r, x.f]), L.map(x => [x.r, x.q])],
        y = S.flat().map(p => p[1]),
        f = () =>
          traca(c, {
            series: S.map(p => ({ p, pontos: L.length < 3 })),
            x: [L[0].r - (L.length < 2 ? 250 : 0), L[L.length - 1].r + (L.length < 2 ? 250 : 0)],
            y: [Math.min(...y) - 2, Math.max(...y) + 2],
            rx: v => milhar(v),
            ry: v => fx(v),
            nx: 4,
          });
      f();
      return ouve('ajustes', f);
    },
  });
acao({
  async zeraCalor() {
    if (await confirma('Começar de novo?', 'As comparações de avanço com ar frio e quente serão apagadas.', 'Apagar')) {
      zeraCalor();
      abre();
    }
  },
});

/* ---------- partidas ---------- */
if (F30)
  tela('diagnostico/partidas', {
    titulo: 'Partida a frio',
    html: () => {
      const L = passado('partidas', []),
        u = L[0],
        como = `<p class="ds">Ligue a ignição, espere o painel conectar e só então dê a partida. Só contam partidas com a água abaixo de ${FRIA} °C: as do Start/Stop ficam de fora.</p><p class="ds">O tempo vai de o motor começar a girar até passar de 500 rpm. A lenta é medida nos 20 segundos seguintes, com o carro parado.</p>`;
      if (!u) return `${vazio('Nenhuma partida medida', 'A primeira aparece aqui quando você ligar o carro frio com o app já conectado.')}${secao('Como medir', como)}`;
      const nv = u.umin == null ? '' : u.umin < 9 ? 'av' : 'ok';
      return `<div class="heroi"><div class="gd">${fx(u.tp, 1)}<small>${u.tp == null ? 'tempo não medido' : `± ${fx(u.m, 1)} s para pegar`}</small></div><p>${quando(u.d)}, com a água a ${fx(u.ag)} °C${u.et == null ? '' : ` e ${NOME_G[grupo(u.et)]}`}.</p></div>
      ${lista([
        linha({ t: 'Menor tensão ao girar', d: u.umin == null ? 'A central não respondeu durante a partida' : 'Pode ter caído mais entre duas leituras. Abaixo de 9 V a bateria está fraca ou o motor de partida pesado', v: u.umin == null ? '—' : fx(u.umin, 1) + ' V', st: nv }),
        linha({ t: 'Lenta depois de pegar', d: u.ld == null ? 'O carro andou antes de dar tempo de medir' : `Variando ${fx(u.ld)} rpm`, v: u.lr == null ? '—' : milhar(u.lr) + ' rpm' }),
        linha({ t: 'Tendência', ir: 'diagnostico/tendencia/pt', v: 'ver' }),
      ])}
      ${secao('Partidas', lista(L.slice(0, 20).map(x => linha({ t: quando(x.d), d: [`água a ${fx(x.ag)} °C`, x.et == null ? '' : NOME_G[grupo(x.et)], x.umin == null ? '' : `mínimo ${fx(x.umin, 1)} V`].filter(Boolean).join(', '), v: x.tp == null ? 'sem tempo' : fx(x.tp, 1) + ' s' }))))}${secao('Como medir', como)}`;
    },
    depois: () => ouve('partida', () => abre()),
  });
