# SHARP Production Tracker — WM Division
### PT Sharp Electronics Indonesia · Karawang Factory

---

## 🎯 Versi Mana yang Saya Pakai?

Ada **dua cara pakai** tergantung situasimu:

| Situasi | Gunakan |
|---------|---------|
| **PC kantor, tidak bisa install apapun** | `SHARP-ProductionTracker.html` — double-click langsung jalan |
| **Punya akses Node.js / mau deploy ke server** | Folder `sharp-tracker/` + ikuti langkah deploy |

---

## ✅ CARA 1 — Single File HTML (Tanpa Install Apapun)

### Langkah-langkah:

**1. Isi dulu Supabase credentials di dalam file HTML**

Buka `SHARP-ProductionTracker.html` dengan **Notepad** (klik kanan → Open with → Notepad).

Tekan **Ctrl+F**, cari teks:
```
https://placeholder.supabase.co
```

Ganti dengan URL Supabase kamu. Lalu cari:
```
placeholder
```
(yang kedua, bagian anon key) dan ganti dengan anon key Supabase kamu.

> Belum punya Supabase? Ikuti **Langkah Setup Supabase** di bawah dulu.

**2. Simpan file, lalu double-click → buka di Chrome atau Edge**

Selesai. Tidak perlu install apapun.

**3. Simpan shortcut di Desktop**

Klik kanan file HTML → Send to → Desktop (create shortcut).

### ⚠️ Catatan Penting:
- File HTML bisa disimpan di **USB flashdisk**, **Google Drive**, atau **shared folder jaringan** kantor
- Butuh **koneksi internet** untuk sync data ke Supabase (database)
- Kalau internet mati, data tetap bisa diinput — tersimpan lokal, auto-sync saat internet kembali
- Gunakan **Chrome** atau **Edge** (bukan Internet Explorer)

---

## 🔧 CARA 2 — Deploy ke Vercel (Akses dari Semua PC/HP)

Cara ini membutuhkan **Node.js** di PC pribadimu (bukan PC kantor), lalu hasilnya bisa dibuka dari PC manapun via browser.

### Prasyarat (di PC pribadi, bukan PC kantor):
- [Node.js LTS](https://nodejs.org) — download dan install
- Akun [GitHub](https://github.com) — gratis
- Akun [Vercel](https://vercel.com) — gratis (login pakai GitHub)

---

### Step A — Setup Supabase (Database Gratis)

> Lakukan ini dari browser manapun — tidak perlu install.

**A1.** Buka [supabase.com](https://supabase.com) → Sign Up (gratis) → **New Project**

**A2.** Isi form:
- Name: `sharp-wm-tracker`
- Database Password: buat password kuat (simpan di notepad)
- Region: **Southeast Asia (Singapore)**
- Klik **Create new project** → tunggu ~2 menit

**A3.** Buat tabel database:
- Di sidebar kiri → **SQL Editor** → **New query**
- Buka file `supabase_schema.sql` (ada di folder ZIP) dengan Notepad
- **Copy semua isinya** → paste ke SQL Editor → klik tombol **RUN**
- Harus muncul ✅ `Success. No rows returned`

**A4.** Ambil credentials:
- Sidebar kiri → **Project Settings** → **API**
- Copy **Project URL** → contoh: `https://abcxyz123.supabase.co`
- Copy **anon public** key → string panjang dimulai `eyJhbGci...`
- Simpan keduanya di Notepad sementara

---

### Step B — Konfigurasi Project

Di PC pribadi, extract ZIP, masuk ke folder `sharp-tracker/`.

Cari file `.env.example`, duplikat, rename jadi **`.env.local`**

> Di Windows: kalau tidak bisa rename jadi `.env.local` (karena diawali titik), buka Command Prompt dan ketik:
> ```
> cd C:\path\ke\sharp-tracker
> copy .env.example .env.local
> ```

Buka `.env.local` dengan Notepad, isi:
```
VITE_SUPABASE_URL=https://abcxyz123.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGci...key-panjangmu...
```

Simpan file.

---

### Step C — Install & Test di Lokal

Buka **Command Prompt**, ketik:

```cmd
cd C:\Users\NamaKamu\Documents\sharp-tracker

npm install

npm run dev
```

Buka browser → `http://localhost:5173`

Kalau aplikasi muncul = sukses ✅

Tekan `Ctrl+C` di Command Prompt untuk stop.

---

### Step D — Deploy ke Vercel

**D1.** Upload ke GitHub:

```cmd
git init
git add .
git commit -m "SHARP Production Tracker v3"
```

Buka [github.com/new](https://github.com/new):
- Repository name: `sharp-tracker`
- Visibility: **Private** (rekomendasikan)
- Klik **Create repository**

Ikuti instruksi yang muncul di GitHub, biasanya:
```cmd
git remote add origin https://github.com/USERNAMEMU/sharp-tracker.git
git branch -M main
git push -u origin main
```

**D2.** Deploy di Vercel:

- Buka [vercel.com](https://vercel.com) → Login dengan GitHub
- Klik **Add New Project** → pilih repo `sharp-tracker`
- Sebelum klik Deploy, buka tab **Environment Variables**:

| Name | Value |
|------|-------|
| `VITE_SUPABASE_URL` | `https://abcxyz123.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | `eyJhbGci...` |

- Klik **Deploy** → tunggu ~1 menit

**D3.** Selesai! Vercel memberi URL seperti:
```
https://sharp-tracker-wm.vercel.app
```

URL ini bisa dibuka dari **PC manapun di pabrik**, cukup buka Chrome dan ketik URL-nya.

**D4.** Agar lebih mudah diingat, bisa set custom domain di Vercel settings.

---

### Step E — Install di Android (Opsional)

Buka URL Vercel di **Chrome Android** → klik menu ⋮ (titik tiga) → **"Add to Home Screen"**

Aplikasi akan tampil seperti app native di layar utama HP.

---

## 📱 Cara Pakai Aplikasi

### Dashboard (`/dashboard`)
- Lihat total output bulan berjalan
- Filter per Group, Line, Shift
- Chart output harian stacked per group
- Progress aktual vs target (dari halaman Jadwal)

### Input Harian (`/input`)
- Pilih **Tanggal** → **Kode Jam** (otomatis set shift/line/day type) → **Leader** → **Group**
- Grid produksi muncul setelah Kode Jam dipilih
- Isi **Awal** dan **Akhir** serial per slot waktu → **Jumlah otomatis terhitung**
- Tambah baris model dengan tombol "+ Tambah Model"
- Isi **Seq Awal** dan **Seq Akhir** untuk nomor seri
- Bagian bawah: isi **Absent** dan **Downtime**
- **Tidak ada tombol Simpan** — semua tersimpan otomatis (lihat indikator kanan bawah)
- Tombol 📷 **Screenshot** → copy ke clipboard atau download PNG

### Histori (`/history`)
- Daftar semua laporan, klik baris untuk expand detail
- Filter bulan, group, atau cari nama leader
- Tombol **Export Excel** → download 4 sheet (Summary, Detail, Absent, Downtime)
- Tombol **Lihat/Print** → preview laporan + Print ke PDF via browser

### Jadwal (`/schedule`)
- Set target output per model per bulan
- Kolom Realisasi otomatis dihitung dari laporan yang sudah diinput
- Progress bar per model, icon ✓ jika sudah tercapai

### Setting (`/settings`)
- Edit leaders, warna group, slot jam kerja, katalog model
- Semua perubahan di-broadcast realtime ke semua user yang sedang buka aplikasi

---

## 🗺️ Struktur File

```
sharp-tracker/
├── SHARP-ProductionTracker.html   ← FILE UTAMA — double-click langsung jalan
├── supabase_schema.sql            ← Jalankan di Supabase SQL Editor
├── .env.example                   ← Template konfigurasi
├── .env.local                     ← Konfigurasi aktual (buat sendiri, jangan di-share)
├── src/
│   ├── lib/
│   │   ├── masterData.js          ← 122 model, 15 kode jam, serial number logic
│   │   ├── supabase.js            ← Supabase client
│   │   ├── settingsContext.jsx    ← Global settings + realtime
│   │   └── offlineQueue.js        ← Offline save queue
│   ├── components/
│   │   ├── Navbar.jsx             ← Navigasi atas + mobile bottom nav
│   │   ├── SaveIndicator.jsx      ← Indikator autosave
│   │   └── RealtimeBadge.jsx      ← Status koneksi realtime
│   └── routes/
│       ├── dashboard.jsx          ← Halaman Dashboard
│       ├── input.jsx              ← Halaman Input Harian
│       ├── history.jsx            ← Halaman Histori
│       ├── schedule.jsx           ← Halaman Jadwal
│       └── settings.jsx           ← Halaman Setting
└── README.md                      ← File ini
```

---

## 🐛 Troubleshooting

**"Supabase credentials missing"**
→ Belum isi `.env.local` atau belum isi di dalam HTML (Cara 1)

**Data tidak tersimpan / error merah**
→ Cek koneksi internet. Cek apakah URL dan anon key Supabase sudah benar.

**Tabel tidak ada di Supabase**
→ Jalankan ulang `supabase_schema.sql` di SQL Editor

**Font terlihat berbeda (tidak pakai JetBrains Mono/Inter)**
→ Normal, berarti sedang offline. Aplikasi tetap berfungsi penuh.

**Di mobile grid produksi susah diisi**
→ Di layar kecil, grid otomatis berubah ke tampilan kartu (card per model) yang lebih nyaman

---

## 📊 Database Schema

| Tabel | Isi |
|-------|-----|
| `reports` | Laporan harian (autosave dari Input) |
| `schedules` | Target produksi bulanan per model |
| `app_settings` | Leaders, warna group, tema, jam master |

---

## ⚡ Fitur Teknis

- **Autosave** debounce 1 detik — tidak ada tombol Simpan
- **Realtime sync** — perubahan dari user lain langsung muncul tanpa refresh
- **Conflict detection** — notifikasi jika ada user lain edit laporan yang sama
- **Offline mode** — data tersimpan lokal, auto-sync saat online kembali
- **PWA** — bisa di-install di Android/iOS dari browser
- **Export Excel** 4 sheet dari halaman Histori
- **Print/PDF** laporan harian langsung dari browser
- **Serial number** format `<kode5><yy><bulanA-L><seq6>` otomatis

---

*SHARP Production Tracker v3.0 · React 18 · Supabase · Vite · Tailwind CSS*
