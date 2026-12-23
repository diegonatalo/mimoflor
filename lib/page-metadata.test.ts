import type { ResolvedMetadata } from "next";
import { describe, expect, it } from "vitest";
import { previewMetadata } from "@/lib/page-metadata";

const PREVIEW = { title: "Chegou uma flor", description: "Abra para ver a flor nascer." };
const IMAGE = { url: "https://exemplo.test/opengraph-image.png", width: 1200, height: 630, alt: "Mimoflor" };

const parent = (images?: (typeof IMAGE)[]) =>
  Promise.resolve({ openGraph: images ? { images } : null } as unknown as ResolvedMetadata);

describe("previewMetadata", () => {
  it("usa o título e a descrição da prévia, com a imagem da raiz no Open Graph e no Twitter", async () => {
    expect(await previewMetadata(PREVIEW, parent([IMAGE]))).toEqual({
      openGraph: { ...PREVIEW, images: [IMAGE] },
      twitter: { ...PREVIEW, images: [IMAGE] },
    });
  });

  it("não quebra se a raiz não tiver imagem", async () => {
    expect((await previewMetadata(PREVIEW, parent())).openGraph).toMatchObject({ images: [] });
  });
});
