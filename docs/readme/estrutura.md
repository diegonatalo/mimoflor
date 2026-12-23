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
