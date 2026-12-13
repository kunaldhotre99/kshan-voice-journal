import { writeFile } from "node:fs/promises";
import path from "node:path";
import { buildGuidanceEmbeddingFile } from "../lib/embeddings";

/**
 * One-shot bake of the 570 guidance vectors.
 * OPENAI_API_KEY is required. OPENAI_EMBEDDING_MODEL overrides text-embedding-3-large.
 */
async function main(): Promise<void> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    console.error("Set OPENAI_API_KEY to write data/guidance-embeddings.json.");
    process.exit(1);
  }
  const file = await buildGuidanceEmbeddingFile({ apiKey });
  const dest = path.join(process.cwd(), "data", "guidance-embeddings.json");
  await writeFile(dest, JSON.stringify(file));
  console.log(
    `Wrote ${file.ids.length} ${file.model} vectors (${file.dimensions} dimensions, int8) to data/guidance-embeddings.json`,
  );
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Failed to build embeddings";
  console.error(message);
  process.exit(1);
});
