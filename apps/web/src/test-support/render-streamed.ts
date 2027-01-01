import type { ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server.edge";

/**
 * The finished HTML of a page that streams through Suspense, once every section has loaded.
 * `renderToStaticMarkup` stops at the loading fallbacks. The comments React adds between
 * pieces of text are removed, so assertions can read whole sentences.
 */
export async function renderStreamed(node: ReactNode): Promise<string> {
  let failure: unknown;
  const stream = await renderToReadableStream(node, {
    // Keep finished sections where they belong; React moves large ones to the end by default.
    progressiveChunkSize: Number.POSITIVE_INFINITY,
    onError: (error) => { failure ??= error; },
  });
  await stream.allReady;
  const html = await new Response(stream).text();
  if (failure) throw failure;
  return html.replaceAll("<!-- -->", "");
}
