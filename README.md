# Pharos

**Pharos is a hackathon demo, not a service:** a Solana token due-diligence agent that gives plain-language verdicts from live CoinGecko data and on-chain evidence — built with limited resources and maximum effort. No wallet, no trading, no financial advice.

**Pharos** adalah agen riset token Solana untuk hackathon **Long Tail** (CoinGecko API × Superteam),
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

Video demo: [demo-video.mp4](demo-video.mp4) (127 detik, narasi Bahasa Inggris, direkam dalam mode demo).

## Cara jalan

Butuh **Node.js 18+**. Tanpa `npm install` — hanya modul bawaan Node.

```bash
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

Jalur verifikasi dev-only: `COINGECKO_VIA_HELPER=1` membuat server memakai
helper konektor CoinGecko terdaftar (bukan fetch langsung) — kunci tidak
pernah transit di proses ini. Default mati; jalur judge (kunci env) tidak
berubah. Diuji `test/helper-bridge.test.mjs`.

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
- **GoPlus (suplemen, tanpa kunci):** `GET /api/v1/solana/token_security`
  menjawab dari VM pengembangan tanpa auth (terverifikasi 6 Des 2026) dan
  dipakai sebagai sumber kedua untuk flag mintable/freezable/metadata-mutable.
  Endpoint Solana GoPlus **tidak punya field honeypot**, jadi ia tidak pernah
  disajikan sebagai cek honeypot. Bila tidak menjawab, statusnya unknown.
  RPC tetap otoritatif untuk otoritas; GoPlus sepakat dengan RPC pada 19/19
  token eval.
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
Bila ada cek inti yang gagal (likuiditas/holder/otoritas/harga) tetapi tidak
semua, verdict selalu WASPADA: tidak pernah RISIKO RENDAH (lantai minimal)
maupun RISIKO TINGGI (dibatasi) dari data yang tidak lengkap. Bila **semua**
cek inti gagal: **TAK DIKETAHUI** — tidak pernah menebak. Bila CoinGecko
menandai `is_honeypot: yes`, verdict langsung RISIKO TINGGI. Nilai
`is_honeypot: unknown` (yang umum di Solana) tidak menambah skor, melainkan
ditulis di baris "yang tidak bisa diperiksa". Karena bobot bersifat diskret
dan tier-nya saling eksklusif, tidak semua skor dalam rentang tercapai
(mis. skor 19 atau 54 tidak pernah muncul); band tetap berlaku apa adanya.

Implementasi: `verdict.mjs` (`computeVerdict`, `buildConclusion`,
`buildMoneyFraming`, `detectAlerts`, `detectThresholdCross`). Mengubah bobot di kode tanpa mengubah
tabel di atas adalah bug — keduanya harus sama.

## Evaluasi (diukur 6 Des 2026 malam, data live asli)

19 token diperiksa lewat parser produksi (`live-check.mjs`) dengan respons
asli CoinGecko + Solana RPC + RugCheck + GoPlus. Alamat mint lengkap ada di
fixture pengembangan (`~/workspace/longtail/eval/fixtures-20261206/`, di luar
repo ini); tabel memakai nama + angka hasil parser. Distribusi verdict: 1
RISIKO RENDAH, 11 WASPADA, 7 RISIKO TINGGI. Tidak ada cek inti yang gagal pada
19 token ini (semua sumber menjawab, termasuk RPC).

| Token | Likuiditas | 10 holder | Mint | Harga 24j | Umur pool | Verdict (skor) |
|---|---|---|---|---|---|---|
| Bonk | $188.704 | 40,8% | dicabut | +15,9% | 219 hari | WASPADA (30) |
| Jupiter | $1.471.174 | 64,7% | dicabut | +21,9% | 992 hari | WASPADA (30) |
| dogwifhat | $3.652.597 | 44,9% | dicabut | +23,4% | 1111 hari | WASPADA (20) |
| Raydium | $5.477.991 | 82,9% | dicabut | +24,0% | 219 hari | WASPADA (30) |
| Orca | $604.619 | 62,2% | aktif | +13,1% | 852 hari | RISIKO TINGGI (70) |
| Render Token \*\* | $0,08 | 100,0% | aktif | +0,0% | — | RISIKO TINGGI (115) |
| BOOK OF MEME | $8.397.745 | 69,9% | dicabut | +19,2% | 219 hari | WASPADA (30) |
| cat in a dogs world | $5.554.981 | 77,4% | dicabut | +17,4% | 985 hari | WASPADA (30) |
| Fartcoin | $3.806.893 | 29,9% | dicabut | +21,9% | 779 hari | RISIKO RENDAH (10) |
| GIGACHAD | $964.790 | 38,0% | dicabut | +15,1% | 219 hari | WASPADA (20) |
| The Wendy's Company \* | $73.040 | 68,4% | aktif | −0,8% | 86 hari | RISIKO TINGGI (105) |
| OFFICIAL TRUMP | $3.209.917 | 88,1% | dicabut | +9,2% | 687 hari | WASPADA (30) |
| Pudgy Penguins | $1.953.269 | 42,8% | dicabut | +10,2% | 219 hari | WASPADA (20) |
| Pyth Network | $259.636 | 45,7% | dicabut | +15,1% | 1032 hari | WASPADA (30) |
| JITO | $501.891 | 49,5% | dicabut | +12,0% | 219 hari | WASPADA (20) |
| Helium Network Token | $194.576 | 28,3% | aktif | +11,9% | 1323 hari | RISIKO TINGGI (60) |
| Tensor | $21.934 | 75,0% | aktif | +3,2% | 620 hari | RISIKO TINGGI (100) |
| Drift | $7.100 | 53,5% | dicabut | +13,2% | 935 hari | RISIKO TINGGI (60) |
| OFFICIAL TRUMP † | $0 | 100,0% | dicabut | +0,0% | — | RISIKO TINGGI (60) |

Catatan jujur:

- \* **"WEN" hasil pencarian adalah tokenized security** (saham Wendy's dari
  Backpack Securities), BUKAN meme coin WEN. Namanya tampil apa adanya dari
  data CoinGecko; inilah alasan aplikasi selalu menampilkan daftar calon +
  layar konfirmasi alamat lengkap sebelum meneliti.
- \*\* **Render Token: tidak ditemukan pool yang representatif** — angka
  likuiditas $0,08 berasal dari reserve tingkat token, bukan pool. Verdict
  didorong konsentrasi 100% + otoritas mint aktif. Sama untuk **OFFICIAL
  TRUMP †** (mint `3q7w…`, nama sama dengan TRUMP lain, mint berbeda,
  likuiditas $0, tanpa pool representatif) — kasus duplikat nama yang
  menunjukkan kenapa alamat lengkap wajib dikonfirmasi.
- **dogwifhat pada eval ini adalah token aslinya** (umur pool 1.111 hari),
  berbeda dari hasil pencarian "WIF" pada eval pagi 6 Des yang kemungkinan
  copycat (12 holder, harga −100%).
- Konsentrasi 100% pada Render/TRUMP † berarti satu holder dominan menurut
  CoinGecko. Konsentrasi saja bukan bukti rug; memo hanya menyatakan "perlu
  diwaspadai".
- Otoritas mint Orca/Helium **aktif** menurut RPC — kemungkinan dikontrol
  governance. Rules tetap menghitungnya sebagai risiko; memo menampilkannya
  apa adanya.
- **GoPlus sepakat dengan RPC pada 19/19 token** untuk otoritas mint/freeze
  (termasuk 5 token yang otoritasnya aktif). **Status honeypot `unknown` pada
  19/19 token** — CoinGecko tidak memastikannya untuk Solana, dan endpoint
  Solana GoPlus tidak punya field honeypot.
- Set evaluasi masih kecil (n=19) dan condong ke token besar/likuid — verdict
  rules belum divalidasi pada token baru berisiko tinggi yang menjadi target
  utama produk ini.

## Fitur

- **Chat-first.** Input alamat mint / link DexScreener, pump.fun, Solscan,
  atau explorer / nama-ticker. Nama/ticker tidak pernah diteliti langsung:
  tampilkan daftar calon (maks 5, urut verifikasi → likuiditas → umur pool →
  holder), lalu layar konfirmasi alamat **lengkap** + link explorer + tombol
  "Ya, token ini" / "Bukan, cari lagi". Token tak terindeks/bonding-curve
  dinyatakan batasnya (status "tidak ada hasil").
- **Layar bekerja 5 langkah**, masing-masing dengan ringkasan + link data.
- **Memo (gaya laporan):** logo koin (dari CoinGecko, huruf awal bila tidak
  ada), badge verdict + skor/100 + batang skor, nama + alamat lengkap,
  tepat 4 statistik berurutan tetap (Likuiditas USD · 10 holder terbesar % ·
  Otoritas mint · Harga 24 jam %) masing-masing berlink sumber, framing uang
  (Rp100 ribu) hanya bila data harga ada, grafik harga 24 jam/7 hari (mode
  live, best-effort), baris bukti ringkas yang bisa dibuka (ledger lengkap
  tetap di layar Bukti), kesimpulan 2–3 kalimat, baris "yang tidak bisa
  diperiksa", 3 baris bawah "Riwayat & pengingat" (riwayat pemeriksaan
  token ini, status pantauan + ambang, peringatan belum dibaca —
  masing-masing tautan ke layarnya), footer atribusi. Leni tetap di memo, ekspresi mengikuti verdict.
- **Maskot Leni:** wajah Leni (tanpa mulut) di sapaan beranda (netral) dan
  di memo (ekspresi mengikuti verdict: senang / lirik / tegak), dengan animasi
  mengambang + berkedip (hanya transform, nonaktif bila prefers-reduced-motion).
- **Bukti:** ledger nilai + sumber + waktu + link, kotak ketidaksepakatan
  sumber (RPC menang untuk otoritas), rincian skor, sumber kedua GoPlus
  (otoritas + metadata, tanpa field honeypot), dan 4 lapis pemeriksaan
  honeypot mode live: simulasi jual (eksekusi simulasi, bukan kuote),
  fee transfer, riwayat jual pool, dan kontrol transfer (ekstensi
  on-chain: hook/delegasi/jeda/non-transferable).
- **Lihat di platform lain:** di memo dan layar konfirmasi, tautan langsung ke
  halaman koinnya di DexScreener dan Birdeye (tab baru). Tautan diberi label
  jujur: bukan data trending milik aplikasi.
- **Jelaskan:** penulisan ulang sederhana + analogi dari template.
- **Bandingkan:** 3 token sejenis, 4 metrik sama berurutan sama.
- **Riwayat:** kartu per pemeriksaan + diff "apa yang berubah".
- **Pantauan:** daftar pantau + cek tiap 15 menit + log peringatan. Pemicu:
  verdict memburuk, likuiditas −50%, holder besar/creator menjual (konsentrasi
  turun ≥10 poin), otoritas berubah, dan **harga melewati ambang kustom**
  (pengguna mengisi satu ambang USD per token, di memo atau di pantauan;
  dievaluasi tiap pemeriksaan ulang + "Periksa semua sekarang", tanpa
  duplikat). Tiap peringatan membawa apa yang berubah + angka sebelum/sesudah
  + link sumber + waktu, tanpa duplikat (kunci dedup per alamat+jenis+angka).
  Channel Telegram **sengaja dicoret** atas keputusan Kang 6 Des 2026 — tidak
  dibuat (lihat Batasan).
- **Status wajib:** total gagal → TAK DIKETAHUI; sebagian gagal → memo dengan
  baris gagal; tidak ada hasil → layar khusus; pantauan kosong → status kosong.
- **Pengaturan** (layar `#/pengaturan`, dari panel geser): pilihan bahasa
  tampilan Indonesia/Inggris (tersimpan di `localStorage` perangkat, langsung
  berlaku); tombol peringatan otomatis on/off — bila nonaktif, pantauan
  otomatis tidak menulis peringatan baru, tapi harga dan pantauan tetap
  diperbarui dan periksa manual tidak berubah; interval pantauan 5/15/30/60
  menit (tersimpan di server, berlaku di mode live); hapus semua pantauan
  (dengan konfirmasi; peringatan dan riwayat tidak ikut terhapus); mode data;
  hapus riwayat; tentang. Semua label/kontrol bilingual.

Penyimpanan (mode live): riwayat, pantauan, log peringatan, dan **pengaturan
peringatan/interval** disimpan di `data.json` di folder aplikasi (ditutupi
`.gitignore`, tidak ikut repo). Di mode demo semua state hanya di memori.
Pemantauan berhenti bila aplikasi dimatikan — tidak ada server yang selalu
jalan.

## Batasan (jujur)

1. **Honeypot tidak bisa dipastikan** dari data CoinGecko untuk Solana
   (`is_honeypot` umumnya `unknown`; megafilter `no_honeypot` tidak didukung
   untuk Solana). Endpoint Solana GoPlus juga **tidak punya field honeypot**
   — ia hanya memberi flag otoritas/metadata. Karena itu mode live memakai
   **4 lapis pemeriksaan, semuanya best-effort dan tidak mengubah skor**:
   (a) **simulasi jual** — transaksi jual dari Jupiter Ultra atas nama
   holder asli dieksekusi simulasi di RPC (`simulateTransaction`,
   `sigVerify: false`): tanpa kunci, tanpa tanda tangan, tanpa broadcast;
   transaksi hanya dibaca untuk simulasi, tidak pernah ditandatangani;
   bila satu holder tidak bisa dipakai (mis. saldo SOL kurang untuk fee),
   dicoba holder berikutnya; (b) **fee transfer** Token-2022 dari
   RugCheck/RPC; (c) **riwayat jual pool** dari endpoint publik
   GeckoTerminal; (d) **kontrol transfer** — ekstensi on-chain yang bisa
   memblokir jual (transfer hook, delegasi permanen, pausable,
   non-transferable) dari ekstensi RPC + RugCheck + GoPlus; token SPL
   klasik tidak punya ekstensi dari konstruksinya. Bila CoinGecko tidak
   menjawab (kunci mati), lapis (a) tidak dapat berjalan karena daftar
   holder berasal dari CoinGecko — lapis (b)–(d) tetap berjalan dari
   sumber publik, dan memo menyatakan simulasi tidak tersedia dengan
   jujur. Baris bukti ringkas di
   memo berupa tombol lipat **Bukti** (ketuk untuk detail sumber); tombol
   **Trading** cukup satu per layar (di aksi kartu chat / aksi memo,
   tautan luar ke halaman token di DexScreener, tab baru; aplikasi
   sendiri tidak trading). Simulasi yang berhasil hanya membuktikan token bisa
   dijual saat pemeriksaan itu, untuk jumlah yang diuji — aturan masih
   bisa diubah pemilik sesudahnya. Simulasi yang gagal atau tidak dapat
   dijalankan **bukan vonis honeypot**. Aplikasi tidak pernah mengklaim
   token "bukan honeypot", dan tidak pernah mengklaim "2 cek honeypot
   independen".
2. **Bundled/insider, riwayat creator, dan LP burn/lock** tidak tersedia
   lengkap dari sumber yang dipakai; yang tidak tersedia ditulis, bukan dikarang.
3. **RugCheck adalah suplemen best-effort** — boleh gagal; kegagalannya tidak
   menggagalkan pemeriksaan.
4. **Kuote Jupiter: v6 tidak menjawab dari VM pengembangan, Ultra menjawab.**
   Diuji 6 Des 2026 malam, `curl` (empty reply) maupun `fetch` Node ke
   `quote-api.jup.ag/v6` gagal. **Alternatif terverifikasi 7 Des 2026:
   Jupiter Ultra `api.jup.ag/ultra/v1/order` menjawab tanpa kunci** (kuote
   1.000 BONK → 30.692 lamport, dampak harga 0,003%; 5 panggilan berurutan
   semua 200; mint tak dikenal ditolak bersih 400). Server mencoba Ultra
   dulu, v6 sebagai cadangan; hanya field kuote yang diambil — field
   `transaction` tidak pernah dibaca/diteruskan, jadi tidak ada jalur
   eksekusi. Bila kedua jalur tidak menjawab, baris simulasi jual menyatakan
   tidak tersedia dengan jujur, ditambah perkiraan aritmetika dari harga
   CoinGecko (diberi label jelas: bukan kuote, tidak membuktikan token bisa
   dijual). Di mode demo kuote tidak diminta (data contoh). Catatan:
   larangan baca `transaction` di atas berlaku untuk jalur kuote; jalur
   simulasi jual (butir 1) membaca field itu semata untuk simulasi lokal
   dan tidak pernah menandatangani atau meneruskannya.
5. **Kunci Analyst gratis berakhir 31 Des 2026.** Setelah itu mode live butuh
   kunci berbayar atau kembali ke mode demo.
6. **Evaluasi n=19** — verdict rules belum divalidasi pada sampel besar,
   dan sampel ini condong ke token besar/likuid.
7. **Tidak ada LLM.** Semua teks penjelasan berasal dari template deterministik
   berbasis sinyal. Ini disengaja: tanpa kunci LLM, penjelasan tetap konsisten
   dan dapat diaudit.
8. **Telegram/Discord sengaja tidak dibuat** — Kang mencoret Telegram
   6 Des 2026. Peringatan hanya di dalam aplikasi; pantauan berhenti bila
   aplikasi dimatikan. Tidak ada data yang dikirim ke Discord.
9. **Grafik harga (mode live)** dari OHLCV CoinGecko Pro per pool,
   best-effort; bila tidak menjawab, memo menulis "tidak tersedia" dengan
   jujur. Mode demo tidak punya chart. Grafik bukan rekomendasi.
9. **Tautan platform (diperiksa 7 Des 2026).** DexScreener memakai pola
   `dexscreener.com/solana/<mint>` — benar; dari VM halaman ini kena tembok
   bot Cloudflare, jadi tampilan akhirnya tetap perlu dicek di browser HP.
   Birdeye memakai pola **baru** `birdeyeterminal.com/solana/token/<mint>`
   (pola lama `birdeye.so/token/<mint>?chain=solana` mengembalikan "Page
   Not Found"; `birdeye.so/solana/token/<mint>` me-redirect 308 ke domain
   baru). Aplikasi memakai pola baru.
10. **GoPlus dan alamat demo (diperiksa 7 Des 2026).** Alamat BONK demo
    benar (32-byte, GoPlus mengembalikan code 1 untuk alamat lengkapnya).
    Code 7013 "Address format error" yang sempat terlihat berasal dari
    alamat yang terpotong satu segmen (41 karakter, 30 byte) — bukan dari
    alamat demo. Mint buruk/unknown ditangani sebagai baris suplemen
    "unknown", bukan tebakan.
11. **QA** — 45 unit test fungsi murni + parser (`test/verdict.test.mjs`,
    jalankan `node --test` atau `npm test`, tanpa dependensi). Riwayat
    perbaikan 7 Des 2026: tombol "Hapus ambang" di kartu ambang memo (sebelumnya
    hapus hanya dari pantauan); kesimpulan kini menyebut cek inti yang gagal
    bila verdict dihitung dari data sebagian; posisi badge peringatan di nav
    bawah digeser agar tidak menutupi label; placeholder input ambang
    dipendekkan agar tidak terpotong. Tidak ada fitur baru, desain dan Leni
    tidak disentuh.
12. **Bahasa: prosa server dwibahasa.** Pilihan bahasa di Pengaturan
    (dan deteksi dari ketikan) dikirim ke server lewat header
    `Accept-Language`; kesimpulan memo, alasan skor, framing uang, baris
    "yang tidak bisa diperiksa", detail peringatan, teks penjelasan
    sederhana, alasan kuote, dan label tanggal disajikan dalam bahasa UI
    yang aktif — termasuk peringatan yang sudah tersimpan, yang disimpan
    sebagai data mentah (jenis + angka) dan teksnya dibuat saat
    disajikan. Data contoh mode demo tetap berbahasa Indonesia di
    sumbernya dan diterjemahkan saat disajikan, sehingga mode Indonesia
    byte-identik dengan sebelumnya.
    Nilai bukti mentah (nama kontrol, label sumber) dipetakan di sisi
    klien seperti sebelumnya.
13. **Gate peringatan dan interval pantauan belum terbukti end-to-end.**
    Endpoint `/api/settings`, penyimpanan state, gate di jalur pantauan
    otomatis, dan penjadwalan ulang timer sudah diverifikasi lewat
    endpoint dan pembacaan kode, tetapi pantauan otomatis hanya berjalan
    di mode live — pembuktian bahwa toggle benar-benar menghentikan
    peringatan baru dan interval baru benar-benar dipakai timer butuh
    live run dengan kunci CoinGecko (langkah Kang), dan belum dilakukan.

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
server.mjs        # server HTTP Node stdlib: static + proxy /api/*
server-i18n.mjs   # tabel prosa server ID/EN + pemformat tanggal/angka per bahasa
live-check.mjs    # parsing respons live -> sinyal + evidence (teruji fixture)
verdict.mjs       # mesin verdict deterministik + template penjelasan + alert
demo-data.mjs     # snapshot mode demo (ditandai Recorded)
public/
  index.html      # shell + filter kaca cair (SVG displacement)
  styles.css      # CSS tulis tangan, palet Mint, nol request eksternal
  app.js          # SPA hash-routing: chat, calon, konfirmasi, memo, bukti, ...
  logo.png        # logo Pharos — lingkaran Mint Dalam, huruf P gradien mint
screenshots/      # tangkapan layar dari APLIKASI YANG BERJALAN (mode demo)
.env.example      # contoh konfigurasi, tanpa kunci asli
.gitignore        # menutupi .env dan data.json
```

## Troubleshooting

- **Selalu mode demo:** `COINGECKO_API_KEY` belum disetel di `.env`, atau
  server dijalankan dari folder lain. Jalankan dari folder repo (tempat
  `server.mjs` berada).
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
