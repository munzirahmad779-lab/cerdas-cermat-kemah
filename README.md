# Simulasi Cerdas Cermat Kemah Madrasah

Web latihan cerdas cermat untuk siswa MI (kelas 4-6), dibangun persis dari kisi-kisi soal Panitia Cerdas Cermat Kemah Madrasah.

## Isi

- Bank soal 224 soal dari 7 mata pelajaran: Bahasa Indonesia 36, Matematika 36, Akidah Akhlak 32, SKI 30, Fikih 30, IPAS 30, Pendidikan Pancasila 30. Setiap soal punya 4 pilihan dan penjelasan jawaban.
- Tiga mode: Simulasi Lomba (20 soal campuran, 15 detik per soal, +100 per jawaban benar), Latihan per Mapel (10 soal, 20 detik per soal), Babak Rebutan (tombol BEL, 5 detik menjawab sesudah bel, benar +100, salah -50).
- **Mode dengar murni di layar soal**: teks soal dan teks jawaban TIDAK ditampilkan sama sekali. Layar hanya berisi baris info (mode, nomor soal, skor, batang waktu), ajakan "Dengarkan soal materi [mapel] berikut", status bacaan yang mengikuti potongan yang sedang dibacakan ("Membacakan soal...", "Pilihan A...", sampai "Silakan jawab!"), dan tombol pilihan besar berisi huruf A, B, C, D saja dalam kisi 2x2. Anak mendengarkan bacaan sistem lalu menekan huruf. Sesudah menjawab, tombol kunci berwarna hijau (pilihan salah berwarna merah) dan hanya baris hasil singkat yang tampil; penjelasan TIDAK ditampilkan di layar soal, hanya dibacakan. Teks lengkap soal dan jawaban baru muncul di layar ulasan sesudah sesi selesai, sebagai bahan belajar.
- Urutan soal diacak setiap sesi, dan urutan pilihan jawaban pada setiap soal juga diacak setiap sesi (bank soal asli tidak diubah; indeks kunci dipetakan ulang mengikuti acakan).
- Suara efek (bel, benar, salah, tik, waktu habis, penutup) disintesis langsung dengan WebAudio, tanpa berkas audio.
- Suara soal: mesin utama adalah **Piper**, suara saraf Bahasa Indonesia `id_ID-news_tts-medium` yang berjalan sepenuhnya di peramban (fonemizer piper_phonemize WASM + ONNX Runtime Web 1.18). Model yang dipakai adalah versi kuantisasi Q8 (15,7 MB) dari repo Hugging Face `okasi/piper-indonesian-news-tts-onnx-q8`, dimuat saat runtime bersama data fonemizer (18 MB) dari CDN jsdelivr, jadi repo ini tetap ringan; sesudah unduhan pertama, peramban menyimpannya di cache. Catatan: pustaka piper-tts-web (Mintplex-Labs) tidak bisa dipakai karena katalog suaranya tidak menyediakan id_ID (PATH_MAP-nya tidak memuat suara Indonesia), jadi jalurnya meniru implementasi pustaka itu tetapi menerima URL model kustom.
- Alur dengar dulu: setiap soal dibacakan dulu dan timer menjawab baru berjalan sesudah bacaan selesai; ada tombol "Lewati Bacaan" untuk langsung mulai dan status "Menyiapkan suara..." selagi model pertama kali dimuat. Bacaan selalu dipecah per potongan pendek (soal per kalimat, tiap pilihan satu potongan berbentuk "A. [isi jawaban penuh]", hasil satu potongan sendiri) supaya tidak terpotong di tengah jalan.
- Sesudah menjawab, jawaban yang benar dan penjelasannya ikut dibacakan; sesudah itu soal **pindah sendiri secara otomatis** (jeda 1,2 detik; bila suara mati/tidak tersedia, lanjut sesudah 1 detik + jeda 1,2 detik). Tombol "Soal Berikutnya" tetap ada dan bisa mendahului perpindahan otomatis.
- Cadangan: bila Piper gagal dimuat (jaringan ke CDN/Hugging Face terputus atau WASM gagal), pembacaan memakai suara Bahasa Indonesia bawaan perangkat (speechSynthesis) dengan potongan yang sama; suara id non-Google diutamakan dan suara Google hanya dipakai bila tidak ada suara Indonesia lain. Tombol "Dengarkan Soal" mengulang bacaan soal, tombol "Suara Soal" menyalakan atau mematikan seluruh pembacaan (tersimpan di localStorage).
- Pilihan suara di Beranda: pemilih "Suara pembaca:" dengan dua pilihan, "Suara Natural (Piper)" (bawaan) dan "Suara HP", tersimpan di localStorage `cc-pilihan-suara`. Bila "Suara HP" dipilih, model Piper tidak dimuat sama sekali dan semua pembacaan memakai jalur cadangan suara perangkat. Untuk Bahasa Indonesia, suara saraf yang tersedia saat ini hanya satu (Piper id_ID-news_tts-medium); pilihan lainnya adalah suara HP.
- Skor terbaik tiap mode tersimpan di peramban (localStorage).

## Berkas

- index.html, styles.css, app.js: aplikasi.
- bank-bahasa-matematika.js, bank-agama.js, bank-ipas-pancasila.js: bank soal.
- suara/piper.js: glue Emscripten `createPiperPhonemize` untuk fonemizer Piper (dari repo Mintplex-Labs/piper-tts-web, lisensi MIT). Berkas wasm/data fonemizer, ONNX Runtime Web, dan model suara dimuat dari CDN/Hugging Face saat runtime, tidak disimpan di repo ini.
