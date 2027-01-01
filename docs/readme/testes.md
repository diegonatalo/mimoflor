### 🧪 Testes

```bash
pnpm test        # Vitest
pnpm test:e2e    # Playwright, contra o build de produção e o Postgres
```

O Vitest cobre a cifragem (abre com a chave certa, recusa chave errada e texto adulterado), a validação do presente e do que o servidor guarda, o código curto, a geometria das flores, a tela de criação (bilhete surpresa, envio só do texto cifrado, a pergunta antes de sair) e a de quem recebe (o que aparece antes do JavaScript, convite, bilhete depois da flor, link sem chave).

Contra o Postgres do CI, ele também confere as ações com o limite de flores ligado (por IP e faixa /64 por hora e por dia, por bloco /24 e /48 por dia, o teto do site por hora, o teto de flores vivas, a virada da janela e a faxina), que o E2E deixa desligado.

O Playwright cria uma flor pela interface, abre o link num navegador limpo, confere que a chave nunca vai ao servidor e que o bilhete aparece depois da flor, que a prévia do link tem imagem, que recarregar com texto digitado ou link não copiado pede confirmação (também em outra página do site), que quem enviou consegue apagar a flor e que "Mudar a flor" depois de enviar apaga o link anterior.

Ele também passa o [axe](https://github.com/dequelabs/axe-core) (WCAG 2.1, níveis A e AA) em todas as telas, da landing à flor aberta, nos temas claro e escuro, sem rolagem lateral a 320 px e com o foco no lugar certo ao voltar ao formulário. No CI, roda contra um Postgres descartável.

Os prints da landing e deste README saem de `SCREENSHOTS=1 pnpm test:e2e e2e/screenshots.spec.ts`.
