# Deploy Emberveil

Emberveil adalah situs statis. Perintah `npm run build` menulis semua file ke folder `dist/`: `index.html`, `assets/`, dan `art/` (163 file, sekitar 8,5 MB). Semua path-nya relatif (`base: './'`), jadi game jalan baik di alamat utama domain maupun di subfolder seperti `username.github.io/emberveil/`.

---

## Pilihan A: Netlify Drop (paling cepat, tanpa Git)

1. Buka https://app.netlify.com/drop lalu masuk (atau buat akun gratis).
2. Seret **`emberveil-netlify.zip`** (atau seluruh folder `dist`) ke halaman itu.
3. Sekitar satu menit kemudian Anda dapat link seperti `https://random-name-123.netlify.app`. Siapa pun bisa membukanya.
4. Opsional: ganti nama situs di **Site configuration → Change site name**, misalnya jadi `emberveil.netlify.app`.

Untuk memperbarui game: jalankan `npm run build`, lalu di halaman **Deploys** situs Anda, seret folder `dist` yang baru ke area "Drag and drop".

## Pilihan B: GitHub Pages (otomatis diperbarui setiap push)

Butuh akun GitHub dan Git yang sudah terpasang.

1. Di GitHub, buat repository baru yang **kosong**, misalnya `emberveil` (tanpa README dan tanpa .gitignore).
2. Di folder proyek ini, jalankan:

   ```powershell
   git init -b main
   git add .
   git commit -m "Emberveil"
   git remote add origin https://github.com/USERNAME/emberveil.git
   git push -u origin main
   ```

   `.gitignore` sudah mengecualikan `node_modules`, `dist`, `artifacts`, dan `art-src` (gambar mentah 390 MB).
3. Di GitHub, buka **Settings → Pages** milik repository itu, lalu set **Source** ke **GitHub Actions**.
4. Buka tab **Actions**. Workflow "Deploy to GitHub Pages" akan membangun dan menerbitkan game (sekitar 1–2 menit). Kalau workflow sempat jalan sebelum langkah 3 dan gagal, klik **Re-run all jobs**.
5. Game sudah online di `https://USERNAME.github.io/emberveil/`.

Setelah itu, setiap `git push` ke `main` otomatis menerbitkan ulang game.

## Pilihan C: Netlify yang terhubung ke GitHub (otomatis diperbarui di Netlify)

Setelah langkah 2 Pilihan B, buka Netlify → **Add new site → Import an existing project → GitHub**, lalu pilih repository-nya. File `netlify.toml` sudah berisi perintah build (`npm run build`), folder yang diterbitkan (`dist`), dan versi Node 24.

---

Catatan: alat uji browser (`window.__THREE_GAME_TEST_HOOKS__`) masih ada di build produksi. Pemain biasa tidak melihatnya, tapi siapa pun yang membuka console browser bisa memakainya, misalnya untuk menambah valor sendiri.
