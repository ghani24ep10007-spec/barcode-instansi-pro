async function callProvider(url, options, ms = 5000) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, Object.assign({}, options, { signal: ctrl.signal }));
    const txt = await r.text();
    let json = null;
    try { json = JSON.parse(txt); } catch {}
    return { ok: r.ok, status: r.status, json };
  } finally { clearTimeout(id); }
}

function buildDeterministicAdvice(items, sales, question) {
  const lowStock = items.filter(i => Number(i.stock) <= Number(i.minStock));
  const totalRev = sales.reduce((s, x) => s + Number(x.total || 0), 0);
  const totalPrinted = items.reduce((s, x) => s + Number(x.printed || 0), 0);
  const byCat = {};
  for (const s of sales) {
    const k = s.category || "Umum";
    byCat[k] = (byCat[k] || 0) + Number(s.total || 0);
  }
  const topCat = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];

  const recs = [];
  if (lowStock.length > 0) {
    recs.push("1. PRIORITAS RESTOCK KRITIS (" + lowStock.length + " item): Segera terbitkan PO ulang untuk " + lowStock.slice(0, 3).map(x => x.name + " (sisa " + x.stock + ")").join(", ") + " agar tidak terjadi kekosongan penjualan.");
  } else {
    recs.push("1. KESEHATAN STOK OPTIMAL: Seluruh " + items.length + " SKU berada di atas batas minimum; pertahankan jadwal opname mingguan.");
  }
  if (topCat) {
    recs.push("2. FOKUS KATEGORI UNGGULAN: Kategori '" + topCat[0] + "' memimpin omzet (Rp " + Math.round(topCat[1]).toLocaleString("id-ID") + "). Siapkan stok cadangan +20% dan cetak batch barcode lebih awal untuk kategori ini.");
  }
  recs.push("3. EFISIENSI PRODUKSI BARCODE: Total " + totalPrinted.toLocaleString("id-ID") + " label barcode telah dicetak dengan total omzet tercatat Rp " + Math.round(totalRev).toLocaleString("id-ID") + ". Gunakan fitur Cetak Batch PDF untuk memangkas waktu pelabelan staf hingga 40%.");
  if (question) {
    recs.push("4. CATATAN KONSULTASI: Terkait pertanyaan \"" + String(question).slice(0, 120) + "\", rekomendasinya adalah mengunci ambang stok minimum berbasis rata-rata penjualan 7 hari terakhir.");
  }
  return recs.join("\n\n");
}

export async function onRequest(context) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  };

  if (context.request.method === "GET") {
    return new Response(JSON.stringify({ status: "success", service: "barcode-ai-consultant", failover: ["gemini", "groq", "deterministic-core"] }), { status: 200, headers });
  }

  try {
    const body = await context.request.json();
    const items = Array.isArray(body.items) ? body.items : [];
    const sales = Array.isArray(body.sales) ? body.sales : [];
    const question = String(body.question || "").trim();
    const env = context.env || {};

    const summaryText = "Total SKU: " + items.length +
      ", Stok Kritis: " + items.filter(i => i.stock <= i.minStock).map(i => i.name + "(" + i.stock + "/" + i.minStock + ")").join(", ") +
      ", Total Transaksi: " + sales.length +
      ", Total Omzet Rp: " + sales.reduce((a, b) => a + Number(b.total || 0), 0) + ".";

    const prompt = "Anda adalah AI Konsultan Strategis Bisnis & Manajemen Inventaris Barcode berbahasa Indonesia. Berikan 3 rekomendasi taktis singkat, terukur, tanpa halusinasi berdasarkan data riil berikut: " + summaryText + (question ? (" Pertanyaan pengguna: " + question) : "");

    const trace = [];
    // Failover 1: Gemini API (jika GEMINI_API_KEY diset di Cloudflare Pages Env)
    if (env.GEMINI_API_KEY) {
      const r = await callProvider("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + encodeURIComponent(env.GEMINI_API_KEY), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }] })
      });
      const txt = r.json && r.json.candidates && r.json.candidates[0] && r.json.candidates[0].content && r.json.candidates[0].content.parts && r.json.candidates[0].content.parts[0] && r.json.candidates[0].content.parts[0].text;
      if (r.ok && txt) {
        trace.push("Gemini 2.5 Flash: OK");
        return new Response(JSON.stringify({ status: "success", modelUsed: "gemini-2.5-flash", advice: txt, trace }), { status: 200, headers });
      }
      trace.push("Gemini 2.5 Flash: Failover (HTTP " + r.status + ")");
    } else {
      trace.push("Gemini: Env belum diset");
    }

    // Failover 2: Groq API (jika GROQ_API_KEY diset)
    if (env.GROQ_API_KEY) {
      const r = await callProvider("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + env.GROQ_API_KEY },
        body: JSON.stringify({ model: "llama-3.3-70b-versatile", messages: [{ role: "user", content: prompt }], max_tokens: 420 })
      });
      const txt = r.json && r.json.choices && r.json.choices[0] && r.json.choices[0].message && r.json.choices[0].message.content;
      if (r.ok && txt) {
        trace.push("Groq Llama 3.3: OK");
        return new Response(JSON.stringify({ status: "success", modelUsed: "llama-3.3-70b-versatile", advice: txt, trace }), { status: 200, headers });
      }
      trace.push("Groq Llama 3.3: Failover (HTTP " + r.status + ")");
    }

    // Failover 3: Deterministic Analytics Consultant (Zero-Downtime & Zero-Hallucination)
    trace.push("Deterministic Retail Engine: OK");
    return new Response(JSON.stringify({
      status: "success",
      modelUsed: "deterministic-strategy-engine",
      advice: buildDeterministicAdvice(items, sales, question),
      trace
    }), { status: 200, headers });
  } catch (err) {
    return new Response(JSON.stringify({ status: "error", message: err.message }), { status: 500, headers });
  }
}