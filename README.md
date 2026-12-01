# Timesheet Management System — Frontend

Frontend aplikasi pencatatan aktivitas harian karyawan **Rumah Sakit Permata Cirebon**.

- **Stack:** React 19 + Vite 8 + JavaScript (JSX)
- **Styling:** CSS Modules + design tokens (`src/styles/tokens.css`)
- **Backend (terpisah):** Node.js + Express + PostgreSQL + Sequelize + Zod + JWT

## Peran Pengguna

| Role | Keterangan |
|---|---|
| `ADMIN` | Kelola data & user |
| `KEPALA_UNIT` | Approve/monitor timesheet unit |
| `STAFF` | Input aktivitas harian |

## Menjalankan

```bash
npm install
npm run dev      # development server + proxy /api ke backend
npm run lint     # ESLint
npm run build    # build produksi
npm run preview  # preview hasil build
```

## Konfigurasi Environment

Salin `.env.example` menjadi `.env`:

- `VITE_API_BASE_URL` — base URL REST API (default `/api`, lewat proxy dev).
- `VITE_PROXY_TARGET` — target proxy dev server ke backend Express.
  **Konfirmasikan port-nya ke developer backend.**

## Struktur Folder

```
src/
├── app/           # Bootstrap & providers aplikasi
├── components/    # ui/ (design system), layout/ (sidebar, topbar), feedback/
├── features/      # Domain bisnis: auth, timesheet, dashboard, users, units
├── constants/     # Konstanta role, status, menu
├── hooks/         # Hook reusable
├── lib/           # http.js (axios instance), util
├── routes/        # Router & guard role
├── styles/        # tokens.css (warna brand) & global.css
└── assets/        # Aset statis
```

## Catatan Integrasi API

- Seluruh endpoint dikonfirmasi dulu ke developer backend — **tidak ada endpoint yang di-hardcode tanpa kontrak**.
- `src/lib/http.js` adalah satu-satunya tempat request keluar (axios instance + intercept JWT).
- Interceptor 401 & penyimpanan token akan disempurnakan saat Fase Auth.

## Status Fase

- [x] **Fase 1 — Fondasi:** struktur folder, design tokens, env, proxy, axios instance
- [x] **Fase 2 — Routing & layout:** sidebar dark (`#1E1E2F`), topbar notifikasi, guard role (`ADMIN`, `KEPALA_UNIT`, `STAFF`)
- [x] **Fase 3 — Auth:** login (`id_nik` + password), JWT access & refresh token rotation, profil & ubah kata sandi
- [x] **Fase 4 — Design system UI:** button, input/select/textarea, status & priority badge, card/stat card, modal/confirm dialog, table/pagination, toast
- [x] **Fase 5 — Fitur inti:** dashboard ringkasan & list prioritas, projects, tasks & subtask checklist, worklog harian lintas hari, approval & revisi, template aktivitas, laporan & ekspor CSV, manajemen unit/user/pengaturan
- [x] **Fase 6 — Hardening:** loading/error/empty state, validasi form, responsif mobile drawer, lint & production build
