// app/ro/route.js — the Romanian homepage now lives at /, the primary language of the product.
// Every old /ro link and every search result for it lands there with a permanent redirect.
export const dynamic = "force-static";

export function GET() {
  return new Response(null, { status: 301, headers: { Location: "/" } });
}
