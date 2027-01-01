import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { PrivacyPage } from "@/components/privacy-page";
import { TermsPage } from "@/components/terms-page";
import { FAQ } from "@/lib/landing";

const RULE =
  "sai do banco na primeira limpeza automática depois do prazo. Ela roda a cada flor enviada e, no máximo a cada 10 minutos, quando alguém abre ou apaga uma flor.";

it("a Privacidade, os Termos e o FAQ dizem a mesma coisa sobre quando a flor vencida sai do banco", () => {
  const privacy = render(<PrivacyPage />).container;
  const terms = render(<TermsPage />).container;
  expect(privacy).toHaveTextContent(RULE);
  expect(terms).toHaveTextContent(RULE);
  expect(FAQ.find(({ q }) => q === "O link vale para sempre?")?.a).toContain(RULE);
});
