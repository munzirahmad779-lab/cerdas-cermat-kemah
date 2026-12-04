/* Simulasi Cerdas Cermat - Kemah Madrasah
   Suara disintesis dengan WebAudio API, tanpa berkas audio luar. */
(function () {
  'use strict';

  /* ================= DATA BANK SOAL ================= */
  var DAFTAR_MAPEL = [
    'Bahasa Indonesia',
    'Matematika',
    'IPAS',
    'Pendidikan Pancasila',
    'Akidah Akhlak',
    'Fikih',
    'SKI'
  ];

  function soalValid(x) {
    return x && typeof x.q === 'string' && Array.isArray(x.o) && x.o.length === 4 &&
      typeof x.a === 'number' && x.a >= 0 && x.a <= 3;
  }

  function semuaSoal() {
    var gabungan = [];
    var sumber = [window.BANK_BI_MTK, window.BANK_AGAMA, window.BANK_IPAS_PANCA];
    for (var i = 0; i < sumber.length; i++) {
      if (Array.isArray(sumber[i])) {
        gabungan = gabungan.concat(sumber[i].filter(soalValid));
      }
    }
    return gabungan;
  }

  function soalPerMapel(mapel) {
    return semuaSoal().filter(function (x) { return x.s === mapel; });
  }

  function acak(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function ambilSoal(sumber, jumlah) {
    return acak(sumber).slice(0, Math.min(jumlah, sumber.length));
  }

  /* ================= SUARA (WebAudio) ================= */
  var audioCtx = null;
  var suaraNyala = true;

  function ctxAudio() {
    if (!suaraNyala) return null;
    try {
      if (!audioCtx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        audioCtx = new AC();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch (e) {
      return null;
    }
  }

  function nada(freqMulai, freqAkhir, durasi, tipe, volume, tunda) {
    var ctx = ctxAudio();
    if (!ctx) return;
    var t0 = ctx.currentTime + (tunda || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = tipe || 'sine';
    osc.frequency.setValueAtTime(freqMulai, t0);
    if (freqAkhir && freqAkhir !== freqMulai) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(freqAkhir, 1), t0 + durasi);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume || 0.22, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durasi);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + durasi + 0.05);
  }

  var bunyi = {
    klik: function () { nada(620, 620, 0.06, 'square', 0.08); },
    benar: function () {
      nada(523, 523, 0.12, 'sine', 0.25);
      nada(659, 659, 0.12, 'sine', 0.25, 0.11);
      nada(784, 784, 0.22, 'sine', 0.28, 0.22);
    },
    salah: function () {
      nada(300, 140, 0.4, 'sawtooth', 0.16);
      nada(196, 98, 0.45, 'triangle', 0.2, 0.05);
    },
    tik: function () { nada(1050, 1050, 0.05, 'square', 0.07); },
    habis: function () { nada(520, 70, 0.95, 'sawtooth', 0.2); },
    selesai: function () {
      var urutan = [523, 659, 784, 1047, 784, 1047];
      for (var i = 0; i < urutan.length; i++) {
        nada(urutan[i], urutan[i], 0.16, 'sine', 0.24, i * 0.13);
      }
    },
    bel: function () {
      var ctx = ctxAudio();
      if (!ctx) return;
      var durasi = 0.8;
      var t0 = ctx.currentTime;
      var osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(175, t0);
      var gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.28, t0 + 0.02);
      gain.gain.setValueAtTime(0.28, t0 + durasi - 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durasi);
      var lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(28, t0);
      var lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(0.2, t0);
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0); osc.stop(t0 + durasi + 0.05);
      lfo.start(t0); lfo.stop(t0 + durasi + 0.05);
    }
  };

  /* ================= ELEMEN ================= */
  /* ================= SUARA SOAL (SUARA BAWAAN PERANGKAT) ================= */
  /* Alur: setiap soal dibacakan dulu; timer menjawab mulai sesudah bacaan selesai. */
  var suaraSoalNyala = true;
  try { suaraSoalNyala = localStorage.getItem('cc-suara-soal') !== '0'; } catch (e) {}

  var daftarSuara = [];
  var sedangMembaca = false;
  var pengaturCadanganBaca = null;
  var tokenBaca = 0;

  function perbaruiDaftarSuara() {
    if (!('speechSynthesis' in window)) { daftarSuara = []; return; }
    daftarSuara = window.speechSynthesis.getVoices() || [];
  }
  function suaraIndonesia() {
    var cadangan = null;
    for (var i = 0; i < daftarSuara.length; i++) {
      var v = daftarSuara[i];
      if ((v.lang || '').toLowerCase().replace('_', '-').indexOf('id') !== 0) continue;
      if ((v.name || '').toLowerCase().indexOf('google') >= 0) return v;
      if (!cadangan) cadangan = v;
    }
    return cadangan;
  }
  if ('speechSynthesis' in window) {
    perbaruiDaftarSuara();
    if (window.speechSynthesis.onvoiceschanged !== undefined) {
      window.speechSynthesis.onvoiceschanged = function () { perbaruiDaftarSuara(); };
    }
  }

  function buatUcapan(teks) {
    var u = new SpeechSynthesisUtterance(teks);
    u.lang = 'id-ID';
    u.rate = 0.92;
    u.pitch = 1;
    var v = suaraIndonesia();
    if (v) {
      try { u.voice = v; } catch (e) { /* suara tidak diterima perangkat; pakai suara bawaan */ }
    }
    return u;
  }
  function teksSoalLengkap(s) {
    var huruf = ['A', 'B', 'C', 'D'];
    var teks = s.q;
    for (var i = 0; i < 4; i++) teks += ' Pilihan ' + huruf[i] + ': ' + s.o[i] + '.';
    return teks;
  }
  function hentikanCadanganBaca() {
    if (pengaturCadanganBaca) { clearTimeout(pengaturCadanganBaca); pengaturCadanganBaca = null; }
  }
  function hentikanBaca() {
    tokenBaca++;
    hentikanCadanganBaca();
    sedangMembaca = false;
    var btn = document.getElementById('btnLewati');
    if (btn) btn.hidden = true;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }
  function bacakanSoal() {
    if (!('speechSynthesis' in window) || !sesi) return;
    var s = sesi.daftar[sesi.indeks];
    if (!s) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(buatUcapan(teksSoalLengkap(s)));
  }
  function bacakanHasil(status) {
    if (!suaraSoalNyala) return;
    if (!('speechSynthesis' in window) || daftarSuara.length === 0) return;
    if (!sesi) return;
    var s = sesi.daftar[sesi.indeks];
    if (!s) return;
    var teks;
    if (status === 'benar') {
      teks = 'Benar! ' + (s.e || '');
    } else if (status === 'salah') {
      teks = 'Jawaban yang benar adalah ' + s.o[s.a] + '. ' + (s.e || '');
    } else {
      teks = 'Waktu habis. Jawaban yang benar adalah ' + s.o[s.a] + '. ' + (s.e || '');
    }
    window.speechSynthesis.speak(buatUcapan(teks));
  }
  function segarkanLabelSuaraSoal() {
    el('btnSuaraSoal').textContent = 'Suara Soal: ' + (suaraSoalNyala ? 'Nyala' : 'Mati');
  }

  function el(id) { return document.getElementById(id); }
  var layarBeranda = el('layarBeranda');
  var layarMapel = el('layarMapel');
  var layarSoal = el('layarSoal');
  var layarHasil = el('layarHasil');
  var semuaLayar = [layarBeranda, layarMapel, layarSoal, layarHasil];

  function tampilkan(layar) {
    for (var i = 0; i < semuaLayar.length; i++) {
      semuaLayar[i].hidden = semuaLayar[i] !== layar;
    }
    window.scrollTo(0, 0);
  }

  /* ================= SKOR TERBAIK ================= */
  function kunciTerbaik(mode, mapel) {
    return 'cc-terbaik-' + mode + (mapel ? '-' + mapel : '');
  }
  function bacaTerbaik(mode, mapel) {
    try {
      var v = localStorage.getItem(kunciTerbaik(mode, mapel));
      return v === null ? null : parseInt(v, 10);
    } catch (e) { return null; }
  }
  function simpanTerbaik(mode, mapel, skor) {
    try {
      var lama = bacaTerbaik(mode, mapel);
      if (lama === null || skor > lama) {
        localStorage.setItem(kunciTerbaik(mode, mapel), String(skor));
      }
    } catch (e) { /* penyimpanan tidak tersedia */ }
  }

  /* ================= KEADAAN SESI ================= */
  var KONFIG = {
    simulasi: { jumlah: 20, detik: 15, poinBenar: 100, poinSalah: 0, otomatis: false, nama: 'Simulasi Lomba' },
    latihan: { jumlah: 10, detik: 20, poinBenar: 100, poinSalah: 0, otomatis: false, nama: 'Latihan per Mapel' },
    rebutan: { jumlah: 10, detikPerebutan: 10, detikJawab: 5, poinBenar: 100, poinSalah: -50, otomatis: false, nama: 'Babak Rebutan' }
  };

  var sesi = null;
  var pengaturWaktu = null;
  var pengaturLanjut = null;
  var detikTerakhirBunyi = -1;

  function hentikanWaktu() {
    if (pengaturWaktu) { clearInterval(pengaturWaktu); pengaturWaktu = null; }
  }
  function hentikanLanjut() {
    if (pengaturLanjut) { clearTimeout(pengaturLanjut); pengaturLanjut = null; }
  }

  function mulaiWaktu(detikTotal, selesai) {
    hentikanWaktu();
    detikTerakhirBunyi = -1;
    var akhir = Date.now() + detikTotal * 1000;
    gambarWaktu(detikTotal, detikTotal);
    pengaturWaktu = setInterval(function () {
      var sisaMs = akhir - Date.now();
      var sisa = Math.max(0, sisaMs / 1000);
      gambarWaktu(sisa, detikTotal);
      var sisaBulat = Math.ceil(sisa);
      if (sisaBulat <= 3 && sisaBulat >= 1 && sisaBulat !== detikTerakhirBunyi) {
        detikTerakhirBunyi = sisaBulat;
        bunyi.tik();
      }
      if (sisaMs <= 0) {
        hentikanWaktu();
        selesai();
      }
    }, 100);
  }

  function gambarWaktu(sisa, total) {
    var batang = el('batangWaktu');
    var persen = total > 0 ? (sisa / total) * 100 : 0;
    batang.style.width = persen + '%';
    batang.classList.remove('kuning', 'merah');
    if (persen <= 25) batang.classList.add('merah');
    else if (persen <= 50) batang.classList.add('kuning');
    el('angkaDetik').textContent = String(Math.ceil(sisa));
  }

  /* ================= ALUR SESI ================= */
  function mulaiSesi(mode, mapel) {
    var bank = mode === 'latihan' ? soalPerMapel(mapel) : semuaSoal();
    if (bank.length === 0) {
      alert('Bank soal untuk pilihan ini belum tersedia. Coba lagi nanti ya.');
      return;
    }
    var cfg = KONFIG[mode];
    sesi = {
      mode: mode,
      mapel: mapel || null,
      cfg: cfg,
      daftar: ambilSoal(bank, cfg.jumlah),
      indeks: 0,
      skor: 0,
      benar: 0,
      salah: 0,
      hangus: 0,
      ulasan: [],
      fase: 'jawab', /* untuk rebutan: 'perebutan' lalu 'jawab' */
      terkunci: false
    };
    tampilkan(layarSoal);
    tampilSoal();
  }

  function tampilSoal() {
    hentikanWaktu();
    hentikanLanjut();
    hentikanBaca();
    var s = sesi.daftar[sesi.indeks];
    sesi.terkunci = false;

    el('labelMode').textContent = sesi.mode === 'latihan'
      ? 'Latihan: ' + sesi.mapel
      : sesi.cfg.nama;
    el('labelNomor').textContent = 'Soal ' + (sesi.indeks + 1) + ' dari ' + sesi.daftar.length;
    el('labelSkor').textContent = String(sesi.skor);
    el('chipMateri').textContent = (s.s ? s.s + ' - ' : '') + (s.m || 'Materi umum');
    el('teksSoal').textContent = s.q;
    el('kotakPenjelasan').hidden = true;
    el('kotakPenjelasan').classList.remove('kalah', 'hangus');
    el('btnBerikutnya').hidden = true;

    var huruf = ['A', 'B', 'C', 'D'];
    var wadah = el('daftarPilihan');
    wadah.innerHTML = '';
    for (var i = 0; i < 4; i++) {
      (function (idx) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'tombol-pilihan';
        var lingkaran = document.createElement('span');
        lingkaran.className = 'huruf';
        lingkaran.textContent = huruf[idx];
        var teks = document.createElement('span');
        teks.textContent = s.o[idx];
        b.appendChild(lingkaran);
        b.appendChild(teks);
        b.addEventListener('click', function () { jawab(idx); });
        wadah.appendChild(b);
      })(i);
    }

    if (sesi.mode === 'rebutan') {
      sesi.fase = 'perebutan';
      el('areaBel').hidden = false;
      el('btnBel').disabled = true;
      el('statusBel').textContent = 'Dengarkan soal dulu ya...';
      kunciPilihan(true);
    } else {
      el('areaBel').hidden = true;
      sesi.fase = 'jawab';
      kunciPilihan(true);
    }
    if (!mulaiFaseDengar()) {
      el('btnLewati').hidden = true;
      mulaiTimerFase();
    }
  }

  /* Timer fase aktif hanya dimulai lewat sini: sesudah bacaan selesai atau
     dilewati, atau langsung bila pembacaan tidak tersedia/dimatikan. */
  function mulaiTimerFase() {
    if (!sesi || sesi.terkunci) return;
    if (sesi.mode === 'rebutan') {
      el('btnBel').disabled = false;
      el('statusBel').textContent = 'Tekan BEL untuk merebut soal!';
      mulaiWaktu(sesi.cfg.detikPerebutan, function () { waktuHabis(); });
    } else {
      kunciPilihan(false);
      mulaiWaktu(sesi.cfg.detik, function () { waktuHabis(); });
    }
  }

  function selesaikanBacaan() {
    if (!sedangMembaca) return;
    sedangMembaca = false;
    hentikanCadanganBaca();
    el('btnLewati').hidden = true;
    mulaiTimerFase();
  }

  function lewatiBacaan() {
    if (!sedangMembaca) return;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    selesaikanBacaan();
  }

  /* Membacakan soal beserta keempat pilihan. Mengembalikan true bila
     pembacaan dimulai (timer ditunda sampai bacaan selesai); false bila
     timer harus langsung dimulai (suara soal mati, speechSynthesis tidak
     ada, atau belum ada suara yang dimuat perangkat). */
  function mulaiFaseDengar() {
    if (!suaraSoalNyala) return false;
    if (!('speechSynthesis' in window)) return false;
    if (daftarSuara.length === 0) {
      perbaruiDaftarSuara();
      if (daftarSuara.length === 0) return false;
    }
    var s = sesi.daftar[sesi.indeks];
    if (!s) return false;
    sedangMembaca = true;
    var tokenSaya = ++tokenBaca;
    el('btnLewati').hidden = false;
    var batang = el('batangWaktu');
    batang.style.width = '100%';
    batang.classList.remove('kuning', 'merah');
    el('angkaDetik').textContent = 'Dengarkan dulu...';
    var teks = teksSoalLengkap(s);
    var u = buatUcapan(teks);
    u.onend = function () { if (tokenSaya === tokenBaca) selesaikanBacaan(); };
    u.onerror = function () { if (tokenSaya === tokenBaca) selesaikanBacaan(); };
    window.speechSynthesis.speak(u);
    var perkiraanDetik = Math.min(30, teks.length / 11 + 3);
    hentikanCadanganBaca();
    pengaturCadanganBaca = setTimeout(function () {
      if (tokenSaya === tokenBaca) selesaikanBacaan();
    }, perkiraanDetik * 1000);
    return true;
  }

  function kunciPilihan(kunci) {
    var tombol = el('daftarPilihan').children;
    for (var i = 0; i < tombol.length; i++) {
      tombol[i].disabled = kunci;
    }
  }

  function tekanBel() {
    if (sedangMembaca) return;
    if (!sesi || sesi.mode !== 'rebutan' || sesi.fase !== 'perebutan' || sesi.terkunci) return;
    bunyi.bel();
    sesi.fase = 'jawab';
    el('btnBel').disabled = true;
    el('statusBel').textContent = 'Bel berbunyi! Jawab dalam 5 detik!';
    kunciPilihan(false);
    mulaiWaktu(sesi.cfg.detikJawab, function () { waktuHabis(); });
  }

  function jawab(idx) {
    if (!sesi || sesi.terkunci) return;
    if (sesi.mode === 'rebutan' && sesi.fase !== 'jawab') return;
    sesi.terkunci = true;
    hentikanWaktu();
    hentikanBaca();
    var s = sesi.daftar[sesi.indeks];
    var tepat = idx === s.a;
    if (tepat) {
      sesi.skor += sesi.cfg.poinBenar;
      sesi.benar++;
      bunyi.benar();
    } else {
      sesi.skor += sesi.cfg.poinSalah;
      sesi.salah++;
      bunyi.salah();
    }
    sesi.ulasan.push({
      soal: s, dipilih: idx, status: tepat ? 'benar' : 'salah'
    });
    akhiriSoal(tepat ? 'benar' : 'salah', idx);
  }

  function waktuHabis() {
    if (!sesi || sesi.terkunci) return;
    sesi.terkunci = true;
    hentikanBaca();
    var s = sesi.daftar[sesi.indeks];
    sesi.hangus++;
    bunyi.habis();
    sesi.ulasan.push({ soal: s, dipilih: -1, status: 'hangus' });
    akhiriSoal('hangus', -1);
  }

  function akhiriSoal(status, dipilih) {
    var s = sesi.daftar[sesi.indeks];
    var tombol = el('daftarPilihan').children;
    for (var i = 0; i < tombol.length; i++) {
      tombol[i].disabled = true;
      if (i === s.a) tombol[i].classList.add('benar');
      else if (i === dipilih) tombol[i].classList.add('salah-dipilih');
    }
    el('labelSkor').textContent = String(sesi.skor);
    if (sesi.mode === 'rebutan') {
      el('btnBel').disabled = true;
      el('statusBel').textContent = status === 'hangus'
        ? 'Waktu habis, soal hangus.'
        : 'Soal selesai.';
    }

    var kotak = el('kotakPenjelasan');
    kotak.hidden = false;
    kotak.classList.remove('kalah', 'hangus');
    var hasil = el('hasilTeks');
    if (status === 'benar') {
      hasil.textContent = 'Benar! +' + sesi.cfg.poinBenar + ' poin. Hebat!';
    } else if (status === 'salah') {
      hasil.textContent = sesi.cfg.poinSalah < 0
        ? 'Kurang tepat. ' + sesi.cfg.poinSalah + ' poin.'
        : 'Kurang tepat. Tetap semangat!';
      kotak.classList.add('kalah');
    } else {
      hasil.textContent = 'Waktu habis. Soal ini hangus.';
      kotak.classList.add('hangus');
    }
    el('teksPenjelasan').textContent = s.e || 'Jawaban yang benar sudah ditandai hijau.';

    var btn = el('btnBerikutnya');
    btn.textContent = sesi.indeks + 1 >= sesi.daftar.length ? 'Lihat Hasil' : 'Soal Berikutnya';
    btn.hidden = false;

    bacakanHasil(status);
  }

  function soalBerikutnya() {
    hentikanLanjut();
    if (!sesi) return;
    if (sesi.indeks + 1 >= sesi.daftar.length) {
      tampilHasil();
    } else {
      sesi.indeks++;
      tampilSoal();
    }
  }

  function tampilHasil() {
    hentikanWaktu();
    hentikanLanjut();
    hentikanBaca();
    simpanTerbaik(sesi.mode, sesi.mapel, sesi.skor);
    el('modeHasil').textContent = sesi.mode === 'latihan'
      ? 'Latihan: ' + sesi.mapel
      : sesi.cfg.nama;
    el('skorAkhir').textContent = String(sesi.skor);
    el('statBenar').textContent = String(sesi.benar);
    el('statSalah').textContent = String(sesi.salah);
    el('statHangus').textContent = String(sesi.hangus);

    var total = sesi.daftar.length;
    var persen = total > 0 ? (sesi.benar / total) * 100 : 0;
    var pesan;
    if (persen >= 90) pesan = 'Luar biasa! Kamu siap jadi juara cerdas cermat!';
    else if (persen >= 70) pesan = 'Hebat! Sedikit lagi menuju sempurna, terus berlatih ya!';
    else if (persen >= 50) pesan = 'Bagus! Kamu sudah menguasai banyak materi. Ayo latihan lagi!';
    else if (persen >= 30) pesan = 'Semangat! Setiap latihan membuatmu makin pintar.';
    else pesan = 'Tidak apa-apa, ini baru latihan. Baca ulasannya dan coba lagi ya!';
    el('pesanHasil').textContent = pesan;

    var huruf = ['A', 'B', 'C', 'D'];
    var wadah = el('daftarUlasan');
    wadah.innerHTML = '';
    sesi.ulasan.forEach(function (u, i) {
      var kartu = document.createElement('div');
      kartu.className = 'kartu-ulasan' + (u.status === 'salah' ? ' gagal' : u.status === 'hangus' ? ' hangus' : '');
      var labelStatus = u.status === 'benar' ? 'Benar' : u.status === 'salah' ? 'Salah' : 'Hangus';
      var teksDipilih = u.dipilih >= 0
        ? 'Jawabanmu: ' + huruf[u.dipilih] + '. ' + u.soal.o[u.dipilih]
        : 'Kamu tidak menjawab soal ini.';

      var pSoal = document.createElement('p');
      pSoal.className = 'u-soal';
      pSoal.textContent = (i + 1) + '. ' + u.soal.q;
      var pMeta = document.createElement('p');
      pMeta.className = 'u-meta';
      var lencana = document.createElement('span');
      lencana.className = 'lencana' + (u.status === 'salah' ? ' gagal' : u.status === 'hangus' ? ' hangus' : '');
      lencana.textContent = labelStatus;
      pMeta.appendChild(lencana);
      pMeta.appendChild(document.createTextNode('  ' + (u.soal.s || '') + (u.soal.m ? ' - ' + u.soal.m : '')));
      var pJawaban = document.createElement('p');
      pJawaban.className = 'u-jawaban';
      pJawaban.textContent = teksDipilih + ' | Kunci: ' + huruf[u.soal.a] + '. ' + u.soal.o[u.soal.a];
      var pPenj = document.createElement('p');
      pPenj.className = 'u-penjelasan';
      pPenj.textContent = u.soal.e || '';

      kartu.appendChild(pSoal);
      kartu.appendChild(pMeta);
      kartu.appendChild(pJawaban);
      kartu.appendChild(pPenj);
      wadah.appendChild(kartu);
    });

    tampilkan(layarHasil);
    bunyi.selesai();
  }

  /* ================= BERANDA & MAPEL ================= */
  function segarkanBeranda() {
    var total = semuaSoal().length;
    el('infoBank').textContent = total > 0
      ? 'Bank soal berisi ' + total + ' soal dari 7 mata pelajaran.'
      : 'Bank soal belum dimuat.';
    var t1 = bacaTerbaik('simulasi', null);
    el('terbaikSimulasi').textContent = t1 === null ? '' : 'Skor terbaikmu: ' + t1;
    var t2 = bacaTerbaik('rebutan', null);
    el('terbaikRebutan').textContent = t2 === null ? '' : 'Skor terbaikmu: ' + t2;
    el('btnMulaiSimulasi').disabled = total === 0;
    el('btnMulaiRebutan').disabled = total === 0;
  }

  function segarkanDaftarMapel() {
    var wadah = el('daftarMapel');
    wadah.innerHTML = '';
    DAFTAR_MAPEL.forEach(function (mapel) {
      var jumlah = soalPerMapel(mapel).length;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tombol-mapel';
      var nama = document.createElement('span');
      nama.textContent = mapel;
      var ket = document.createElement('span');
      ket.className = 'keterangan-mapel';
      var terbaik = bacaTerbaik('latihan', mapel);
      ket.textContent = jumlah + ' soal tersedia' + (terbaik === null ? '' : ' | Terbaik: ' + terbaik);
      b.appendChild(nama);
      b.appendChild(ket);
      b.disabled = jumlah === 0;
      b.addEventListener('click', function () {
        bunyi.klik();
        mulaiSesi('latihan', mapel);
      });
      wadah.appendChild(b);
    });
  }

  /* ================= IKAT TOMBOL ================= */
  function ikat(id, aksi) {
    el(id).addEventListener('click', function () {
      ctxAudio();
      aksi();
    });
  }

  ikat('btnMulaiSimulasi', function () { bunyi.klik(); mulaiSesi('simulasi', null); });
  ikat('btnMulaiRebutan', function () { bunyi.klik(); mulaiSesi('rebutan', null); });
  ikat('btnPilihMapel', function () { bunyi.klik(); segarkanDaftarMapel(); tampilkan(layarMapel); });
  ikat('btnKembaliBeranda1', function () { bunyi.klik(); segarkanBeranda(); tampilkan(layarBeranda); });
  ikat('btnBel', function () { tekanBel(); });
  ikat('btnBerikutnya', function () { bunyi.klik(); soalBerikutnya(); });
  ikat('btnDengar', function () {
    if (sedangMembaca) return;
    bacakanSoal();
  });
  ikat('btnLewati', function () { lewatiBacaan(); });
  ikat('btnSuaraSoal', function () {
    suaraSoalNyala = !suaraSoalNyala;
    try { localStorage.setItem('cc-suara-soal', suaraSoalNyala ? '1' : '0'); } catch (e) {}
    segarkanLabelSuaraSoal();
    if (!suaraSoalNyala) {
      if (sedangMembaca) {
        selesaikanBacaan();
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      } else {
        hentikanBaca();
      }
    }
  });
  ikat('btnBerhenti', function () {
    bunyi.klik();
    hentikanWaktu();
    hentikanLanjut();
    hentikanBaca();
    sesi = null;
    segarkanBeranda();
    tampilkan(layarBeranda);
  });
  ikat('btnMainLagi', function () {
    bunyi.klik();
    if (sesi) mulaiSesi(sesi.mode, sesi.mapel);
  });
  ikat('btnKeBeranda', function () { bunyi.klik(); segarkanBeranda(); tampilkan(layarBeranda); });

  el('btnSuara').addEventListener('click', function () {
    suaraNyala = !suaraNyala;
    var b = el('btnSuara');
    b.textContent = suaraNyala ? 'Suara: Nyala' : 'Suara: Bisu';
    b.classList.toggle('bisu', !suaraNyala);
    b.setAttribute('aria-pressed', suaraNyala ? 'false' : 'true');
    if (suaraNyala) bunyi.klik();
  });

  segarkanLabelSuaraSoal();
  segarkanBeranda();
  tampilkan(layarBeranda);
})();
