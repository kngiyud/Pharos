/* Pharos — frontend. Nol request eksternal: hanya memanggil /api/* server sendiri. */
'use strict';
const $ = (s, r) => (r || document).querySelector(s);
const view = $('#view');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Logo koin via /api/logo (same-origin). Huruf di bawahnya tetap tampil bila
// imageUrl kosong atau gambar gagal dimuat (onerror menghapus <img>-nya).
const logoImgHTML = (imageUrl, name) => imageUrl
  ? '<img src="/api/logo?u=' + encodeURIComponent(imageUrl) + '" alt="Logo ' + esc(name) + '" onerror="this.remove()">'
  : '';
const fmtUSD = (n) => n === null || n === undefined ? '—' : '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 });
const fmtPct = (n) => n === null || n === undefined ? '—' : (n > 0 ? '+' : '') + Number(n).toFixed(1).replace('.', lang === 'en' ? '.' : ',') + '%';
// Pangsa statis (bukan perubahan): tanpa tanda '+'.
const fmtShare = (n) => n === null || n === undefined ? '—' : Number(n).toFixed(1).replace('.', lang === 'en' ? '.' : ',') + '%';
// Grup angka mengikuti bahasa UI (id-ID vs en-US).
const numLocale = () => (lang === 'en' ? 'en-US' : 'id-ID');
// Harga per token bisa sangat kecil: tampilkan angka berarti, bukan $0.
const fmtPrice = (n) => {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
  const v = Number(n);
  if (v >= 1000) return '$' + v.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (v >= 1) return '$' + v.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return '$' + v.toPrecision(3);
};
const shortAddr = (a) => a && a.length > 12 ? a.slice(0, 6) + '…' + a.slice(-4) : (a || '');
function holdersText(n) {
  const num = Number(n).toLocaleString(numLocale());
  if (Number(n) === 1) return t('memo.holderOne', { n: num });
  return t('memo.holders', { n: num });
}
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
/* Kamus bahasa. ATURAN KERAS: nilai `id` harus SAMA PERSIS dengan string
   Indonesia yang sudah ada — diekstrak, bukan ditulis ulang. `en` adalah
   terjemahan setia. Prosa yang dihasilkan server (detail peringatan, note
   /api/status, kesimpulan memo, baris penjelasan) tetap Bahasa Indonesia —
   lihat README bagian Batasan. */
const I18N_ID = {
  'shell.title': 'Pharos — Token Research Agent',
  'shell.brand': 'Pharos',
  'shell.close': 'Tutup',
  'shell.menu': 'MENU',
  'shell.settingsSec': 'PENGATURAN',
  'shell.drawerFoot': 'Data by CoinGecko API · Bukan saran finansial.',
  'shell.footer': 'Data by CoinGecko API · Verdict dari agen, bukan CoinGecko · Bukan saran finansial. Tanpa dompet, tanpa eksekusi trading.',
  'shell.modeDemo': 'Mode demo',
  'shell.modeLive': 'Mode live',
  'shell.offline': 'Offline',
  'shell.drawerLiveTitle': 'Mode live',
  'shell.drawerLiveText': 'Data langsung dari CoinGecko Pro + Solana RPC + RugCheck.',
  'shell.drawerDemoTitle': 'Mode demo',
  'shell.drawerDemoText': 'Data contoh yang ditandai Recorded.',
  'shell.language': 'Bahasa',
  'nav.home': 'Beranda',
  'nav.watch': 'Pantauan',
  'nav.history': 'Riwayat',
  'nav.alerts': 'Peringatan',
  'nav.settings': 'Pengaturan',
  'verdict.LOW': 'RISIKO RENDAH',
  'verdict.WATCH': 'WASPADA',
  'verdict.HIGH': 'RISIKO TINGGI',
  'verdict.UNKNOWN': 'TAK DIKETAHUI',
  'authority.active': 'Masih aktif',
  'authority.revoked': 'Dicabut',
  'authority.unknown': 'Tidak diketahui',
  'common.loading': 'Memuat…',
  'common.failed': 'Gagal: {msg}',
  'common.source': 'sumber ↗',
  'common.evidenceTag': 'Bukti',
  'unknown.title': 'Yang tidak bisa diperiksa:',
  'conflict.mintField': 'otoritas mint',
  'conflict.freezeField': 'otoritas freeze',
  'conflict.disagree': 'Sumber tidak sepakat soal {field}.',
  'conflict.rpcNote': 'CoinGecko: {cg} · Solana RPC: {rpc}. Agen memakai RPC sebagai otoritas. Periksa ulang sebelum memutuskan.',
  'platform.title': 'Lihat di platform lain',
  'platform.note': 'Tautan ke halaman koin ini di DexScreener dan Birdeye (bukan data trending aplikasi).',
  'chart.title': 'Grafik harga',
  'chart.unavailableDemo': 'Chart tidak tersedia di mode demo.',
  'chart.unavailableLive': 'Chart tidak tersedia — sumber tidak menjawab saat pemeriksaan ini.',
  'chart.tf24h': '24 jam',
  'chart.tf7d': '7 hari',
  'chart.checkedAt': 'Diperiksa {label}',
  'chart.recordedNote': 'Data contoh tercatat {label}',
  'chart.liveChart': 'Chart live ↗',
  'chart.changeUnavailable': 'perubahan tidak tersedia',
  'chart.per24h': '24 jam',
  'chart.per7d': '7 hari',
  'evidencePreview.title': 'Bukti ringkas',
  'evidencePreview.note': 'Ketuk Bukti untuk sumbernya. Lengkapnya di “Lihat bukti lengkap”.',
  'evidencePreview.unavailable': 'Tidak tersedia / gagal — ditulis jujur, bukan karangan.',
  'memo.pageTitle': 'Memo riset',
  'memo.score': 'skor {score}/100',
  'memo.scoreLegend': 'Skor 0–19 rendah · 20–54 waspada · 55+ risiko tinggi',
  'memo.poolChecked': 'Pool {dex} · diperiksa {label}',
  'memo.attr': 'Verdict dihitung agen dari data di atas, bukan dari CoinGecko.<br>Data by CoinGecko API · Skor {score} dari rules yang dipublikasikan di README.',
  'memo.holders': '{n} holder',
  'memo.holderOne': '{n} holder',
  'memo.poolAge': 'pool {n} hari',
  'memo.lpLocked': 'LP {pct} terkunci',
  'memo.explain': 'Jelaskan sederhana',
  'memo.evidence': 'Lihat bukti',
  'memo.compare': 'Bandingkan',
  'memo.watch': '+ Pantau token ini',
  'memo.recheck': 'Periksa ulang',
  'memo.trading': 'Trading ↗',
  'memo.solscan': 'Buka di Solscan ↗',
  'deskpanel.title': 'Laporan',
  'deskpanel.empty': 'Pilih token di chat — laporannya tampil di sini.',
  'deskpanel.checking': 'Memeriksa {name}…',
  'memo.fullMemo': 'Memo lengkap →',
  'memo.seeEvidence': 'Lihat bukti lengkap',
  'memo.explainSimple': 'Jelaskan lebih sederhana',
  'steps.1.label': 'Cari pool & harga',
  'steps.1.sum': 'Likuiditas, umur pool, dan harga 24 jam dari CoinGecko.',
  'steps.2.label': 'Periksa otoritas mint & freeze',
  'steps.2.sum': 'Solana RPC getAccountInfo — otoritatif untuk otoritas.',
  'steps.3.label': 'Hitung holder terbesar',
  'steps.3.sum': 'Distribusi 10 holder terbesar + jumlah holder.',
  'steps.4.label': 'Periksa suplemen',
  'steps.4.sum': 'RugCheck (best-effort) + status honeypot dari CoinGecko.',
  'steps.5.label': 'Hitung verdict',
  'steps.5.sum': 'Rules deterministik + bobot yang dipublikasikan.',
  'chat.greeting': 'Halo. Mau periksa token apa? Tulis namanya, atau tempel alamatnya. Aku yang periksa, kamu tinggal baca kesimpulannya.',
  'chat.demoNote': 'Mode demo: data contoh yang ditandai Recorded — contoh tetap, bukan data live.',
  'chat.example': 'Contoh: {name}',
  'chat.placeholder': 'Tulis nama token atau tempel alamat…',
  'chat.typeFirst': 'Tulis nama token atau tempel alamatnya dulu.',
  'chat.send': 'Kirim',
  'chat.searching': 'Mencari calon token untuk “{q}”…',
  'chat.searchFailed': 'Pencarian gagal: {msg}',
  'chat.searchFailedRetry': 'Coba lagi sebentar lagi.',
  'chat.waitCheck': 'Tunggu pemeriksaan selesai dulu.',
  'chat.checking': 'Aku periksa ya…',
  'chat.cancelled': 'Pemeriksaan dibatalkan.',
  'chat.checkFailed': 'Pemeriksaan gagal: {msg}',
  'chat.retry': 'Coba lagi',
  'chat.retryNote': 'Tempel alamat mint lengkap (32–44 karakter) dari Solscan atau halaman pool.',
  'chat.noResultsDefault': 'Token tidak ditemukan di indeks CoinGecko.',
  'chat.confirmTitle': 'Periksa alamat LENGKAP ini dulu.',
  'chat.verified': 'Terverifikasi CoinGecko',
  'candidates.bestNote': 'Paling meyakinkan',
  'chat.liquidity': 'Likuiditas {usd}',
  'chat.holdersUnknown': 'holder tidak diketahui',
  'chat.noGuess': 'Agen tidak menebak — alamat lengkap dicek dulu sebelum diperiksa.',
  'chat.scope': 'Aku khusus periksa token Solana, jadi aku tidak bisa jawab berita atau pertanyaan umum. Tulis nama token atau tempel alamatnya — aku periksa likuiditas, holder, otoritas, dan honeypot-nya, lalu aku kasih kesimpulannya.',
  'chat.noCandidates': 'Untuk “{q}”, aku tidak menemukan calon token yang cukup meyakinkan di indeks CoinGecko. Aku tidak menebak — tempel alamat mint lengkapnya ya.',
  'chat.foundCandidates': 'Aku menemukan beberapa calon untuk “{q}”. Pilih SATU — ketuk untuk melihat alamat lengkapnya dulu.',
  'chat.yes': 'Ya, token ini',
  'chat.no': 'Bukan, cari lagi',
  'chat.nope': 'Oke, tulis nama atau alamat lain ya.',
  'chat.whyTitle': 'Ini alasan verdictnya:',
  'chat.whyNone': 'Tidak ada faktor risiko yang terpicu — skor 0. Makanya verdictnya {label}.',
  'chat.whyTotal': 'Total skor {score}/100.',
  'chat.whyQ.LOW': 'Kenapa risikonya rendah?',
  'chat.whyQ.WATCH': 'Kenapa waspada?',
  'chat.whyQ.HIGH': 'Kenapa risiko tinggi?',
  'chat.whyQ.UNKNOWN': 'Kenapa tak diketahui?',
  'chat.whyQ.fallback': 'Kenapa verdictnya begini?',
  'chat.recheck': 'Periksa ulang {short}',
  'chat.cancel': 'Batalkan',
  'threshold.title': 'Ambang harga',
  'threshold.text': 'Bila harga melewati ambang saat pantauan diperiksa, peringatan masuk ke log. Harga saat ini: <b>{price}</b> per token.',
  'threshold.placeholder': 'Ambang USD, mis. 0.00002',
  'threshold.save': 'Simpan ambang',
  'threshold.remove': 'Hapus ambang',
  'threshold.below': ' Harga saat ini di bawah ambang.',
  'threshold.above': ' Harga saat ini di atas ambang.',
  'threshold.exact': ' Harga saat ini tepat di ambang.',
  'threshold.active': 'Ambang aktif: {t}.',
  'threshold.watchedSuffix': ' Token ini sudah dipantau.',
  'threshold.noThresholdWatched': 'Belum ada ambang. Token ini sudah dipantau.',
  'threshold.noThresholdUnwatched': 'Menyimpan ambang juga menambahkan token ini ke pantauan.',
  'threshold.deleted': 'Ambang dihapus.',
  'threshold.saved': 'Ambang disimpan.',
  'threshold.fillFirst': 'Isi dulu ambang harganya.',
  'threshold.deleteFailed': 'Gagal menghapus ambang.',
  'threshold.saveFailed': 'Gagal menyimpan ambang.',
  'memoFoot.title': 'Riwayat & pengingat',
  'memoFoot.failed': 'Tidak bisa dimuat saat ini.',
  'memoFoot.lastCheck': 'Terakhir {label} · skor {score}',
  'memoFoot.changes': ' · {n} perubahan',
  'memoFoot.firstCheck': 'Pemeriksaan ini yang pertama',
  'memoFoot.watched': 'Dipantau tiap {n} menit',
  'memoFoot.withThreshold': ' · ambang {t}',
  'memoFoot.noThreshold': ' · tanpa ambang',
  'memoFoot.notWatched': 'Belum dipantau',
  'memoFoot.unread': '{n} belum dibaca',
  'memoFoot.noUnread': 'Tidak ada yang belum dibaca',
  'memoFoot.history': 'Riwayat',
  'memoFoot.reminder': 'Pengingat',
  'memoFoot.alerts': 'Peringatan',
  'memo.alreadyWatched': 'Token ini sudah ada di pantauan.',
  'memo.addedWatch': 'Ditambahkan ke pantauan.',
  'evidence.title': 'Bukti',
  'evidence.lead': 'Di bawah ini semua pemeriksaan yang Mus lakukan, ditulis dengan bahasa sederhana. Yang gagal ditulis jujur. ',
  'evidence.score': 'Skor {score}/100',
  'evidence.allChecks': 'Semua pemeriksaan',
  'evidence.whyTitle': 'Kenapa verdictnya begini',
  'evidence.noRisk': 'Tidak ada faktor risiko yang terpicu — skor 0.',
  'evidence.totalScore': 'Total skor',
  'evidence.scoreFootnote': 'Skor 0–19 = risiko rendah, 20–54 = waspada, 55 ke atas = risiko tinggi. Kalau ada pemeriksaan inti yang gagal, verdict tidak pernah jadi risiko rendah.',
  'evidence.capped': ' Verdict pemeriksaan ini dibatasi di WASPADA karena ada cek yang gagal.',
  'evidence.floored': ' Verdict pemeriksaan ini dinaikkan ke WASPADA karena ada cek yang gagal.',
  'evidence.sellTest': 'Tes bisa dijual atau tidak',
  'evidence.sellTestLoading': 'Meminta kuote Jupiter (hanya kuote, tanpa eksekusi)…',
  'evidence.sellTestQuote': 'Tes jual (hanya perkiraan kuote, bukan jual sungguhan): menjual {amt} diperkirakan menerima <b>{out}</b> (dampak harga {pct}%{labels}).',
  'evidence.sellTestVia': ', lewat {labels}',
  'evidence.sellTestBaseUnits': '100.000.000 unit dasar',
  'evidence.sellTestEstimate': 'Perkiraan dari harga CoinGecko saat ini ({price} per token): {amount} {symbol} ≈ <b>{value}</b>. Ini hitungan aritmetika dari harga — bukan kuote Jupiter, dan tidak membuktikan token bisa dijual.',
  'evidence.sellTestUnavailable': 'Tidak tersedia saat ini.',
  'evidence.sellTestNoReason': 'Tidak tersedia.',
  'evidence.backToMemo': 'Kembali ke memo',
  'evidence.failedShort': 'Tidak tersedia / gagal',
  'explain.title': 'Jelaskan sederhana',
  'explain.lead': 'Versi sederhana dari memo {name}',
  'explain.rewriting': 'Menulis ulang…',
  'explain.loadFailed': 'Gagal memuat penjelasan: {msg}',
  'explain.backFull': 'Kembali ke memo lengkap',
  'explain.backMemo': 'Kembali ke memo',
  'compare.title': 'Bandingkan sejenis',
  'compare.lead': 'Empat metrik yang sama, urutan yang sama. {name} dibandingkan dengan token sejenis.',
  'compare.leadLoaded': 'Empat metrik yang sama, urutan yang sama.',
  'compare.searching': 'Mencari pembanding…',
  'compare.thisToken': 'Token ini',
  'compare.liquidityUsd': 'Likuiditas USD',
  'compare.top10': '10 holder terbesar',
  'compare.mintAuth': 'Otoritas mint',
  'compare.price24h': 'Harga 24 jam',
  'compare.checkToken': 'Periksa token ini',
  'compare.failed': 'Perbandingan gagal: {msg}',
  'history.title': 'Riwayat pemeriksaan',
  'history.lead': 'Setiap pemeriksaan dicatat di perangkat ini, beserta apa yang berubah sejak pemeriksaan sebelumnya.',
  'history.empty': 'Belum ada pemeriksaan.<br>Periksa satu token dulu, riwayatnya muncul di sini.',
  'history.checkToken': 'Periksa token',
  'history.count': '{n} pemeriksaan.',
  'history.checkedAt': 'Diperiksa {label} · skor {score}',
  'history.whatChanged': 'Apa yang berubah:',
  'history.noChanges': 'Tidak ada perubahan sejak pemeriksaan sebelumnya.',
  'history.checkAgain': 'Periksa lagi',
  'history.loadFailed': 'Gagal memuat riwayat: {msg}',
  'watch.title': 'Pantauan',
  'watch.lead': 'Token yang dipantau diperiksa ulang tiap {n} menit selama aplikasi jalan. Peringatan masuk ke log, tanpa duplikat.',
  'watch.empty': '<b>Belum ada token yang dipantau.</b><br>Periksa satu token, lalu tekan “+ Pantau token ini”.<br><br>Pemantauan berhenti bila aplikasi dimatikan — tidak ada server yang selalu jalan.',
  'watch.checkToken': 'Periksa token',
  'watch.count': '{n} token dipantau.',
  'watch.checkNow': 'Periksa semua sekarang',
  'watch.noThreshold': 'Belum ada ambang harga.',
  'watch.thresholdStatus': 'Ambang {t} · harga terakhir {lp}',
  'watch.thresholdBelow': ' (di bawah ambang)',
  'watch.thresholdAbove': ' (di atas ambang)',
  'watch.thresholdExact': ' (tepat di ambang)',
  'watch.thresholdNoPrice': 'Ambang {t} · harga terakhir belum diketahui.',
  'watch.lastChecked': 'Terakhir diperiksa {label} · skor {score} · likuiditas {usd} · 10 holder {pct}',
  'watch.thresholdPlaceholder': 'Ambang USD, mis. 0.00002',
  'watch.saveThreshold': 'Simpan ambang',
  'watch.clearThreshold': 'Hapus',
  'watch.checkBtn': 'Periksa',
  'watch.stopWatch': 'Berhenti pantau',
  'watch.alertsLog': 'Lihat log peringatan',
  'watch.checkingAll': 'Memeriksa ulang semua pantauan…',
  'watch.checkDone': 'Selesai — {n} token diperiksa, tidak ada perubahan besar.',
  'watch.newAlerts': '{n} peringatan baru.',
  'watch.loadFailed': 'Gagal memuat pantauan: {msg}',
  'watch.fillThreshold': 'Isi dulu ambang harganya.',
  'watch.thresholdSaved': 'Ambang disimpan.',
  'watch.thresholdDeleted': 'Ambang dihapus.',
  'watch.watchingStopped': 'Pantauan dihentikan.',
  'watch.saveFailed': 'Gagal menyimpan ambang.',
  'alerts.title': 'Log peringatan',
  'alerts.lead': 'Setiap peringatan membawa apa yang berubah, angka sebelum/sesudah, link sumber, dan waktu.',
  'alerts.empty': '<b>Belum ada peringatan.</b><br>Peringatan muncul bila verdict memburuk, likuiditas turun separuh atau lebih, holder besar/creator menjual, atau otoritas berubah.',
  'alerts.toWatch': 'Ke pantauan',
  'alerts.count': '{n} peringatan.',
  'alerts.loadFailed': 'Gagal memuat peringatan: {msg}',
  'alerts.filterAll': 'Semua',
  'alerts.emptyFilter': 'Tidak ada peringatan untuk token ini.',
  'settings.title': 'Pengaturan',
  'settings.lead': 'Pengaturan aplikasi ini. Tidak ada dompet, tidak ada kunci — kunci CoinGecko hanya dibaca server, tidak pernah ditampilkan di sini.',
  'settings.modeTitle': 'Mode data',
  'settings.sourcesActive': ' Sumber aktif: {srcs}.',
  'settings.modeFailed': 'Mode tidak bisa dimuat.',
  'settings.historyTitle': 'Riwayat pemeriksaan',
  'settings.historyText': 'Menghapus semua entri riwayat di perangkat ini. Pantauan tidak ikut terhapus.',
  'settings.clearHistory': 'Hapus riwayat',
  'settings.confirmClear': 'Hapus semua riwayat pemeriksaan?',
  'settings.deleting': 'Menghapus…',
  'settings.cleared': 'Riwayat dihapus ({n} entri).',
  'settings.deleteFailed': 'Gagal menghapus: {msg}',
  'settings.aboutTitle': 'Tentang',
  'settings.aboutText1': 'Pharos — Token Research Agent · Solana. Memeriksa likuiditas, holder, otoritas, dan honeypot dari data CoinGecko, Solana RPC, RugCheck, GoPlus, dan Jupiter, lalu memberi kesimpulan berbahasa sederhana.',
  'settings.aboutText2': 'Bukan saran finansial. Verdict dihitung agen dari data di atas, bukan dari CoinGecko.',
  'settings.langTitle': 'Bahasa',
  'settings.langText': 'Bahasa tampilan aplikasi. Prosa dari server (detail peringatan dan penjelasan sederhana) mengikuti bahasa yang dipilih.',
  'settings.alertsTitle': 'Peringatan otomatis',
  'settings.alertsText': 'Bila aktif, pantauan otomatis yang menemukan perubahan besar akan menulis peringatan baru ke log. Bila nonaktif, tidak ada peringatan baru dari pantauan otomatis — harga dan pantauan tetap diperbarui, dan periksa manual tidak berubah.',
  'settings.on': 'Aktif',
  'settings.off': 'Nonaktif',
  'settings.intervalTitle': 'Interval pantauan',
  'settings.intervalText': 'Jeda antar pemeriksaan otomatis pantauan. Hanya berlaku di mode live; pemeriksaan berhenti bila aplikasi dimatikan.',
  'settings.minUnit': '{n} menit',
  'settings.clearWatchTitle': 'Hapus semua pantauan',
  'settings.clearWatchText': 'Menghapus semua token dari pantauan. Peringatan dan riwayat tidak ikut terhapus.',
  'settings.clearWatchBtn': 'Hapus semua pantauan',
  'settings.confirmClearWatch': 'Hapus semua pantauan?',
  'settings.clearedWatch': 'Pantauan dihapus ({n} token).',
  'settings.loadFailed': 'Pengaturan tidak bisa dimuat.',
  'settings.saved': 'Pengaturan disimpan.',
  'settings.saveFailed': 'Gagal menyimpan pengaturan: {msg}',
};
const I18N_EN = {
  'shell.title': 'Pharos — Token Research Agent',
  'shell.brand': 'Pharos',
  'shell.close': 'Close',
  'shell.menu': 'MENU',
  'shell.settingsSec': 'SETTINGS',
  'shell.drawerFoot': 'Data by CoinGecko API · Not financial advice.',
  'shell.footer': 'Data by CoinGecko API · Verdict by the agent, not CoinGecko · Not financial advice. No wallet, no trading.',
  'shell.modeDemo': 'Demo mode',
  'shell.modeLive': 'Live mode',
  'shell.offline': 'Offline',
  'shell.drawerLiveTitle': 'Live mode',
  'shell.drawerLiveText': 'Live data from CoinGecko Pro + Solana RPC + RugCheck.',
  'shell.drawerDemoTitle': 'Demo mode',
  'shell.drawerDemoText': 'Sample data marked Recorded.',
  'shell.language': 'Language',
  'nav.home': 'Home',
  'nav.watch': 'Watchlist',
  'nav.history': 'History',
  'nav.alerts': 'Alerts',
  'nav.settings': 'Settings',
  'verdict.LOW': 'LOW RISK',
  'verdict.WATCH': 'CAUTION',
  'verdict.HIGH': 'HIGH RISK',
  'verdict.UNKNOWN': 'UNKNOWN',
  'authority.active': 'Still active',
  'authority.revoked': 'Revoked',
  'authority.unknown': 'Unknown',
  'common.loading': 'Loading…',
  'common.failed': 'Failed: {msg}',
  'common.source': 'source ↗',
  'common.evidenceTag': 'Evidence',
  'unknown.title': 'What could not be checked:',
  'conflict.mintField': 'mint authority',
  'conflict.freezeField': 'freeze authority',
  'conflict.disagree': 'Sources disagree about the {field}.',
  'conflict.rpcNote': 'CoinGecko: {cg} · Solana RPC: {rpc}. The agent treats RPC as authoritative. Double-check before deciding.',
  'platform.title': 'View on other platforms',
  'platform.note': 'Links to this coin’s page on DexScreener and Birdeye (not the app’s own trending data).',
  'chart.title': 'Price chart',
  'chart.unavailableDemo': 'Chart unavailable in demo mode.',
  'chart.unavailableLive': 'Chart unavailable — the source did not answer during this check.',
  'chart.tf24h': '24h',
  'chart.tf7d': '7d',
  'chart.checkedAt': 'Checked {label}',
  'chart.recordedNote': 'Recorded sample data {label}',
  'chart.liveChart': 'Live chart ↗',
  'chart.changeUnavailable': 'change unavailable',
  'chart.per24h': '24h',
  'chart.per7d': '7d',
  'evidencePreview.title': 'Evidence summary',
  'evidencePreview.note': 'Tap Evidence for its source. See “See full evidence” for the complete list.',
  'evidencePreview.unavailable': 'Unavailable / failed — written honestly, not made up.',
  'memo.pageTitle': 'Research memo',
  'memo.score': 'score {score}/100',
  'memo.scoreLegend': 'Score 0–19 low · 20–54 caution · 55+ high risk',
  'memo.poolChecked': 'Pool {dex} · checked {label}',
  'memo.attr': 'The verdict is computed by the agent from the data above, not by CoinGecko.<br>Data by CoinGecko API · Score {score} from the rules published in the README.',
  'memo.holders': '{n} holders',
  'memo.holderOne': '{n} holder',
  'memo.poolAge': 'pool {n} days old',
  'memo.lpLocked': 'LP {pct} locked',
  'memo.explain': 'Explain simply',
  'memo.evidence': 'See evidence',
  'memo.compare': 'Compare',
  'memo.watch': '+ Watch this token',
  'memo.recheck': 'Recheck',
  'memo.trading': 'Trading ↗',
  'memo.solscan': 'Open in Solscan ↗',
  'deskpanel.title': 'Report',
  'deskpanel.empty': 'Pick a token in the chat — its report shows here.',
  'deskpanel.checking': 'Checking {name}…',
  'memo.fullMemo': 'Full memo →',
  'memo.seeEvidence': 'See full evidence',
  'memo.explainSimple': 'Explain more simply',
  'steps.1.label': 'Find pool & price',
  'steps.1.sum': 'Liquidity, pool age, and 24h price from CoinGecko.',
  'steps.2.label': 'Check mint & freeze authorities',
  'steps.2.sum': 'Solana RPC getAccountInfo — authoritative for authorities.',
  'steps.3.label': 'Count the largest holders',
  'steps.3.sum': 'Top 10 holder distribution + holder count.',
  'steps.4.label': 'Check supplements',
  'steps.4.sum': 'RugCheck (best-effort) + honeypot status from CoinGecko.',
  'steps.5.label': 'Compute the verdict',
  'steps.5.sum': 'Deterministic rules + published weights.',
  'chat.greeting': 'Hi. Which token should I check? Type its name, or paste its address. I’ll do the checking — you just read the conclusion.',
  'chat.demoNote': 'Demo mode: sample data marked Recorded — fixed examples, not live data.',
  'chat.example': 'Example: {name}',
  'chat.placeholder': 'Type a token name or paste an address…',
  'chat.typeFirst': 'Type a token name or paste an address first.',
  'chat.send': 'Send',
  'chat.searching': 'Searching for token candidates for “{q}”…',
  'chat.searchFailed': 'Search failed: {msg}',
  'chat.searchFailedRetry': 'Try again shortly.',
  'chat.waitCheck': 'Wait for the current check to finish.',
  'chat.checking': 'Checking now…',
  'chat.cancelled': 'Check cancelled.',
  'chat.checkFailed': 'Check failed: {msg}',
  'chat.retry': 'Try again',
  'chat.retryNote': 'Paste the full mint address (32–44 characters) from Solscan or the pool page.',
  'chat.noResultsDefault': 'Token not found in the CoinGecko index.',
  'chat.confirmTitle': 'Check this FULL address first.',
  'chat.verified': 'CoinGecko verified',
  'candidates.bestNote': 'Most convincing',
  'chat.liquidity': 'Liquidity {usd}',
  'chat.holdersUnknown': 'holder count unknown',
  'chat.noGuess': 'The agent never guesses — the full address is checked before any inspection.',
  'chat.scope': 'I only check Solana tokens, so I can’t answer news or general questions. Type a token name or paste its address — I’ll check its liquidity, holders, authorities, and honeypot risk, then give you the conclusion.',
  'chat.noCandidates': 'For “{q}”, I couldn’t find a convincing token candidate in the CoinGecko index. I won’t guess — paste the full mint address.',
  'chat.foundCandidates': 'I found a few candidates for “{q}”. Pick ONE — tap to see the full address first.',
  'chat.yes': 'Yes, this token',
  'chat.no': 'No, search again',
  'chat.nope': 'OK, type another name or address.',
  'chat.whyTitle': 'Here’s why the verdict is what it is:',
  'chat.whyNone': 'No risk factor was triggered — score 0. That’s why the verdict is {label}.',
  'chat.whyTotal': 'Total score {score}/100.',
  'chat.whyQ.LOW': 'Why is the risk low?',
  'chat.whyQ.WATCH': 'Why caution?',
  'chat.whyQ.HIGH': 'Why is the risk high?',
  'chat.whyQ.UNKNOWN': 'Why is it unknown?',
  'chat.whyQ.fallback': 'Why is the verdict this?',
  'chat.recheck': 'Recheck {short}',
  'chat.cancel': 'Cancel',
  'threshold.title': 'Price threshold',
  'threshold.text': 'If the price crosses the threshold when the watchlist is checked, an alert goes to the log. Current price: <b>{price}</b> per token.',
  'threshold.placeholder': 'Threshold USD, e.g. 0.00002',
  'threshold.save': 'Save threshold',
  'threshold.remove': 'Remove threshold',
  'threshold.below': ' The current price is below the threshold.',
  'threshold.above': ' The current price is above the threshold.',
  'threshold.exact': ' The current price is exactly at the threshold.',
  'threshold.active': 'Threshold active: {t}.',
  'threshold.watchedSuffix': ' This token is being watched.',
  'threshold.noThresholdWatched': 'No threshold yet. This token is being watched.',
  'threshold.noThresholdUnwatched': 'Saving a threshold also adds this token to the watchlist.',
  'threshold.deleted': 'Threshold removed.',
  'threshold.saved': 'Threshold saved.',
  'threshold.fillFirst': 'Fill in the threshold first.',
  'threshold.deleteFailed': 'Failed to remove the threshold.',
  'threshold.saveFailed': 'Failed to save the threshold.',
  'memoFoot.title': 'History & reminders',
  'memoFoot.failed': 'Couldn’t load right now.',
  'memoFoot.lastCheck': 'Last {label} · score {score}',
  'memoFoot.changes': ' · {n} changes',
  'memoFoot.firstCheck': 'This is the first check',
  'memoFoot.watched': 'Watched every {n} minutes',
  'memoFoot.withThreshold': ' · threshold {t}',
  'memoFoot.noThreshold': ' · no threshold',
  'memoFoot.notWatched': 'Not watched',
  'memoFoot.unread': '{n} unread',
  'memoFoot.noUnread': 'Nothing unread',
  'memoFoot.history': 'History',
  'memoFoot.reminder': 'Reminders',
  'memoFoot.alerts': 'Alerts',
  'memo.alreadyWatched': 'This token is already on the watchlist.',
  'memo.addedWatch': 'Added to the watchlist.',
  'evidence.title': 'Evidence',
  'evidence.lead': 'Below are all the checks Mus ran, written in plain language. Failures are written honestly. ',
  'evidence.score': 'Score {score}/100',
  'evidence.allChecks': 'All checks',
  'evidence.whyTitle': 'Why the verdict is this',
  'evidence.noRisk': 'No risk factor was triggered — score 0.',
  'evidence.totalScore': 'Total score',
  'evidence.scoreFootnote': 'Score 0–19 = low risk, 20–54 = caution, 55+ = high risk. If any core check fails, the verdict is never low risk.',
  'evidence.capped': ' This check’s verdict is capped at CAUTION because a check failed.',
  'evidence.floored': ' This check’s verdict is raised to CAUTION because a check failed.',
  'evidence.sellTest': 'Sellability test',
  'evidence.sellTestLoading': 'Requesting a Jupiter quote (quote only, no execution)…',
  'evidence.sellTestQuote': 'Sell test (quote estimate only, not a real sale): selling {amt} is estimated to receive <b>{out}</b> (price impact {pct}%{labels}).',
  'evidence.sellTestVia': ', via {labels}',
  'evidence.sellTestBaseUnits': '100,000,000 base units',
  'evidence.sellTestEstimate': 'Estimate from the current CoinGecko price ({price} per token): {amount} {symbol} ≈ <b>{value}</b>. This is arithmetic from the price — not a Jupiter quote, and it does not prove the token can be sold.',
  'evidence.sellTestUnavailable': 'Unavailable right now.',
  'evidence.sellTestNoReason': 'Unavailable.',
  'evidence.backToMemo': 'Back to memo',
  'evidence.failedShort': 'Unavailable / failed',
  'explain.title': 'Explain simply',
  'explain.lead': 'A plain-language version of the {name} memo.',
  'explain.rewriting': 'Rewriting…',
  'explain.loadFailed': 'Failed to load the explanation: {msg}',
  'explain.backFull': 'Back to full memo',
  'explain.backMemo': 'Back to memo',
  'compare.title': 'Compare similar tokens',
  'compare.lead': 'The same four metrics, in the same order. {name} compared with similar tokens.',
  'compare.leadLoaded': 'The same four metrics, in the same order.',
  'compare.searching': 'Finding comparisons…',
  'compare.thisToken': 'This token',
  'compare.liquidityUsd': 'Liquidity USD',
  'compare.top10': 'Top 10 holders',
  'compare.mintAuth': 'Mint authority',
  'compare.price24h': '24h price',
  'compare.checkToken': 'Check this token',
  'compare.failed': 'Comparison failed: {msg}',
  'history.title': 'Check history',
  'history.lead': 'Every check is recorded on this device, along with what changed since the previous check.',
  'history.empty': 'No checks yet.<br>Check one token first — its history will appear here.',
  'history.checkToken': 'Check a token',
  'history.count': '{n} checks.',
  'history.checkedAt': 'Checked {label} · score {score}',
  'history.whatChanged': 'What changed:',
  'history.noChanges': 'No changes since the previous check.',
  'history.checkAgain': 'Check again',
  'history.loadFailed': 'Failed to load history: {msg}',
  'watch.title': 'Watchlist',
  'watch.lead': 'Watched tokens are rechecked every {n} minutes while the app is running. Alerts go to the log, without duplicates.',
  'watch.empty': '<b>No tokens watched yet.</b><br>Check one token, then press “+ Watch this token”.<br><br>Monitoring stops when the app is closed — no server keeps running.',
  'watch.checkToken': 'Check a token',
  'watch.count': '{n} tokens watched.',
  'watch.checkNow': 'Check all now',
  'watch.noThreshold': 'No price threshold yet.',
  'watch.thresholdStatus': 'Threshold {t} · last price {lp}',
  'watch.thresholdBelow': ' (below threshold)',
  'watch.thresholdAbove': ' (above threshold)',
  'watch.thresholdExact': ' (exactly at threshold)',
  'watch.thresholdNoPrice': 'Threshold {t} · last price unknown.',
  'watch.lastChecked': 'Last checked {label} · score {score} · liquidity {usd} · top 10 {pct}',
  'watch.thresholdPlaceholder': 'Threshold USD, e.g. 0.00002',
  'watch.saveThreshold': 'Save threshold',
  'watch.clearThreshold': 'Remove',
  'watch.checkBtn': 'Check',
  'watch.stopWatch': 'Stop watching',
  'watch.alertsLog': 'View alert log',
  'watch.checkingAll': 'Rechecking all watched tokens…',
  'watch.checkDone': 'Done — {n} tokens checked, no major changes.',
  'watch.newAlerts': '{n} new alerts.',
  'watch.loadFailed': 'Failed to load the watchlist: {msg}',
  'watch.fillThreshold': 'Fill in the threshold first.',
  'watch.thresholdSaved': 'Threshold saved.',
  'watch.thresholdDeleted': 'Threshold removed.',
  'watch.watchingStopped': 'Stopped watching.',
  'watch.saveFailed': 'Failed to save the threshold.',
  'alerts.title': 'Alert log',
  'alerts.lead': 'Every alert carries what changed, the before/after numbers, a source link, and the time.',
  'alerts.empty': '<b>No alerts yet.</b><br>Alerts appear when the verdict worsens, liquidity falls by half or more, large holders or the creator sell, or authorities change.',
  'alerts.toWatch': 'To watchlist',
  'alerts.count': '{n} alerts.',
  'alerts.loadFailed': 'Failed to load alerts: {msg}',
  'alerts.filterAll': 'All',
  'alerts.emptyFilter': 'No alerts for this token.',
  'settings.title': 'Settings',
  'settings.lead': 'This app’s settings. No wallet, no keys — the CoinGecko key is only read by the server, never shown here.',
  'settings.modeTitle': 'Data mode',
  'settings.sourcesActive': ' Active sources: {srcs}.',
  'settings.modeFailed': 'Mode couldn’t be loaded.',
  'settings.historyTitle': 'Check history',
  'settings.historyText': 'Deletes all history entries on this device. Watched tokens are not affected.',
  'settings.clearHistory': 'Clear history',
  'settings.confirmClear': 'Delete all check history?',
  'settings.deleting': 'Deleting…',
  'settings.cleared': 'History cleared ({n} entries).',
  'settings.deleteFailed': 'Failed to delete: {msg}',
  'settings.aboutTitle': 'About',
  'settings.aboutText1': 'Pharos — Token Research Agent · Solana. Checks liquidity, holders, authorities, and honeypot risk from CoinGecko, Solana RPC, RugCheck, GoPlus, and Jupiter data, then gives a plain-language conclusion.',
  'settings.aboutText2': 'Not financial advice. The verdict is computed by the agent from the data above, not by CoinGecko.',
  'settings.langTitle': 'Language',
  'settings.langText': 'The app’s display language. Server-generated prose (alert details and the simple explanation) follows the selected language.',
  'settings.alertsTitle': 'Automatic alerts',
  'settings.alertsText': 'When on, automatic watchlist checks that find a major change write a new alert to the log. When off, no new alerts come from automatic checks — prices and the watchlist are still updated, and manual checks are unchanged.',
  'settings.on': 'On',
  'settings.off': 'Off',
  'settings.intervalTitle': 'Watch interval',
  'settings.intervalText': 'Gap between automatic watchlist checks. Live mode only; checking stops when the app is closed.',
  'settings.minUnit': '{n} min',
  'settings.clearWatchTitle': 'Clear all watched tokens',
  'settings.clearWatchText': 'Removes all tokens from the watchlist. Alerts and history are not affected.',
  'settings.clearWatchBtn': 'Clear all watched tokens',
  'settings.confirmClearWatch': 'Stop watching all tokens?',
  'settings.clearedWatch': 'Watchlist cleared ({n} tokens).',
  'settings.loadFailed': 'Settings couldn’t be loaded.',
  'settings.saved': 'Settings saved.',
  'settings.saveFailed': 'Failed to save settings: {msg}',
};
const I18N = { id: I18N_ID, en: I18N_EN };
let lang = 'en';
try {
  const saved = localStorage.getItem('longtail-lang');
  if (saved === 'id' || saved === 'en') lang = saved;
} catch { /* localStorage tidak tersedia: tetap en */ }
const LANG_MARKERS_ID = ['apa', 'bagaimana', 'gimana', 'kenapa', 'kapan', 'siapa', 'apakah', 'tolong', 'jelaskan', 'berita', 'harga', 'periksa', 'saya', 'aku', 'kamu', 'adalah', 'untuk', 'tidak', 'bisa', 'cek', 'terbaru', 'terkini'];
const LANG_MARKERS_EN = ['what', 'how', 'why', 'when', 'who', 'please', 'explain', 'news', 'price', 'check', 'latest', 'tell', 'should', 'safe', 'risky', 'sell', 'buy', 'is', 'the', 'can', 'you'];
function detectLang(q) {
  if (extractAddress(q)) return null;
  const toks = new Set(String(q).toLowerCase().split(/[^a-z]+/).filter(Boolean));
  let idN = 0, enN = 0;
  for (const w of LANG_MARKERS_ID) if (toks.has(w)) idN++;
  for (const w of LANG_MARKERS_EN) if (toks.has(w)) enN++;
  if (idN > 0 && enN === 0) return 'id';
  if (enN > 0 && idN === 0) return 'en';
  return null;
}
function t(key, vars) {
  let s = (I18N[lang] && I18N[lang][key] !== undefined) ? I18N[lang][key] : (I18N.id[key] !== undefined ? I18N.id[key] : key);
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split('{' + k + '}').join(String(v));
  return s;
}
function verdictLabel(v) { const s = t('verdict.' + v); return s === 'verdict.' + v ? v : s; }
// Nilai delta vonis tersimpan sebagai label Indonesia ('WASPADA', dst):
// di mode EN tampilkan label bahasa aktif, sisanya apa adanya.
const VERDICT_LABEL_TO_KEY = { 'RISIKO RENDAH': 'LOW', 'WASPADA': 'WATCH', 'RISIKO TINGGI': 'HIGH' };
function verdictText(v) {
  if (v === null || v === undefined) return v;
  const k = VERDICT_LABEL_TO_KEY[String(v)];
  if (lang === 'en' && k) return verdictLabel(k);
  return lang === 'en' ? reformatIdNumber(String(v)) : v;
}
// Angka format Indonesia dalam literal contoh ('40,8%' / '$184.912' /
// '1.015.203'): ubah pemisahnya ke gaya en-US. Pola dibatasi bentuk
// tak-ambigu; nilai live EN (sudah gaya en-US) tidak cocok sehingga lolos
// utuh. Harga kecil '$0.00000191' sengaja tidak cocok (grup desimal bukan
// ribuan).
function reformatIdNumber(s) {
  let m = s.match(/^([+-]?[\d.]+),(\d+)%$/);
  if (m) return m[1].replace(/\./g, '') + '.' + m[2] + '%';
  m = s.match(/^\$(\d{1,3}(?:\.\d{3})+)$/);
  if (m) return '$' + Number(m[1].replace(/\./g, '')).toLocaleString('en-US');
  m = s.match(/^(\d{1,3}(?:\.\d{3})+)$/);
  if (m) return m[1].replace(/\./g, ',');
  return s;
}
// Alasan kuote server yang tetap (2 string) diterjemahkan di klien;
// alasan lain tampil apa adanya.
function translateQuoteReason(r) {
  if (lang !== 'en') return r;
  const map = {
    'Mode demo: simulasi jual tidak tersedia — jalurnya tidak tervalidasi dari data contoh.': 'Demo mode: sell simulation unavailable — the path is not validated from sample data.',
    'Kuote Jupiter tidak menjawab — simulasi jual tidak bisa divalidasi saat ini. Ini bukan bukti token tidak bisa dijual.': 'Jupiter did not answer — the sell simulation cannot be validated right now. This is not proof the token cannot be sold.',
  };
  return map[String(r)] || r;
}
function authorityLabel(v) { const s = t('authority.' + v); return s === 'authority.' + v ? v : s; }
function setLang(l) {
  if (l !== 'id' && l !== 'en') return;
  lang = l;
  try { localStorage.setItem('longtail-lang', l); } catch { /* abaikan */ }
  applyStaticStrings();
  syncDrawerLang();
  route();
}
function applyStaticStrings() {
  document.documentElement.lang = lang;
  document.title = t('shell.title');
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  const foot = $('#footEl');
  if (foot) foot.innerHTML = t('shell.footer');
  const closeBtn = $('#btnDrawerClose');
  if (closeBtn) closeBtn.setAttribute('aria-label', t('shell.close'));
  syncModeUI();
}

const state = {
  status: null, currentCheck: null,
  chatLog: [], compare: null, explain: null,
  watch: [], alerts: [], history: [],
};
let chatAbort = null;
let pendingChatCheck = null;

async function api(path, opts) {
  const res = await fetch(path, { ...opts, headers: { 'Accept-Language': lang, ...(opts && opts.headers ? opts.headers : {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
  return data;
}

function toast(msg) {
  const root = $('#toastRoot');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function modeTag(recorded) {
  return recorded ? '<span class="tag-recorded">Recorded</span>' : '<span class="tag-live">Live</span>';
}

function verdictBadge(v) {
  return '<span class="badge ' + v + '">' + verdictLabel(v) + '</span>';
}

/* Wajah Leni (maskot, tanpa mulut semua). Sumber: ~/workspace/longtail/leni-v4c-mint.svg
   (netral), leni-c-senang-nomulut.svg, leni-c-khawatir-lirik.svg, leni-c-serius-tegak.svg.
   Disematkan inline agar animasi mata (CSS) bisa menjangkaunya; nol request tambahan. */
const LENI = {
  base: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><linearGradient id="lgB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4ADE80"/><stop offset="1" stop-color="#14B8A6"/></linearGradient><radialGradient id="hlB" cx="0.35" cy="0.28" r="0.6"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.45"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient></defs><circle cx="100" cy="100" r="76" fill="url(#lgB)"/><circle cx="100" cy="100" r="76" fill="url(#hlB)"/><g class="leni-eyes"><rect x="62" y="76" width="24" height="56" rx="12" fill="#060F0A" transform="rotate(26 74 104)"/><rect x="114" y="76" width="24" height="56" rx="12" fill="#060F0A" transform="rotate(26 126 104)"/></g></svg>',
  senang: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><linearGradient id="lgS" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4ADE80"/><stop offset="1" stop-color="#14B8A6"/></linearGradient><radialGradient id="hlS" cx="0.35" cy="0.28" r="0.6"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.45"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient></defs><circle cx="100" cy="100" r="76" fill="url(#lgS)"/><circle cx="100" cy="100" r="76" fill="url(#hlS)"/><g class="leni-eyes"><path d="M58 108 Q74 86 90 108" stroke="#060F0A" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M110 108 Q126 86 142 108" stroke="#060F0A" stroke-width="8" fill="none" stroke-linecap="round"/></g></svg>',
  lirik: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><linearGradient id="lgL" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4ADE80"/><stop offset="1" stop-color="#14B8A6"/></linearGradient><radialGradient id="hlL" cx="0.35" cy="0.28" r="0.6"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.45"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient></defs><circle cx="100" cy="100" r="76" fill="url(#lgL)"/><circle cx="100" cy="100" r="76" fill="url(#hlL)"/><g transform="translate(-22,2)"><g class="leni-eyes"><rect x="62" y="78" width="22" height="52" rx="11" fill="#060F0A" transform="rotate(-18 73 104)"/><rect x="112" y="78" width="22" height="52" rx="11" fill="#060F0A" transform="rotate(-18 123 104)"/></g></g></svg>',
  tegak: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><linearGradient id="lgT" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4ADE80"/><stop offset="1" stop-color="#14B8A6"/></linearGradient><radialGradient id="hlT" cx="0.35" cy="0.28" r="0.6"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.45"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient></defs><circle cx="100" cy="100" r="76" fill="url(#lgT)"/><circle cx="100" cy="100" r="76" fill="url(#hlT)"/><g transform="translate(-14,0)"><g class="leni-eyes"><rect x="62" y="76" width="24" height="56" rx="12" fill="#060F0A"/><rect x="114" y="76" width="24" height="56" rx="12" fill="#060F0A"/></g></g></svg>',
};

function leniFace(v) {
  return { LOW: LENI.senang, WATCH: LENI.lirik, HIGH: LENI.tegak }[v] || LENI.base;
}

/* Leni header idle: kelas leni-idle di body menyalakan animasi tengok
   kanan-kiri (CSS). Mati saat ada aktivitas atau pemeriksaan berjalan. */
let leniIdleTimer = null;
function leniIdleOff() {
  document.body.classList.remove('leni-idle');
  if (leniIdleTimer) { clearTimeout(leniIdleTimer); leniIdleTimer = null; }
}
function pokeLeniIdle() {
  leniIdleOff();
  if (chatAbort) return;
  leniIdleTimer = setTimeout(() => document.body.classList.add('leni-idle'), 6000);
}

/* Leni pindah (B): satu Leni berbagi — terbang dari header ke kartu laporan
   yang sedang terlihat, kembali ke header saat tidak ada laporan terlihat.
   Wajah ikut konteks: base di header, wajah verdict di kartu. */
const leniShared = document.createElement('span');
leniShared.id = 'leniFly';
leniShared.setAttribute('aria-hidden', 'true');
leniShared.innerHTML = LENI.base;
const leniFlight = { slot: null, original: '', busy: false };
function leniEnsure() {
  if (!document.contains(leniShared)) {
    leniShared.innerHTML = LENI.base;
    const home = document.getElementById('headerLeni');
    if (home) home.appendChild(leniShared);
    leniFlight.slot = null;
    leniFlight.original = '';
  }
  return leniShared;
}
function leniFlipMove(node, parent, faceHTML, start) {
  node.innerHTML = faceHTML;
  parent.appendChild(node);
  const home = document.getElementById('headerLeni');
  if (home) home.classList.toggle('leni-away', parent !== home);
  const end = node.getBoundingClientRect();
  const dx = start.left - end.left;
  const dy = start.top - end.top;
  const sx = (start.width || end.width) / (end.width || 1);
  const sy = (start.height || end.height) / (end.height || 1);
  if ((!dx && !dy && sx === 1 && sy === 1) || !start.width) return;
  leniFlight.busy = true;
  node.style.transformOrigin = 'top left';
  node.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')';
  requestAnimationFrame(() => requestAnimationFrame(() => {
    node.classList.add('leni-anim');
    node.style.transform = '';
    setTimeout(() => { node.classList.remove('leni-anim'); leniFlight.busy = false; leniDecide(); }, 650);
  }));
}
function leniFlyTo(slot) {
  if (leniFlight.slot === slot || leniFlight.busy) return;
  const node = leniEnsure();
  const start = node.getBoundingClientRect();
  const prev = leniFlight.slot;
  if (prev && prev !== slot) {
    if (node.parentNode === prev) prev.removeChild(node);
    if (prev.isConnected && leniFlight.original) prev.innerHTML = leniFlight.original;
  }
  leniFlight.original = slot.innerHTML;
  leniFlight.slot = slot;
  slot.innerHTML = '';
  leniFlipMove(node, slot, leniFlight.original, start);
}
function leniFlyHome() {
  const home = document.getElementById('headerLeni');
  if (!home || leniFlight.busy) return;
  if (!leniFlight.slot && home.contains(leniShared)) return;
  const node = leniEnsure();
  const start = node.getBoundingClientRect();
  const prev = leniFlight.slot;
  if (prev) {
    if (node.parentNode === prev) prev.removeChild(node);
    if (prev.isConnected && leniFlight.original) prev.innerHTML = leniFlight.original;
  }
  leniFlight.slot = null;
  leniFlight.original = '';
  leniFlipMove(node, home, LENI.base, start);
}
let leniObserver = null;
const leniVisibleSlots = new Set();
function leniDecide() {
  if (leniFlight.busy) return;
  const slots = [...document.querySelectorAll('.memo-leni .mascot')];
  const target = slots.filter((s) => leniVisibleSlots.has(s)).at(-1) || null;
  if (target) leniFlyTo(target); else leniFlyHome();
}
function watchLeniSlots() {
  if (typeof IntersectionObserver === 'undefined') return;
  if (leniObserver) leniObserver.disconnect();
  leniVisibleSlots.clear();
  leniObserver = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) leniVisibleSlots.add(e.target);
      else leniVisibleSlots.delete(e.target);
    });
    leniDecide();
  }, { threshold: 0.4 });
  document.querySelectorAll('.memo-leni .mascot').forEach((s) => leniObserver.observe(s));
  leniDecide();
}

function unknownBlock(check) {
  if (!check.unknownLines || !check.unknownLines.length) return '';
  return '<div class="unknown"><b>' + esc(t('unknown.title')) + '</b><ul>'
    + check.unknownLines.map((l) => '<li>' + esc(l) + '</li>').join('') + '</ul></div>';
}

function conflictBlock(check) {
  if (!check.conflict) return '';
  const list = Array.isArray(check.conflict) ? check.conflict : [check.conflict];
  return list.map((c) => {
    const field = t(c.field === 'mintAuthority' ? 'conflict.mintField' : 'conflict.freezeField');
    return '<div class="conflict"><b>' + esc(t('conflict.disagree', { field })) + '</b><br>'
      + esc(t('conflict.rpcNote', { cg: c.coingecko, rpc: c.rpc })) + '</div>';
  }).join('');
}

// Tautan langsung ke halaman koin ini di platform lain. Bukan data trending
// milik aplikasi — hanya jalan pintas keluar, dibuka di tab baru.
function platformLinksHTML(check) {
  const a = check.token.address;
  return '<div class="card"><h3>' + esc(t('platform.title')) + '</h3>'
    + '<p class="small muted" style="margin-top:4px">' + esc(t('platform.note')) + '</p>'
    + '<div class="grid2" style="margin-top:10px">'
    + '<a class="pill" href="https://dexscreener.com/solana/' + esc(a) + '" target="_blank" rel="noopener">DexScreener ↗</a>'
    + '<a class="pill" href="https://birdeyeterminal.com/solana/token/' + esc(a) + '" target="_blank" rel="noopener">Birdeye ↗</a>'
    + '</div></div>';
}

// Grafik harga gaya laporan: SVG dari OHLCV, chip timeframe, ketuk titik.
let chartTf = 'hour';
let chartSel = -1;
let evOpen = -1;

function chartPoints(check) {
  const c = check.chart;
  if (!c) return [];
  return chartTf === 'day' ? (c.day || []) : (c.hour || []);
}

function chartSVG(check) {
  const data = chartPoints(check);
  const W = 320, H = 110, P = 8;
  if (data.length < 2) return '';
  const vals = data.map((d) => d[1]);
  let mn = Math.min(...vals), mx = Math.max(...vals);
  if (mn === mx) { mn *= 0.99; mx *= 1.01; }
  const pad = (mx - mn) * 0.15; mn -= pad; mx += pad;
  // Semua titik 0: rentang tetap 0 setelah padding — beri rentang semu agar
  // tidak membagi nol (garis datar di tengah).
  if (mx === mn) { mn -= 1; mx += 1; }
  const X = (i) => P + i * (W - 2 * P) / (data.length - 1);
  const Y = (v) => H - P - (v - mn) / (mx - mn) * (H - 2 * P);
  const line = data.map((d, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(d[1]).toFixed(1)).join(' ');
  const area = line + ' L' + X(data.length - 1).toFixed(1) + ' ' + (H - P) + ' L' + X(0).toFixed(1) + ' ' + (H - P) + ' Z';
  const up = data[data.length - 1][1] >= data[0][1];
  const col = up ? '#4ADE80' : '#F87171';
  const dots = data.map((d, i) => {
    const sel = chartSel === i;
    return '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(d[1]).toFixed(1) + '" r="' + (sel ? 5 : 2.5) + '" fill="' + (sel ? '#fff' : col) + '" stroke="' + col + '" stroke-width="1.5"/>'
      + '<circle data-pt="' + i + '" cx="' + X(i).toFixed(1) + '" cy="' + Y(d[1]).toFixed(1) + '" r="11" fill="transparent" style="cursor:pointer"><title>' + esc(d[0]) + ' · ' + esc(fmtPrice(d[1])) + '</title></circle>';
  }).join('');
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="' + esc(t('chart.title')) + '"><defs><linearGradient id="agm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + col + '" stop-opacity="0.35"/><stop offset="1" stop-color="' + col + '" stop-opacity="0"/></linearGradient></defs>'
    + '<path d="' + area + '" fill="url(#agm)"/><path d="' + line + '" fill="none" stroke="' + col + '" stroke-width="2" stroke-linejoin="round"/>' + dots + '</svg>';
}

function chartCap(check) {
  const data = chartPoints(check);
  if (!data.length) return '';
  const i = (chartSel >= 0 && chartSel < data.length) ? chartSel : data.length - 1;
  const first = data[0][1];
  const last = data[data.length - 1][1];
  const per = chartTf === 'hour' ? t('chart.per24h') : t('chart.per7d');
  // Harga pertama 0 / bukan angka: perubahan % tidak terdefinisi — tampilkan
  // sebagai tidak tersedia, bukan Infinity/NaN.
  const chg = (typeof first === 'number' && Number.isFinite(first) && first !== 0 && Number.isFinite(last)) ? (last / first - 1) * 100 : null;
  const chgText = (chg === null || !Number.isFinite(chg)) ? t('chart.changeUnavailable') : per + ': ' + (chg > 0 ? '+' : '') + chg.toFixed(1).replace('.', lang === 'en' ? '.' : ',') + '%';
  // Label jam (11:00) memakai WIB; label tanggal (7 Des) tidak (D6).
  const when = chartTf === 'hour' ? data[i][0] + ' WIB' : data[i][0];
  return '<b>' + esc(when) + ' · ' + esc(fmtPrice(data[i][1])) + '</b> &nbsp;·&nbsp; ' + chgText;
}

function chartHTML(check) {
  const data = chartPoints(check);
  if (!data.length) {
    return '<div class="card"><h3>' + esc(t('chart.title')) + '</h3><p class="small muted" style="margin-top:6px">' + esc(check.recorded ? t('chart.unavailableDemo') : t('chart.unavailableLive')) + '</p></div>';
  }
  const poolAddr = check.pool && check.pool.address;
  const note = (check.recorded && check.chart && check.chart.recordedAt)
    ? esc(t('chart.recordedNote', { label: check.chart.recordedAt }))
    : esc(t('chart.checkedAt', { label: check.fetchedAtLabel }));
  return '<div class="card"><h3>' + esc(t('chart.title')) + '</h3>'
    + '<div class="tfrow"><button class="tf' + (chartTf === 'hour' ? ' on' : '') + '" data-tf="hour">' + esc(t('chart.tf24h')) + '</button><button class="tf' + (chartTf === 'day' ? ' on' : '') + '" data-tf="day">' + esc(t('chart.tf7d')) + '</button></div>'
    + '<div class="chartbox"><div id="chartBox">' + chartSVG(check) + '</div><div class="chartcap" id="chartCap">' + chartCap(check) + '</div></div>'
    + '<div class="chartnote">' + note + (poolAddr ? ' · <a href="https://www.geckoterminal.com/solana/pools/' + esc(poolAddr) + '" target="_blank" rel="noopener">' + esc(t('chart.liveChart')) + '</a>' : '') + '</div></div>';
}

function renderChart(check) {
  const box = $('#chartBox');
  if (box) box.innerHTML = chartSVG(check);
  const cap = $('#chartCap');
  if (cap) cap.innerHTML = chartCap(check);
  view.querySelectorAll('[data-tf]').forEach((b) => b.classList.toggle('on', b.dataset.tf === chartTf));
  view.querySelectorAll('[data-pt]').forEach((c) => { c.onclick = () => { chartSel = Number(c.dataset.pt); renderChart(check); }; });
}

function evidencePreviewHTML(check) {
  // Pratinjau ringkas: hanya baris inti + baris Honeypot. Baris suplemen
  // dan detail lapis honeypot (fee, riwayat jual, kontrol transfer) hanya
  // tampil di ledger lengkap layar Bukti. Satu tombol Trading saja per layar
  // (di kartu chat / aksi memo) — bukan per baris.
  const PREVIEW_HIDDEN_LABELS = ['Bagian creator', 'GoPlus — suplemen', 'Fee transfer', 'Jual di riwayat pool', 'Kontrol transfer'];
  const rows = (check.evidence || []).filter((e) => !PREVIEW_HIDDEN_LABELS.includes(e.label)).map((e, i) => {
    const det = esc(plainSource(e.source)) + ' · ' + esc(e.time)
      + (e.status === 'failed' ? '<br>' + esc(t('evidencePreview.unavailable')) : '')
      + (e.url ? '<br><a class="src" href="' + esc(e.url) + '" target="_blank" rel="noopener">' + esc(t('common.source')) + '</a>' : '');
    return '<button class="evx' + (evOpen === i ? ' open' : '') + '" data-ev="' + i + '"><span class="rl"><span><span class="ric">' + rowIcon(e) + '</span> <b>' + esc(plainLabel(e.label)) + ':</b> ' + esc(plainValue(e)) + '</span><span class="bukti-tag">' + esc(t('common.evidenceTag')) + '</span><span class="chev">▾</span></span><span class="det">' + det + '</span></button>';
  }).join('');
  return '<div class="card"><h3>' + esc(t('evidencePreview.title')) + '</h3><p class="small muted" style="margin-top:4px">' + esc(t('evidencePreview.note')) + '</p>' + rows + '</div>';
}

function memoMeta(check) {
  const s = check.signals || {};
  const parts = [];
  if (typeof s.holderCount === 'number') parts.push(holdersText(s.holderCount));
  if (typeof s.poolAgeDays === 'number') parts.push(t('memo.poolAge', { n: s.poolAgeDays }));
  // LP 0 di fixture demo adalah placeholder, bukan hasil ukur — hanya tampilkan
  // bila terukur positif; LP 0% live tetap tampil di baris bukti RugCheck.
  const lp = check.pool && typeof check.pool.lockedLiquidityPct === 'number' ? check.pool.lockedLiquidityPct : null;
  if (lp !== null && lp > 0) parts.push(t('memo.lpLocked', { pct: fmtShare(lp) }));
  if (!parts.length) return '';
  return '<div class="meta">' + esc(parts.join(' · ')) + '</div>';
}

function memoHTML(check) {
  const tok = check.token;
  const initial = esc((tok.symbol || tok.name || '?').slice(0, 1));
  const logo = tok.imageUrl
    ? '<span class="memo-logo">' + initial + '<img src="/api/logo?u=' + encodeURIComponent(tok.imageUrl) + '" alt="Logo ' + esc(tok.name) + '" onerror="this.remove()"></span>'
    : '<span class="memo-logo">' + initial + '</span>';
  const barColor = check.score <= 19 ? 'linear-gradient(90deg,#4ADE80,#14B8A6)' : (check.score <= 54 ? 'linear-gradient(90deg,#FBBF24,#F59E0B)' : '#F87171');
  return '<div class="glass-hero"><div class="glass-hero__refract"></div><div class="glass-hero__tint"></div><div class="glass-hero__specular"></div>'
    + '<div class="glass-hero__content">'
    + '<div class="memo-hero">' + logo
    + '<div><div style="font-weight:800;font-size:17px">' + esc(tok.name) + ' <span class="muted">(' + esc(tok.symbol) + ')</span></div>'
    + verdictBadge(check.verdict) + ' <span class="muted small">' + esc(t('memo.score', { score: check.score })) + '</span> ' + modeTag(check.recorded) + '</div>'
    + '<span class="memo-leni"><span class="mascot" aria-hidden="true">' + leniFace(check.verdict) + '</span></span></div>'
    + '<div class="scorebar"><i style="width:' + Math.max(0, Math.min(100, check.score)) + '%;background:' + barColor + '"></i></div>'
    + '<div class="small muted">' + esc(t('memo.scoreLegend')) + '</div>'
    + '<div class="addr">' + esc(tok.address) + '</div>'
    + '<div class="sub2 small">' + esc(t('memo.poolChecked', { dex: tok.dex || 'Solana', label: check.fetchedAtLabel })) + '</div>'
    + unknownBlock(check)
    + chartHTML(check)
    + (check.moneyFraming ? '<p class="money">' + esc(check.moneyFraming) + '</p>' : '')
    + evidencePreviewHTML(check)
    + memoMeta(check)
    + '<div class="why">' + esc(check.conclusion) + '</div>'
    + '</div></div>'
    + conflictBlock(check)
    + platformLinksHTML(check)
    + '<p class="attr">' + t('memo.attr', { score: check.score }) + '</p>';
}

function memoActions(check) {
  const a = check.token.address;
  return '<div class="grid2">'
    + '<a class="pill" href="#/jelaskan">' + esc(t('memo.explain')) + '</a>'
    + '<a class="pill" href="#/bukti">' + esc(t('memo.evidence')) + '</a>'
    + '<a class="pill" href="#/bandingkan">' + esc(t('memo.compare')) + '</a>'
    + '<button class="pill" id="btnWatch">' + esc(t('memo.watch')) + '</button>'
    + '</div>'
    + '<button class="grad-btn" id="btnRecheck">' + esc(t('memo.recheck')) + '</button>'
    + '<a class="ghost-btn trade-btn" href="https://dexscreener.com/solana/' + esc(a) + '" target="_blank" rel="noopener">' + esc(t('memo.trading')) + '</a>'
    + '<a class="ghost-btn" href="https://solscan.io/token/' + esc(a) + '" target="_blank" rel="noopener">' + esc(t('memo.solscan')) + '</a>';
}

function extractAddress(input) {
  const m = String(input).match(/[1-9A-HJ-NP-Za-km-z]{32,44}/g);
  if (!m) return null;
  // Ambil kandidat terpanjang yang lolos base58 penuh.
  for (const c of m.sort((x, y) => y.length - x.length)) if (BASE58.test(c)) return c;
  return null;
}

// ---------- chat Leni (beranda). Desain lama (home/calon/konfirmasi/bekerja) dihapus. ----------

function stepsList() {
  return [
    { label: t('steps.1.label'), sum: t('steps.1.sum') },
    { label: t('steps.2.label'), sum: t('steps.2.sum') },
    { label: t('steps.3.label'), sum: t('steps.3.sum') },
    { label: t('steps.4.label'), sum: t('steps.4.sum') },
    { label: t('steps.5.label'), sum: t('steps.5.sum') },
  ];
}

// Baris evidence per langkah, dicari BERDASARKAN LABEL — urutan evidence
// berubah bila baris opsional ada/tidak, jadi indeks tetap salah. Langkah
// verdict tidak punya baris evidence: ringkasannya disintesis dari verdict.
const STEP_EVIDENCE_LABELS = [
  ['Likuiditas pool', 'Harga 24 jam'],
  ['Otoritas mint', 'Otoritas freeze'],
  ['10 holder terbesar'],
  ['Honeypot', 'Skor RugCheck', 'GoPlus — bisa mint', 'GoPlus — suplemen', 'Fee transfer', 'Kontrol transfer'],
  [],
];

function chatChartHTML(check) {
  const savedTf = chartTf, savedSel = chartSel;
  chartTf = 'hour'; chartSel = -1;
  const data = chartPoints(check);
  if (!data.length) { chartTf = savedTf; chartSel = savedSel; return ''; }
  const html = '<div class="chartbox" style="margin-top:10px">' + chartSVG(check) + '<div class="chartcap">' + chartCap(check) + '</div></div>';
  chartTf = savedTf; chartSel = savedSel;
  return html;
}

function chatCardHTML(check, withChartTabs) {
  const tok = (check && check.token) || {};
  const initial = esc((tok.symbol || tok.name || '?').slice(0, 1));
  const logo = tok.imageUrl
    ? '<span class="memo-logo">' + initial + '<img src="/api/logo?u=' + encodeURIComponent(tok.imageUrl) + '" alt="Logo ' + esc(tok.name) + '" onerror="this.remove()"></span>'
    : '<span class="memo-logo">' + initial + '</span>';
  const whyQ = t('chat.whyQ.' + check.verdict) !== 'chat.whyQ.' + check.verdict ? t('chat.whyQ.' + check.verdict) : t('chat.whyQ.fallback');
  return '<div class="memo-hero">' + logo
    + '<div><div style="font-weight:800;font-size:17px">' + esc(tok.name) + ' <span class="muted">(' + esc(tok.symbol) + ')</span></div>'
    + verdictBadge(check.verdict) + ' <span class="muted small">' + esc(t('memo.score', { score: check.score })) + '</span> ' + modeTag(check.recorded) + '</div>'
    + '<span class="memo-leni"><span class="mascot" aria-hidden="true">' + leniFace(check.verdict) + '</span></span></div>'
    + '<div class="scorebar"><i style="width:' + Math.max(0, Math.min(100, check.score)) + '%;background:' + scoreBarColor(check.score) + '"></i></div>'
    + '<div class="small muted">' + esc(t('memo.scoreLegend')) + '</div>'
    + '<div class="addr">' + esc(tok.address) + '</div>'
    + '<div class="sub2 small">' + esc(t('memo.poolChecked', { dex: tok.dex || 'Solana', label: check.fetchedAtLabel })) + '</div>'
    + unknownBlock(check)
    + (withChartTabs ? chartHTML(check) : chatChartHTML(check))
    + (check.moneyFraming ? '<p class="money">' + esc(check.moneyFraming) + '</p>' : '')
    + evidencePreviewHTML(check)
    + memoMeta(check)
    + '<div class="why">' + esc(check.conclusion) + '</div>'
    + conflictBlock(check)
    + '<div class="chat-actions"><a class="btn primary" href="#/bukti">' + esc(t('memo.seeEvidence')) + '</a><a class="btn ghost trade-btn" href="https://dexscreener.com/solana/' + esc(tok.address) + '" target="_blank" rel="noopener">' + esc(t('memo.trading')) + '</a></div>'
    + '<div style="margin-top:10px"><a class="small" href="#/memo">' + esc(t('memo.fullMemo')) + '</a></div>'
    + '<div class="chat-chips"><button class="chip" data-why="1">' + esc(whyQ) + '</button><a class="chip" href="#/jelaskan">' + esc(t('memo.explainSimple')) + '</a></div>';
}

function chatProgressHTML(e) {
  if (e.cancelled) return esc(t('chat.cancelled'));
  if (e.error) return esc(t('chat.checkFailed', { msg: e.error })) + '<br>' + esc(t('chat.searchFailedRetry')) + '<div class="chat-chips"><button class="chip" data-retry="' + esc(e.addr) + '">' + esc(t('chat.retry')) + '</button></div>';
  if (e.noResults) return esc(e.message || t('chat.noResultsDefault')) + '<div class="small muted" style="margin-top:6px">' + esc(t('chat.retryNote')) + '</div>';
  const steps = stepsList();
  let h = t('chat.checking') + '<div style="margin-top:8px">';
  steps.forEach((s, i) => {
    const done = !!e.check || i < e.stepIdx;
    const doing = !e.check && i === e.stepIdx;
    const icon = done ? '✓' : doing ? '<span class="spin"></span>' : (i + 1);
    let sum = esc(s.sum);
    if (e.check) {
      const ev = e.check.evidence || [];
      const row = STEP_EVIDENCE_LABELS[i].map((l) => ev.find((x) => x.label === l)).find(Boolean);
      if (row) sum = esc(plainValue(row)) + ' — ' + esc(plainSource(row.source)) + (row.url ? ' · <a href="' + esc(row.url) + '" target="_blank" rel="noopener">' + esc(t('common.source')) + '</a>' : '');
      else if (i === 4) sum = 'Verdict ' + esc(verdictLabel(e.check.verdict) || e.check.verdict) + ' · ' + t('memo.score', { score: e.check.score });
    }
    h += '<div class="step' + (done ? ' done' : doing ? ' doing' : '') + '"><span class="ic">' + icon + '</span><div><b>' + esc(s.label) + '</b><div class="sum">' + sum + '</div></div></div>';
  });
  h += '</div>';
  if (!e.done) h += '<div class="chat-chips"><button class="chip" data-cancel="1">' + esc(t('chat.cancel')) + '</button></div>';
  return h;
}

function whyHTML(check) {
  const reasons = (check.breakdown || []).map((b) => '<li>' + esc(b.reason) + ' (+' + b.points + ')</li>').join('');
  if (reasons) {
    return esc(t('chat.whyTitle')) + '<ul style="margin:6px 0 0 16px;line-height:1.7">' + reasons + '</ul><div class="small muted" style="margin-top:6px">' + esc(t('chat.whyTotal', { score: check.score })) + '</div>';
  }
  return esc(t('chat.whyNone', { label: verdictLabel(check.verdict) || check.verdict }));
}

function chatEntryHTML(e) {
  if (e.kind === 'me') return '<div class="msg-row me"><div class="bubble user">' + esc(e.text) + '</div></div>';
  if (e.kind === 'greeting') {
    return '<div class="msg-row">' + '<div class="bubble agent">' + esc(t('chat.greeting'))
      + (state.status && state.status.mode === 'demo' ? '<div class="small muted" style="margin-top:8px">' + esc(t('chat.demoNote')) + '</div>' : '')
      + '<div class="chat-chips"><button class="chip" data-chip-ex="Bonk">' + esc(t('chat.example', { name: 'Bonk' })) + '</button><button class="chip" data-chip-ex="Jupiter">' + esc(t('chat.example', { name: 'Jupiter' })) + '</button><button class="chip" data-chip-ex="XYZ">' + esc(t('chat.example', { name: 'XYZ' })) + '</button></div></div></div>';
  }
  if (e.kind === 'searching') {
    return '<div class="msg-row">' + '<div class="bubble agent"><span class="typing-dots" aria-hidden="true"><i></i><i></i><i></i></span> ' + esc(t('chat.searching', { q: e.q })) + '</div></div>';
  }
  if (e.kind === 'searchError') {
    return '<div class="msg-row">' + '<div class="bubble agent">' + esc(t('chat.searchFailed', { msg: e.message })) + '<br>' + esc(t('chat.searchFailedRetry')) + '</div></div>';
  }
  if (e.kind === 'msg') {
    return '<div class="msg-row">' + '<div class="bubble agent">' + esc(t(e.key)) + '</div></div>';
  }
  if (e.kind === 'why') {
    return '<div class="msg-row">' + '<div class="bubble agent">' + whyHTML(e.check) + '</div></div>';
  }
  if (e.kind === 'card') {
    return '<div class="msg-row">' + '<div class="chat-card">' + chatCardHTML(e.check) + '</div></div>';
  }
  if (e.kind === 'options') {
    const scopeQ = /\?|\b(berita|apa|bagaimana|gimana|kenapa|kapan|siapa|apakah|tolong|jelaskan|news|what|how|why|when|who|is|are|can|could|should|tell|explain)\b/i.test(e.q);
    const dis = e.answered ? ' disabled' : '';
    const body = e.cands.length
      ? esc(t('chat.foundCandidates', { q: e.q })) + ' ' + modeTag(e.recorded)
        + e.cands.map((c, i) => '<button class="cand" data-opt="' + i + '"' + dis + '><span class="dot">' + esc((c.symbol || '?')[0]) + logoImgHTML(c.imageUrl, c.name) + '</span><span><b>' + esc(c.name) + ' (' + esc(c.symbol) + ')</b>'
          + (c.note ? ' <span class="best">' + esc(c.note === 'Paling meyakinkan' ? t('candidates.bestNote') : c.note) + '</span>' : '')
          + '<span class="meta"><br>' + shortAddr(c.address) + ' · ' + (c.gtVerified ? esc(t('chat.verified')) + ' · ' : '')
          + (c.liquidityUsd !== null && c.liquidityUsd !== undefined ? esc(t('chat.liquidity', { usd: fmtUSD(c.liquidityUsd) })) + ' · ' : '')
          + (c.holderCount ? esc(holdersText(c.holderCount)) : esc(t('chat.holdersUnknown'))) + '</span></span></button>').join('')
        + '<div class="small muted" style="margin-top:8px">' + esc(t('chat.noGuess')) + '</div>'
      : scopeQ
        ? esc(t('chat.scope')) + '<div class="chat-chips"><button class="chip" data-chip-ex="Bonk">' + esc(t('chat.example', { name: 'Bonk' })) + '</button></div>'
        : esc(t('chat.noCandidates', { q: e.q }));
    return '<div class="msg-row">' + '<div class="bubble agent">' + body + '</div></div>';
  }
  if (e.kind === 'confirm') {
    const c = e.cand;
    const dis = e.answered ? ' disabled' : '';
    return '<div class="msg-row">' + '<div class="bubble agent">' + esc(t('chat.confirmTitle')) + ' ' + modeTag(e.recorded)
      + '<div class="card"><div class="memo-hero"><span class="memo-logo">' + esc((c.symbol || '?')[0]) + logoImgHTML(c.imageUrl, c.name) + '</span><h3>' + esc(c.name) + ' (' + esc(c.symbol) + ')</h3></div>'
      + '<div class="addr" style="margin-top:8px">' + esc(c.address) + '</div>'
      + '<div style="margin-top:10px"><a class="pill-btn" href="https://solscan.io/token/' + esc(c.address) + '" target="_blank" rel="noopener">Solscan ↗</a>'
      + '<a class="pill-btn" href="https://dexscreener.com/solana/' + esc(c.address) + '" target="_blank" rel="noopener">DexScreener ↗</a>'
      + '<a class="pill-btn" href="https://birdeyeterminal.com/solana/token/' + esc(c.address) + '" target="_blank" rel="noopener">Birdeye ↗</a></div>'
      + '<p class="small muted" style="margin-top:10px">' + (c.gtVerified ? esc(t('chat.verified')) + '. ' : '')
      + (c.liquidityUsd ? esc(t('chat.liquidity', { usd: fmtUSD(c.liquidityUsd) })) + '. ' : '')
      + (c.holderCount ? esc(holdersText(c.holderCount)) + '.' : '') + '</p></div>'
      + '<div class="chat-chips"><button class="chip" data-yes="1"' + dis + '>' + esc(t('chat.yes')) + '</button><button class="chip" data-no="1"' + dis + '>' + esc(t('chat.no')) + '</button></div>'
      + '</div></div>';
  }
  if (e.kind === 'progress') return '<div class="msg-row">' + '<div class="bubble agent">' + chatProgressHTML(e) + '</div></div>';
  return '<div class="msg-row">' + '<div class="bubble agent">' + e.html + '</div></div>';
}

let prevLastKind = null;
let prevChatLen = -1;
function renderChatMsgs() {
  const box = $('#chatMsgs');
  if (!box) return;
  const last = state.chatLog[state.chatLog.length - 1];
  const kindChanged = prevLastKind !== null && last && last.kind !== prevLastKind;
  const grew = prevChatLen !== -1 && state.chatLog.length > prevChatLen;
  prevLastKind = last ? last.kind : null;
  prevChatLen = state.chatLog.length;
  box.innerHTML = state.chatLog.map(chatEntryHTML).join('');
  if (kindChanged || grew) {
    const rows = box.querySelectorAll('.msg-row');
    const row = rows[rows.length - 1];
    if (row) row.classList.add('msg-new');
  }
  watchLeniSlots();
  renderDeskPanel();
}

/* Panel laporan desktop (≥1024px): menampilkan memo state.currentCheck
   yang sama dengan kartu chat, memakai chatCardHTML yang sama. Di bawah
   1024px panel disembunyikan CSS dan fungsi ini tidak berpengaruh.
   Di-render ulang hanya bila objek check atau bahasa berubah — render
   ulang saat langkah progress akan menghancurkan slot Leni dan membuat
   Leni bolak-balik. Tombol di panel: tautan hash bekerja alami; baris
   bukti dan chip "kenapa" diikat lokal di sini karena onChatClick hanya
   terdelegasi di #chatMsgs. */
let deskPanelCheck;
let deskPanelLang = '';
let deskPanelPending = '';
/* Pemeriksaan yang sedang berjalan: panel menampilkan kartu progress,
   bukan memo lama, sampai check selesai (berhasil/gagal/batal). */
let deskPending = null;
function renderPanelChart(check) {
  const el = document.getElementById('deskPanel');
  if (!el) return;
  const box = el.querySelector('#chartBox');
  if (box) box.innerHTML = chartSVG(check);
  const cap = el.querySelector('#chartCap');
  if (cap) cap.innerHTML = chartCap(check);
  el.querySelectorAll('[data-tf]').forEach((b) => b.classList.toggle('on', b.dataset.tf === chartTf));
  el.querySelectorAll('[data-pt]').forEach((c) => { c.onclick = () => { chartSel = Number(c.dataset.pt); renderPanelChart(check); }; });
}
function renderDeskPanel() {
  const el = document.getElementById('deskPanel');
  if (!el) return;
  const check = state.currentCheck;
  const pendingLabel = deskPending ? deskPending.label : '';
  if (check === deskPanelCheck && lang === deskPanelLang && pendingLabel === deskPanelPending) return;
  const isNew = (!!check && check !== deskPanelCheck) || pendingLabel !== deskPanelPending;
  deskPanelCheck = check;
  deskPanelLang = lang;
  deskPanelPending = pendingLabel;
  if (deskPending) {
    el.innerHTML = '<div class="deskpanel-head">' + esc(deskPending.label) + '</div>'
      + '<div class="chat-card deskpanel-new"><div class="bubble agent"><span class="typing-dots" aria-hidden="true"><i></i><i></i><i></i></span> ' + esc(t('deskpanel.checking', { name: deskPending.label })) + '</div></div>';
  } else if (!check) {
    el.innerHTML = '<div class="deskpanel-head">' + esc(t('deskpanel.title')) + '</div>'
      + '<div class="empty">' + esc(t('deskpanel.empty')) + '</div>';
  } else {
    el.innerHTML = '<div class="deskpanel-head">' + esc(check.token.name) + ' <span class="muted small">' + esc(t('memo.score', { score: check.score })) + '</span></div>'
      + '<div class="chat-card' + (isNew ? ' deskpanel-new' : '') + '">' + chatCardHTML(check, true) + '</div>';
    el.querySelectorAll('[data-ev]').forEach((b) => {
      b.onclick = () => { const row = b.closest('.evx'); if (row) row.classList.toggle('open'); };
    });
    el.querySelectorAll('[data-why]').forEach((b) => {
      b.onclick = () => {
        if (!state.currentCheck) return;
        location.hash = '#/';
        chatPush({ kind: 'why', check: state.currentCheck });
      };
    });
    el.querySelectorAll('[data-tf]').forEach((b) => {
      b.onclick = () => { chartTf = b.dataset.tf; chartSel = -1; renderPanelChart(check); };
    });
    el.querySelectorAll('[data-pt]').forEach((c) => {
      c.onclick = () => { chartSel = Number(c.dataset.pt); renderPanelChart(check); };
    });
  }
  watchLeniSlots();
}

function chatScroll() {
  requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight));
}

function chatPush(e) {
  state.chatLog.push(e);
  renderChatMsgs();
  chatScroll();
}

function openCheckInChat(addr) {
  pendingChatCheck = { address: addr, display: t('chat.recheck', { short: shortAddr(addr) }) };
  location.hash = '#/';
}

async function chatAsk(q, display) {
  q = (q || '').trim();
  if (!q) return;
  if (chatAbort) { toast(t('chat.waitCheck')); return; }
  const dl = detectLang(q);
  if (dl && dl !== lang) setLang(dl);
  chatPush({ kind: 'me', text: display || q });
  const addr = extractAddress(q);
  if (addr) { chatStartCheck(addr); return; }
  const searching = { kind: 'searching', q };
  chatPush(searching);
  try {
    const data = await api('/api/candidates?q=' + encodeURIComponent(q));
    const cands = data.candidates || [];
    state.chatLog[state.chatLog.length - 1] = { kind: 'options', q, cands, recorded: data.recorded };
    renderChatMsgs(); chatScroll();
  } catch (err) {
    state.chatLog[state.chatLog.length - 1] = { kind: 'searchError', message: err.message };
    renderChatMsgs(); chatScroll();
  }
}

async function chatStartCheck(addr) {
  if (chatAbort) return;
  const entry = { kind: 'progress', addr, stepIdx: 0, check: null, done: false, cancelled: false, error: null, noResults: false, message: '' };
  chatPush(entry);
  deskPending = { label: shortAddr(addr) };
  renderDeskPanel();
  chatAbort = new AbortController();
  leniIdleOff();
  const timer = setInterval(() => {
    if (entry.stepIdx < 4) { entry.stepIdx++; renderChatMsgs(); }
  }, 700);
  try {
    const res = await fetch('/api/check?address=' + encodeURIComponent(addr), { signal: chatAbort.signal, headers: { 'Accept-Language': lang } });
    const check = await res.json().catch(() => ({}));
    clearInterval(timer);
    chatAbort = null;
    if (!res.ok) throw new Error(check.error || ('HTTP ' + res.status));
    // Batal menang dalam race: jangan render apa pun, chat tetap bisa dipakai.
    if (entry.cancelled) return;
    // Respons malformed (mis. body terbaca '{}') tidak boleh jadi kartu:
    // kartu tanpa token membuat renderChatMsgs throw di setiap render.
    if (!check.token || typeof check.token !== 'object' || !check.signals) {
      throw new Error('Bad check response');
    }
    if (check.noResults) {
      entry.done = true; entry.noResults = true; entry.message = check.message || '';
      state.currentCheck = null;
      renderChatMsgs(); chatScroll();
      return;
    }
    state.currentCheck = check;
    entry.done = true; entry.check = check;
    renderChatMsgs();
    chatPush({ kind: 'card', check });
  } catch (e) {
    clearInterval(timer);
    chatAbort = null;
    if (e.name === 'AbortError') return;
    entry.done = true; entry.error = e.message;
    renderChatMsgs(); chatScroll();
  } finally {
    deskPending = null;
    renderDeskPanel();
    pokeLeniIdle();
  }
}

function onChatClick(e) {
  const el = e.target.closest('button, a');
  if (!el) return;
  if (el.dataset.chipEx) { chatAsk(el.dataset.chipEx); return; }
  if (el.dataset.opt !== undefined) {
    const entry = [...state.chatLog].reverse().find((x) => x.kind === 'options');
    if (!entry || entry.answered) return;
    const cand = entry.cands[Number(el.dataset.opt)];
    if (!cand) return;
    // Satu klik = satu konfirmasi; ketukan cepat berikutnya diabaikan dan
    // tombolnya tampil nonaktif setelah render ulang.
    entry.answered = true;
    chatPush({ kind: 'confirm', cand, answered: false, recorded: entry.recorded });
    return;
  }
  if (el.dataset.yes !== undefined || el.dataset.no !== undefined) {
    const entry = [...state.chatLog].reverse().find((x) => x.kind === 'confirm' && !x.answered);
    if (!entry) return;
    entry.answered = true;
    if (el.dataset.yes !== undefined) {
      chatPush({ kind: 'me', text: t('chat.yes') });
      chatStartCheck(entry.cand.address);
    } else {
      renderChatMsgs();
      chatPush({ kind: 'msg', key: 'chat.nope' });
    }
    return;
  }
  if (el.dataset.why !== undefined) {
    const check = state.currentCheck;
    if (!check) return;
    chatPush({ kind: 'why', check });
    return;
  }
  if (el.dataset.retry !== undefined) { chatStartCheck(el.dataset.retry); return; }
  if (el.dataset.cancel !== undefined) {
    const entry = [...state.chatLog].reverse().find((x) => x.kind === 'progress' && !x.done);
    if (entry) { entry.done = true; entry.cancelled = true; }
    if (chatAbort) chatAbort.abort();
    renderChatMsgs();
    return;
  }
  if (el.hasAttribute('data-ev')) {
    const btn = el.closest('.evx');
    if (btn) btn.classList.toggle('open');
    return;
  }
}

function renderChat() {
  evOpen = -1;
  if (!state.chatLog.length) {
    state.chatLog.push({ kind: 'greeting' });
  }
  view.innerHTML = '<div class="chat-wrap"><div id="chatMsgs"></div>'
    + '<form class="chat-composer" id="chatForm"><div class="composer-bar"><input type="text" id="chatInput" placeholder="' + esc(t('chat.placeholder')) + '" autocomplete="off"><button type="submit" aria-label="' + esc(t('chat.send')) + '">➤</button></div></form></div>';
  document.body.classList.remove('drawer-open');
  renderChatMsgs();
  $('#chatForm').onsubmit = (ev) => {
    ev.preventDefault();
    const inp = $('#chatInput');
    const q = inp.value;
    inp.value = '';
    inp.focus();
    if (!q.trim()) { toast(t('chat.typeFirst')); return; }
    chatAsk(q);
  };
  $('#chatMsgs').addEventListener('click', onChatClick);
  if (pendingChatCheck) {
    const p = pendingChatCheck;
    pendingChatCheck = null;
    chatAsk(p.address, p.display);
  } else {
    chatScroll();
  }
}

function thresholdCardHTML(check) {
  const price = check.price && typeof check.price.usd === 'number' ? fmtPrice(check.price.usd) : '—';
  return '<div class="card" id="thresholdCard"><h3>' + esc(t('threshold.title')) + '</h3>'
    + '<p class="small muted" style="margin-top:4px">' + t('threshold.text', { price: esc(price) }) + '</p>'
    + '<form id="thresholdForm" class="threshold-row"><input type="number" id="thresholdInput" step="any" min="0" inputmode="decimal" placeholder="' + esc(t('threshold.placeholder')) + '"><button class="pill-btn" type="submit">' + esc(t('threshold.save')) + '</button><button class="pill-btn" type="button" id="thresholdDelete" style="display:none">' + esc(t('threshold.remove')) + '</button></form>'
    + '<p class="small" id="thresholdStatus" style="margin-top:8px"></p></div>';
}

async function loadThresholdCard(check) {
  const statusEl = $('#thresholdStatus');
  const input = $('#thresholdInput');
  const form = $('#thresholdForm');
  const delBtn = $('#thresholdDelete');
  if (!form || !input) return;
  let entry = null;
  try {
    const data = await api('/api/watch');
    entry = (data.watch || []).find((w) => w.address === check.token.address) || null;
  } catch { /* anggap belum dipantau */ }
  const price = check.price && typeof check.price.usd === 'number' ? check.price.usd : null;
  const render = () => {
    const has = !!(entry && typeof entry.thresholdUsd === 'number');
    if (delBtn) delBtn.style.display = has ? '' : 'none';
    if (has) {
      input.value = entry.thresholdUsd;
      let side = '';
      if (price !== null) {
        side = price < entry.thresholdUsd ? t('threshold.below')
          : price > entry.thresholdUsd ? t('threshold.above')
          : t('threshold.exact');
      }
      statusEl.textContent = t('threshold.active', { t: fmtPrice(entry.thresholdUsd) }) + side + t('threshold.watchedSuffix');
    } else {
      statusEl.textContent = entry ? t('threshold.noThresholdWatched') : t('threshold.noThresholdUnwatched');
    }
  };
  render();
  if (delBtn) delBtn.onclick = async () => {
    try {
      const r = await api('/api/watch/threshold', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: check.token.address, thresholdUsd: null, lang }) });
      if (!r.ok) { toast(r.error || t('threshold.deleteFailed')); return; }
      entry = { thresholdUsd: null, lastPriceUsd: r.lastPriceUsd };
      input.value = '';
      toast(t('threshold.deleted'));
      render();
    } catch (err) { toast(t('common.failed', { msg: err.message })); }
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const raw = input.value.trim();
    if (!raw) { toast(t('threshold.fillFirst')); return; }
    try {
      const r = await api('/api/watch/threshold', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: check.token.address, thresholdUsd: Number(raw), lang }) });
      if (!r.ok) { toast(r.error || t('threshold.saveFailed')); return; }
      entry = { thresholdUsd: r.thresholdUsd, lastPriceUsd: r.lastPriceUsd };
      toast(t('threshold.saved'));
      render();
    } catch (err) { toast(t('common.failed', { msg: err.message })); }
  };
}

function memoFootHTML() {
  return '<div class="card" id="memoFoot"><h3>' + esc(t('memoFoot.title')) + '</h3><p class="small muted" style="margin-top:4px"><span class="spin"></span> ' + esc(t('common.loading')) + '</p></div>';
}

async function loadMemoFoot(check) {
  const el = $('#memoFoot');
  if (!el) return;
  const addr = check.token.address;
  let hist = null, watch = null, mine = null;
  let intervalMin = 15;
  try {
    const [h, w, s] = await Promise.all([
      api('/api/history'), api('/api/watch'),
      api('/api/settings').catch(() => null),
    ]);
    hist = (h.history || []).find((x) => x.address === addr) || null;
    watch = (w.watch || []).find((x) => x.address === addr) || null;
    mine = (w.alerts || []).filter((a) => a.address === addr);
    state.alerts = w.alerts || state.alerts; updateAlertBadge();
    if (s && s.settings && typeof s.settings.watchIntervalMin === 'number') intervalMin = s.settings.watchIntervalMin;
  } catch {
    el.innerHTML = '<h3>' + esc(t('memoFoot.title')) + '</h3><p class="small muted" style="margin-top:4px">' + esc(t('memoFoot.failed')) + '</p>';
    return;
  }
  const unread = (mine || []).filter((a) => !a.read).length;
  const histVal = hist
    ? t('memoFoot.lastCheck', { label: hist.checkedAtLabel, score: hist.score }) + (hist.changes && hist.changes.length ? t('memoFoot.changes', { n: hist.changes.length }) : '')
    : t('memoFoot.firstCheck');
  const watchVal = watch
    ? t('memoFoot.watched', { n: intervalMin }) + (typeof watch.thresholdUsd === 'number' ? t('memoFoot.withThreshold', { t: fmtPrice(watch.thresholdUsd) }) : t('memoFoot.noThreshold'))
    : t('memoFoot.notWatched');
  const alertVal = unread > 0 ? t('memoFoot.unread', { n: unread }) : t('memoFoot.noUnread');
  el.innerHTML = '<h3>' + esc(t('memoFoot.title')) + '</h3>'
    + '<a class="footrow" href="#/riwayat"><span class="fl">' + esc(t('memoFoot.history')) + '</span><span class="fv">' + esc(histVal) + ' ›</span></a>'
    + '<a class="footrow" href="#/pantau"><span class="fl">' + esc(t('memoFoot.reminder')) + '</span><span class="fv">' + esc(watchVal) + ' ›</span></a>'
    + '<a class="footrow" href="#/peringatan"><span class="fl">' + esc(t('memoFoot.alerts')) + '</span><span class="fv">' + esc(alertVal) + ' ›</span></a>';
}

function renderMemo() {
  const check = state.currentCheck;
  if (!check) { location.hash = '#/'; return; }
  chartTf = 'hour'; chartSel = -1; evOpen = -1;
  view.innerHTML = '<h1>' + esc(t('memo.pageTitle')) + '</h1>' + memoHTML(check) + memoActions(check) + thresholdCardHTML(check) + memoFootHTML();
  view.querySelectorAll('[data-tf]').forEach((b) => { b.onclick = () => { chartTf = b.dataset.tf; chartSel = -1; renderChart(check); }; });
  renderChart(check);
  view.querySelectorAll('[data-ev]').forEach((b) => { b.onclick = () => { const i = Number(b.dataset.ev); evOpen = evOpen === i ? -1 : i; view.querySelectorAll('[data-ev]').forEach((x) => x.classList.toggle('open', Number(x.dataset.ev) === evOpen)); }; });
  $('#btnWatch').onclick = async () => {
    try {
      const r = await api('/api/watch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: check.token.address, lang }) });
      toast(r.already ? t('memo.alreadyWatched') : t('memo.addedWatch'));
      location.hash = '#/pantau';
    } catch (e) { toast(t('common.failed', { msg: e.message })); }
  };
  $('#btnRecheck').onclick = () => { pendingChatCheck = { address: check.token.address, display: t('chat.recheck', { short: check.token.name }) }; location.hash = '#/'; };
  loadThresholdCard(check);
  loadMemoFoot(check);
}

// Bahasa awam untuk layar Bukti + pratinjau memo: label/nilai/sumber teknis
// dari engine diterjemahkan di tampilan saja. Kontrak data (label teknis)
// tidak berubah — filter pratinjau, langkah working, dan tes tetap memakainya.
const PLAIN_LABELS = {
  'Likuiditas pool': 'Uang yang bisa langsung ditukar',
  '10 holder terbesar': '10 orang terbesar pegang',
  'Jumlah holder': 'Jumlah pemegang',
  'Otoritas mint': 'Pembuat bisa cetak koin baru?',
  'Otoritas freeze': 'Pembuat bisa membekukan koin?',
  'Ekstensi Token-2022': 'Fitur tambahan token',
  'Harga 24 jam': 'Harga 24 jam',
  'Umur pool': 'Sudah berapa lama diperdagangkan',
  'Honeypot': 'Bisa dijual atau tidak? (honeypot)',
  'Skor RugCheck': 'Nilai pemeriksa luar (RugCheck)',
  'LP terkunci (RugCheck)': 'Uang pool yang terkunci',
  'Risiko RugCheck': 'Risiko menurut RugCheck',
  'GoPlus — bisa mint': 'GoPlus: pembuat bisa cetak koin?',
  'GoPlus — bisa dibekukan': 'GoPlus: pembuat bisa membekukan?',
  'GoPlus — metadata bisa diubah': 'GoPlus: info token bisa diubah?',
  'GoPlus — transfer hook': 'GoPlus: ada kait transfer?',
  'GoPlus — suplemen': 'Pemeriksa luar (GoPlus)',
  'Fee transfer': 'Potongan saat pindah tangan',
  'Jual di riwayat pool': 'Sudah ada yang berhasil jual?',
  'Kontrol transfer': 'Pembuat bisa memblokir jualan?',
  'Bagian creator': 'Bagian pembuat',
};
const EXT_NAMES = {
  transferFeeConfig: 'fee transfer', metadataPointer: 'penunjuk metadata', tokenMetadata: 'info token',
  transferHook: 'kait transfer', permanentDelegate: 'delegasi permanen', pausable: 'bisa dijeda',
  nonTransferable: 'tak bisa dipindah', defaultAccountState: 'status akun bawaan',
  mintCloseAuthority: 'otoritas tutup mint', interestBearingConfig: 'bunga',
  confidentialTransferMint: 'transfer rahasia', confidentialTransferFeeConfig: 'fee transfer rahasia',
  scaledUiAmountConfig: 'skala jumlah', groupPointer: 'penunjuk grup',
  groupMemberPointer: 'penunjuk anggota grup', tokenGroup: 'grup token', tokenGroupMember: 'anggota grup',
};
const PLAIN_LABELS_EN = {
  'Likuiditas pool': 'Money that can be swapped right away',
  '10 holder terbesar': 'Held by the 10 largest holders',
  'Jumlah holder': 'Number of holders',
  'Otoritas mint': 'Can the creator mint new coins?',
  'Otoritas freeze': 'Can the creator freeze coins?',
  'Ekstensi Token-2022': 'Extra token features',
  'Harga 24 jam': '24h price',
  'Umur pool': 'How long it has traded',
  'Honeypot': 'Can it be sold? (honeypot)',
  'Skor RugCheck': 'Outside checker score (RugCheck)',
  'LP terkunci (RugCheck)': 'Pool money that is locked',
  'Risiko RugCheck': 'Risk according to RugCheck',
  'GoPlus — bisa mint': 'GoPlus: can the creator mint?',
  'GoPlus — bisa dibekukan': 'GoPlus: can the creator freeze?',
  'GoPlus — metadata bisa diubah': 'GoPlus: can token info be changed?',
  'GoPlus — transfer hook': 'GoPlus: is there a transfer hook?',
  'GoPlus — suplemen': 'Outside checker (GoPlus)',
  'Fee transfer': 'Fee taken on every transfer',
  'Jual di riwayat pool': 'Has anyone managed to sell?',
  'Kontrol transfer': 'Can the creator block selling?',
  'Bagian creator': 'Creator share',
};
const EXT_NAMES_EN = {
  transferFeeConfig: 'transfer fee', metadataPointer: 'metadata pointer', tokenMetadata: 'token info',
  transferHook: 'transfer hook', permanentDelegate: 'permanent delegate', pausable: 'pausable',
  nonTransferable: 'non-transferable', defaultAccountState: 'default account state',
  mintCloseAuthority: 'mint close authority', interestBearingConfig: 'interest-bearing',
  confidentialTransferMint: 'confidential transfer', confidentialTransferFeeConfig: 'confidential transfer fee',
  scaledUiAmountConfig: 'scaled amount', groupPointer: 'group pointer',
  groupMemberPointer: 'group member pointer', tokenGroup: 'token group', tokenGroupMember: 'token group member',
};
function plainLabel(l) { return (lang === 'en' ? PLAIN_LABELS_EN[l] : PLAIN_LABELS[l]) || l; }
function plainExtList(v) {
  const names = lang === 'en' ? EXT_NAMES_EN : EXT_NAMES;
  return String(v).split(',').map((s) => names[s.trim()] || s.trim()).join(', ');
}
function plainValue(e) {
  const out = plainValueId(e);
  if (lang !== 'en') return out;
  return translatePlainValue(out, e);
}
function translatePlainValue(v, e) {
  const s = String(v);
  // Label yang nilainya daftar ekstensi: terjemahkan dari nilai mentah,
  // bukan dari hasil Indonesia (nama ekstensi sudah diterjemahkan sekali).
  if (e && e.label === 'Ekstensi Token-2022') return plainExtList(e.value);
  if (e && e.label === 'Kontrol transfer') {
    const raw = String(e.value || '');
    const m0 = raw.match(/^Ada: (.+)$/);
    if (m0) return 'Present: ' + plainExtList(m0[1]);
  }
  const exact = {
    'Tidak bisa': 'No',
    'Masih bisa': 'Still can',
    'Bisa dijual — simulasi berhasil': 'Sellable — simulation succeeded',
    'Belum pasti — simulasi gagal, bukan berarti honeypot': 'Uncertain — simulation failed, not proof of a honeypot',
    'Ya — ditandai CoinGecko': 'Yes — flagged by CoinGecko',
    'Tidak': 'No',
    'Tidak ada potongan': 'No fee',
    'Tidak ada datanya': 'No data',
    'Tidak bisa diambil': 'Couldn’t be fetched',
    'Tidak bisa memblokir jualan': 'Cannot block selling',
    'Masih bisa cetak koin baru': 'Can still mint new coins',
    'Tidak bisa cetak koin baru': 'Cannot mint new coins',
    'Tidak dijalankan di mode demo': 'Not run in demo mode',
    'Tidak diketahui': 'Unknown',
    'Tidak bisa dipastikan': 'Cannot be determined',
    'Tidak dilaporkan': 'Not reported',
    'Tidak ada': 'None',
  };
  if (exact[s] !== undefined) return exact[s];
  let m = s.match(/^([\d.,]+)% dari setiap pindahan$/);
  if (m) return m[1] + '% of every transfer';
  m = s.match(/^Belum ada yang berhasil jual dari (\d+) jualan terakhir$/);
  if (m) return 'No successful sale in the last ' + m[1] + ' trades';
  m = s.match(/^(\d+) dari (\d+) jualan terakhir berhasil$/);
  if (m) return m[1] + ' of the last ' + m[2] + ' trades succeeded';
  m = s.match(/^(\d+) hari$/);
  if (m) return m[1] + ' days';
  // Angka format Indonesia dalam nilai contoh: lihat reformatIdNumber.
  return reformatIdNumber(s);
}
function plainValueId(e) {
  const v = e.value;
  if (e.label === 'Otoritas mint' || e.label === 'Otoritas freeze') {
    if (v === 'Dicabut') return 'Tidak bisa';
    if (v === 'Masih aktif') return 'Masih bisa';
    return v;
  }
  if (e.label === 'Honeypot') {
    if (v === 'Tidak terdeteksi — simulasi jual berhasil') return 'Bisa dijual — simulasi berhasil';
    if (v === 'Simulasi jual gagal — belum tentu honeypot') return 'Belum pasti — simulasi gagal, bukan berarti honeypot';
    if (v === 'Ya — ditandai CoinGecko') return 'Ya — ditandai CoinGecko';
    if (v === 'Tidak') return 'Tidak';
    return v;
  }
  if (e.label === 'Fee transfer') {
    if (v === '0% — tidak ada fee') return 'Tidak ada potongan';
    if (v === 'Tidak dilaporkan') return 'Tidak ada datanya';
    const m = String(v).match(/^([\d.,]+)% dari setiap transfer$/);
    if (m) return m[1] + '% dari setiap pindahan';
    return v;
  }
  if (e.label === 'Jual di riwayat pool') {
    const m = String(v).match(/^(\d+) jual dari (\d+) trade terakhir$/);
    if (m) return Number(m[1]) === 0 ? 'Belum ada yang berhasil jual dari ' + m[2] + ' jualan terakhir' : m[1] + ' dari ' + m[2] + ' jualan terakhir berhasil';
    if (v === 'Gagal diambil') return 'Tidak bisa diambil';
    return v;
  }
  if (e.label === 'Kontrol transfer') {
    if (v === 'Tidak ada — program token tidak bisa memblokir jual') return 'Tidak bisa memblokir jualan';
    const m = String(v).match(/^Ada: (.+)$/);
    if (m) return 'Ada: ' + plainExtList(m[1]);
    return v;
  }
  if (e.label === 'Ekstensi Token-2022') return plainExtList(v);
  if (e.label === 'GoPlus — bisa mint') {
    if (v === 'Masih bisa mint') return 'Masih bisa cetak koin baru';
    if (v === 'Tidak bisa mint') return 'Tidak bisa cetak koin baru';
    return v;
  }
  return v;
}
function plainSource(s) {
  const base = String(s || '').split(' — ')[0];
  return base.replace('Jupiter Ultra', 'Jupiter');
}

// Simbol per baris bukti — kunci = label teknis dari engine.
const ROW_ICONS = {
  'Likuiditas pool': '💧',
  '10 holder terbesar': '👥',
  'Jumlah holder': '🧍',
  'Otoritas mint': '🖨️',
  'Otoritas freeze': '❄️',
  'Ekstensi Token-2022': '🧩',
  'Umur pool': '📅',
  'Honeypot': '🪤',
  'Skor RugCheck': '⭐',
  'LP terkunci (RugCheck)': '🔒',
  'Risiko RugCheck': '⚠️',
  'GoPlus — bisa mint': '🖨️',
  'GoPlus — bisa dibekukan': '❄️',
  'GoPlus — metadata bisa diubah': '✏️',
  'GoPlus — transfer hook': '🔗',
  'GoPlus — suplemen': '🔎',
  'Fee transfer': '✂️',
  'Jual di riwayat pool': '💸',
  'Kontrol transfer': '🚫',
  'Bagian creator': '👤',
};
function rowIcon(e) {
  if (e.label === 'Harga 24 jam') {
    const v = String(e.value || '').trim();
    if (v.startsWith('-')) return '📉';
    if (v.startsWith('+')) return '📈';
    return '📊';
  }
  return ROW_ICONS[e.label] || '🔍';
}
function scoreBarColor(score) {
  return score <= 19 ? 'linear-gradient(90deg,#4ADE80,#14B8A6)' : (score <= 54 ? 'linear-gradient(90deg,#FBBF24,#F59E0B)' : '#F87171');
}

function renderEvidence() {
  const check = state.currentCheck;
  if (!check) { location.hash = '#/'; return; }
  const rows = (check.evidence || []).map((e) => '<div class="ev-row"><span><span class="ric">' + rowIcon(e) + '</span> <b>' + esc(plainLabel(e.label)) + '</b><br><span class="muted small">' + esc(plainSource(e.source)) + ' · ' + esc(e.time) + '</span></span><span class="rv">' + esc(plainValue(e))
    + (e.url ? '<a class="src" href="' + esc(e.url) + '" target="_blank" rel="noopener">' + esc(t('common.source')) + '</a>' : '')
    + (e.status === 'failed' ? '<span class="st-failed"><br>' + esc(t('evidence.failedShort')) + '</span>' : '') + '</span></div>').join('');
  const breakdown = (check.breakdown || []).map((b) => '<div class="kv"><span>' + esc(b.reason) + '</span><b>+' + b.points + '</b></div>').join('');
  view.innerHTML = '<h1>' + esc(t('evidence.title')) + '</h1><p class="lead">' + esc(t('evidence.lead')) + esc(check.token.name) + ' ' + verdictBadge(check.verdict) + modeTag(check.recorded) + '</p>'
    + '<div class="scorebar" style="margin-top:2px"><i style="width:' + Math.max(0, Math.min(100, check.score)) + '%;background:' + scoreBarColor(check.score) + '"></i></div><p class="small muted">' + esc(t('evidence.score', { score: check.score })) + '</p>'
    + conflictBlock(check)
    + '<div class="card"><h3>' + esc(t('evidence.allChecks')) + '</h3>' + rows + '</div>'
    + '<div class="card"><h3>' + esc(t('evidence.whyTitle')) + '</h3><div style="margin-top:6px">' + (breakdown || '<p class="small muted">' + esc(t('evidence.noRisk')) + '</p>') + '</div>'
    + '<div class="kv"><span><b>' + esc(t('evidence.totalScore')) + '</b></span><b>' + check.score + '</b></div>'
    + '<p class="small muted" style="margin-top:8px">' + esc(t('evidence.scoreFootnote')) + (check.capped ? esc(t('evidence.capped')) : '') + (check.floored ? esc(t('evidence.floored')) : '') + '</p></div>'
    + '<div class="card" id="quoteCard"><h3>' + esc(t('evidence.sellTest')) + '</h3><p class="small muted">' + esc(t('evidence.sellTestLoading')) + '</p></div>'
    + '<a class="ghost-btn" href="#/memo">' + esc(t('evidence.backToMemo')) + '</a>';
  // Kuote Jupiter: best-effort, kegagalan dinyatakan jujur.
  api('/api/quote?inputMint=' + encodeURIComponent(check.token.address) + '&amount=100000000')
    .then((q) => {
      const el = $('#quoteCard');
      if (!el) return;
      if (q.available) {
        const labels = (q.routeLabels || []).join(', ');
        const dec = check.token && typeof check.token.decimals === 'number' ? check.token.decimals : null;
        const amt = dec !== null ? (100000000 / Math.pow(10, dec)).toLocaleString(numLocale()) + ' ' + esc(check.token.symbol || 'token') : esc(t('evidence.sellTestBaseUnits'));
        const solNum = Number(q.outAmount) / 1e9;
        const out = Number.isFinite(solNum) ? solNum.toLocaleString(numLocale(), { maximumFractionDigits: 6 }) + ' SOL' : esc(q.outAmount) + ' lamport';
        el.innerHTML = '<h3>' + esc(t('evidence.sellTest')) + '</h3><p class="small" style="margin-top:6px">' + t('evidence.sellTestQuote', { amt: amt, out: out, pct: esc(q.priceImpactPct), labels: labels ? t('evidence.sellTestVia', { labels: esc(labels) }) : '' }) + '</p>';
      } else {
        let extra = '';
        // Perkiraan aritmetika dari harga CoinGecko — BUKAN kuote Jupiter.
        // Hanya di mode live; di mode demo harga adalah contoh yang direkam.
        const priceUsd = check.price && typeof check.price.usd === 'number' ? check.price.usd : null;
        const decimals = check.token && typeof check.token.decimals === 'number' ? check.token.decimals : null;
        if (!check.recorded && priceUsd !== null && decimals !== null) {
          const amount = 100000000 / Math.pow(10, decimals);
          const value = amount * priceUsd;
          extra = '<p class="small" style="margin-top:6px">' + t('evidence.sellTestEstimate', { price: fmtPrice(priceUsd), amount: amount.toLocaleString(numLocale()), symbol: esc(check.token.symbol || 'token'), value: fmtPrice(value) }) + '</p>';
        }
        el.innerHTML = '<h3>' + esc(t('evidence.sellTest')) + '</h3><p class="small muted" style="margin-top:6px">' + esc(q.reason ? translateQuoteReason(q.reason) : t('evidence.sellTestNoReason')) + '</p>' + extra;
      }
    })
    .catch(() => {
      const el = $('#quoteCard');
      if (el) el.innerHTML = '<h3>' + esc(t('evidence.sellTest')) + '</h3><p class="small muted" style="margin-top:6px">' + esc(t('evidence.sellTestUnavailable')) + '</p>';
    });
}

async function renderExplain() {
  const check = state.currentCheck;
  if (!check) { location.hash = '#/'; return; }
  view.innerHTML = '<h1>' + esc(t('explain.title')) + '</h1><p class="lead">' + esc(t('explain.lead', { name: check.token.name })) + '</p><p class="small muted"><span class="spin"></span> ' + esc(t('explain.rewriting')) + '</p>';
  try {
    const data = await api('/api/explain?address=' + encodeURIComponent(check.token.address));
    view.innerHTML = '<h1>' + esc(t('explain.title')) + '</h1><p class="lead">' + esc(t('explain.lead', { name: check.token.name })) + ' ' + verdictBadge(check.verdict) + modeTag(data.recorded) + '</p>'
      + data.lines.map((l) => '<div class="card"><h3>' + esc(l.title) + '</h3><p style="margin-top:6px;font-size:14px;line-height:1.65">' + esc(l.body) + '</p></div>').join('')
      + '<a class="grad-btn" href="#/memo">' + esc(t('explain.backFull')) + '</a>';
  } catch (e) {
    view.innerHTML = '<div class="empty">' + esc(t('explain.loadFailed', { msg: e.message })) + '</div><a class="ghost-btn" href="#/memo">' + esc(t('explain.backMemo')) + '</a>';
  }
}

async function renderCompare() {
  const check = state.currentCheck;
  if (!check) { location.hash = '#/'; return; }
  const addr = check.token.address;
  view.innerHTML = '<h1>' + esc(t('compare.title')) + '</h1><p class="lead">' + esc(t('compare.lead', { name: check.token.name })) + '</p><p class="small muted" style="margin-top:10px"><span class="spin"></span> ' + esc(t('compare.searching')) + '</p>';
  try {
    const data = await api('/api/compare?address=' + encodeURIComponent(addr));
    const items = [ { address: addr, name: check.token.name, symbol: check.token.symbol, imageUrl: check.token.imageUrl || null, liquidityUsd: check.signals.liquidityUsd, top10Pct: check.signals.top10Pct, mintAuthority: check.signals.mintAuthority, priceChange24h: check.signals.priceChange24h, verdict: check.verdict, score: check.score, recorded: check.recorded, self: true }, ...(data.items || []) ];
    view.innerHTML = '<h1>' + esc(t('compare.title')) + '</h1><p class="lead">' + esc(t('compare.leadLoaded')) + (data.note ? ' ' + esc(data.note) : '') + '</p>'
      + items.map((it) => '<div class="card" ' + (it.self ? 'style="border-color:rgba(74,222,128,.5)"' : '') + '><h3><span class="dot">' + esc((it.symbol || '?')[0]) + logoImgHTML(it.imageUrl, it.name) + '</span>' + esc(it.name) + ' (' + esc(it.symbol) + ')' + (it.self ? ' <span class="tag-live">' + esc(t('compare.thisToken')) + '</span>' : '') + ' ' + verdictBadge(it.verdict) + modeTag(it.recorded) + '</h3>'
        + '<div class="addr">' + esc(it.address) + '</div>'
        + '<div class="rows">'
        + '<div class="row"><span class="rl">' + esc(t('compare.liquidityUsd')) + '</span><span class="rv">' + fmtUSD(it.liquidityUsd) + '</span></div>'
        + '<div class="row"><span class="rl">' + esc(t('compare.top10')) + '</span><span class="rv">' + fmtShare(it.top10Pct) + '</span></div>'
        + '<div class="row"><span class="rl">' + esc(t('compare.mintAuth')) + '</span><span class="rv">' + esc(authorityLabel(it.mintAuthority)) + '</span></div>'
        + '<div class="row"><span class="rl">' + esc(t('compare.price24h')) + '</span><span class="rv">' + fmtPct(it.priceChange24h) + '</span></div>'
        + '</div><button class="ghost-btn btn-open" data-addr="' + esc(it.address) + '">' + esc(t('compare.checkToken')) + '</button></div>').join('')
      + '<a class="ghost-btn" href="#/memo">' + esc(t('explain.backMemo')) + '</a>';
    view.querySelectorAll('.btn-open').forEach((b) => { b.onclick = () => openCheckInChat(b.dataset.addr); });
  } catch (e) {
    view.innerHTML = '<div class="empty">' + esc(t('compare.failed', { msg: e.message })) + '</div><a class="ghost-btn" href="#/memo">' + esc(t('explain.backMemo')) + '</a>';
  }
}

async function renderHistory() {
  view.innerHTML = '<h1>' + esc(t('history.title')) + '</h1><p class="lead">' + esc(t('history.lead')) + '</p><p class="small muted" style="margin-top:10px"><span class="spin"></span> ' + esc(t('common.loading')) + '</p>';
  try {
    const data = await api('/api/history');
    const hist = data.history || [];
    if (!hist.length) {
      view.innerHTML = '<h1>' + esc(t('history.title')) + '</h1><div class="empty">' + t('history.empty') + '</div><a class="grad-btn" href="#/">' + esc(t('history.checkToken')) + '</a>';
      return;
    }
    view.innerHTML = '<h1>' + esc(t('history.title')) + '</h1><p class="lead">' + esc(t('history.count', { n: hist.length })) + '</p>'
      + hist.map((h) => '<div class="card"><h3>' + esc(h.name) + ' (' + esc(h.symbol) + ') ' + verdictBadge(h.verdict) + modeTag(h.recorded) + '</h3>'
        + '<div class="addr">' + esc(h.address) + '</div>'
        + '<p class="small muted" style="margin-top:6px">' + esc(t('history.checkedAt', { label: h.checkedAtLabel, score: h.score })) + '</p>'
        + (h.changes && h.changes.length ? '<div style="margin-top:8px"><b class="small">' + esc(t('history.whatChanged')) + '</b>' + h.changes.map((c) => '<div class="kv"><span>' + esc(changeLabel(c.label)) + '</span><span class="' + (c.direction === 'buruk' ? 'diff-buruk' : 'diff-baik') + '">' + esc(changeValue(c, 'before')) + ' → ' + esc(changeValue(c, 'after')) + '</span></div>').join('') + '</div>' : '<p class="small muted" style="margin-top:8px">' + esc(t('history.noChanges')) + '</p>')
        + '<button class="ghost-btn btn-open" data-addr="' + esc(h.address) + '">' + esc(t('history.checkAgain')) + '</button></div>').join('');
    view.querySelectorAll('.btn-open').forEach((b) => { b.onclick = () => openCheckInChat(b.dataset.addr); });
  } catch (e) {
    view.innerHTML = '<div class="empty">' + esc(t('history.loadFailed', { msg: e.message })) + '</div>';
  }
}

// Nilai perubahan riwayat: label otoritas memakai kode ('active'/'revoked')
// yang diterjemahkan di tampilan; label verdict dan angka dibiarkan apa adanya
// (prosa/angka dari server).
const CHANGE_LABELS_EN = {
  'Likuiditas': 'Liquidity',
  '10 holder terbesar': 'Top 10 holders',
  'Harga 24 jam': '24h price',
  'Verdict': 'Verdict',
  'Otoritas mint': 'Mint authority',
  'Otoritas freeze': 'Freeze authority',
};
function changeLabel(l) { return lang === 'en' ? (CHANGE_LABELS_EN[l] || l) : l; }
function changeValue(c, which) {
  const v = c[which];
  if (lang === 'en' && c.label === 'Verdict') return verdictText(v);
  if (lang === 'en' && (c.label === 'Otoritas mint' || c.label === 'Otoritas freeze')) return authorityLabel(v);
  return v;
}

async function renderSettings() {
  view.innerHTML = '<h1>' + esc(t('settings.title')) + '</h1><p class="lead">' + esc(t('settings.lead')) + '</p>'
    + '<div class="card"><h3>' + esc(t('settings.modeTitle')) + '</h3><p class="small" id="setMode"><span class="spin"></span> ' + esc(t('common.loading')) + '</p></div>'
    + '<div class="card"><h3>' + esc(t('settings.langTitle')) + '</h3><p class="small muted">' + esc(t('settings.langText')) + '</p><div class="tfrow" style="margin-top:10px"><button class="tf" data-lang="en">English</button><button class="tf" data-lang="id">Bahasa Indonesia</button></div></div>'
    + '<div class="card"><h3>' + esc(t('settings.alertsTitle')) + '</h3><p class="small muted">' + esc(t('settings.alertsText')) + '</p><div class="tfrow" style="margin-top:10px"><button class="tf" data-alerts="on" disabled>' + esc(t('settings.on')) + '</button><button class="tf" data-alerts="off" disabled>' + esc(t('settings.off')) + '</button></div><p class="small" id="alertsStatus" style="margin-top:8px">' + esc(t('common.loading')) + '</p></div>'
    + '<div class="card"><h3>' + esc(t('settings.intervalTitle')) + '</h3><p class="small muted">' + esc(t('settings.intervalText')) + '</p><div class="tfrow" style="margin-top:10px">' + [5, 15, 30, 60].map((m) => '<button class="tf" data-interval="' + m + '" disabled>' + esc(t('settings.minUnit', { n: m })) + '</button>').join('') + '</div><p class="small" id="intervalStatus" style="margin-top:8px">' + esc(t('common.loading')) + '</p></div>'
    + '<div class="card"><h3>' + esc(t('settings.historyTitle')) + '</h3><p class="small muted">' + esc(t('settings.historyText')) + '</p><button class="ghost-btn" id="clearHistoryBtn">' + esc(t('settings.clearHistory')) + '</button><p class="small" id="clearHistoryStatus" style="margin-top:8px"></p></div>'
    + '<div class="card"><h3>' + esc(t('settings.clearWatchTitle')) + '</h3><p class="small muted">' + esc(t('settings.clearWatchText')) + '</p><button class="ghost-btn" id="clearWatchBtn">' + esc(t('settings.clearWatchBtn')) + '</button><p class="small" id="clearWatchStatus" style="margin-top:8px"></p></div>'
    + '<div class="card"><h3>' + esc(t('settings.aboutTitle')) + '</h3><p class="small">' + esc(t('settings.aboutText1')) + '</p><p class="small muted" style="margin-top:8px">' + esc(t('settings.aboutText2')) + '</p></div>';
  view.querySelectorAll('[data-lang]').forEach((b) => {
    b.classList.toggle('on', b.dataset.lang === lang);
    b.onclick = () => setLang(b.dataset.lang);
  });
  try {
    const st = state.status || await api('/api/status');
    state.status = st;
    const el = $('#setMode');
    if (el) {
      if (st.mode === 'live') {
        const srcs = Object.entries(st.sources || {}).filter(([, v]) => v).map(([k]) => k).join(', ');
        el.textContent = t('shell.drawerLiveText') + (srcs ? t('settings.sourcesActive', { srcs }) : '');
      } else {
        el.textContent = t('shell.drawerDemoText');
      }
    }
  } catch {
    const el = $('#setMode');
    if (el) el.textContent = t('settings.modeFailed');
  }
  let settings = null;
  try {
    const r = await api('/api/settings');
    settings = r.settings;
  } catch {
    const a = $('#alertsStatus'); if (a) a.textContent = t('settings.loadFailed');
    const iv = $('#intervalStatus'); if (iv) iv.textContent = t('settings.loadFailed');
  }
  const syncSettingsUI = () => {
    view.querySelectorAll('[data-alerts]').forEach((b) => {
      b.disabled = !settings;
      b.classList.toggle('on', !!settings && ((b.dataset.alerts === 'on') === settings.alertsEnabled));
    });
    view.querySelectorAll('[data-interval]').forEach((b) => {
      b.disabled = !settings;
      b.classList.toggle('on', !!settings && Number(b.dataset.interval) === settings.watchIntervalMin);
    });
    if (settings) {
      const a = $('#alertsStatus'); if (a) a.textContent = '';
      const iv = $('#intervalStatus'); if (iv) iv.textContent = '';
    }
  };
  syncSettingsUI();
  const saveSettings = async (patch) => {
    try {
      const r = await api('/api/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(patch) });
      settings = r.settings;
      syncSettingsUI();
      toast(t('settings.saved'));
    } catch (e) { toast(t('settings.saveFailed', { msg: e.message })); }
  };
  view.querySelectorAll('[data-alerts]').forEach((b) => { b.onclick = () => saveSettings({ alertsEnabled: b.dataset.alerts === 'on' }); });
  view.querySelectorAll('[data-interval]').forEach((b) => { b.onclick = () => saveSettings({ watchIntervalMin: Number(b.dataset.interval) }); });
  $('#clearHistoryBtn').onclick = async () => {
    if (!confirm(t('settings.confirmClear'))) return;
    const statusEl = $('#clearHistoryStatus');
    statusEl.textContent = t('settings.deleting');
    try {
      const r = await api('/api/history', { method: 'DELETE' });
      statusEl.textContent = t('settings.cleared', { n: r.cleared });
    } catch (e) {
      statusEl.textContent = t('settings.deleteFailed', { msg: e.message });
    }
  };
  $('#clearWatchBtn').onclick = async () => {
    if (!confirm(t('settings.confirmClearWatch'))) return;
    const statusEl = $('#clearWatchStatus');
    statusEl.textContent = t('settings.deleting');
    try {
      const r = await api('/api/watch', { method: 'DELETE' });
      statusEl.textContent = t('settings.clearedWatch', { n: r.cleared });
    } catch (e) {
      statusEl.textContent = t('settings.deleteFailed', { msg: e.message });
    }
  };
}

async function renderWatch() {
  let intervalMin = 15;
  try {
    const s = await api('/api/settings');
    if (s && s.settings && typeof s.settings.watchIntervalMin === 'number') intervalMin = s.settings.watchIntervalMin;
  } catch { /* pakai default 15 */ }
  view.innerHTML = '<h1>' + esc(t('watch.title')) + '</h1><p class="lead">' + esc(t('watch.lead', { n: intervalMin })) + '</p><p class="small muted" style="margin-top:10px"><span class="spin"></span> ' + esc(t('common.loading')) + '</p>';
  try {
    const data = await api('/api/watch');
    state.watch = data.watch || [];
    state.alerts = data.alerts || [];
    updateAlertBadge();
    if (!state.watch.length) {
      view.innerHTML = '<h1>' + esc(t('watch.title')) + '</h1><div class="empty">' + t('watch.empty') + '</div><a class="grad-btn" href="#/">' + esc(t('watch.checkToken')) + '</a>';
      return;
    }
    view.innerHTML = '<h1>' + esc(t('watch.title')) + '</h1><p class="lead">' + esc(t('watch.count', { n: state.watch.length })) + (data.recorded ? ' (Recorded)' : '') + '</p>'
      + '<button class="grad-btn" id="btnCheckNow">' + esc(t('watch.checkNow')) + '</button>'
      + state.watch.map((w) => {
        const thr = typeof w.thresholdUsd === 'number' ? w.thresholdUsd : null;
        const lp = typeof w.lastPriceUsd === 'number' ? w.lastPriceUsd : null;
        let tStatus = t('watch.noThreshold');
        if (thr !== null && lp !== null) {
          tStatus = t('watch.thresholdStatus', { t: fmtPrice(thr), lp: fmtPrice(lp) }) + (lp < thr ? t('watch.thresholdBelow') : lp > thr ? t('watch.thresholdAbove') : t('watch.thresholdExact'));
        } else if (thr !== null) {
          tStatus = t('watch.thresholdNoPrice', { t: fmtPrice(thr) });
        }
        return '<div class="card"><h3><span class="dot">' + esc((w.symbol || '?')[0]) + logoImgHTML(w.imageUrl, w.name) + '</span>' + esc(w.name) + ' (' + esc(w.symbol) + ') ' + verdictBadge(w.verdict) + modeTag(w.recorded) + '</h3>'
        + '<div class="addr">' + esc(w.address) + '</div>'
        + '<p class="small muted" style="margin-top:6px">' + esc(t('watch.lastChecked', { label: w.lastCheckedAtLabel, score: w.score, usd: fmtUSD(w.signals.liquidityUsd), pct: fmtShare(w.signals.top10Pct) })) + '</p>'
        + '<p class="small muted">' + esc(tStatus) + '</p>'
        + '<form class="threshold-row" data-addr="' + esc(w.address) + '"><input type="number" step="any" min="0" inputmode="decimal" placeholder="' + esc(t('watch.thresholdPlaceholder')) + '" value="' + (thr !== null ? esc(String(thr)) : '') + '"><button class="pill-btn" type="submit">' + esc(t('watch.saveThreshold')) + '</button>' + (thr !== null ? '<button class="pill-btn btn-clear" type="button">' + esc(t('watch.clearThreshold')) + '</button>' : '') + '</form>'
        + '<div class="grid2"><button class="pill btn-open" data-addr="' + esc(w.address) + '">' + esc(t('watch.checkBtn')) + '</button><button class="pill btn-del" data-addr="' + esc(w.address) + '" style="color:var(--danger)">' + esc(t('watch.stopWatch')) + '</button></div></div>';
      }).join('')
      + '<a class="ghost-btn" href="#/peringatan">' + esc(t('watch.alertsLog')) + '</a>';
    $('#btnCheckNow').onclick = async () => {
      toast(t('watch.checkingAll'));
      try {
        const r = await api('/api/check-now', { method: 'POST' });
        const n = (r.results || []).filter((x) => x.ok).length;
        const alerts = (r.results || []).reduce((a, x) => a + (x.newAlerts || 0), 0);
        toast(alerts > 0 ? t('watch.newAlerts', { n: alerts }) : t('watch.checkDone', { n }));
        renderWatch();
      } catch (e) { toast(t('common.failed', { msg: e.message })); }
    };
    view.querySelectorAll('.btn-open').forEach((b) => { b.onclick = () => openCheckInChat(b.dataset.addr); });
    view.querySelectorAll('.btn-del').forEach((b) => {
      b.onclick = async () => {
        await api('/api/watch?address=' + encodeURIComponent(b.dataset.addr), { method: 'DELETE' });
        toast(t('watch.watchingStopped'));
        renderWatch();
      };
    });
    view.querySelectorAll('form.threshold-row').forEach((f) => {
      const addr = f.dataset.addr;
      const input = f.querySelector('input');
      f.onsubmit = async (e) => {
        e.preventDefault();
        const raw = (input.value || '').trim();
        if (!raw) { toast(t('watch.fillThreshold')); return; }
        try {
          const r = await api('/api/watch/threshold', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: addr, thresholdUsd: Number(raw), lang }) });
          if (!r.ok) { toast(r.error || t('watch.saveFailed')); return; }
          toast(t('watch.thresholdSaved'));
          renderWatch();
        } catch (err) { toast(t('common.failed', { msg: err.message })); }
      };
      const clear = f.querySelector('.btn-clear');
      if (clear) {
        clear.onclick = async () => {
          try {
            await api('/api/watch/threshold', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: addr, thresholdUsd: null, lang }) });
            toast(t('watch.thresholdDeleted'));
            renderWatch();
          } catch (err) { toast(t('common.failed', { msg: err.message })); }
        };
      }
    });
  } catch (e) {
    view.innerHTML = '<div class="empty">' + esc(t('watch.loadFailed', { msg: e.message })) + '</div>';
  }
}

let alertFilter = 'all'; // 'all' atau alamat token — filter per-token layar Peringatan.

async function renderAlerts() {
  view.innerHTML = '<h1>' + esc(t('alerts.title')) + '</h1><p class="lead">' + esc(t('alerts.lead')) + '</p><p class="small muted" style="margin-top:10px"><span class="spin"></span> ' + esc(t('common.loading')) + '</p>';
  try {
    const data = await api('/api/watch');
    state.alerts = data.alerts || [];
    updateAlertBadge();
    if (!state.alerts.length) {
      view.innerHTML = '<h1>' + esc(t('alerts.title')) + '</h1><div class="empty">' + t('alerts.empty') + '</div><a class="grad-btn" href="#/pantau">' + esc(t('alerts.toWatch')) + '</a>';
      return;
    }
    // Chip filter per token (alamat unik, urutan kemunculan). Pilihan bertahan
    // selama sesi; ganti chip memuat ulang daftar dari server (murah, lokal).
    const tokens = [];
    for (const a of state.alerts) {
      if (!tokens.some((x) => x.address === a.address)) tokens.push({ address: a.address, name: a.name });
    }
    const chips = '<div class="tfrow" style="margin-top:10px"><button class="tf' + (alertFilter === 'all' ? ' on' : '') + '" data-afilter="all">' + esc(t('alerts.filterAll')) + '</button>'
      + tokens.map((x) => '<button class="tf' + (alertFilter === x.address ? ' on' : '') + '" data-afilter="' + esc(x.address) + '">' + esc(x.name) + '</button>').join('') + '</div>';
    const shown = alertFilter === 'all' ? state.alerts : state.alerts.filter((a) => a.address === alertFilter);
    const list = shown.length
      ? shown.map((a) => '<button class="alert' + (a.read ? '' : ' unread') + '" data-id="' + esc(a.id) + '"><b>' + esc(a.title) + '</b> — ' + esc(a.name)
        + modeTag(a.recorded) + '<div class="small" style="margin-top:4px">' + esc(a.detail) + '</div>'
        + '<div class="delta">' + esc(verdictText(a.before)) + ' → <b>' + esc(verdictText(a.after)) + '</b></div>'
        + '<div class="when">' + esc(a.atLabel) + ' · ' + esc(a.source) + (a.url ? ' · <a href="' + esc(a.url) + '" target="_blank" rel="noopener" onclick="event.stopPropagation()">' + esc(t('common.source')) + '</a>' : '') + '</div></button>').join('')
      : '<div class="empty">' + esc(t('alerts.emptyFilter')) + '</div>';
    view.innerHTML = '<h1>' + esc(t('alerts.title')) + '</h1><p class="lead">' + esc(t('alerts.count', { n: state.alerts.length })) + '</p>' + chips + list
      + '<a class="ghost-btn" href="#/pantau">' + esc(t('alerts.toWatch')) + '</a>';
    view.querySelectorAll('[data-afilter]').forEach((b) => {
      b.onclick = () => { alertFilter = b.dataset.afilter; renderAlerts(); };
    });
    view.querySelectorAll('.alert').forEach((b) => {
      b.onclick = async () => {
        await api('/api/alerts/read', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: b.dataset.id }) });
        const entry = state.alerts.find((a) => a.id === b.dataset.id);
        if (entry) entry.read = true;
        b.classList.remove('unread');
        updateAlertBadge();
      };
    });
  } catch (e) {
    view.innerHTML = '<div class="empty">' + esc(t('alerts.loadFailed', { msg: e.message })) + '</div>';
  }
}

function updateAlertBadge() {
  const badge = $('#alertBadge');
  const n = (state.alerts || []).filter((a) => !a.read).length;
  badge.hidden = n === 0;
  badge.textContent = n;
}

function route() {
  const h = location.hash || '#/';
  document.querySelectorAll('[data-nav]').forEach((a) => {
    const key = a.dataset.nav;
    a.classList.toggle('on', (key === 'home' && (h === '#/' || h === '#/memo' || h === '#/bukti' || h === '#/jelaskan' || h === '#/bandingkan'))
      || (key === 'pantau' && h === '#/pantau')
      || (key === 'riwayat' && h === '#/riwayat')
      || (key === 'peringatan' && h === '#/peringatan')
      || (key === 'pengaturan' && h === '#/pengaturan'));
  });
  window.scrollTo(0, 0);
  if (h === '#/') renderChat();
  else if (h === '#/memo') renderMemo();
  else if (h === '#/bukti') renderEvidence();
  else if (h === '#/jelaskan') renderExplain();
  else if (h === '#/bandingkan') renderCompare();
  else if (h === '#/riwayat') renderHistory();
  else if (h === '#/pantau') renderWatch();
  else if (h === '#/peringatan') renderAlerts();
  else if (h === '#/pengaturan') renderSettings();
  else renderChat();
  watchLeniSlots();
  renderDeskPanel();
}

function openDrawer() { leniIdleOff(); document.body.classList.add('drawer-open'); }
function closeDrawer() { document.body.classList.remove('drawer-open'); pokeLeniIdle(); }
const headerLeniEl = document.getElementById('headerLeni');
if (headerLeniEl) headerLeniEl.appendChild(leniShared);
document.addEventListener('pointerdown', pokeLeniIdle, { passive: true });
document.addEventListener('keydown', pokeLeniIdle);
document.addEventListener('input', pokeLeniIdle);
$('#btnDrawerTop').onclick = openDrawer;
$('#btnDrawerClose').onclick = closeDrawer;
$('#drawerOverlay').onclick = closeDrawer;
function syncDrawerLang() {
  document.querySelectorAll('[data-drawer-lang]').forEach((b) => b.classList.toggle('on', b.dataset.drawerLang === lang));
}
document.querySelectorAll('[data-drawer-lang]').forEach((b) => {
  b.onclick = () => { setLang(b.dataset.drawerLang); syncDrawerLang(); closeDrawer(); };
});
syncDrawerLang();
$('#drawer').addEventListener('click', (ev) => { if (ev.target.closest('a')) closeDrawer(); });

function syncModeUI() {
  if (!state.status) return;
  const badge = $('#modeBadge');
  if (!badge) return;
  badge.textContent = state.status.mode === 'demo' ? t('shell.modeDemo') : t('shell.modeLive');
  badge.classList.remove('demo', 'live');
  badge.classList.add(state.status.mode);
  const card = $('#drawerCard');
  if (card) {
    card.innerHTML = state.status.mode === 'live'
      ? '<b>' + esc(t('shell.drawerLiveTitle')) + '</b><p>' + esc(t('shell.drawerLiveText')) + '</p>'
      : '<b>' + esc(t('shell.drawerDemoTitle')) + '</b><p>' + esc(t('shell.drawerDemoText')) + '</p>';
  }
}

async function init() {
  applyStaticStrings();
  try {
    state.status = await api('/api/status');
    syncModeUI();
  } catch {
    $('#modeBadge').textContent = t('shell.offline');
  }
  try {
    const data = await api('/api/watch');
    state.alerts = data.alerts || [];
    updateAlertBadge();
  } catch { /* abaikan */ }
  window.addEventListener('hashchange', route);
  route();
  pokeLeniIdle();
}
init();
