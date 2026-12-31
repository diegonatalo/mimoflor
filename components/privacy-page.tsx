import { LegalLayout } from "@/components/legal-layout";
import { LegalPage, type LegalSection } from "@/components/legal-page";
import { STORE_LIMITS } from "@/lib/sealed";
import { PRIVACY_EMAIL, SITE_NAME } from "@/lib/site";
import { SENT_GIFTS_KEY, THEME_KEY } from "@/lib/storage-keys";

const email = (
  <a href={`mailto:${PRIVACY_EMAIL}`} className="font-semibold text-accent underline underline-offset-4">
    {PRIVACY_EMAIL}
  </a>
);

const sections: LegalSection[] = [
  {
    id: "responsavel",
    title: "Quem é o responsável",
    content: <p>O {SITE_NAME} é um projeto pessoal e gratuito, mantido por Diego Natalo.</p>,
  },
  {
    id: "o-que-guardamos",
    title: "O que guardamos e para quê",
    content: (
      <ul className="list-disc space-y-3 pl-5">
        <li>
          <strong>A flor cifrada.</strong> Quando você envia uma flor, o seu aparelho cifra a flor, o nome e o
          bilhete antes de mandar qualquer coisa. Guardamos esse texto cifrado (e o número aleatório usado na
          cifragem), que não conseguimos ler, para entregá-lo a quem abrir o link (execução do serviço que você pediu).
          Junto com ele ficam só o código do link, a data em que a flor foi criada, a data em que ela vence, para apagá-la
          no prazo, e um código embaralhado (SHA-256) do token de exclusão, que serve só para conferir o pedido de quem
          quiser apagar a flor. O link para de funcionar depois de{" "}
          {STORE_LIMITS.days} dias, e tudo isso sai do banco na primeira limpeza automática depois do prazo. Ela roda a cada
          flor enviada e, no máximo a cada {STORE_LIMITS.cleanupMinutes} minutos, quando alguém abre ou apaga uma flor. Se você apagar a flor antes, sai na hora. Se você usar &quot;Mudar a flor&quot; e enviar de novo, a
          versão anterior é apagada do mesmo jeito assim que a nova estiver guardada, a menos que você desmarque essa opção.
        </li>
        <li>
          <strong>Uma contagem por rede.</strong> Para evitar abuso, contamos quantas flores e quantos pedidos para apagar
          saem de cada rede (o endereço IPv4, ou a faixa do IPv6) por hora, quantas flores saem dela e da faixa maior em
          volta dela por dia, e quantas flores o site todo recebe por hora. O IP não é guardado: vira um código embaralhado
          (HMAC, com uma chave secreta guardada à parte), que não dá para desfazer sem essa chave. Cada contagem é apagada na limpeza seguinte, um dia depois de vencer (legítimo
          interesse: segurança do serviço).
        </li>
        <li>
          <strong>As flores que você enviou</strong>, no seu navegador (com o nome <code>{SENT_GIFTS_KEY}</code>): para cada
          uma, só o código do link e o token de exclusão, que permite apagá-la. Nada de nome, bilhete ou chave. Cada item some
          sozinho quando o link vence e sai na hora quando você apaga a flor; limpar os dados do site no navegador também
          apaga tudo (aí a flor só pode ser apagada pelo e-mail abaixo).
        </li>
        <li>
          <strong>O tema que você escolheu</strong>, claro ou escuro, fica só no seu navegador (com o nome{" "}
          <code>{THEME_KEY}</code>) e nunca sai do seu aparelho.
        </li>
      </ul>
    ),
  },
  {
    id: "cifragem",
    title: "Por que nem nós conseguimos ler",
    content: (
      <>
        <p>
          A flor é cifrada no seu aparelho com uma chave nova a cada envio (AES-GCM). A chave vai no fim do link, depois do
          sinal <code>#</code>. Essa parte do endereço fica no navegador e nunca é enviada ao servidor, então ela não chega
          ao banco nem aos registros de acesso.
        </p>
        <p>
          Por isso, quem tiver o link inteiro consegue ler a flor e as mensagens. Envie só para quem você quer, e evite
          escrever dados pessoais sensíveis.
        </p>
        <p>
          Ao enviar, o link inteiro, com a chave, passa pelo app que você escolher. Quando o navegador tem a folha de
          compartilhar do sistema (o botão &quot;Enviar pelo WhatsApp ou outro app&quot;), o link vai direto para o app escolhido.
          Quando não tem, o botão &quot;WhatsApp&quot; abre o endereço <code>wa.me</code> com o texto e o link inteiro dentro dele: nesse
          caso, o WhatsApp (Meta) recebe o link completo, com a chave, nos servidores dele. Se preferir evitar isso, use
          &quot;Copiar&quot; e cole o link onde quiser.
        </p>
      </>
    ),
  },
  {
    id: "cookies",
    title: "Cookies",
    content: <p>O {SITE_NAME} não usa cookies: nem de propaganda, nem de rastreamento, nem de estatística de visitas.</p>,
  },
  {
    id: "compartilhamento",
    title: "Com quem compartilhamos",
    content: (
      <>
        <ul className="list-disc space-y-3 pl-5">
          <li>
            <strong>Vercel</strong> (Vercel Inc., Estados Unidos): hospedagem do site. Registra dados técnicos de acesso, como IP, navegador e o endereço da
            página (sem a chave, que fica depois do <code>#</code>).
          </li>
          <li>
            <strong>Neon</strong> (Neon Inc., Estados Unidos): banco de dados Postgres, na região de São Paulo (AWS sa-east-1), onde ficam a flor cifrada, o código e as datas dela, o
            código do token de exclusão e a contagem por rede.
          </li>
          <li>
            <strong>O app que você escolher para enviar o link</strong>, como o WhatsApp (Meta): recebe o link completo, com a
            chave, quando você o usa para enviar a flor. Pelo botão &quot;WhatsApp&quot; sem a folha de compartilhar, o link passa
            pelo endereço <code>wa.me</code>, nos servidores da Meta.
          </li>
        </ul>
        <p className="mt-3">
          O banco e o servidor que lê e grava ficam em <strong>São Paulo</strong>. Mas a Vercel e o Neon são empresas dos
          Estados Unidos e <strong>podem tratar dados lá</strong>, por exemplo em suporte, manutenção e registros
          técnicos (transferência internacional, LGPD, art. 33). A flor continua cifrada, e nenhum deles tem a chave.
        </p>
      </>
    ),
  },
  {
    id: "direitos",
    title: "Seus direitos",
    content: (
      <>
        <p>
          Pela LGPD (art. 18), você pode pedir para confirmar, ver, corrigir ou apagar seus dados. Como o {SITE_NAME} não
          tem contas, quem prova que enviou a flor é o token de exclusão guardado no seu navegador.
        </p>
        <p>
          Para apagar uma flor antes dos {STORE_LIMITS.days} dias, use &quot;Apagar esta flor&quot; logo depois de criar, ou abra o
          link da flor no mesmo navegador em que você a criou e use &quot;Apagar esta flor&quot; no fim da página. Ela sai do banco
          na hora, e o link passa a dizer que a flor não está mais aqui. Se você limpou os dados do navegador ou trocou de
          aparelho, mande o código do link (as letras depois de <code>/f/</code>, sem a parte depois do <code>#</code>) para{" "}
          {email}.
        </p>
      </>
    ),
  },
  {
    id: "mudancas",
    title: "Mudanças",
    content: <p>Quando esta página mudar, a data no topo muda junto.</p>,
  },
];

/** Corpo da página de privacidade (`/privacidade`). */
export const PrivacyPage = () => (
  <LegalLayout>
    <LegalPage
      title="Privacidade"
      summary={`Resumo: o ${SITE_NAME} não tem conta nem cookies. A flor é cifrada no seu aparelho, guardada por ${STORE_LIMITS.days} dias, e só quem tem o link consegue ler.`}
      updatedAt="2026-12-31"
      sections={sections}
    />
  </LegalLayout>
);
