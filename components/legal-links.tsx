import Link from "next/link";
import { footerLinks } from "@/lib/legal";

/** Rodapé discreto das telas do app e de quem recebe: só Privacidade e Termos. */
export const LegalLinks = () => (
  <footer className="px-5 pb-4">
    <nav aria-label="Rodapé" className="flex flex-wrap justify-center gap-x-6 text-[13px] text-muted">
      {footerLinks({ privacy: true, terms: true }).map((link) => (
        <Link key={link.href} href={link.href} className="min-h-11 content-center underline-offset-4 hover:text-ink hover:underline">
          {link.label}
        </Link>
      ))}
    </nav>
  </footer>
);
