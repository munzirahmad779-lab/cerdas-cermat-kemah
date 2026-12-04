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
  /* ================= SUARA SOAL (PIPER + CADANGAN SUARA PERANGKAT) ================= */
  /* Mesin utama: Piper, suara saraf Bahasa Indonesia id_ID-news_tts-medium
     (model Q8 dari okasi/piper-indonesian-news-tts-onnx-q8 di Hugging Face),
     berjalan sepenuhnya di peramban: fonemizer piper_phonemize (WASM,
     berkas lokal suara/piper.js + data espeak dari CDN jsdelivr) dan
     ONNX Runtime Web. Jalur ini meniru implementasi piper-tts-web
     (Mintplex-Labs) tetapi menerima URL model kustom, karena katalog
     piper-tts-web tidak menyediakan suara id_ID.
     Bila Piper gagal dimuat (CDN/model/WASM gagal), cadangan memakai
     speechSynthesis perangkat dengan suara id non-Google diutamakan.
     Semua bacaan dipecah per potongan pendek (soal per kalimat, tiap
     pilihan sendiri, hasil sendiri) agar tidak terpotong di tengah. */
  var suaraSoalNyala = true;
  try { suaraSoalNyala = localStorage.getItem('cc-suara-soal') !== '0'; } catch (e) {}

  /* Pilihan mesin suara dari Beranda: 'piper' (suara natural, bawaan)
     atau 'hp' (suara perangkat saja, Piper tidak dimuat sama sekali). */
  var pilihanSuara = 'piper';
  try { pilihanSuara = localStorage.getItem('cc-pilihan-suara') === 'hp' ? 'hp' : 'piper'; } catch (e) {}

  var URL_MODEL_SUARA = 'https://huggingface.co/okasi/piper-indonesian-news-tts-onnx-q8/resolve/main/id_ID-news_tts-medium-q8.onnx';
  var URL_FONEM_WASM = 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize.wasm';
  var URL_FONEM_DATA = 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize.data';
  var URL_ORT_DIST = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/dist/';

  var sedangMembaca = false;
  var pengaturCadanganBaca = null;
  var pengaturPengawasHasil = null;
  var tokenBaca = 0;

  /* ---------- keadaan Piper ---------- */
  var piperStatus = 'belum'; /* belum | memuat | siap | gagal */
  var piperJanji = null;
  var piperSesi = null;
  var piperKonfig = null;
  var piperFonemizer = null;

  function piperMuat() {
    if (piperStatus === 'siap') return Promise.resolve(true);
    if (piperStatus === 'gagal') return Promise.resolve(false);
    if (piperJanji) return piperJanji;
    piperStatus = 'memuat';
    piperJanji = (async function () {
      try {
        if (!window.ort) throw new Error('onnxruntime-web tidak termuat');
        window.ort.env.wasm.wasmPaths = URL_ORT_DIST;
        window.ort.env.wasm.numThreads = 1;
        var hasilImpor = await import('./suara/piper.js');
        piperFonemizer = hasilImpor.createPiperPhonemize;
        if (!piperFonemizer) throw new Error('createPiperPhonemize tidak ditemukan');
        var respKonfig = await fetch(URL_MODEL_SUARA + '.json');
        if (!respKonfig.ok) throw new Error('konfig model gagal dimuat');
        piperKonfig = await respKonfig.json();
        var respModel = await fetch(URL_MODEL_SUARA);
        if (!respModel.ok) throw new Error('model suara gagal dimuat');
        var bufModel = await respModel.arrayBuffer();
        piperSesi = await window.ort.InferenceSession.create(bufModel);
        piperStatus = 'siap';
        if (window.console && console.info) console.info('[suara] Piper siap: id_ID-news_tts-medium (Q8)');
        return true;
      } catch (e) {
        piperStatus = 'gagal';
        if (window.console && console.warn) console.warn('[suara] Piper gagal dimuat, memakai suara perangkat. Sebab:', e);
        return false;
      }
    })();
    return piperJanji;
  }

  function piperFonem(teks) {
    return new Promise(function (resolve, reject) {
      var selesai = false;
      function gagal(err) { if (!selesai) { selesai = true; reject(err); } }
      var janjiModul;
      try {
        janjiModul = piperFonemizer({
          print: function (data) {
            if (selesai) return;
            try {
              var parsed = JSON.parse(data);
              if (parsed && parsed.phoneme_ids) { selesai = true; resolve(parsed.phoneme_ids); }
            } catch (e) { /* baris keluaran bukan JSON fonem; abaikan */ }
          },
          printErr: function (pesan) { gagal(new Error(String(pesan))); },
          locateFile: function (url) {
            if (url.endsWith('.wasm')) return URL_FONEM_WASM;
            if (url.endsWith('.data')) return URL_FONEM_DATA;
            return url;
          }
        });
      } catch (e) { gagal(e); return; }
      Promise.resolve(janjiModul).then(function (modul) {
        try {
          modul.callMain([
            '-l', (piperKonfig.espeak && piperKonfig.espeak.voice) || 'id',
            '--input', JSON.stringify([{ text: teks }]),
            '--espeak_data', '/espeak-ng-data'
          ]);
        } catch (e) { gagal(e); }
      }).catch(gagal);
    });
  }

  function pcmKeWav(buffer, sampleRate) {
    var headerLength = 44;
    var view = new DataView(new ArrayBuffer(buffer.length * 2 + headerLength));
    view.setUint32(0, 0x46464952, true);
    view.setUint32(4, view.buffer.byteLength - 8, true);
    view.setUint32(8, 0x45564157, true);
    view.setUint32(12, 0x20746d66, true);
    view.setUint32(16, 0x10, true);
    view.setUint16(20, 0x0001, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, 2 * sampleRate, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    view.setUint32(36, 0x61746164, true);
    view.setUint32(40, 2 * buffer.length, true);
    var p = headerLength;
    for (var i = 0; i < buffer.length; i++) {
      var v = buffer[i];
      if (v >= 1) view.setInt16(p, 0x7fff, true);
      else if (v <= -1) view.setInt16(p, -0x8000, true);
      else view.setInt16(p, (v * 0x8000) | 0, true);
      p += 2;
    }
    return view.buffer;
  }

  function piperSintesis(teks) {
    return piperFonem(teks).then(function (ids) {
      var ort = window.ort;
      function tensorIds(daftar) {
        return new ort.Tensor('int64', BigInt64Array.from(daftar.map(function (n) { return BigInt(n); })), [1, daftar.length]);
      }
      var inf = piperKonfig.inference || {};
      var masukan = {
        input: tensorIds(ids),
        input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)])),
        scales: new ort.Tensor('float32', Float32Array.from([
          inf.noise_scale != null ? inf.noise_scale : 0.667,
          inf.length_scale != null ? inf.length_scale : 1.0,
          inf.noise_w != null ? inf.noise_w : 0.8
        ]), [3])
      };
      var petaSid = piperKonfig.speaker_id_map || {};
      if (Object.keys(petaSid).length) {
        masukan.sid = new ort.Tensor('int64', BigInt64Array.from([BigInt(0)]));
      }
      return piperSesi.run(masukan).then(function (hasil) {
        var pcm = hasil.output.data;
        return new Blob([pcmKeWav(pcm, piperKonfig.audio.sample_rate)], { type: 'audio/wav' });
      });
    });
  }

  /* ---------- cadangan: speechSynthesis perangkat ---------- */
  var daftarSuara = [];
  function perbaruiDaftarSuara() {
    if (!('speechSynthesis' in window)) { daftarSuara = []; return; }
    daftarSuara = window.speechSynthesis.getVoices() || [];
  }
  function suaraIndonesia() {
    /* Suara id non-Google diutamakan; suara Google hanya bila tidak ada
       suara Bahasa Indonesia lain sama sekali. */
    var google = null;
    var lain = null;
    for (var i = 0; i < daftarSuara.length; i++) {
      var v = daftarSuara[i];
      if ((v.lang || '').toLowerCase().replace('_', '-').indexOf('id') !== 0) continue;
      if ((v.name || '').toLowerCase().indexOf('google') >= 0) { if (!google) google = v; }
      else if (!lain) lain = v;
    }
    return lain || google;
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

  /* ---------- pemotongan teks ---------- */
  function pecahKalimat(teks) {
    var hasil = [];
    var buf = '';
    var t = String(teks || '');
    for (var i = 0; i < t.length; i++) {
      buf += t[i];
      if ((t[i] === '.' || t[i] === '!' || t[i] === '?') &&
          (i + 1 >= t.length || t[i + 1] === ' ')) {
        if (buf.trim()) hasil.push(buf.trim());
        buf = '';
      }
    }
    if (buf.trim()) hasil.push(buf.trim());
    return hasil;
  }
  function bersihAkhir(teks) {
    return String(teks || '').replace(/[\s.]+$/, '');
  }
  /* Potongan bacaan soal beserta teks status layar untuk tiap potongan:
     kalimat soal berstatus "Membacakan soal...", tiap pilihan berstatus
     "Pilihan A..." dan seterusnya. */
  function potonganDanStatusSoal(s) {
    var kalimat = pecahKalimat(s.q);
    var potongan = kalimat.slice();
    var status = [];
    var i;
    for (i = 0; i < kalimat.length; i++) status.push('Membacakan soal...');
    var huruf = ['A', 'B', 'C', 'D'];
    for (i = 0; i < 4; i++) {
      potongan.push(huruf[i] + '. ' + bersihAkhir(s.o[i]) + '.');
      status.push('Pilihan ' + huruf[i] + '...');
    }
    return { potongan: potongan, status: status };
  }
  function potonganHasil(status, s) {
    var awal;
    if (status === 'benar') {
      awal = 'Benar!';
    } else if (status === 'salah') {
      awal = 'Jawaban yang benar adalah ' + bersihAkhir(s.o[s.a]) + '.';
    } else {
      awal = 'Waktu habis. Jawaban yang benar adalah ' + bersihAkhir(s.o[s.a]) + '.';
    }
    var hasil = [awal];
    if (s.e) {
      var kalimat = pecahKalimat(s.e);
      for (var i = 0; i < kalimat.length; i++) hasil.push(kalimat[i]);
    }
    return hasil;
  }

  /* ---------- pemutar urutan potongan ---------- */
  var pemutarAudio = null;
  var antrePutar = null;

  function elemenPemutar() {
    if (!pemutarAudio) {
      pemutarAudio = document.createElement('audio');
      pemutarAudio.id = 'pemutarSuara';
      pemutarAudio.preload = 'auto';
      document.body.appendChild(pemutarAudio);
    }
    return pemutarAudio;
  }

  function hentikanPutar() {
    tokenBaca++;
    antrePutar = null;
    if (pengaturPengawasHasil) { clearTimeout(pengaturPengawasHasil); pengaturPengawasHasil = null; }
    if (pemutarAudio) {
      pemutarAudio.onended = null;
      pemutarAudio.onerror = null;
      try { pemutarAudio.pause(); pemutarAudio.removeAttribute('src'); pemutarAudio.load(); } catch (e) {}
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }

  function tandaiMulaiPutar() {
    if (sedangMembaca) el('angkaDetik').textContent = 'Dengarkan dulu...';
  }

  function putarPotongan(potongan, selesaiFn, statusFn) {
    hentikanPutar();
    if (!potongan || potongan.length === 0) {
      if (selesaiFn) selesaiFn();
      return;
    }
    var antre = {
      token: tokenBaca,
      potongan: potongan,
      indeks: 0,
      selesai: selesaiFn,
      status: statusFn || null,
      janjiBlob: {}
    };
    antrePutar = antre;
    if (pilihanSuara === 'hp') { putarBerikutnyaCadangan(antre); return; }
    if (piperStatus === 'siap') { putarBerikutnyaPiper(antre); return; }
    if (piperStatus === 'gagal') { putarBerikutnyaCadangan(antre); return; }
    piperMuat().then(function (ok) {
      if (antrePutar !== antre || antre.token !== tokenBaca) return;
      if (ok) putarBerikutnyaPiper(antre);
      else putarBerikutnyaCadangan(antre);
    });
  }

  function ambilBlobPiper(antre, i) {
    if (!antre.janjiBlob[i]) {
      antre.janjiBlob[i] = piperSintesis(antre.potongan[i]);
    }
    return antre.janjiBlob[i];
  }

  function putarBerikutnyaPiper(antre) {
    if (antrePutar !== antre) return;
    if (antre.indeks >= antre.potongan.length) {
      antrePutar = null;
      if (antre.selesai) antre.selesai();
      return;
    }
    var i = antre.indeks;
    ambilBlobPiper(antre, i).then(function (blob) {
      if (antrePutar !== antre) return;
      if (i + 1 < antre.potongan.length) {
        /* prafetch potongan berikutnya selagi potongan ini diputar */
        ambilBlobPiper(antre, i + 1).catch(function () {});
      }
      var a = elemenPemutar();
      var url = URL.createObjectURL(blob);
      var sudahMaju = false;
      function lanjut() {
        if (sudahMaju) return;
        sudahMaju = true;
        URL.revokeObjectURL(url);
        antre.indeks++;
        putarBerikutnyaPiper(antre);
      }
      a.onended = lanjut;
      a.onerror = lanjut;
      a.src = url;
      if (antre.status) antre.status(i);
      if (i === 0) tandaiMulaiPutar();
      var janjiPutar = a.play();
      if (janjiPutar && janjiPutar.catch) janjiPutar.catch(function () { lanjut(); });
    }).catch(function () {
      /* sintesis potongan ini gagal: sisa antrean dialihkan ke cadangan */
      if (antrePutar !== antre) return;
      putarBerikutnyaCadangan(antre);
    });
  }

  function putarBerikutnyaCadangan(antre) {
    if (antrePutar !== antre) return;
    if (!('speechSynthesis' in window) || daftarSuara.length === 0 ||
        antre.indeks >= antre.potongan.length) {
      antrePutar = null;
      if (antre.selesai) antre.selesai();
      return;
    }
    var u = buatUcapan(antre.potongan[antre.indeks]);
    var sudah = false;
    function lanjut() {
      if (sudah) return;
      sudah = true;
      antre.indeks++;
      putarBerikutnyaCadangan(antre);
    }
    u.onend = lanjut;
    u.onerror = lanjut;
    if (antre.status) antre.status(antre.indeks);
    if (antre.indeks === 0) tandaiMulaiPutar();
    window.speechSynthesis.speak(u);
  }

  function hentikanCadanganBaca() {
    if (pengaturCadanganBaca) { clearTimeout(pengaturCadanganBaca); pengaturCadanganBaca = null; }
  }
  function hentikanBaca() {
    hentikanPutar();
    hentikanCadanganBaca();
    sedangMembaca = false;
    var btn = document.getElementById('btnLewati');
    if (btn) btn.hidden = true;
  }
  function teksSiapJawab() {
    return sesi && sesi.mode === 'rebutan' && sesi.fase === 'perebutan'
      ? 'Siap! Tekan BEL!'
      : 'Silakan jawab!';
  }
  function bacakanSoal() {
    if (!sesi) return;
    var s = sesi.daftar[sesi.indeks];
    if (!s) return;
    var paket = potonganDanStatusSoal(s);
    putarPotongan(paket.potongan, function () {
      if (sesi && !sesi.terkunci && !sedangMembaca) {
        el('statusBaca').textContent = teksSiapJawab();
      }
    }, function (i) {
      el('statusBaca').textContent = paket.status[i] || '';
    });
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

  function jadwalkanLanjutOtomatis(jedaMs) {
    hentikanLanjut();
    pengaturLanjut = setTimeout(function () {
      pengaturLanjut = null;
      soalBerikutnya();
    }, jedaMs);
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
  /* Salin soal untuk sesi dengan urutan pilihan diacak; bank asli tidak
     diubah dan indeks jawaban benar dipetakan ulang mengikuti acakan. */
  function salinSoalAcakPilihan(s) {
    var pasangan = [];
    for (var i = 0; i < s.o.length; i++) {
      pasangan.push({ teks: s.o[i], benar: i === s.a });
    }
    var teracak = acak(pasangan);
    var baru = { q: s.q, o: [], a: 0, e: s.e, s: s.s, m: s.m };
    for (var j = 0; j < teracak.length; j++) {
      baru.o.push(teracak[j].teks);
      if (teracak[j].benar) baru.a = j;
    }
    return baru;
  }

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
      daftar: ambilSoal(bank, cfg.jumlah).map(salinSoalAcakPilihan),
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
    if (suaraSoalNyala && pilihanSuara === 'piper' && piperStatus === 'belum') piperMuat();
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
    /* Mode dengar murni: teks soal dan teks jawaban TIDAK ditulis ke
       layar sama sekali; anak hanya mendengar bacaan sistem. */
    var namaMapel = sesi.mode === 'latihan' ? sesi.mapel : (s.s || 'Umum');
    el('ajakanSoal').textContent = 'Dengarkan soal materi ' + namaMapel + ' berikut';
    el('statusBaca').textContent = '';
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
        b.textContent = huruf[idx];
        b.setAttribute('aria-label', 'Pilihan ' + huruf[idx]);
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
    el('statusBaca').textContent = teksSiapJawab();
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
    hentikanPutar();
    selesaikanBacaan();
  }

  /* Membacakan soal beserta keempat pilihan sebagai urutan potongan.
     Mengembalikan true bila pembacaan dimulai (timer ditunda sampai
     bacaan selesai); false bila timer harus langsung dimulai (suara soal
     mati, atau Piper gagal DAN tidak ada suara perangkat sama sekali). */
  function mulaiFaseDengar() {
    if (!suaraSoalNyala) return false;
    var s = sesi.daftar[sesi.indeks];
    if (!s) return false;
    var akanPiper = pilihanSuara === 'piper' && piperStatus !== 'gagal';
    if (!akanPiper) {
      if (!('speechSynthesis' in window)) return false;
      if (daftarSuara.length === 0) {
        perbaruiDaftarSuara();
        if (daftarSuara.length === 0) return false;
      }
    }
    sedangMembaca = true;
    el('btnLewati').hidden = false;
    var batang = el('batangWaktu');
    batang.style.width = '100%';
    batang.classList.remove('kuning', 'merah');
    var sedangMemuatPiper = akanPiper && piperStatus !== 'siap';
    el('angkaDetik').textContent = sedangMemuatPiper
      ? 'Menyiapkan suara...'
      : 'Dengarkan dulu...';
    el('statusBaca').textContent = sedangMemuatPiper
      ? 'Menyiapkan suara...'
      : 'Membacakan soal...';
    var paket = potonganDanStatusSoal(s);
    putarPotongan(paket.potongan, function () { selesaikanBacaan(); }, function (i) {
      el('statusBaca').textContent = paket.status[i] || '';
    });
    var totalKarakter = paket.potongan.join(' ').length;
    hentikanCadanganBaca();
    pengaturCadanganBaca = setTimeout(function () {
      selesaikanBacaan();
    }, Math.min(150, totalKarakter / 9 + 15) * 1000);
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
    el('statusBaca').textContent = 'Silakan jawab!';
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
    el('statusBaca').textContent = '';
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
    /* Penjelasan tidak ditampilkan di layar soal; hanya dibacakan
       sistem lewat potonganHasil di bawah. */

    var btn = el('btnBerikutnya');
    btn.textContent = sesi.indeks + 1 >= sesi.daftar.length ? 'Lihat Hasil' : 'Soal Berikutnya';
    btn.hidden = false;

    /* Pindah soal otomatis: sesudah jawaban dan penjelasannya selesai
       dibacakan, tunggu 1,2 detik lalu lanjut sendiri. Bila suara mati
       atau tidak tersedia, lanjut sesudah 1 detik + jeda 1,2 detik.
       Tombol Soal Berikutnya tetap bisa mendahului dan membatalkan
       pengatur ini lewat hentikanLanjut di soalBerikutnya. */
    var potonganH = suaraSoalNyala ? potonganHasil(status, s) : [];
    if (potonganH.length) {
      var sudahLanjut = false;
      var lanjutSekali = function () {
        if (sudahLanjut) return;
        sudahLanjut = true;
        if (pengaturPengawasHasil) { clearTimeout(pengaturPengawasHasil); pengaturPengawasHasil = null; }
        jadwalkanLanjutOtomatis(1200);
      };
      putarPotongan(potonganH, lanjutSekali);
      var totalKarakterH = potonganH.join(' ').length;
      pengaturPengawasHasil = setTimeout(lanjutSekali, Math.min(150, totalKarakterH / 9 + 15) * 1000);
    } else {
      jadwalkanLanjutOtomatis(2200);
    }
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
      var sedangHasil = !!(sesi && sesi.terkunci);
      hentikanPutar();
      if (sedangMembaca) {
        selesaikanBacaan();
      } else if (sedangHasil) {
        jadwalkanLanjutOtomatis(2200);
      }
    }
  });
  function segarkanPilihanSuara() {
    var piper = pilihanSuara === 'piper';
    el('btnSuaraPiper').classList.toggle('aktif', piper);
    el('btnSuaraPiper').setAttribute('aria-pressed', piper ? 'true' : 'false');
    el('btnSuaraHp').classList.toggle('aktif', !piper);
    el('btnSuaraHp').setAttribute('aria-pressed', piper ? 'false' : 'true');
  }
  function aturPilihanSuara(nilai) {
    pilihanSuara = nilai === 'hp' ? 'hp' : 'piper';
    try { localStorage.setItem('cc-pilihan-suara', pilihanSuara); } catch (e) {}
    segarkanPilihanSuara();
  }
  ikat('btnSuaraPiper', function () { bunyi.klik(); aturPilihanSuara('piper'); });
  ikat('btnSuaraHp', function () { bunyi.klik(); aturPilihanSuara('hp'); });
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
  segarkanPilihanSuara();
  segarkanBeranda();
  tampilkan(layarBeranda);
})();
