/* Azure F30 no navegador, com um Vgate simulado em rede CAN. Uso: node monta.mjs --teste && node testes/tela-f30.mjs [filtro] */
import assert from 'node:assert/strict';
import { chromium, servidor, aba, TELAS } from './base.mjs';
import { vgate } from './aparelhos.mjs';
const filtro = process.argv[2] || '',
  S = await servidor('site'),
  nav = await chromium.launch({ args: ['--no-sandbox'] }),
  T = [];
const teste = (n, f) => n.includes(filtro) && T.push([n, f]);
const com = (x = {}, aj = {}) =>
  `if (!localStorage.getItem('azf30_aj')) localStorage.setItem('azf30_aj', ${JSON.stringify(JSON.stringify({ noite: 'nunca', sons: 0, voz: 0, ...aj }))}); (${vgate})(${JSON.stringify({ b: 1, f30: 1, codigos: ['02 99'], ...x })})`;
const abre = (o = {}) => aba(nav, S.url, o);
const espera = (p, f, ms = 20000) => p.waitForFunction(f, null, { timeout: ms, polling: 60 });
const vai = async (p, r) => {
  await p.evaluate(x => {
    location.hash = '#/' + x;
  }, r);
  await p.waitForTimeout(300);
};
const conecta = async (x, aj, o = {}) => {
  const p = await abre({ antes: com(x, aj), ...o });
  await p.click('[data-ac=vgate]');
  await espera(p, () => __azure.con.estado === 'on');
  return p;
};
teste('conecta em CAN, lê turbo, óleo, torque e tanque, e pede em grupo', async () => {
  const p = await conecta();
  await p.evaluate(() => Object.assign(V, { r: 3000, v: 90, map: 162, acel: 90, tq: 90, lh: 20, oleo: 101 }));
  await espera(p, () => Math.abs((__azure.le('turbo') ?? 0) - 0.7) < 0.01 && __azure.le('oleo') === 101);
  await espera(p, () => Math.abs((__azure.le('pot') ?? 0) - (243 * 3000) / 7023.5) < 2);
  await espera(p, () => Math.abs((__azure.le('lh') ?? 0) - 20) < 0.6);
  await espera(p, () => Math.abs((__azure.le('acel') ?? 0) - 90) < 1);
  const r = await p.evaluate(() => ({
    c: V.pedidos.slice(0, 10),
    grupo: V.pedidos.filter(c => /^01.{10,}$/.test(c)).length,
    hz: __azure.con.hz,
  }));
  assert.deepEqual(r.c, ['ATI', 'ATZ', 'ATE0', 'ATL0', 'ATS0', 'ATH0', 'ATAT2', 'ATSP6', 'ATRV', '0100']);
  assert.ok(r.grupo > 3, 'grupos: ' + r.grupo);
  assert.equal(await p.evaluate(() => __azure.avisos.length), 0);
  return p;
});
teste('central que não aceita pedido em grupo continua funcionando', async () => {
  const p = await conecta({ semLote: 1 });
  await espera(p, () => __azure.le('r') === 750 && __azure.le('oleo') === 95 && __azure.le('v') === 0);
  return p;
});
teste('central que informa pouco: diz indisponível em vez de inventar', async () => {
  const p = await conecta({ pobre: 1 });
  await espera(p, () => __azure.le('r') === 750 && __azure.le('agua') === 88);
  await vai(p, 'diagnostico/leituras');
  await p.waitForTimeout(1500);
  const t = await p.innerText('#leiL');
  assert.match(t, /Indisponíveis agora[\s\S]*Óleo do motor[\s\S]*não informa/);
  await vai(p, 'painel');
  assert.doesNotMatch(await p.innerText('.sp .spe'), /Óleo/);
  return p;
});
teste('códigos: motor e câmbio, sem virar outro número, e apagar', async () => {
  const p = await conecta({ codigos: ['02 99', '01 71', '00 16'] });
  await p.evaluate(() => {
    V.cambio = '0700';
  });
  await vai(p, 'diagnostico/codigos');
  await p.click('[data-ac=leCod]');
  await espera(p, () => /P0016/.test(document.querySelector('#cod').innerText));
  const t = await p.innerText('#cod');
  for (const c of ['P0299', 'P0171', 'P0016', 'P0700']) assert.match(t, new RegExp(c));
  assert.match(t, /4 códigos gravados/);
  assert.match(t, /Gravado no câmbio/);
  assert.equal(await p.evaluate(() => V.para), '7E0', 'volta a falar com o motor');
  await p.click('[data-ac=apagaCod]');
  await p.click('[data-ac=confirmaSim]');
  await espera(p, () => /Nenhum código gravado/.test(document.querySelector('#cod').innerText));
  await espera(p, () => __azure.le('r') === 750);
  return p;
});
teste('Start/Stop no semáforo não encerra a viagem', async () => {
  const p = await conecta();
  await p.evaluate(() => Object.assign(V, { r: 1800, v: 50 }));
  await p.waitForTimeout(5000);
  await p.evaluate(() => Object.assign(V, { r: 0, v: 0 }));
  await p.waitForTimeout(12000);
  await p.evaluate(() => Object.assign(V, { r: 1500, v: 30 }));
  await p.waitForTimeout(2000);
  await vai(p, 'carro');
  assert.match(await p.innerText('#cAgora'), /Viagem de agora/);
  const d = await p.evaluate(() => JSON.parse(localStorage.getItem('azf30_viagens') || '[]').length);
  assert.equal(d, 0);
  return p;
});
teste('ignição desligada e ligada de novo', async () => {
  const p = await conecta();
  await espera(p, () => __azure.le('r') === 750);
  await p.evaluate(() => {
    V.S.ign = false;
  });
  await espera(p, () => __azure.con.estado === 'semcarro', 40000);
  await p.evaluate(() => {
    V.S.ign = true;
  });
  await espera(p, () => __azure.con.estado === 'on' && __azure.le('oleo') === 95, 40000);
  return p;
});
teste('teste guiado do turbo na demonstração', async () => {
  const p = await abre({ antes: com() });
  await p.click('[data-ac=demo]');
  await espera(p, () => __azure.con.estado === 'on');
  await vai(p, 'diagnostico/teste/tu');
  await p.click('[data-ac=comecaTeste]');
  await espera(p, () => /Pico de 0,[678]/.test(document.querySelector('.pagina')?.innerText || ''), 60000);
  assert.match(await p.innerText('.pagina'), /Encheu em \d,\d s[\s\S]*referência/);
  return p;
});
teste('sem internet o app abre, e o que é do Azure da E46 no mesmo endereço fica intacto', async () => {
  const p = await abre({ antes: `localStorage.setItem('azp_aj', '{"agua":101}');` + com(), sw: true });
  await p.evaluate(() => caches.open('azure-app-x'));
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.waitForTimeout(800);
  const k = await p.evaluate(() => caches.keys());
  assert.ok(k.includes('azure-app-x') && k.some(x => x.startsWith('azuref30-app-')), k.join());
  await p.context().setOffline(true);
  await p.reload();
  await p.waitForSelector('#abas button');
  assert.equal(await p.evaluate(() => __azure.modelo + __azure.aj.agua), 'Azure F30117');
  assert.equal(await p.evaluate(() => localStorage.getItem('azp_aj')), '{"agua":101}');
  p.erros.length = 0;
  return p;
});
teste('abastece com etanol: mistura, adaptação e qual compensa', async () => {
  const p = await conecta();
  await vai(p, 'carro');
  await p.click('[data-ac=abasteci]');
  await p.selectOption('#abQ', 'etanol');
  await p.fill('#abL', '45');
  await p.fill('#abP', '4,29');
  await p.fill('#abK', '80000');
  await p.click('[data-ac=salvaAbast]');
  await vai(p, 'carro/flex');
  assert.match(await p.innerText('.pagina'), /83\s*% de etanol[\s\S]*se adaptando/);
  await p.click('[data-ac=mudaPrecos]');
  assert.equal(await p.inputValue('#pxE'), '4,29');
  await p.fill('#pxG', '6,19');
  await p.click('[data-ac=salvaPrecos]');
  await p.waitForTimeout(300);
  const t = await p.innerText('.pagina');
  assert.match(t, /Etanol compensa/);
  assert.match(t, /até\s+R\$\s*4,46/);
  assert.match(t, /Estimativa pela energia/);
  await p.reload();
  await p.waitForSelector('.pagina');
  assert.match(await p.innerText('.pagina'), /83\s*% de etanol/);
  return p;
});
teste('partida a frio pelo Vgate', async () => {
  const p = await conecta({ oleo: 24 });
  await p.evaluate(() => Object.assign(V, { r: 0, agua: 24, vm: 12.4 }));
  await espera(p, () => __azure.le('r') === 0 && __azure.le('agua') === 24, 30000);
  await p.waitForTimeout(1500);
  await p.evaluate(() => {
    Object.assign(V, { r: 230, vm: 10.2 });
    setTimeout(() => Object.assign(V, { r: 1150, vm: 14.1 }), 1100);
  });
  await espera(p, () => !!localStorage.getItem('azf30_partidas'), 40000);
  await vai(p, 'diagnostico/partidas');
  const t = await p.innerText('.pagina');
  assert.match(t, /1,[0-4]\s*± 0,1 s/);
  assert.match(t, /10,2 V/);
  return p;
});
teste('modo Turbo guarda o pico da puxada', async () => {
  const p = await conecta({}, { modo: 'turbo' });
  await p.evaluate(() => Object.assign(V, { r: 3200, v: 80, acel: 95, map: 170 }));
  await espera(p, () => /0,78 bar a 3\.200/.test(document.querySelector('.tbp').innerText));
  await p.evaluate(() => Object.assign(V, { r: 1800, acel: 5, map: 90 }));
  await espera(p, () => __azure.le('turbo') < 0);
  assert.match(await p.innerText('.tbp'), /0,78 bar/);
  assert.match(await p.innerText('.tbs'), /Óleo pronto/);
  await p.evaluate(() => (V.oleo = 40));
  await espera(p, () => /Óleo a 40 °C, espere 80/.test(document.querySelector('.tbs').innerText));
  return p;
});
const ROTAS = ['carro', 'carro/manutencao', 'carro/consumo', 'carro/flex', 'diagnostico', 'diagnostico/calor', 'diagnostico/partidas', 'diagnostico/tendencia/pt', 'diagnostico/nota', 'diagnostico/leituras', 'diagnostico/testes', 'diagnostico/teste/tu', 'diagnostico/tendencia/pb', 'diagnostico/tanque', 'diagnostico/relatorio', 'desempenho', 'ajustes', 'ajustes/carro', 'ajustes/avisos', 'ajustes/custom', 'ajustes/sobre', 'ajustes/conexao'];
for (const tela of Object.keys(TELAS))
  teste('telas e modos sem estouro nem texto da E46: ' + tela, async () => {
    const p = await abre({ antes: com(), tela });
    await p.click('[data-ac=demo]');
    await espera(p, () => __azure.con.estado === 'on');
    for (const r of ROTAS) {
      await vai(p, r);
      const o = await p.evaluate(() => ({
        t: document.querySelector('.pagina')?.innerText || '',
        x: document.documentElement.scrollWidth - innerWidth,
      }));
      assert.ok(o.t.length > 20, r + ' vazia');
      assert.ok(o.x <= 0, r + ' estoura ' + o.x);
      assert.doesNotMatch(o.t, /E46|MS42|INPA|323i|K\+DCAN|undefined|NaN|banco [12]/, r);
    }
    for (const m of ['classic', 'sport', 'turbo', 'race', 'digital', 'night', 'focus', 'custom']) {
      await vai(p, 'ajustes/modos');
      await p.click(`[data-ac=usaModo][data-d=${m}]`);
      await p.waitForSelector(`.painel[data-modo=${m}]`);
      await p.waitForTimeout(250);
      const f = await p.evaluate(() => {
        const r = document.querySelector('#palco').getBoundingClientRect();
        return [...document.querySelectorAll('#palco button')]
          .filter(e => !e.matches('.spm') && e.offsetWidth && getComputedStyle(e).visibility !== 'hidden')
          .map(e => [e.className, e.getBoundingClientRect()])
          .filter(([, q]) => q.left < r.left - 14 || q.right > r.right + 14 || q.bottom > r.bottom + 6)
          .map(x => x[0]);
      });
      assert.deepEqual(f, [], m);
    }
    return p;
  });

let bons = 0;
const t0 = Date.now();
const fila = [...T];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let x; (x = fila.shift());) {
      let p;
      try {
        p = await x[1]();
        assert.deepEqual(p.erros, []);
        bons++;
        console.log('ok   ' + x[0]);
      } catch (e) {
        console.log('ERRO ' + x[0] + '\n     ' + String(e.message).split('\n').slice(0, 9).join('\n     '));
      }
      if (p) await p.context().close();
    }
  }),
);
console.log(`${bons} de ${T.length} passaram em ${Math.round((Date.now() - t0) / 1000)} s`);
await nav.close();
S.fecha();
process.exit(bons === T.length ? 0 : 1);
