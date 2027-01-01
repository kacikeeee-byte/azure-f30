# Azure F30

Nasceu do código do Azure da E46 (repositório azure-painel) e em 31/12/2026 ganhou repositório próprio. `monta.mjs` monta com `__CARRO__ = "f30"` em `site/`. O que é só da E46 ainda está em `src/` e fica desligado. Dados do carro em `src/nucleo/modelo.js`.
Chaves `azf30_`, banco `azure-f30` e cache `azuref30-`: os dois apps moram no mesmo endereço e não dividem nada.

- Rede CAN: ATSP6, depois ATSH7E0 (só o motor). Se a central aceitar, até seis itens por pedido; senão, um por um.
- Pedal: itens 5A ou 49. O 11 é a borboleta, que no N20 (Valvetronic) fica quase aberta.
- Turbo: item 0B menos o 33. Sem o 33, a pressão de fora é medida com o motor parado e a ignição ligada.
- Potência: 62 x 63 (torque da central) quando existem; senão, pelo ar. Consumo: 5E quando existe.
- Sem medidor de ar na lista (10), o ar sai da carga absoluta (43), pela definição da norma.
- Limites de água e óleo: manual ST1111 da BMW. Revisões, faixa da admissão e limites de tensão são escolhas do app.
- Falta confirmar no carro: quais itens a MEVD17.2 informa. Nada aqui foi testado numa F30 de verdade.

## 1.1
- `src/carro/flex.js`: mistura do tanque (tanque cheio: capacidade menos o que entrou), adaptação (15 a 80 km) e qual compensa. Consumo por combustível: litros da bomba, depois os da central (5E), depois energia (72%). Os litros calculados pelo ar não entram: já supõem a mistura.
- Grupos para comparar: gasolina até 45% de etanol, etanol a partir de 75%, mistura no meio. Valem para consumo, correção longa, pico do turbo, partida, tempos, dinamômetro e teste do turbo.
- `src/carro/turbo.js`: puxada e perda por calor (avanço com ar até 45 °C contra acima de 55 °C, mesmo giro e combustível). `src/telas/painel/turbo.js`: modo Turbo.
- `src/carro/partida.js`: partida com água abaixo de 45 °C. Com buraco de mais de 0,6 s nas leituras o tempo não vale.
- Limites da adaptação, dos grupos e do calor são escolhas do app, sem conferência no carro.
