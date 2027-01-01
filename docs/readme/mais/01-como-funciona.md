### 🔐 Como o link fica curto e sem spoiler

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
