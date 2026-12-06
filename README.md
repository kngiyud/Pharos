# Agen Riset Token

Agen riset token Solana untuk hackathon **Long Tail** (CoinGecko API × Superteam),
track **AI Agents**. Dibangun Desember 2026.

Pengguna menempel alamat mint, link pool/explorer, atau nama/ticker token.
Agen memeriksa likuiditas, konsentrasi holder, otoritas mint/freeze, dan harga
24 jam — lalu menulis **memo berbahasa Indonesia sederhana**, dengan setiap angka
berlink ke sumbernya. Agen juga bisa **memantau** token dan mencatat peringatan
bila kondisinya memburuk.

**Bukan saran finansial. Tidak ada koneksi dompet, tidak ada signing, tidak ada
eksekusi trading.** Agen hanya membaca data publik dan menghitung verdict dari
rules yang dipublikasikan di bawah.

![Beranda chat](screenshots/01-beranda.png)
![Daftar calon](screenshots/02-calon.png)
![Memo riset](screenshots/03-memo.png)
![Ledger bukti](screenshots/04-bukti.png)

Video demo: [demo-video.mp4](demo-video.mp4) (103 detik, caption Bahasa Indonesia, direkam dalam mode demo).

## Cara jalan

Butuh **Node.js 18+**. Tanpa `npm install` — hanya modul bawaan Node.

```bash
cd app
node server.mjs
```

Buka http://localhost:3000. Port bisa diubah lewat environment `PORT`.

### Mode demo (nol setup)

Tanpa kunci API, aplikasi jalan dalam **mode demo**: semua data adalah contoh
tetap yang ditandai **Recorded** di UI, dan responsnya deterministik (input sama
→ memo sama persis). Semua layar bisa dicoba tanpa setup apa pun. Data pantauan
dan riwayat demo kembali ke contoh awal setiap aplikasi di-restart.

### Mode live (dengan kunci CoinGecko)

1. Salin `.env.example` menjadi `.env`.
2. Isi `COINGECKO_API_KEY` dengan kunci **CoinGecko Analyst** dari vault
   (didapat lewat form klaim Long Tail, gratis s.d. 31 Des 2026).
3. Jalankan `node server.mjs` seperti biasa.

**Kunci tidak pernah ditulis di repo.** `.env` ditutupi `.gitignore`, kunci hanya
dibaca server dari environment, tidak pernah dikirim ke browser, tidak pernah
di-log, dan dijaga agar tidak bocor ke respons API. Bila kunci salah atau host
salah, CoinGecko menjawab 401/403 dan aplikasi menampilkan kegagalan dengan
jujur (lihat "Batasan" di bawah).

## How CoinGecko API is used

All CoinGecko calls are made **server-side only**, through a path allowlist, with
the key sent as the `x-cg-pro-api-key` header to `pro-api.coingecko.com`. The
browser only calls this server's own `/api/*` endpoints and never sees the key.

| Feature | Endpoint |
|---|---|
| Find candidates by name/ticker | `GET /onchain/search/pools?query=&network=solana` |
| Token identity, authority fields, holders, honeypot flag | `GET /onchain/networks/solana/tokens/{mint}/info` |
| Price, reserve, volume | `GET /onchain/networks/solana/tokens/{mint}` |
| Top holders (top-10 share) | `GET /onchain/networks/solana/tokens/{mint}/top_holders` |
| Pool detail (reserve, age, locked liquidity) | `GET /onchain/networks/solana/pools/{pool}` |
| Price + 24h change (up to 100 addresses on Analyst+) | `GET /onchain/simple/networks/solana/token_price/{mint}` |
| Comparable tokens (same category, then top pools) | `GET /onchain/categories/{id}/pools`, `GET /onchain/pools/megafilter` |

Pool search uses the token **symbol/name**, not the mint address: searching by
mint address returns zero pools (verified 6 Dec 2026). Results are filtered by
`relationships.base_token.data.id == solana_<mint>` so similarly-named tokens
never leak into the wrong check.

Limits (Analyst plan, free until 31 Dec 2026): 500k calls/month, 500 RPM.
The app makes ~7 calls per check and caches nothing across restarts. Attribution
"Data by CoinGecko API" appears on every memo, evidence row, and the footer.

## How Solana is used

- **Network:** Solana mainnet-beta, addressed as `solana` in CoinGecko onchain
  endpoints and `https://api.mainnet-beta.solana.com` for RPC.
- **Authority source of truth:** `getAccountInfo` with `jsonParsed` encoding.
  `mintAuthority`/`freezeAuthority` from the RPC **override** CoinGecko's
  `mint_authority`/`freeze_authority` fields when they disagree; the disagreement
  is shown in the memo as a conflict box. A `null` authority on-chain means
  revoked.
- **Token-2022 extensions** (if any) are listed from the same RPC response.
- **No wallet, no signing, no transactions.** The app never asks for a wallet
  connection and never builds or sends a transaction. The optional sell
  simulation is a read-only Jupiter quote (best-effort, see Limits).

## Aturan verdict (deterministik, tanpa LLM)

Verdict dihitung dari rules + bobot di bawah — **bukan** dari model bahasa.
Penjelasan "sederhana" dibuat dari template berbasis sinyal yang sama, dan README
ini menyatakan itu dengan jujur: tidak ada panggilan LLM di aplikasi ini.

| Sinyal | Bobot |
|---|---|
| Otoritas mint masih aktif | +40 |
| Otoritas mint tidak dapat dipastikan | +15 |
| Otoritas freeze masih aktif | +15 |
| Otoritas freeze tidak dapat dipastikan | +5 |
| Likuiditas < $25.000 | +30 |
| Likuiditas $25.000–$100.000 | +20 |
| Likuiditas $100.000–$500.000 | +10 |
| 10 holder terbesar > 50% | +30 |
| 10 holder terbesar 35–50% | +20 |
| 10 holder terbesar 25–35% | +10 |
| Umur pool < 1 hari | +10 |
| Umur pool 1–7 hari | +5 |
| Harga jatuh > 50% dalam 24 jam | +5 |

**Batas:** 0–19 = RISIKO RENDAH, 20–54 = WASPADA, 55+ = RISIKO TINGGI.
Bila ada cek inti yang gagal (likuiditas/holder/otoritas/harga), verdict
dibatasi maksimal WASPADA. Bila **semua** cek inti gagal: **TAK DIKETAHUI** —
tidak pernah menebak. Bila CoinGecko menandai `is_honeypot: yes`, verdict
langsung RISIKO TINGGI. Nilai `is_honeypot: unknown` (yang umum di Solana)
tidak menambah skor, melainkan ditulis di baris "yang tidak bisa diperiksa".

Implementasi: `verdict.mjs` (`computeVerdict`, `buildConclusion`,
`buildMoneyFraming`, `detectAlerts`). Mengubah bobot di kode tanpa mengubah
tabel di atas adalah bug — keduanya harus sama.

## Evaluasi (diukur 6 Des 2026, data live asli)

Enam token diperiksa lewat parser produksi (`live-check.mjs`) dengan respons
asli CoinGecko + Solana RPC + RugCheck. Alamat mint lengkap ada di log
pengembangan; tabel memakai potongan alamat.

| Token | Likuiditas | 10 holder | Mint | Harga 24j | Umur pool | Verdict (skor) |
|---|---|---|---|---|---|---|
| Bonk | $184.912 | 40,8% | dicabut | +10,8% | 219 hari | WASPADA (30) |
| Jupiter | $1.435.147 | 64,7% | dicabut | +18,5% | 992 hari | WASPADA (30) |
| WIF \* | $250.794 | 85,5% | dicabut | −100,0% | 0 hari | RISIKO TINGGI (55) |
| Raydium | $2.102.596.121 | 100,0% | dicabut | +0,0% | 71 hari | WASPADA (30) |
| Orca | $597.228 | 62,2% | **aktif** | +10,5% | 852 hari | RISIKO TINGGI (70) |
| POPCAT | $212.324.065 | 100,0% | dicabut | −0,1% | 195 hari | WASPADA (30) |

Catatan jujur:

- \* **WIF** adalah token hasil pencarian CoinGecko untuk "WIF" (12 holder,
  harga −100%): kemungkinan besar **copycat**, bukan dogwifhat yang terkenal.
  Identitasnya tidak terverifikasi independen — inilah alasan aplikasi selalu
  menampilkan daftar calon + layar konfirmasi alamat lengkap sebelum meneliti.
- Konsentrasi 100% pada Raydium/POPCAT berarti satu holder dominan (±99,9%)
  menurut CoinGecko — biasanya vault/kontrak atau dompet bursa. Konsentrasi
  saja bukan bukti rug; memo hanya menyatakan "perlu diwaspadai".
- Otoritas mint Orca **aktif** menurut RPC — kemungkinan dikontrol governance.
  Rules tetap menghitungnya sebagai risiko; memo menampilkannya apa adanya.
- Set evaluasi kecil (n=6). Sebelum mengklaim akurasi umum, evaluasi harus
  diperluas — lihat `RESEARCH-MENDALAM.md` §7 di folder induk untuk rencana
  eval 40 kasus.

## Fitur

- **Chat-first.** Input alamat mint / link DexScreener, pump.fun, Solscan,
  atau explorer / nama-ticker. Nama/ticker tidak pernah diteliti langsung:
  tampilkan daftar calon (maks 5, urut verifikasi → likuiditas → umur pool →
  holder), lalu layar konfirmasi alamat **lengkap** + link explorer + tombol
  "Ya, token ini" / "Bukan, cari lagi". Token tak terindeks/bonding-curve
  dinyatakan batasnya (status "tidak ada hasil").
- **Layar bekerja 5 langkah**, masing-masing dengan ringkasan + link data.
- **Memo:** badge verdict, nama + alamat lengkap, tepat 4 statistik berurutan
  tetap (Likuiditas USD · 10 holder terbesar % · Otoritas mint · Harga 24 jam %)
  masing-masing berlink sumber, kesimpulan 2–3 kalimat, framing uang
  (Rp100 ribu) hanya bila data harga ada, baris "yang tidak bisa diperiksa",
  footer atribusi.
- **Maskot Leni:** wajah Leni (tanpa mulut) di sapaan beranda (netral) dan
  di memo (ekspresi mengikuti verdict: senang / lirik / tegak), dengan animasi
  mengambang + berkedip (hanya transform, nonaktif bila prefers-reduced-motion).
- **Bukti:** ledger nilai + sumber + waktu + link, kotak ketidaksepakatan
  sumber (RPC menang untuk otoritas), rincian skor, dan simulasi jual.
- **Jelaskan:** penulisan ulang sederhana + analogi dari template.
- **Bandingkan:** 3 token sejenis, 4 metrik sama berurutan sama.
- **Riwayat:** kartu per pemeriksaan + diff "apa yang berubah".
- **Pantauan:** daftar pantau + cek tiap 15 menit + log peringatan. Pemicu:
  verdict memburuk, likuiditas −50%, holder besar/creator menjual (konsentrasi
  turun ≥10 poin), otoritas berubah. Tiap peringatan membawa apa yang berubah +
  angka sebelum/sesudah + link sumber + waktu, tanpa duplikat (kunci
  dedup per alamat+jenis+angka). Ambang harga kustom dan channel Telegram
  belum diimplementasikan (lihat Batasan).
- **Status wajib:** total gagal → TAK DIKETAHUI; sebagian gagal → memo dengan
  baris gagal; tidak ada hasil → layar khusus; pantauan kosong → status kosong.

Penyimpanan (mode live): riwayat, pantauan, dan log peringatan disimpan di
`data.json` di folder aplikasi (ditutupi `.gitignore`, tidak ikut repo).
Pemantauan berhenti bila aplikasi dimatikan — tidak ada server yang selalu
jalan.

## Batasan (jujur)

1. **Honeypot tidak bisa dipastikan** dari data CoinGecko untuk Solana
   (`is_honeypot` umumnya `unknown`; megafilter `no_honeypot` tidak didukung
   untuk Solana). Aplikasi tidak pernah mengklaim token "bukan honeypot".
2. **Bundled/insider, riwayat creator, dan LP burn/lock** tidak tersedia
   lengkap dari sumber yang dipakai; yang tidak tersedia ditulis, bukan dikarang.
3. **RugCheck adalah suplemen best-effort** — boleh gagal; kegagalannya tidak
   menggagalkan pemeriksaan.
4. **Kuote Jupiter tidak terverifikasi dari VM pengembangan** (endpoint tidak
   menjawab dari jaringan itu; `curl` maupun `fetch` gagal). Di jaringan juri
   kuote mungkin bekerja; bila tidak, baris simulasi jual menyatakan tidak
   tersedia dengan jujur. Tidak ada eksekusi dalam kondisi apa pun.
5. **Kunci Analyst gratis berakhir 31 Des 2026.** Setelah itu mode live butuh
   kunci berbayar atau kembali ke mode demo.
6. **Evaluasi kecil (n=6)** — verdict rules belum divalidasi pada sampel besar.
7. **Tidak ada LLM.** Semua teks penjelasan berasal dari template deterministik
   berbasis sinyal. Ini disengaja: tanpa kunci LLM, penjelasan tetap konsisten
   dan dapat diaudit.
8. **Telegram/Discord opsional belum ada** — peringatan hanya di dalam aplikasi.

## Keamanan

- Kunci API hanya dari environment, hanya dipakai server, hanya ke host
  `pro-api.coingecko.com`, hanya path yang di-allowlist (`server.mjs` →
  `cgGet`). Respons API diperiksa agar tidak mengandung nilai kunci sebelum
  dikirim (`sendJson`).
- Tidak ada dependensi npm — tidak ada supply chain pihak ketiga. Satu-satunya
  aset non-kode adalah logo SVG dan peta displacement kaca (dibuat sekali dari
  generator liquid-glass, disematkan sebagai data URI di `index.html`).
- Tidak ada telemetri, tidak ada cookie pelacak, tidak ada request eksternal
  dari browser.

## Struktur file

```
app/
  server.mjs        # server HTTP Node stdlib: static + proxy /api/*
  live-check.mjs    # parsing respons live -> sinyal + evidence (teruji fixture)
  verdict.mjs       # mesin verdict deterministik + template penjelasan + alert
  demo-data.mjs     # snapshot mode demo (ditandai Recorded)
  public/
    index.html      # shell + filter kaca cair (SVG displacement)
    styles.css      # CSS tulis tangan, palet Mint, nol request eksternal
    app.js          # SPA hash-routing: chat, calon, konfirmasi, memo, bukti, ...
    logo.svg        # logo R1 "Cincin Vonis"
  screenshots/      # tangkapan layar dari APLIKASI YANG BERJALAN (mode demo)
  .env.example      # contoh konfigurasi, tanpa kunci asli
  .gitignore        # menutupi .env dan data.json
```

## Troubleshooting

- **Selalu mode demo:** `COINGECKO_API_KEY` belum disetel di `.env`, atau
  server dijalankan dari folder lain. Jalankan dari folder `app/`.
- **401 dari CoinGecko:** kunci salah, atau kunci Demo dipakai ke host Pro.
  Kunci Analyst memakai host `pro-api.coingecko.com` + header
  `x-cg-pro-api-key`. Jangan pakai kunci Demo di host Pro (error 10011).
- **429:** batas 500 RPM (Analyst) terlampaui — tunggu sebentar; aplikasi
  menampilkan kegagalan per cek, bukan crash.
- **Port sudah dipakai:** jalankan dengan `PORT=3001 node server.mjs`.
- **Di belakang proxy:** Node 18+ membaca proxy dari environment bila
  `NODE_USE_ENV_PROXY=1` disetel. Di jaringan normal tidak diperlukan.

---

Data by CoinGecko API. Verdict dihitung agen dari data di atas, bukan dari
CoinGecko. Dibangun untuk Long Tail: AI Agents with CoinGecko Data
(CoinGecko API × Superteam), Desember 2026.
