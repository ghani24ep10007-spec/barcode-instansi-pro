export async function onRequest() {
  return new Response(JSON.stringify({
    status: "success",
    service: "barcode-instansi-pro-api",
    runtime: "Cloudflare Pages Functions",
    stack: "Next.js 15 + Supabase + JsBarcode + AI Consultant",
    timestamp: new Date().toISOString()
  }), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}