<!-- Arquivo gerado pelo readme-kit. Não edite aqui: altere docs/readme/ e rode "readme-kit build". -->
<div align="center">

<img src="docs/assets/banner.svg" alt="Mimoflor: Mande uma flor que floresce na tela de alguém. Stack: Next.js 16, React 19, TypeScript 6, Tailwind CSS 4" width="100%" />

<a href="https://mimoflor.vercel.app"><img src="docs/assets/btn-demo.svg" alt="Abrir o app ↗" height="46" /></a>

[![CI](https://github.com/diegonatalo/mimoflor/actions/workflows/ci.yml/badge.svg)](https://github.com/diegonatalo/mimoflor/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js_16-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232a?style=flat-square&logo=react&logoColor=61dafb)
![TypeScript](https://img.shields.io/badge/TypeScript_6-3178c6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white)
![Privacidade](https://img.shields.io/badge/mensagens-cifradas_no_aparelho-c22f62?style=flat-square)
![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-16a34a?style=flat-square)

<a href="#demonstração">Demonstração</a> · <a href="#rodando-localmente">Rodando localmente</a> · <a href="#próximos-passos">Próximos passos</a>

<br />

<img src="docs/assets/shot-01.svg" alt="Tela de criação com uma rosa colombiana vermelha e o bilhete surpresa preenchido" width="380" />
<br />
<sub><b>Criar</b>: flor, para quem e bilhete surpresa.</sub>

</div>

## Sobre

Escolha uma flor, escreva para quem é e envie um link curto. Quem abre vê a flor nascer pétala por pétala e, depois, um bilhete surpresa. Tudo é cifrado no seu aparelho: nem o servidor consegue ler as mensagens.

**Stack:** Next.js 16 · React 19 · TypeScript 6 · Tailwind CSS 4 · Drizzle ORM · Neon Postgres · Web Crypto (AES-GCM) · Playwright · pnpm

## Destaques

- **Apagar sem conta.** Quem enviou apaga a flor com um token que fica no próprio navegador; o servidor guarda só o SHA-256 dele.
- **Flores em SVG feito do zero.** Cada flor é um componente React em SVG, em que caule, folhas e pétalas recebem o segundo em que nascem.
- **Limites sem guardar o IP.** As flores são contadas por rede e por bloco com um HMAC do IP, com teto por hora, por dia e de flores vivas.
- **Acessibilidade testada.** O Playwright passa o axe (WCAG 2.1, níveis A e AA) em todas as telas, nos temas claro e escuro.
- **Migrações no deploy.** Drizzle ORM com Neon Postgres; o `vercel-build` aplica as migrações antes do `next build`.

## Funcionalidades

- **Sete flores e um buquê desenhados em código.** Rosa nacional e colombiana (vermelha ou azul), girassol, hortênsia, lírio e um buquê, em SVG; o caule sobe e as pétalas se abrem.
- **Para quem e bilhete surpresa.** Um nome e um bilhete de até 280 caracteres, que só surge depois que a flor termina de abrir.
- **Link curto e sem spoiler.** O link tem só um código de 10 letras e a chave, cerca de 60 caracteres no total. Nome e bilhete não aparecem nele.
- **Cifrado no aparelho.** A flor é cifrada no navegador com AES-GCM. O banco guarda só o texto cifrado; a chave vai depois do #, que nunca chega ao servidor.
- **Convite antes da flor.** Quem recebe vê “Ana, chegou uma flor pra você” e um botão para abrir. A flor nasce ao tocar, e dá para ver nascer de novo.
- **Compartilhar fácil.** Copiar o link ou enviar pela folha de compartilhar do celular; sem ela, o WhatsApp abre com tudo pronto. Quem enviou pode apagar a flor.
- **Landing com o porquê do projeto.** Uma página sobre usar tecnologia para deixar o dia de alguém mais bonito, com como funciona, perguntas e prints gerados pelo E2E.
- **Claro, escuro e acessível.** Orvalho e Jardim à noite, teclado em tudo, leitor de tela e respeito a quem prefere menos movimento.

## Demonstração

<div align="center">

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/assets/shot-02.svg" alt="Convite com o texto Ana, chegou uma flor pra você e o botão para abrir" width="100%" /><br />
      <sub><b>Convite</b>: a surpresa antes da flor.</sub></td>
    <td align="center" width="33%"><img src="docs/assets/shot-03.svg" alt="A flor aberta para Ana, com o bilhete surpresa abaixo" width="100%" /><br />
      <sub><b>A flor nasceu</b>: e o bilhete chega depois.</sub></td>
  </tr>
</table>

</div>

## Rodando localmente

Requer [Node.js](https://nodejs.org) 24 ou mais novo, [pnpm](https://pnpm.io) e um Postgres (no computador, uma branch `dev` do Neon com um banco terminado em `_dev`).

```bash
git clone https://github.com/diegonatalo/mimoflor.git
cd mimoflor
pnpm install
cp .env.example .env.local   # preencha DATABASE_URL e DATABASE_URL_UNPOOLED
pnpm db:migrate              # cria as tabelas no banco do .env.local
pnpm dev                     # http://localhost:3000
```

| Comando | O que faz |
|---|---|
| `pnpm dev` | Servidor de desenvolvimento |
| `pnpm build` | Gera o build de produção (checa os tipos) |
| `pnpm start` | Serve o build de produção |
| `pnpm lint` | Roda o ESLint |
| `pnpm test` | Roda os testes (Vitest) |
| `pnpm test:e2e` | Roda os testes de ponta a ponta (Playwright) contra o build |
| `pnpm db:generate` | Gera uma migração em `drizzle/` depois de mudar `lib/db/schema.ts` |
| `pnpm db:migrate` | Aplica as migrações no banco do `.env.local` |

### Variáveis de ambiente

Veja [`.env.example`](.env.example).

<details>
<summary>Ver as 4 variáveis</summary>

| Variável | Descrição | Se não definir |
|---|---|---|
| `DATABASE_URL` | Postgres (Neon) com pooling, usado pelo app. No computador, fora do `localhost`, o nome do banco precisa terminar em `_dev` ou `_dev_test`. | O app não guarda flores |
| `DATABASE_URL_UNPOOLED` | Conexão direta, usada pelas migrações. | Usa a `DATABASE_URL` |
| `RATE_LIMIT_SECRET` | Chave do HMAC que embaralha o IP na contagem de flores e de pedidos para apagar. Uma diferente por ambiente. Obrigatória em produção. | No computador e no CI, cada servidor sorteia a sua; no deploy de produção, o build falha |
| `NEXT_PUBLIC_SITE_URL` | URL pública do site, para Open Graph, robots e sitemap. Sem barra no final. | Usa `https://mimoflor.vercel.app` |

</details>

### Testes

```bash
pnpm test        # Vitest
pnpm test:e2e    # Playwright, contra o build de produção e o Postgres
```

O Vitest cobre a cifragem (abre com a chave certa, recusa chave errada e texto adulterado), a validação do presente e do que o servidor guarda, o código curto, a geometria das flores, a tela de criação (bilhete surpresa, envio só do texto cifrado, a pergunta antes de sair) e a de quem recebe (o que aparece antes do JavaScript, convite, bilhete depois da flor, link sem chave).

Contra o Postgres do CI, ele também confere as ações com o limite de flores ligado (por IP e faixa /64 por hora e por dia, por bloco /24 e /48 por dia, o teto do site por hora, o teto de flores vivas, a virada da janela e a faxina), que o E2E deixa desligado.

O Playwright cria uma flor pela interface, abre o link num navegador limpo, confere que a chave nunca vai ao servidor e que o bilhete aparece depois da flor, que a prévia do link tem imagem, que recarregar com texto digitado ou link não copiado pede confirmação (também em outra página do site), que quem enviou consegue apagar a flor e que "Mudar a flor" depois de enviar apaga o link anterior.

Ele também passa o [axe](https://github.com/dequelabs/axe-core) (WCAG 2.1, níveis A e AA) em todas as telas, da landing à flor aberta, nos temas claro e escuro, sem rolagem lateral a 320 px e com o foco no lugar certo ao voltar ao formulário. No CI, roda contra um Postgres descartável.

Os prints da landing e deste README saem de `SCREENSHOTS=1 pnpm test:e2e e2e/screenshots.spec.ts`.

## Estrutura

<details>
<summary>Ver a árvore de pastas</summary>

```text
├── app/
│   ├── page.tsx                 "/" a landing
│   ├── app/page.tsx             "/app" criar a flor
│   ├── app/f/[id]/page.tsx      "/app/f/<código>#<chave>" quem recebe
│   ├── privacidade/, termos/    páginas legais
│   ├── not-found.tsx, error.tsx 404 e erro no visual do app
│   └── opengraph-image.tsx      prévia do link
├── components/
│   ├── flower.tsx, flower.css   monta a flor e a animação de nascer
│   ├── flowers/                 rosa, rosa colombiana, girassol, hortênsia, lírio e buquê
│   ├── creator/                 formulário, bilhete surpresa e tela de compartilhar
│   ├── received/                convite, flor e bilhete de quem recebe
│   ├── delete-gift.tsx          botão de quem enviou para apagar a flor
│   ├── privacy-page.tsx, terms-page.tsx  texto das páginas legais
│   └── landing/                 seções da landing
├── lib/
│   ├── gift.ts                  o presente e a validação dele
│   ├── gift-crypto.ts           cifra e decifra no navegador (AES-GCM)
│   ├── sealed.ts                o que o servidor aceita guardar e por quanto tempo
│   ├── schema.ts                schemas zod do que o servidor recebe
│   ├── flowers.ts               catálogo das flores e tempo de abrir
│   ├── flower-geometry.ts       contas dos desenhos (sementes, florzinhas, estames)
│   ├── page-metadata.ts         título, descrição e imagem da prévia do link
│   ├── data/actions.ts          guarda a flor cifrada, com limites por rede e teto do banco
│   ├── data/queries.ts          lê a flor cifrada de um código
│   └── db/                      schema e conexão (Drizzle + pg)
├── drizzle/                     migrações
└── e2e/                         Playwright: fluxo completo, navegação, acessibilidade (axe) e prints
```

</details>

## Como o link fica curto e sem spoiler

1. O navegador de quem envia monta o presente (flor, nome e bilhete) e cifra com uma chave AES-GCM nova, gerada ali mesmo.
2. Só o texto cifrado e o IV vão para o servidor, que guarda os dois no Postgres com um código de 10 letras, válido por 90 dias. O código sai de um hash do token de exclusão (item 5): se a resposta se perder e o navegador repetir o pedido, volta a mesma flor, e não uma segunda.
3. O link é `/app/f/<código>#<chave>`. O que vem depois do `#` nunca sai do navegador: não chega ao servidor, ao banco nem aos logs.
4. Quem recebe abre o link, o navegador busca o texto cifrado pelo código e decifra com a chave do `#`.
5. Para quem enviou poder apagar a flor sem conta, o navegador sorteia também um token de exclusão. O servidor guarda só o SHA-256 dele; o token fica no `localStorage` de quem enviou (`mimoflor:sent-gifts:v1`), e a ação `deleteGift(id, token)` apaga a flor se o hash bater. Em "Mudar a flor" depois de enviar, a versão anterior é apagada assim (com o token dela) logo depois que a nova é guardada, a menos que quem envia desmarque a opção.
6. O que se digita não é guardado no aparelho, e a chave só existe no link. Por isso o navegador pergunta antes de recarregar ou fechar a aba enquanto houver texto digitado, ou um link que ainda não foi copiado nem compartilhado, mesmo com a pessoa em outra página do site (o que está na criação fica na memória da aba, em `components/creator/creator-provider.tsx`); "Criar outra flor" faz a mesma pergunta na tela.

| Peça | Onde fica |
|---|---|
| Nome e bilhete | Só dentro do texto cifrado |
| Texto cifrado e IV | Banco (Neon, São Paulo), por 90 dias |
| Datas de criação e de vencimento | Banco, junto do texto cifrado |
| Chave | Só no link, depois do `#` |
| Token de exclusão | No navegador de quem enviou; no banco, só o SHA-256 |
| IP de quem cria | Nunca: só um HMAC, para os limites abaixo |

Limites (`STORE_LIMITS` em `lib/sealed.ts`):

| Limite | Valor |
|---|---|
| Por rede (IPv4 ou faixa /64 do IPv6) | 30 flores por hora e 100 por dia |
| Por bloco (/24 do IPv4 ou /48 do IPv6) | 300 flores por dia |
| Site todo | 1000 flores por hora |
| Pedidos para apagar, por rede | 30 por hora |
| Flores vivas no banco | 40 mil (a maior ocupa cerca de 4,5 KB: uns 180 MB, com folga nos 0,5 GB do plano gratuito do Neon). Cheio, a criação é recusada com um aviso até alguma vencer ou ser apagada |

## Como adicionar uma nova flor

1. Desenhe a flor em `components/flowers/minha-flor.tsx` num quadro de 320 × 400, com o caule saindo do pé e a cabeça no terço de cima. Use `Stem`, `Leaf`, `Grow` e `Fade` de `shared.tsx`: cada peça recebe o segundo em que nasce.
2. Inclua o tipo em `FlowerKind`, o nome em `flowerName` e o tempo de abrir em `BLOOM_SECONDS` (`lib/flowers.ts`). O bilhete surpresa espera esse tempo.
3. Registre o desenho em `DRAWINGS` (`components/flower.tsx`) e, se for aparecer no seletor, inclua-o em `PICKER` (`lib/flowers.ts`).

## Deploy

Publicado na [Vercel](https://vercel.com), só a partir da `main`. O banco vem da integração Neon da Vercel. O script `vercel-build` roda `drizzle-kit migrate` antes do `next build`, então as migrações sobem junto com o deploy.

> [!IMPORTANT]
> Defina `RATE_LIMIT_SECRET` na Vercel (um valor diferente por ambiente). Sem ele, o build de produção para. Vale também ligar o alerta de uso de armazenamento no Neon.

## Próximos passos

- [ ] Mais flores (tulipa, margarida, orquídea)
- [ ] Mensagens prontas para datas especiais, como aniversários

## Créditos e licença

- Distribuído sob a licença **MIT**. Veja o arquivo [LICENSE](LICENSE).

<br />

<div align="center">
<sub>Feito com 💗 para quem quer alegrar o dia de alguém.<br />
© 2026 Diego Natalo · <a href="https://diegonatalo.dev">Portfólio</a> · <a href="https://www.linkedin.com/in/diegonatalo/">LinkedIn</a> · <a href="https://github.com/diegonatalo">GitHub</a></sub>
</div>
