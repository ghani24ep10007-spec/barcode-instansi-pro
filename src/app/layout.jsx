import "./globals.css";

export const metadata = {
  title: "BarcodeInstansi Pro — Manajemen Barcode, Stok Otomatis & AI Konsultan",
  description: "Sistem Manajemen Pembuatan Barcode Instansi, Notifikasi Stok Otomatis, Laporan Penjualan Harian, Supabase OAuth RBAC & AI Konsultan."
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body className="bg-slate-50 text-slate-900 min-h-screen antialiased">
        {children}
      </body>
    </html>
  );
}