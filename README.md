# Simulasi Cerdas Cermat Kemah Madrasah

Web latihan cerdas cermat untuk siswa MI (kelas 4-6), dibangun persis dari kisi-kisi soal Panitia Cerdas Cermat Kemah Madrasah.

## Isi

- Bank soal 224 soal dari 7 mata pelajaran: Bahasa Indonesia 36, Matematika 36, Akidah Akhlak 32, SKI 30, Fikih 30, IPAS 30, Pendidikan Pancasila 30. Setiap soal punya 4 pilihan dan penjelasan jawaban.
- Tiga mode: Simulasi Lomba (20 soal campuran, 15 detik per soal, +100 per jawaban benar), Latihan per Mapel (10 soal, 20 detik per soal), Babak Rebutan (tombol BEL, 5 detik menjawab sesudah bel, benar +100, salah -50).
- Suara efek (bel, benar, salah, tik, waktu habis, penutup) disintesis langsung dengan WebAudio, tanpa berkas audio.
- Suara soal: tombol "Dengarkan Soal" membacakan soal dan pilihan memakai suara Bahasa Indonesia bawaan perangkat (bukan AI, bukan rekaman). Ada juga tombol "Baca Otomatis" agar setiap soal langsung dibacakan.
- Skor terbaik tiap mode tersimpan di peramban (localStorage).

## Berkas

- index.html, styles.css, app.js: aplikasi.
- bank-bahasa-matematika.js, bank-agama.js, bank-ipas-pancasila.js: bank soal.
