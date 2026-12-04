"use client";

import { useEffect, useRef, useState } from "react";
import JsBarcode from "jsbarcode";
import { supabase, isSupabaseConfigured } from "../lib/supabase";

const STORAGE_ITEMS = "barcode_instansi_items_v1";
const STORAGE_SALES = "barcode_instansi_sales_v1";

const DEFAULT_ITEMS = [
  { id: "1", code: "INST-2026-0001", name: "Kertas HVS A4 80gr (Rim)", category: "ATK Instansi", price: 58000, stock: 42, minStock: 15, printed: 120 },
  { id: "2", code: "INST-2026-0002", name: "Tinta Printer Laser Hitam", category: "Perangkat IT", price: 245000, stock: 4, minStock: 10, printed: 64 },
  { id: "3", code: "INST-2026-0003", name: "Map Arsip Dokumen Resmi", category: "ATK Instansi", price: 18500, stock: 95, minStock: 25, printed: 180 },
  { id: "4", code: "INST-2026-0004", name: "Label Thermal Stiker 50x30", category: "Consumables", price: 42000, stock: 6, minStock: 12, printed: 210 },
  { id: "5", code: "INST-2026-0005", name: "Flashdisk Arsip 64GB USB3", category: "Perangkat IT", price: 115000, stock: 22, minStock: 8, printed: 45 },
  { id: "6", code: "INST-2026-0006", name: "Buku Agenda Tahunan Instansi", category: "Merchandise", price: 75000, stock: 3, minStock: 10, printed: 90 }
];

const DEFAULT_SALES = [
  { id: "s1", date: "2026-12-01", code: "INST-2026-0001", name: "Kertas HVS A4 80gr (Rim)", category: "ATK Instansi", qty: 12, price: 58000, total: 696000 },
  { id: "s2", date: "2026-12-02", code: "INST-2026-0002", name: "Tinta Printer Laser Hitam", category: "Perangkat IT", qty: 5, price: 245000, total: 1225000 },
  { id: "s3", date: "2026-12-03", code: "INST-2026-0004", name: "Label Thermal Stiker 50x30", category: "Consumables", qty: 18, price: 42000, total: 756000 },
  { id: "s4", date: "2026-12-04", code: "INST-2026-0005", name: "Flashdisk Arsip 64GB USB3", category: "Perangkat IT", qty: 8, price: 115000, total: 920000 },
  { id: "s5", date: "2026-12-04", code: "INST-2026-0006", name: "Buku Agenda Tahunan Instansi", category: "Merchandise", qty: 9, price: 75000, total: 675000 }
];

const ROLES = {
  admin: { label: "Admin", desc: "Akses Penuh (CRUD, Hapus, Cetak, Impor, AI)", canWrite: true, canDelete: true },
  staf: { label: "Staf", desc: "Operasional (Buat Barcode, Cetak, Kasir Harian)", canWrite: true, canDelete: false },
  pemilik_toko: { label: "Pemilik Toko", desc: "Eksekutif (Analitik, AI Konsultan, Ekspor PDF/CSV)", canWrite: false, canDelete: false }
};

function fmtRp(n) {
  return "Rp" + Math.round(Number(n || 0)).toLocaleString("id-ID");
}

function fmtCompactRp(n) {
  const v = Number(n || 0);
  if (v >= 1e9) return "Rp" + (v / 1e9).toLocaleString("id-ID", { maximumFractionDigits: 2 }) + " M";
  if (v >= 1e6) return "Rp" + (v / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 2 }) + " jt";
  if (v >= 1e3) return "Rp" + (v / 1e3).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " rb";
  return "Rp" + v.toLocaleString("id-ID");
}

function BarcodeSvg({ value, height = 46 }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current || !value) return;
    try {
      JsBarcode(ref.current, String(value), {
        format: "CODE128",
        width: 1.5,
        height,
        displayValue: true,
        fontSize: 11,
        margin: 6,
        background: "#ffffff",
        lineColor: "#0f172a"
      });
    } catch {}
  }, [value, height]);
  return <svg ref={ref} className="max-w-full h-auto" />;
}

export default function HomePage() {
  const [tab, setTab] = useState("dashboard");
  const [role, setRole] = useState("admin");
  const [oauthUser, setOauthUser] = useState(null);
  const [items, setItems] = useState(DEFAULT_ITEMS);
  const [sales, setSales] = useState(DEFAULT_SALES);
  const [selectedCode, setSelectedCode] = useState(DEFAULT_ITEMS[0].code);
  const [aiAdvice, setAiAdvice] = useState("");
  const [aiMeta, setAiMeta] = useState({ model: "-", trace: [] });
  const [aiLoading, setAiLoading] = useState(false);
  const [aiQuestion, setAiQuestion] = useState("");

  // Form states
  const [newItem, setNewItem] = useState({ code: "", name: "", category: "ATK Instansi", price: "", stock: "", minStock: "10" });
  const [saleForm, setSaleForm] = useState({ code: DEFAULT_ITEMS[0].code, qty: "1" });
  const [toast, setToast] = useState("");

  useEffect(() => {
    try {
      const si = localStorage.getItem(STORAGE_ITEMS);
      const ss = localStorage.getItem(STORAGE_SALES);
      if (si) setItems(JSON.parse(si));
      if (ss) setSales(JSON.parse(ss));
    } catch {}

    if (isSupabaseConfigured && supabase) {
      supabase.auth.getUser().then(({ data }) => {
        if (data && data.user) setOauthUser(data.user);
      });
    }
  }, []);

  function notify(msg) {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  }

  function persistItems(next) {
    setItems(next);
    try { localStorage.setItem(STORAGE_ITEMS, JSON.stringify(next)); } catch {}
  }

  function persistSales(next) {
    setSales(next);
    try { localStorage.setItem(STORAGE_SALES, JSON.stringify(next)); } catch {}
  }

  async function handleOAuth(provider) {
    if (!isSupabaseConfigured || !supabase) {
      notify("Mode Sandbox aktif: Setel NEXT_PUBLIC_SUPABASE_URL & ANON_KEY di Cloudflare Pages Env untuk OAuth live.");
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: window.location.origin }
    });
    if (error) notify("OAuth gagal: " + error.message);
  }

  async function handleSignOut() {
    if (supabase) await supabase.auth.signOut();
    setOauthUser(null);
    notify("Sesi OAuth ditutup.");
  }

  const perm = ROLES[role] || ROLES.staf;
  const lowStockItems = items.filter(i => Number(i.stock) <= Number(i.minStock));
  const totalRevenue = sales.reduce((s, x) => s + Number(x.total || 0), 0);
  const totalPrinted = items.reduce((s, x) => s + Number(x.printed || 0), 0);
  const totalStock = items.reduce((s, x) => s + Number(x.stock || 0), 0);

  // Knaflic Chart 1: Sorted Horizontal Bar (Performa Cetak Barcode per Kategori — Mulai 0)
  const catPerfMap = {};
  items.forEach(it => {
    const k = it.category || "Umum";
    if (!catPerfMap[k]) catPerfMap[k] = { category: k, printed: 0, lowCount: 0, revenue: 0 };
    catPerfMap[k].printed += Number(it.printed || 0);
    if (Number(it.stock) <= Number(it.minStock)) catPerfMap[k].lowCount++;
  });
  sales.forEach(sl => {
    const k = sl.category || "Umum";
    if (!catPerfMap[k]) catPerfMap[k] = { category: k, printed: 0, lowCount: 0, revenue: 0 };
    catPerfMap[k].revenue += Number(sl.total || 0);
  });
  const catStats = Object.values(catPerfMap).sort((a, b) => b.printed - a.printed);
  const maxPrinted = Math.max(1, ...catStats.map(c => c.printed));

  // Knaflic Chart 2: Daily Sales Trend (Mulai 0)
  const dayMap = {};
  sales.forEach(sl => {
    dayMap[sl.date] = (dayMap[sl.date] || 0) + Number(sl.total || 0);
  });
  const dailySeries = Object.entries(dayMap).sort((a, b) => a[0].localeCompare(b[0]));
  const maxDaily = Math.max(1, ...dailySeries.map(d => d[1]));

  function generateAutoCode() {
    const num = String(items.length + 1).padStart(4, "0");
    setNewItem(prev => ({ ...prev, code: "INST-2026-" + num }));
  }

  function handleAddItem(e) {
    e.preventDefault();
    if (!perm.canWrite) return notify("Akses ditolak: Role Pemilik Toko bersifat Read-Only.");
    const code = (newItem.code || ("INST-2026-" + String(Date.now()).slice(-4))).trim().toUpperCase();
    if (items.some(x => x.code === code)) return notify("Kode barcode sudah terdaftar!");
    const created = {
      id: "id_" + Date.now(),
      code,
      name: newItem.name.trim(),
      category: newItem.category.trim() || "Umum",
      price: Math.max(0, Number(newItem.price || 0)),
      stock: Math.max(0, Number(newItem.stock || 0)),
      minStock: Math.max(1, Number(newItem.minStock || 10)),
      printed: 1
    };
    persistItems([created, ...items]);
    setSelectedCode(created.code);
    setNewItem({ code: "", name: "", category: "ATK Instansi", price: "", stock: "", minStock: "10" });
    notify("Barcode " + created.code + " berhasil dibuat.");
  }

  function handlePrintIncrement(id, qty = 10) {
    if (!perm.canWrite) return notify("Role Pemilik Toko tidak dapat mencetak operasional.");
    const next = items.map(it => it.id === id ? { ...it, printed: Number(it.printed || 0) + qty } : it);
    persistItems(next);
    notify("+" + qty + " cetak barcode tercatat real-time.");
  }

  function handleRestock(id, addQty = 20) {
    if (!perm.canWrite) return notify("Hanya Admin/Staf yang dapat melakukan restock.");
    const next = items.map(it => it.id === id ? { ...it, stock: Number(it.stock || 0) + addQty } : it);
    persistItems(next);
    notify("Stok berhasil ditambah +" + addQty + " unit.");
  }

  function handleDeleteItem(id) {
    if (!perm.canDelete) return notify("Hanya Role ADMIN yang diizinkan menghapus master barcode.");
    persistItems(items.filter(it => it.id !== id));
    notify("Data barcode dihapus.");
  }

  function handleRecordSale(e) {
    e.preventDefault();
    if (!perm.canWrite) return notify("Role Pemilik Toko bersifat Read-Only.");
    const target = items.find(i => i.code === saleForm.code);
    if (!target) return notify("Produk tidak ditemukan.");
    const qty = Math.max(1, Number(saleForm.qty || 1));
    if (qty > target.stock) return notify("Stok tidak mencukupi (tersisa " + target.stock + ").");

    const updatedItems = items.map(i => i.code === target.code ? { ...i, stock: i.stock - qty } : i);
    const tx = {
      id: "tx_" + Date.now(),
      date: new Date().toISOString().slice(0, 10),
      code: target.code,
      name: target.name,
      category: target.category,
      qty,
      price: target.price,
      total: qty * target.price
    };
    persistItems(updatedItems);
    persistSales([tx, ...sales]);
    const remaining = target.stock - qty;
    if (remaining <= target.minStock) {
      notify("PERINGATAN STOK OTOMATIS: " + target.name + " tersisa " + remaining + " unit!");
    } else {
      notify("Penjualan tercatat (" + fmtRp(tx.total) + ").");
    }
  }

  async function askAiConsultant(e) {
    if (e) e.preventDefault();
    setAiLoading(true);
    try {
      const res = await fetch("/api/ai-consultant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items, sales, question: aiQuestion })
      });
      const d = await res.json();
      if (d.status === "success") {
        setAiAdvice(d.advice);
        setAiMeta({ model: d.modelUsed, trace: d.trace || [] });
      } else {
        setAiAdvice("Gagal memuat rekomendasi: " + (d.message || "Error"));
      }
    } catch (err) {
      setAiAdvice("Gagal menghubungi endpoint AI: " + err.message);
    } finally {
      setAiLoading(false);
    }
  }

  function handleImportFile(ev) {
    if (!perm.canWrite) return notify("Impor data hanya untuk Admin/Staf.");
    const f = ev.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const txt = String(reader.result);
        let imported = [];
        if (f.name.toLowerCase().endsWith(".json")) {
          const parsed = JSON.parse(txt);
          imported = Array.isArray(parsed) ? parsed : [parsed];
        } else {
          const lines = txt.split(/\r?\n/).filter(l => l.trim());
          const delim = lines[0].split(";").length > lines[0].split(",").length ? ";" : ",";
          const heads = lines[0].split(delim).map(h => h.replace(/^"|"$/g, "").trim().toLowerCase());
          imported = lines.slice(1).map((l, idx) => {
            const v = l.split(delim).map(x => x.replace(/^"|"$/g, "").trim());
            const o = {};
            heads.forEach((h, i) => { o[h] = v[i] || ""; });
            return {
              id: "imp_" + Date.now() + "_" + idx,
              code: (o.code || o.kode || o.barcode_code || ("IMP-" + idx)).toUpperCase(),
              name: o.name || o.nama || o.nama_produk || "Produk Impor",
              category: o.category || o.kategori || "Impor CSV",
              price: Number(String(o.price || o.harga || "0").replace(/[^0-9.]/g, "")) || 0,
              stock: Number(String(o.stock || o.stok || "10").replace(/[^0-9]/g, "")) || 0,
              minStock: Number(String(o.minstock || o.min_stock || "10").replace(/[^0-9]/g, "")) || 10,
              printed: Number(String(o.printed || "1").replace(/[^0-9]/g, "")) || 1
            };
          });
        }
        if (!imported.length) return notify("File kosong.");
        persistItems([...imported, ...items]);
        notify("Berhasil mengimpor " + imported.length + " item barcode.");
      } catch (err) {
        notify("Gagal impor file: " + err.message);
      }
    };
    reader.readAsText(f);
  }

  function exportCsvReport() {
    const rows = [["Tanggal", "Kode_Barcode", "Produk", "Kategori", "Qty", "Harga_Satuan", "Total_Rp"]];
    sales.forEach(s => rows.push([s.date, s.code, '"' + s.name + '"', '"' + s.category + '"', s.qty, s.price, s.total]));
    const blob = new Blob(["\uFEFF" + rows.map(r => r.join(",")).join("\n")], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "laporan_penjualan_barcode_instansi.csv";
    a.click();
  }

  const activeBarcodeItem = items.find(i => i.code === selectedCode) || items[0];

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50 text-slate-900">
      {/* Desktop Sidebar Navigation (Desktop-Two / Responsive) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-[#1E3A5F] text-white p-5 justify-between shrink-0 no-print">
        <div className="space-y-6">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-widest text-sky-200">Next.js • Supabase • CF Edge</div>
            <h1 className="text-xl font-extrabold mt-1">BarcodeInstansi Pro</h1>
            <p className="text-[11px] text-slate-300 mt-1">Manajemen Barcode, Stok Otomatis &amp; AI Konsultan</p>
          </div>
          <nav className="space-y-1.5 text-xs font-bold">
            {[
              ["dashboard", "1. Dashboard Eksekutif"],
              ["barcodes", "2. Generator Barcode"],
              ["sales", "3. Penjualan Harian"],
              ["ai", "4. AI Konsultan Bisnis"]
            ].map(([id, label]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={"w-full text-left px-3.5 py-2.5 rounded-xl transition " + (tab === id ? "bg-white text-[#1E3A5F]" : "text-slate-200 hover:bg-white/10")}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Role & OAuth Switcher */}
          <div className="bg-white/10 rounded-2xl p-3.5 space-y-2.5 text-xs">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-200">RBAC Multi-User</div>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full bg-slate-900 text-white border border-white/20 rounded-lg px-2.5 py-1.5 text-xs font-bold"
            >
              <option value="admin">🛡️ Admin (Full CRUD)</option>
              <option value="staf">👷 Staf (Operasional)</option>
              <option value="pemilik_toko">👔 Pemilik Toko (Eksekutif)</option>
            </select>
            <p className="text-[10px] text-slate-300 leading-snug">{perm.desc}</p>
            {oauthUser ? (
              <div className="pt-2 border-t border-white/15 space-y-1">
                <div className="text-[10px] truncate text-emerald-300">OAuth: {oauthUser.email}</div>
                <button onClick={handleSignOut} className="w-full bg-orange-600 text-white py-1.5 rounded-lg text-[11px] font-bold">Keluar OAuth</button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-white/15">
                <button onClick={() => handleOAuth("google")} className="bg-white text-slate-900 py-1.5 rounded-lg text-[10px] font-extrabold">Google OAuth</button>
                <button onClick={() => handleOAuth("github")} className="bg-slate-900 text-white border border-white/20 py-1.5 rounded-lg text-[10px] font-extrabold">GitHub OAuth</button>
              </div>
            )}
          </div>
        </div>
        <div className="text-[10px] text-slate-300">
          Ekosistem Rizqi Ghani Adinata • <code>barcode.abifernterm.my.id</code>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile-First Top Bar */}
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2">
            <span className="lg:hidden font-extrabold text-sm text-[#1E3A5F]">BarcodeInstansi Pro</span>
            <span className="text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full bg-slate-100 text-[#1E3A5F]">
              Role: {perm.label}
            </span>
            {lowStockItems.length > 0 && (
              <span className="text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-orange-600 text-white">
                ⚠ {lowStockItems.length} Stok Kritis
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="lg:hidden border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold"
            >
              <option value="admin">Admin</option>
              <option value="staf">Staf</option>
              <option value="pemilik_toko">Pemilik Toko</option>
            </select>
            <label className="bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer">
              Impor CSV/JSON
              <input type="file" accept=".csv,.json" className="hidden" onChange={handleImportFile} />
            </label>
            <button onClick={exportCsvReport} className="bg-[#1E3A5F] text-white text-xs font-bold px-3 py-1.5 rounded-lg">Ekspor CSV</button>
            <button onClick={() => window.print()} className="bg-slate-900 text-white text-xs font-bold px-3 py-1.5 rounded-lg">Cetak PDF</button>
          </div>
        </header>

        {/* Mobile Bottom-Style Tab Strip */}
        <div className="lg:hidden flex overflow-x-auto gap-1.5 px-4 py-2 bg-white border-b border-slate-200 text-xs font-bold no-print">
          {[
            ["dashboard", "Dashboard"],
            ["barcodes", "Barcode"],
            ["sales", "Penjualan"],
            ["ai", "AI Konsultan"]
          ].map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={"px-3 py-1.5 rounded-lg whitespace-nowrap " + (tab === id ? "bg-[#1E3A5F] text-white" : "bg-slate-100 text-slate-700")}
            >
              {label}
            </button>
          ))}
        </div>

        <main className="p-4 sm:p-6 space-y-6 max-w-6xl w-full mx-auto">
          {toast && (
            <div className="bg-[#1E3A5F] text-white text-xs font-bold px-4 py-3 rounded-xl shadow no-print">
              {toast}
            </div>
          )}

          {/* Notifikasi Stok Otomatis (1 Warna Aksen: Oranye #EA580C untuk Masalah) */}
          {lowStockItems.length > 0 && (
            <section className="bg-orange-50 border border-orange-300 rounded-2xl p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-orange-800">
                  NOTIFIKASI STOK OTOMATIS — {lowStockItems.length} item berada di bawah ambang minimum dan perlu restock segera
                </div>
                <span className="text-[10px] font-bold text-orange-700 uppercase">Trigger Real-Time Aktif</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {lowStockItems.map(it => (
                  <div key={it.id} className="bg-white border border-orange-200 rounded-xl px-3 py-2 text-xs flex items-center gap-2">
                    <span className="font-bold text-slate-900">{it.name}</span>
                    <span className="font-mono font-extrabold text-orange-600">Sisa {it.stock}/{it.minStock}</span>
                    {perm.canWrite && (
                      <button onClick={() => handleRestock(it.id, 20)} className="bg-orange-600 hover:bg-orange-700 text-white text-[10px] font-bold px-2 py-1 rounded-lg no-print">
                        +20 Restock
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ==================== TAB 1: DASHBOARD ANALITIK VISUAL (KNAFLIC) ==================== */}
          {tab === "dashboard" && (
            <div className="space-y-6">
              {/* 4 KPI Tiles Pola Z */}
              <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-4">
                  <div className="text-xs font-semibold text-slate-500">Total Omzet Penjualan</div>
                  <div className="text-2xl font-extrabold text-[#1E3A5F] mt-1">{fmtCompactRp(totalRevenue)}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{sales.length} transaksi tercatat</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-4">
                  <div className="text-xs font-semibold text-slate-500">Total Label Barcode Dicetak</div>
                  <div className="text-2xl font-extrabold text-slate-900 mt-1">{totalPrinted.toLocaleString("id-ID")}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Dari {items.length} SKU aktif</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-4">
                  <div className="text-xs font-semibold text-slate-500">Total Stok Instansi</div>
                  <div className="text-2xl font-extrabold text-slate-900 mt-1">{totalStock.toLocaleString("id-ID")} unit</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Dipantau otomatis</div>
                </div>
                <div className="bg-white border-2 border-orange-400 rounded-2xl p-4">
                  <div className="text-xs font-semibold text-slate-500">Item Stok Kritis</div>
                  <div className="text-2xl font-extrabold text-orange-600 mt-1">{lowStockItems.length} SKU</div>
                  <div className="text-[11px] font-bold text-orange-700 mt-0.5">Wajib restock segera</div>
                </div>
              </section>

              {/* 2 Grafik Knaflic SVG (Batang Mulai 0, Label Langsung, 1 Warna Aksen) */}
              <section className="grid lg:grid-cols-12 gap-6">
                <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-500 bg-slate-100 px-2 py-0.5 rounded">Batang Horizontal Terurut • Mulai 0</span>
                    <h2 className="text-sm font-extrabold text-slate-900 mt-1">
                      {catStats[0] ? (catStats[0].category + " memimpin cetak barcode (" + catStats[0].printed + " label)") : "Performa Pembuatan Barcode per Kategori"}
                    </h2>
                    <p className="text-[11px] text-slate-500">Navy = tertinggi • Abu-abu = stabil • <span className="text-orange-600 font-bold">Oranye = memiliki SKU stok kritis</span></p>
                  </div>
                  <div className="space-y-3">
                    {catStats.map((c, idx) => {
                      const pct = Math.max(4, Math.round((c.printed / maxPrinted) * 100));
                      const barColor = c.lowCount > 0 ? "bg-[#EA580C]" : (idx === 0 ? "bg-[#1E3A5F]" : "bg-[#CBD5E1]");
                      return (
                        <div key={c.category} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-bold text-slate-800">{c.category}</span>
                            <span className={"font-mono font-bold " + (c.lowCount > 0 ? "text-orange-600" : "text-slate-700")}>
                              {c.printed.toLocaleString("id-ID")} label {c.lowCount > 0 ? ("(" + c.lowCount + " kritis)") : ""}
                            </span>
                          </div>
                          <div className="w-full bg-slate-100 h-5 rounded-md overflow-hidden">
                            <div className={"h-full rounded-md transition-all " + barColor} style={{ width: pct + "%" }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-500 bg-slate-100 px-2 py-0.5 rounded">Tren Penjualan Harian • Sumbu Mulai 0</span>
                    <h2 className="text-sm font-extrabold text-slate-900 mt-1">
                      Akumulasi Penjualan Harian Mencapai {fmtCompactRp(totalRevenue)}
                    </h2>
                    <p className="text-[11px] text-slate-500">Navy = omzet harian tertinggi • Abu-abu = hari pembanding</p>
                  </div>
                  <div className="flex items-end gap-3 h-48 pt-6 border-b border-slate-200">
                    {dailySeries.map(([date, val]) => {
                      const hPct = Math.max(8, Math.round((val / maxDaily) * 100));
                      const isMax = val === maxDaily;
                      return (
                        <div key={date} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
                          <span className={"text-[10px] font-mono font-bold " + (isMax ? "text-[#1E3A5F]" : "text-slate-500")}>{fmtCompactRp(val)}</span>
                          <div className={"w-full max-w-[44px] rounded-t-md transition-all " + (isMax ? "bg-[#1E3A5F]" : "bg-[#CBD5E1]")} style={{ height: hPct + "%" }} />
                          <span className="text-[10px] font-mono text-slate-500">{date.slice(5)}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* ==================== TAB 2: GENERATOR & MANAJEMEN BARCODE ==================== */}
          {tab === "barcodes" && (
            <div className="grid lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 space-y-5">
                <form onSubmit={handleAddItem} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 text-xs no-print">
                  <div className="flex justify-between items-center">
                    <h2 className="text-sm font-extrabold">Buat Barcode Baru (Code 128)</h2>
                    <button type="button" onClick={generateAutoCode} className="text-[#1E3A5F] font-bold hover:underline">Auto Kode</button>
                  </div>
                  <input required value={newItem.code} onChange={e => setNewItem({ ...newItem, code: e.target.value })} placeholder="Kode Barcode (mis. INST-2026-0007)" className="w-full border border-slate-300 rounded-xl px-3 py-2 font-mono uppercase" />
                  <input required value={newItem.name} onChange={e => setNewItem({ ...newItem, name: e.target.value })} placeholder="Nama Produk / Aset Instansi" className="w-full border border-slate-300 rounded-xl px-3 py-2" />
                  <div className="grid grid-cols-2 gap-2">
                    <input required value={newItem.category} onChange={e => setNewItem({ ...newItem, category: e.target.value })} placeholder="Kategori" className="border border-slate-300 rounded-xl px-3 py-2" />
                    <input required type="number" min="0" value={newItem.price} onChange={e => setNewItem({ ...newItem, price: e.target.value })} placeholder="Harga (Rp)" className="border border-slate-300 rounded-xl px-3 py-2 font-mono" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input required type="number" min="0" value={newItem.stock} onChange={e => setNewItem({ ...newItem, stock: e.target.value })} placeholder="Stok Awal" className="border border-slate-300 rounded-xl px-3 py-2 font-mono" />
                    <input required type="number" min="1" value={newItem.minStock} onChange={e => setNewItem({ ...newItem, minStock: e.target.value })} placeholder="Batas Notifikasi" className="border border-slate-300 rounded-xl px-3 py-2 font-mono" />
                  </div>
                  <button disabled={!perm.canWrite} type="submit" className={"w-full bg-[#1E3A5F] text-white font-extrabold py-2.5 rounded-xl " + (!perm.canWrite ? "opacity-40 cursor-not-allowed" : "")}>
                    + Generate &amp; Simpan Barcode
                  </button>
                </form>

                {activeBarcodeItem && (
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 text-center space-y-3">
                    <div className="text-[10px] font-bold uppercase text-slate-500">Pratinjau Label Siap Scan &amp; Cetak</div>
                    <div className="font-extrabold text-sm">{activeBarcodeItem.name}</div>
                    <div className="flex justify-center bg-white p-2 border border-slate-200 rounded-xl">
                      <BarcodeSvg value={activeBarcodeItem.code} height={54} />
                    </div>
                    <div className="text-xs font-mono text-slate-600">{fmtRp(activeBarcodeItem.price)} • Stok: {activeBarcodeItem.stock}</div>
                    <div className="flex gap-2 justify-center no-print">
                      <button onClick={() => handlePrintIncrement(activeBarcodeItem.id, 10)} className="bg-[#1E3A5F] text-white text-xs font-bold px-3.5 py-2 rounded-xl">+10 Cetak Batch</button>
                      <button onClick={() => window.print()} className="bg-slate-100 text-slate-800 text-xs font-bold px-3.5 py-2 rounded-xl">Cetak Label PDF</button>
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-extrabold">Master Katalog Barcode &amp; Stok ({items.length} SKU)</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2">Produk &amp; Kode</th>
                        <th className="py-2 text-right">Harga</th>
                        <th className="py-2 text-right">Stok</th>
                        <th className="py-2 text-right">Tercetak</th>
                        <th className="py-2 text-right no-print">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {items.map(it => {
                        const isLow = Number(it.stock) <= Number(it.minStock);
                        return (
                          <tr key={it.id} onClick={() => setSelectedCode(it.code)} className={"cursor-pointer hover:bg-slate-50 " + (isLow ? "bg-orange-50/60" : "")}>
                            <td className="py-2">
                              <div className="font-bold text-slate-900">{it.name}</div>
                              <div className="font-mono text-[10px] text-slate-500">{it.code} • {it.category}</div>
                            </td>
                            <td className="py-2 text-right font-mono">{fmtRp(it.price)}</td>
                            <td className={"py-2 text-right font-mono font-bold " + (isLow ? "text-orange-600" : "text-[#1E3A5F]")}>
                              {it.stock} / {it.minStock}
                            </td>
                            <td className="py-2 text-right font-mono">{it.printed}</td>
                            <td className="py-2 text-right space-x-1 no-print">
                              {perm.canWrite && (
                                <button onClick={(e) => { e.stopPropagation(); handlePrintIncrement(it.id, 5); }} className="bg-slate-100 px-2 py-1 rounded font-bold text-[10px]">+5 Cetak</button>
                              )}
                              {perm.canDelete && (
                                <button onClick={(e) => { e.stopPropagation(); handleDeleteItem(it.id); }} className="bg-orange-100 text-orange-700 px-2 py-1 rounded font-bold text-[10px]">Hapus</button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ==================== TAB 3: LAPORAN PENJUALAN HARIAN ==================== */}
          {tab === "sales" && (
            <div className="grid lg:grid-cols-12 gap-6">
              <form onSubmit={handleRecordSale} className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 space-y-3 text-xs h-fit no-print">
                <h2 className="text-sm font-extrabold">Catat Penjualan Harian (Auto Kurangi Stok)</h2>
                <div>
                  <label className="font-bold text-slate-600">Pilih Barcode / Produk</label>
                  <select value={saleForm.code} onChange={e => setSaleForm({ ...saleForm, code: e.target.value })} className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2">
                    {items.map(i => <option key={i.id} value={i.code}>{i.code} — {i.name} (Stok: {i.stock})</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-600">Jumlah Terjual</label>
                  <input type="number" min="1" required value={saleForm.qty} onChange={e => setSaleForm({ ...saleForm, qty: e.target.value })} className="w-full mt-1 border border-slate-300 rounded-xl px-3 py-2 font-mono" />
                </div>
                <button disabled={!perm.canWrite} type="submit" className={"w-full bg-[#1E3A5F] text-white font-extrabold py-2.5 rounded-xl " + (!perm.canWrite ? "opacity-40 cursor-not-allowed" : "")}>
                  + Simpan Transaksi Penjualan
                </button>
              </form>

              <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <div className="flex justify-between items-center">
                  <h3 className="text-sm font-extrabold">Laporan Penjualan Harian ({sales.length} Transaksi)</h3>
                  <span className="font-mono text-xs font-extrabold text-[#1E3A5F]">Total: {fmtRp(totalRevenue)}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2">Tanggal</th>
                        <th className="py-2">Barcode &amp; Produk</th>
                        <th className="py-2 text-right">Qty</th>
                        <th className="py-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sales.map(s => (
                        <tr key={s.id}>
                          <td className="py-2 font-mono text-slate-500">{s.date}</td>
                          <td className="py-2"><div className="font-bold">{s.name}</div><div className="font-mono text-[10px] text-slate-400">{s.code}</div></td>
                          <td className="py-2 text-right font-mono">{s.qty}</td>
                          <td className="py-2 text-right font-mono font-bold text-[#1E3A5F]">{fmtRp(s.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ==================== TAB 4: AI KONSULTAN STRATEGIS ==================== */}
          {tab === "ai" && (
            <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap justify-between items-start gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase text-[#1E3A5F] bg-sky-50 px-2.5 py-0.5 rounded-full">Cloudflare Edge AI Consultant • Multi-Model Failover</span>
                  <h2 className="text-lg font-extrabold mt-1">AI Konsultan Strategis Tren Penjualan &amp; Stok</h2>
                  <p className="text-xs text-slate-500">Menganalisis data transaksi harian &amp; stok kritis secara otomatis (Gemini 2.5 → Groq → Deterministic Strategy Core).</p>
                </div>
                <span className="font-mono text-[10px] bg-slate-100 px-2.5 py-1 rounded-lg">Model: {aiMeta.model}</span>
              </div>

              <form onSubmit={askAiConsultant} className="flex flex-col sm:flex-row gap-2 no-print">
                <input
                  value={aiQuestion}
                  onChange={e => setAiQuestion(e.target.value)}
                  placeholder="Opsional: Tanyakan strategi khusus (mis. strategi restock akhir bulan atau promo kategori ATK)..."
                  className="flex-1 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs"
                />
                <button type="submit" disabled={aiLoading} className="bg-[#1E3A5F] hover:bg-slate-800 text-white text-xs font-extrabold px-5 py-2.5 rounded-xl">
                  {aiLoading ? "Menganalisis..." : "Hasilkan Saran Strategis"}
                </button>
              </form>

              <div className="bg-slate-950 text-emerald-300 font-mono text-xs p-5 rounded-2xl whitespace-pre-wrap leading-relaxed min-h-[160px]">
                {aiAdvice || "Klik tombol 'Hasilkan Saran Strategis' untuk mendapatkan analisis otomatis berbasis tren penjualan & notifikasi stok saat ini."}
              </div>
              {aiMeta.trace.length > 0 && (
                <div className="text-[11px] font-mono text-slate-500">Failover Trace: {aiMeta.trace.join(" -> ")}</div>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}