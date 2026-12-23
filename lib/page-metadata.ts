import type { Metadata, ResolvingMetadata } from "next";

type Preview = { title: string; description: string };

/**
 * A prévia de uma página com título e descrição próprios. Quem define `openGraph` ou `twitter`
 * substitui os da raiz por inteiro, com a imagem junto: aqui ela (`app/opengraph-image.tsx`, com o
 * texto alternativo) vem de `parent`, e com ela o Next usa o card grande (`summary_large_image`).
 */
export const previewMetadata = async (
  { title, description }: Preview,
  parent: ResolvingMetadata,
): Promise<Pick<Metadata, "openGraph" | "twitter">> => {
  const images = (await parent).openGraph?.images ?? [];
  return { openGraph: { title, description, images }, twitter: { title, description, images } };
};
