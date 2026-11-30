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
- [ ] Fase 2 — Routing & layout (sidebar/topbar, guard role)
- [ ] Fase 3 — Auth (login, JWT, role-based redirect)
- [ ] Fase 4 — Design system UI (button, form, table, toast)
- [ ] Fase 5 — Fitur inti (dashboard, timesheet, approval, manajemen user)
- [ ] Fase 6 — Hardening (loading/error/empty state, validasi, aksesibilitas)
