# Azure F30

Painel e diagnóstico OBD2 para a BMW F30 320i 2.0 turbo flex (motor N20, câmbio automático de 8 marchas). Funciona no navegador, sem servidor: os dados ficam só no aparelho.

- App: https://kacikeeee-byte.github.io/azure-f30/
- O app da BMW E46 fica em outro repositório, o azure-painel.

## Usar no iPhone com o Vgate iCar Pro BLE 4.0

1. Instale o **Bluefy** (App Store). O Safari e o Chrome do iPhone não acessam Bluetooth.
2. Não pareie o Vgate nos Ajustes do iPhone. Encaixe na tomada OBD e ligue a ignição.
3. Abra o endereço do app no Bluefy e toque em **Conectar ao Vgate**.

## Limites

- Testado só com carro simulado. Óleo, torque, consumo, tanque e etanol dependem do que a central informar; o que faltar aparece como indisponível.
- O app só lê. A única coisa que ele muda no carro é apagar códigos de falha, quando você pede e confirma.
- O que ele sugere é hipótese, não diagnóstico.

## Para mexer no código

```
npm install       # só o esbuild
npm run monta     # gera o site em site/
npm run teste     # contas e protocolo
npm run tela      # navegador, com Vgate simulado (precisa do Playwright)
npm run publica   # testa, monta e envia para o ramo gh-pages
```

Decisões e fontes: `docs/AZURE-F30.md`.
