# AI Handoff - Timesheet & Project Management System

Dokumen ini ditulis untuk handover kepada System Analyst/AI Agent baru. Fokusnya adalah konteks, keputusan, status pekerjaan, bukti, dan hal yang perlu dilanjutkan. Dokumen ini bukan laporan bahwa semua rekomendasi telah selesai.

## 1. Tujuan dan ruang lingkup

Aplikasi yang dianalisis adalah frontend/backend Timesheet & Project Management System untuk Rumah Sakit Permata Cirebon.

Fungsi utama yang dikenal:

- autentikasi JWT dan role;
- workspace, unit, user, dan role;
- project dan project member;
- task, subtask, progress, lampiran, dan komentar;
- worklog lintas hari;
- approval/revision;
- template aktivitas;
- dashboard, laporan, notifikasi, dan pengaturan.

Sistem frontend berada di `D:\Projek\TimesheetApp`; backend terpisah berada di `D:\Projek\backend-timesheet-project-management-system`.

## 2. Arsitektur dan teknologi

### Frontend

- React 19.
- Vite 8.
- JavaScript/JSX.
- React Router.
- Axios.
- CSS Modules dan design tokens.
- Struktur berbasis fitur di `src/features`.

Komunikasi API terpusat melalui `src/lib/http.js` dan `src/services/api.js`. Autentikasi memakai provider di `src/app/providers/AuthProvider.jsx`.

### Backend

- Node.js.
- Express.
- PostgreSQL.
- Sequelize.
- Zod.
- JWT.
- Struktur controller/service/routes/validator/middleware/models.
- Jest/Supertest untuk integration test.

Backend memiliki route `/api/v1`; prefix dapat dikonfigurasi dari environment.

## 3. Struktur yang diketahui

Frontend:

- `src/App.jsx`: routing utama.
- `src/routes/ProtectedRoute.jsx`: protected dan role route.
- `src/features/projects/ProjectsPage.jsx`: daftar project dan create/edit project.
- `src/features/spaces/SpacesPage.jsx`: unit/project workspace dan Kelola Anggota.
- `src/features/tasks/`: task.
- `src/features/timesheet/`: timesheet/worklog.
- `src/features/approvals/`: approval.
- `src/services/api.js`: service API.
- `src/lib/http.js`: Axios/interceptor/auth refresh.

Backend:

- `src/routes/`: route HTTP.
- `src/controllers/`: handler HTTP.
- `src/services/`: aturan bisnis.
- `src/validators/`: validasi Zod.
- `src/models/`: model Sequelize.
- `src/db/migrations/`: migrasi database.
- `tests/`: integration tests.

## 4. Pekerjaan yang sudah selesai

Status ini dibedakan antara perubahan yang terverifikasi dari source saat ini dan laporan hasil implementasi dari OpenCode.

### Konfirmasi source aktual saat handover

Pada pemeriksaan terakhir:

- [ProjectsPage.jsx](/D:/Projek/TimesheetApp/src/features/projects/ProjectsPage.jsx) hanya menampilkan field kode pada form edit; komentar menyatakan preview/kode create tidak ditampilkan di form create.
- [SpacesPage.jsx](/D:/Projek/TimesheetApp/src/features/spaces/SpacesPage.jsx) memiliki komentar bahwa kode create ditentukan backend dan preview/kode tidak ditampilkan di form create.
- Tidak ditemukan penggunaan field/preview kode create pada pencarian terbatas kedua file tersebut.
- Commit frontend terakhir yang terlihat: `79d8192 2026-12-19 perbaikan kode project`.

Ini mendukung bahwa kerja hide field create sudah diterapkan, tetapi belum ada bukti test UI terbaru pada handover.

### Poin project code yang dilaporkan

1. **Poin 1 — kebijakan kode project**

   - Direkomendasikan: field kode project disembunyikan dari form create.
   - Alasan: field sering kosong/error dan membingungkan; backend sudah seharusnya menjadi penentu kode final.
   - Keputusan sementara/yang sudah diparkir: jangan mengandalkan preview create sebagai syarat.
   - Status implementasi: source frontend terakhir mendukung bahwa field create sudah tidak ada; belum ada bukti test UI baru.

2. **Poin 2 — uniqueness/concurrency kode project**

   - Backend dilaporkan sudah memiliki transaction/lock/retry dan migration unique index.
   - Source backend yang diperiksa mendukung adanya create transactional, lock unit, retry unique conflict, dan migration `uq_project_code`.
   - User melaporkan pengujian berhasil.
   - Tidak ada bukti lengkap jumlah request/code hasil/unique-index dalam percakapan ini. Oleh karena itu status end-to-end database perlu konfirmasi orang backend/deployment.

3. **Poin 3 — preview vs kode final**

   - Rekomendasi: preview diperlakukan sebagai perkiraan, bukan reservasi/jaminan; code final berasal dari response create atau reload.
   - Patch Poin 3 dilaporkan dilakukan pada frontend.
   - Keputusan berikutnya berubah: field preview pada form create sebaiknya disembunyikan untuk mengurangi kebingungan.
   - Source terakhir mendukung hide create, tetapi Poin 3 tidak dapat dinyatakan teruji sepenuhnya sampai ada test UI/backend.

## 5. Analisis dan investigasi yang pernah dilakukan

### Project code

- Backend source memiliki generator `buildProjectCode(unit)` yang mencari code existing berdasarkan prefix dan mengambil maksimum + 1.
- Sebelumnya generator dianggap berpotensi race tanpa transaction/lock.
- Backend source juga menerima `code` pada validator create tetapi create service mengabaikan code payload dan mengalokasikan code sendiri.
- Project code preview dan create final terpisah; preview bukan reservasi.
- Unique DB dan concurrency dianggap sebagai Poin 2 terpisah dari policy/preview Poin 1 dan 3.

### Kelola Anggota

- Frontend memanggil `GET /projects/{projectInternalId}/members`.
- Source backend memiliki route GET/POST/PATCH/DELETE project members.
- Pengguna melaporkan project dapat dibuka dan modal Kelola Anggota muncul; Staff muncul; tetapi GET members menghasilkan `Endpoint GET /api/v1/projects/PRJ2612180004/members tidak ditemukan`.
- Sama untuk upaya tambah anggota.
- Kesimpulan sementara: indikasi kuat deployment/source mismatch atau tunnel menuju instance backend yang tidak memiliki route members, bukan karena frontend memakai project code. Ini masih belum dibuktikan lewat request/response/container hash lengkap.

### next-code

- Endpoint preview `GET /projects/next-code` pernah menghasilkan 404 atau response not found pada tunnel/deployment.
- Pada source backend lokal, route terlihat ada.
- Issue diparkir sebagai blocker terpisah dan tidak dijadikan dependency penyelesaian hide field create.

### Arsitektur dan risiko umum

Analisis sebelumnya mencakup:

- frontend RoleRoute bukan security boundary;
- authorization server-side perlu diaudit menyeluruh;
- notifikasi turunan frontend berisiko tidak sinkron lintas device;
- limit 100 dapat kehilangan data;
- multi-PIC perlu kontrak bulk/idempotency/partial-success yang jelas;
- timer localStorage perlu otoritas backend untuk durasi final;
- monolithic halaman frontend perlu dipecah bertahap;
- API contract formal dan automated tests direkomendasikan.

## 6. Rekomendasi terdahulu

Daftar poin yang pernah dicatat:

1. Menyamakan kebijakan kode project.
2. Menjamin kode project unik dan aman concurrency.
3. Memisahkan preview dan alokasi final kode.
4. Menetapkan prefix unit resmi dan stabil.
5. Audit kontrol akses server-side.
6. Meratakan workflow task dan worklog.
7. Menjadikan notifikasi backend sebagai sumber utama.
8. Memperjelas kontrak multi-PIC.
9. Menentukan otoritas timer/durasi backend.
10. Mengatasi limit tetap/pagination.
11. Memformalkan API contract.
12. Menambah automated test prioritas.
13. Memecah halaman monolitik bertahap.
14. Urutan implementasi rekomendasi.

Urutan rekomendasi:

- project code;
- security/unit scope;
- workflow/integritas;
- notifikasi;
- API contract;
- automated tests;
- scalability;
- refactor frontend.

Ini adalah rekomendasi, bukan semua keputusan final.

## 7. Keputusan teknis yang sudah disepakati atau disimpulkan

Keputusan/arah yang cukup jelas dalam percakapan:

- Kode project create otomatis oleh backend.
- Field kode tidak perlu terlihat saat create untuk konteks terbaru.
- Field create tidak boleh menjadi syarat create.
- Preview bukan reservasi/jaminan.
- Poin 2 dilaporkan berhasil diuji oleh user dan ditandai selesai, dengan catatan bukti database perlu disimpan/konfirmasi.
- Poin 4, next-code/404, dan Kelola Anggota diparkir/dilanjutkan terpisah.
- Tidak dijalankan perubahan database/migration/reset sebagai bagian dari percakapan.

Keputusan yang belum final:

- apakah prefix unit perlu field resmi pada Unit;
- apakah project code manual/override dibutuhkan;
- reservasi preview;
- model role custom vs tiga role bawaan;
- canonical notification backend vs fallback frontend.

## 8. Pekerjaan yang sedang berlangsung

Posisi terakhir:

- Prompt untuk OpenCode sudah diberikan agar field kode create disembunyikan.
- Hasil source terakhir tampak mendukung bahwa field create sudah disembunyikan.
- Belum ada bukti test UI terbaru bahwa hide field sudah berfungsi di environment yang digunakan.
- Kelola Anggota belum terselesaikan dan tampaknya blocker backend/deployment.

## 9. Permasalahan yang belum terselesaikan

### High

- `GET /projects/{id}/members` dilaporkan route not found pada instance/tunnel yang dipakai.
- Kemungkinan POST/PATCH/DELETE members juga terpengaruh.
- Penyebab pasti belum dibuktikan: source/container mismatch, tunnel, route mount, atau instance lain.
- `next-code/404` belum terselesaikan.

### Perlu verifikasi

- Bukti Poin 2: unique index, jumlah concurrent request, code hasil, dan database test yang digunakan.
- Hasil UI terbaru untuk hide field create.
- Response create project dan code final pada environment yang dipakai.
- Apakah Kelola Anggota source/container deployment benar-benar memuat route.

### Lain

- Prefix unit/collision.
- Notification canonical.
- Security audit menyeluruh.
- API contract formal.
- Automated tests.
- Scalability/pagination.
- Timer authority.

## 10. Hal yang belum sempat dianalisis

- Audit runtime backend seluruh endpoint secara menyeluruh.
- Schema/database aktual dan constraint akhir.
- Hasil test integration nyata pada database test.
- Deployment/tunnel/Container state aktual.
- Bukti route `project members` pada container aktif.
- Observability dan audit log secara menyeluruh.
- Load/performance test.
- Backward compatibility dan data duplicate actual.

Tidak semua hal ini dapat dinilai dari source tanpa akses runtime/deployment.

## 11. Hubungan analisis dengan implementasi OpenCode

OpenCode diposisikan sebagai implementer berdasarkan prompt dan hasil analisis. Sistem ini bukan satu repo monorepo: frontend dan backend terpisah.

Yang dilaporkan dikerjakan oleh OpenCode:

- Poin 1/penyamaan kebijakan create project.
- Poin 2 backend project code concurrency/unique.
- Poin 3 preview/final code.
- prompt terakhir untuk hide field kode create.

Yang harus diverifikasi, bukan diasumsikan:

- source frontend saat ini memang merupakan hasil patch yang diterapkan;
- build/lint hasil patch terakhir dijalankan;
- test UI environment aktual dijalankan;
- patch backend Poin 2 benar-benar diterapkan/deploy/migrasi.

## 12. Langkah terakhir dan kelanjutan relevan

Langkah yang paling baru:

- User meminta prompt OpenCode untuk menyembunyikan field kode pada form create project.
- Prompt tersebut sudah dibuat.
- Source frontend terakhir tampak sudah tidak menampilkan field kode pada create.

Kelanjutan paling rasional:

1. Konfirmasi implementasi hide field create:
   - buka `/projects` create;
   - buka Unit/Spaces create;
   - pastikan field tidak terlihat;
   - create tetap berhasil;
   - kode final dapat dilihat pada tempat existing.

2. Validasi Poin 2:
   - minta bukti environment test;
   - unique index;
   - jumlah concurrent create dan code unik.

3. Koordinasi Kelola Anggota:
   - pastikan frontend/tunnel/backend instance sama;
   - pastikan source/container memuat project member routes;
   - rebuild/restart bila perlu;
   - test GET lalu POST members.

4. Baru lanjut Poin 4 prefix unit dan rekomendasi lain.

## Pertanyaan terbuka untuk agent baru

- Apakah source frontend saat ini benar-benar berasal dari commit hasil patch terakhir?
- Apakah field kode create benar-benar hide pada kedua entry point?
- Backend instance/tunnel mana yang benar-benar dipakai frontend?
- Apakah migration unique project code sudah diterapkan pada database aktif?
- Apakah ada bukti test Poin 2?
- Apakah route project members ada di container aktif?
- Apakah endpoint next-code harus dipertahankan atau bisa ditiadakan dari create flow?

## Catatan handover

Dokumen ini menggabungkan fakta source yang diperiksa, laporan hasil OpenCode, keputusan user, dan dugaan belum terbukti. Jangan memperlakukan laporan “berhasil” sebagai bukti akhir jika environment/test/container tidak dicantumkan.
