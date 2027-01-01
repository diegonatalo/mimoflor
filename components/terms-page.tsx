import Link from "next/link";
import { LegalLayout } from "@/components/legal-layout";
import { LegalPage, type LegalSection } from "@/components/legal-page";
import { GIFT_LIMITS } from "@/lib/gift";
import { CLEANUP_SCHEDULE, STORE_LIMITS } from "@/lib/sealed";
import { PRIVACY_EMAIL, SITE_NAME } from "@/lib/site";

const number = (value: number) => value.toLocaleString("pt-BR");

const sections: LegalSection[] = [
  {
    id: "o-que-e",
    title: `O que é o ${SITE_NAME}`,
    content: (
      <p>
        Um jeito de mandar uma flor animada, com um bilhete surpresa, por um link. É um projeto pessoal e gratuito,
        mantido por Diego Natalo.
      </p>
    ),
  },
  {
    id: "suas-mensagens",
    title: "Suas mensagens",
    content: (
      <>
        <p>
          Você é responsável pelo que escreve e por quem recebe o link. Quem tiver o link inteiro consegue ler a flor e as
          mensagens, então envie só para quem você quer.
        </p>
        <p>
          Cada link funciona por {STORE_LIMITS.days} dias. Depois disso, ele não abre mais e não dá para recuperar
          a flor, que sai do banco na primeira limpeza automática depois do prazo. {CLEANUP_SCHEDULE} Detalhes em{" "}
          <Link href="/privacidade" className="font-semibold text-accent underline underline-offset-4">
            Privacidade
          </Link>
          .
        </p>
      </>
    ),
  },
  {
    id: "uso-aceitavel",
    title: "Uso aceitável",
    content: (
      <p>
        Não use o {SITE_NAME} para assediar, ameaçar ou enganar ninguém, para mandar spam, nem para nada ilegal.
      </p>
    ),
  },
  {
    id: "limites",
    title: "Limites",
    content: (
      <>
        <p>Para proteger o serviço e sobrar espaço para todo mundo, há limites:</p>
        <ul className="list-disc space-y-3 pl-5">
          <li>
            <strong>No tamanho:</strong> o nome tem até {GIFT_LIMITS.to} caracteres, e o bilhete, até {GIFT_LIMITS.note}.
          </li>
          <li>
            <strong>Por rede:</strong> da mesma internet (a da sua casa, por exemplo, em que todos os aparelhos contam
            juntos) saem até {number(STORE_LIMITS.perHour)} flores por hora e {number(STORE_LIMITS.perDay)} por dia. As
            redes vizinhas, com endereços parecidos, somam até {number(STORE_LIMITS.blockPerDay)} flores por dia.
          </li>
          <li>
            <strong>No site todo:</strong> ele recebe até {number(STORE_LIMITS.allPerHour)} flores por hora e guarda até{" "}
            {number(STORE_LIMITS.stored)} ao mesmo tempo.
          </li>
          <li>
            <strong>Para apagar:</strong> cada rede faz até {number(STORE_LIMITS.deletesPerHour)} pedidos por hora.
          </li>
        </ul>
        <p>
          Quem passa de um limite vê um aviso na tela e pode tentar de novo mais tarde: na hora seguinte, no dia seguinte
          ou, com o site cheio, quando alguma flor vencer ou for apagada.
        </p>
      </>
    ),
  },
  {
    id: "disponibilidade",
    title: "Disponibilidade",
    content: (
      <p>
        O {SITE_NAME} é oferecido &ldquo;como está&rdquo;, sem garantia de que vai funcionar sempre ou sem erros. Ele pode
        mudar ou sair do ar.
      </p>
    ),
  },
  {
    id: "mudancas",
    title: "Mudanças nestes termos",
    content: <p>Quando estes termos mudarem, a data no topo muda junto.</p>,
  },
  {
    id: "contato",
    title: "Contato",
    content: (
      <p>
        <a href={`mailto:${PRIVACY_EMAIL}`} className="font-semibold text-accent underline underline-offset-4">
          {PRIVACY_EMAIL}
        </a>
      </p>
    ),
  },
];

/** Corpo dos termos de uso (`/termos`). */
export const TermsPage = () => (
  <LegalLayout>
    <LegalPage
      title="Termos de uso"
      summary={`Resumo: as regras para usar o ${SITE_NAME}. Ao usar o app, você concorda com elas.`}
      updatedAt="2027-01-01"
      sections={sections}
    />
  </LegalLayout>
);
