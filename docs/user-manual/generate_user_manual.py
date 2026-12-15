from pathlib import Path

from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt


ROOT = Path(__file__).resolve().parent
DATE_LABEL = "10 Desember 2026"
BLACK = "000000"


def set_run_font(run, size=12, bold=None, italic=None):
    run.font.name = "Times New Roman"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")
    run.font.size = Pt(size)
    run.font.color.rgb = __import__("docx").shared.RGBColor.from_string(BLACK)
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic


def set_cell_border(cell):
    tc_pr = cell._tc.get_or_add_tcPr()
    borders = tc_pr.first_child_found_in("w:tcBorders")
    if borders is None:
        borders = OxmlElement("w:tcBorders")
        tc_pr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        tag = "w:" + edge
        element = borders.find(qn(tag))
        if element is None:
            element = OxmlElement(tag)
            borders.append(element)
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), "4")
        element.set(qn("w:space"), "0")
        element.set(qn("w:color"), BLACK)


def add_page_field(paragraph):
    run = paragraph.add_run()
    begin = OxmlElement("w:fldChar")
    begin.set(qn("w:fldCharType"), "begin")
    instruction = OxmlElement("w:instrText")
    instruction.set(qn("xml:space"), "preserve")
    instruction.text = " PAGE "
    separate = OxmlElement("w:fldChar")
    separate.set(qn("w:fldCharType"), "separate")
    text = OxmlElement("w:t")
    text.text = "1"
    end = OxmlElement("w:fldChar")
    end.set(qn("w:fldCharType"), "end")
    run._r.extend([begin, instruction, separate, text, end])
    set_run_font(run, 10)


def add_toc_field(paragraph):
    run = paragraph.add_run()
    begin = OxmlElement("w:fldChar")
    begin.set(qn("w:fldCharType"), "begin")
    instruction = OxmlElement("w:instrText")
    instruction.set(qn("xml:space"), "preserve")
    instruction.text = ' TOC \\o "1-3" \\h \\z \\u '
    separate = OxmlElement("w:fldChar")
    separate.set(qn("w:fldCharType"), "separate")
    text = OxmlElement("w:t")
    text.text = "Daftar isi akan ditampilkan setelah diperbarui di Microsoft Word."
    end = OxmlElement("w:fldChar")
    end.set(qn("w:fldCharType"), "end")
    run._r.extend([begin, instruction, separate, text, end])
    set_run_font(run, 12)


def setup_document(title):
    doc = Document()
    update_fields = OxmlElement("w:updateFields")
    update_fields.set(qn("w:val"), "true")
    doc.settings.element.append(update_fields)
    section = doc.sections[0]
    section.page_width = Cm(21)
    section.page_height = Cm(29.7)
    section.left_margin = Cm(3)
    section.right_margin = Cm(2.5)
    section.top_margin = Cm(2.5)
    section.bottom_margin = Cm(2.5)
    section.header_distance = Cm(1.25)
    section.footer_distance = Cm(1.25)

    normal = doc.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")
    normal.font.size = Pt(12)
    normal.font.color.rgb = __import__("docx").shared.RGBColor.from_string(BLACK)
    normal.paragraph_format.line_spacing = 1.15
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY

    for style_name, size in (("Heading 1", 14), ("Heading 2", 12), ("Heading 3", 12)):
        style = doc.styles[style_name]
        style.font.name = "Times New Roman"
        style._element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")
        style.font.size = Pt(size)
        style.font.bold = True
        style.font.color.rgb = __import__("docx").shared.RGBColor.from_string(BLACK)
        style.paragraph_format.keep_with_next = True
        style.paragraph_format.space_before = Pt(8 if style_name != "Heading 1" else 0)
        style.paragraph_format.space_after = Pt(5)

    header = section.header.paragraphs[0]
    header.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = header.add_run(title.upper())
    set_run_font(run, 9)

    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run_font(footer.add_run("RS Permata Cirebon  |  "), 10)
    set_run_font(footer.add_run("Halaman "), 10)
    add_page_field(footer)
    return doc


def add_para(doc, text="", bold_lead=None, align=None, italic=False):
    p = doc.add_paragraph()
    if align is not None:
        p.alignment = align
    if bold_lead and text.startswith(bold_lead):
        lead = p.add_run(bold_lead)
        set_run_font(lead, 12, True)
        rest = p.add_run(text[len(bold_lead):])
        set_run_font(rest, 12)
    else:
        run = p.add_run(text)
        set_run_font(run, 12, italic=italic)
    return p


def add_bullet(doc, text, numbered=False):
    p = doc.add_paragraph(style="List Number" if numbered else "List Bullet")
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(3)
    set_run_font(p.add_run(text), 12)
    return p


def add_heading(doc, text, level=2):
    p = doc.add_heading(text, level=level)
    for run in p.runs:
        set_run_font(run, 14 if level == 1 else 12, True)
    return p


def add_table(doc, headers, rows, font_size=10):
    table = doc.add_table(rows=1, cols=len(headers))
    table.autofit = True
    table.style = "Table Grid"
    for idx, value in enumerate(headers):
        cell = table.rows[0].cells[idx]
        cell.text = ""
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        p.paragraph_format.space_after = Pt(2)
        set_run_font(p.add_run(str(value)), font_size, True)
        cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
        set_cell_border(cell)
    for row in rows:
        cells = table.add_row().cells
        for idx, value in enumerate(row):
            cells[idx].text = ""
            p = cells[idx].paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.line_spacing = 1.15
            p.paragraph_format.space_after = Pt(2)
            set_run_font(p.add_run(str(value)), font_size)
            cells[idx].vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            set_cell_border(cells[idx])
    doc.add_paragraph()
    return table


def chapter(doc, title):
    doc.add_page_break()
    add_heading(doc, title, 1)


def add_placeholder(doc, label, caption):
    table = doc.add_table(rows=1, cols=1)
    cell = table.cell(0, 0)
    cell.text = ""
    p = cell.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(30)
    p.paragraph_format.space_after = Pt(30)
    set_run_font(p.add_run("[ PLACEHOLDER SCREENSHOT: " + label + " ]"), 11, True)
    set_cell_border(cell)
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    add_para(doc, caption, italic=True)


def build_manual():
    doc = setup_document("Aplikasi Timesheet - Buku Panduan Penggunaan")

    for _ in range(2):
        doc.add_paragraph()
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run_font(p.add_run("RUMAH SAKIT PERMATA CIREBON"), 14, True)
    for _ in range(3):
        doc.add_paragraph()
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run_font(p.add_run("TIMESHEET MANAGEMENT SYSTEM"), 18, True)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run_font(p.add_run("BUKU PANDUAN PENGGUNAAN"), 16, True)
    for _ in range(4):
        doc.add_paragraph()
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run_font(p.add_run("Versi 1.0"), 12)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run_font(p.add_run(DATE_LABEL), 12)
    doc.add_page_break()

    add_heading(doc, "DAFTAR ISI", 1)
    add_para(doc, "Daftar isi memakai Heading Styles. Jika halaman belum terisi, klik kanan daftar isi di Microsoft Word lalu pilih Perbarui Field > Perbarui seluruh tabel.")
    add_toc_field(doc.add_paragraph())

    chapter(doc, "BAB I - PENDAHULUAN")
    add_heading(doc, "1.1 Gambaran Umum", 2)
    add_para(doc, "Aplikasi Timesheet digunakan untuk mengelola proyek, tugas, pencatatan kegiatan harian (worklog), progres, proses review, dan laporan pada lingkungan Rumah Sakit Permata Cirebon. Pengguna melihat data sesuai role serta cakupan unit yang terhubung dengan akunnya.")
    add_heading(doc, "1.2 Tujuan dan Ruang Lingkup", 2)
    add_para(doc, "Panduan ini menjelaskan cara menggunakan halaman yang tersedia di aplikasi berdasarkan pemeriksaan implementasi frontend dan backend. Isinya mencakup Beranda, Timesheet, Unit dan pohon proyek/tugas, Proyek, Semua Tugas, Template Aktivitas, Laporan, Tim, Persetujuan, profil, dan pengelolaan sistem.")
    add_heading(doc, "1.3 Sasaran Pengguna", 2)
    add_bullet(doc, "Administrator (ADMIN): mengelola data organisasi, akun, role, kebijakan, serta memantau data lintas unit.")
    add_bullet(doc, "Kepala Unit (KEPALA_UNIT): memantau pekerjaan dalam unit, mengelola proyek dan template unit, serta melakukan review.")
    add_bullet(doc, "Staf (STAFF): melihat pekerjaan yang menjadi tanggung jawabnya, mencatat waktu dan kegiatan, serta memperbarui progres.")
    add_heading(doc, "1.4 Batas Panduan", 2)
    add_para(doc, "URL aplikasi dan akun demo tidak dicantumkan karena bergantung pada penerapan lingkungan masing-masing. Mintalah URL dan akun kepada Administrator. Panduan tidak memuat kredensial awal dan tidak memakai data pribadi untuk ilustrasi.")

    chapter(doc, "BAB II - PENGENALAN APLIKASI")
    add_heading(doc, "2.1 Persiapan dan Masuk", 2)
    add_bullet(doc, "Gunakan peramban web yang dapat menjangkau alamat aplikasi pada jaringan yang diizinkan. Alamat dan dukungan versi peramban perlu dikonfirmasi kepada Administrator.")
    add_bullet(doc, "Pada halaman Aplikasi Timesheet, isi NIK dan Kata Sandi, lalu pilih Masuk. Jika kredensial tidak cocok, periksa kembali isian atau hubungi Administrator.")
    add_bullet(doc, "Tautan Lupa Kata Sandi? menjelaskan bahwa reset dikelola Admin Sistem. Hubungi Admin IT/unit dan sertakan NIK; jangan mengirim kata sandi melalui pesan.")
    add_para(doc, "Setelah login normal, aplikasi mengarahkan pengguna ke Beranda. Jika login dilakukan setelah membuka tautan halaman tertentu, aplikasi dapat kembali ke halaman yang diminta.")
    add_heading(doc, "2.2 Navigasi dan Panel", 2)
    add_table(doc, ["Bagian", "Fungsi"], [
        ("Navigasi utama", "Beranda, Timesheet, Proyek, Laporan; menu Tim dan Persetujuan tersedia untuk ADMIN/KEPALA_UNIT."),
        ("Lainnya", "Semua Tugas dan Template Aktivitas; ADMIN juga mendapat Master Data dan Pengaturan Sistem."),
        ("Pohon Unit", "Menampilkan hubungan Unit > Proyek > Tugas sesuai cakupan akun. Buka/tutup unit atau proyek untuk menelusuri."),
        ("Notifikasi", "Menampilkan notifikasi server dan sebagian notifikasi turunan yang dibentuk dari data tugas/worklog terbaru."),
        ("Panel kanan", "Panel konteks yang dapat dibuka dari tombol panel; memuat tab Informasi dan Tugas (jumlah). Panel tertutup saat awal."),
        ("Menu akun", "Membuka Profil & Pengaturan Akun dan tindakan keluar."),
    ], font_size=10)
    add_para(doc, "Di layar kecil, pohon Unit dapat dibuka sebagai panel navigasi. Klik di luar menu Lainnya atau Notifikasi untuk menutupnya.")
    add_heading(doc, "2.3 Beranda", 2)
    add_para(doc, "Beranda menampilkan ringkasan proyek, tugas, jam worklog hari ini/minggu/bulan, jumlah tugas per status, dan daftar tugas yang perlu perhatian. ADMIN dapat memilih unit; KEPALA_UNIT dan ADMIN dapat memilih anggota; Staff melihat cakupan tugasnya sendiri. Gunakan Tanggal Acuan, filter proyek/anggota yang tersedia, dan Muat Ulang untuk memperbarui ringkasan.")
    add_para(doc, "Untuk role pengelola, Beranda juga menampilkan anggota yang belum mencatat kegiatan pada tanggal acuan. Angka dan daftar mengikuti data serta cakupan yang diberikan sistem; Beranda bukan pengganti pemeriksaan detail Timesheet.")
    add_placeholder(doc, "BERANDA", "Gambar 1. Tempat tangkapan layar Beranda dari akun demo yang aman.")

    chapter(doc, "BAB III - ROLE DAN HAK AKSES")
    add_para(doc, "Role bawaan yang dipakai aplikasi adalah ADMIN, KEPALA_UNIT, dan STAFF. Hak akses menu dan pembatasan data berbeda; akses ke URL tidak berarti semua tindakan pada halaman dapat dilakukan.")
    add_table(doc, ["Halaman/Fungsi", "ADMIN", "KEPALA_UNIT", "STAFF"], [
        ("Beranda, Timesheet, Unit, Proyek, Tugas, Template, Laporan, Profil", "Akses lintas unit; pengelolaan mengikuti izin", "Akses data unit sendiri", "Akses; tugas/worklog dibatasi ke milik sendiri atau tugas yang dibuat sendiri"),
        ("Tim", "Pilih unit dan lihat anggota", "Lihat anggota unit sendiri", "Tidak tersedia"),
        ("Persetujuan", "Review lintas unit", "Review unit sendiri", "Tidak tersedia"),
        ("Kelola Proyek", "Tambah/ubah/hapus lintas unit", "Tambah/ubah/hapus proyek unit sendiri", "Tidak dapat mengelola proyek"),
        ("Buat Tugas", "Di proyek dalam cakupan; dapat memilih PIC", "Di proyek unit; dapat memilih PIC satu unit", "Dapat membuat tugas pada proyek unit; tugas ditetapkan kepada dirinya"),
        ("Master Data, Pengaturan Sistem, Pengguna, Unit, Workspace, Role", "Kelola", "Tidak tersedia untuk administrasi sistem", "Tidak tersedia"),
        ("Route /users", "Kelola akun dari Master Data", "Dapat melihat daftar anggota unit melalui route; tidak ada tindakan kelola", "Tidak tersedia"),
        ("Template Aktivitas", "Kelola template global/unit dan menggunakannya", "Kelola template unit dan menggunakannya", "Melihat template yang aktif dan membuat tugas darinya"),
    ], font_size=9)
    add_heading(doc, "3.1 Cakupan Data", 2)
    add_bullet(doc, "ADMIN dapat memilih cakupan unit pada halaman yang menyediakan filter unit.")
    add_bullet(doc, "KEPALA_UNIT dibatasi ke unit yang terhubung pada akunnya.")
    add_bullet(doc, "STAFF dibatasi ke unitnya; daftar tugas dan worklog menampilkan data miliknya atau tugas yang dibuatnya. Pada pohon Unit dan menu Proyek, proyek dalam unit dapat terlihat walaupun tugas yang dapat dibuka tetap dibatasi.")
    add_para(doc, "Di source code terdapat fitur membuat role tambahan pada menu Role, tetapi route dan menu aplikasi mengenali tiga role bawaan secara khusus. Penggunaan role tambahan untuk pengguna operasional harus diuji dan ditetapkan oleh Administrator sebelum dipakai.")

    chapter(doc, "BAB IV - PANDUAN STAFF")
    add_heading(doc, "4.1 Beranda dan Unit", 2)
    add_para(doc, "Gunakan Beranda untuk melihat tugas, progres, tenggat, dan ringkasan waktu milik Anda. Pada pohon Unit di sisi kiri, pilih unit dan proyek untuk membuka tampilan dengan tab Ringkasan/Aktivitas, Daftar, atau Papan Status (papan status tidak ditampilkan untuk proyek rutin). Kotak Cari... menyaring tampilan yang sedang dibuka.")
    add_heading(doc, "4.2 Melihat Proyek dan Membuat Tugas", 2)
    add_bullet(doc, "Menu Proyek menampilkan proyek pada unit Anda dan menyediakan pencarian, filter jenis pekerjaan, serta status. Tombol Tambah Proyek hanya untuk ADMIN/KEPALA_UNIT.")
    add_bullet(doc, "Di halaman proyek yang dibuka dari pohon Unit, pilih Tambah Tugas. Isi proyek, judul dan isian yang tersedia seperti prioritas, tanggal mulai/deadline, estimasi, dan target. Staff tidak memilih PIC; sistem menetapkan tugas yang dibuat kepada akun Staff.")
    add_bullet(doc, "Jika proyek tidak muncul, periksa unit dan status akses akun. Staff dapat membuat tugas pada proyek unit yang tersedia, tetapi tidak dapat mengubah atau menghapus proyek.")
    add_heading(doc, "4.3 Semua Tugas dan Detail Tugas", 2)
    add_para(doc, "Buka Lainnya > Semua Tugas untuk mencari dan menyaring tugas berdasarkan judul, proyek, status, jenis pekerjaan, prioritas, dan tenggat. Daftar Staff hanya berisi tugas yang ditugaskan kepadanya atau dibuat olehnya.")
    add_bullet(doc, "Buka judul tugas untuk melihat PIC, tenggat, target, progress, subtask, worklog harian, riwayat catatan/review, dan lampiran tugas.")
    add_bullet(doc, "Tambahkan atau centang subtask untuk memecah pekerjaan. Jika tugas memiliki subtask, progress mengikuti daftar tersebut, namun kolom progres juga dapat disesuaikan manual.")
    add_bullet(doc, "Untuk catatan harian tanpa timer, isi Tanggal Kerja, Durasi (menit), Progress Terbaru (%), dan Uraian Pekerjaan Hari Ini. Kendala Hari Ini dan Pengingat Berikutnya bersifat opsional. Uraian pada layar harus minimal 100 karakter.")
    add_bullet(doc, "Pilih Simpan Worklog untuk menyimpan catatan. Checkbox Sekaligus kirim tugas untuk direview akan mengirim tugas ke status Menunggu Persetujuan; worklog tetap memiliki status reviewnya sendiri.")
    add_para(doc, "Riwayat Worklog Harian dan sel Timesheet yang dibuka hanya menampilkan catatan. Antarmuka yang diperiksa tidak menyediakan tombol untuk mengubah atau menghapus worklog lama.")
    add_heading(doc, "4.4 Timer dan Worklog", 2)
    add_bullet(doc, "Pada Detail Tugas, pilih Mulai Timer. Popup stopwatch tetap mengikuti saat berpindah menu. Pause dapat dipakai untuk jeda; timer yang berjalan tersimpan di browser pada perangkat tersebut.")
    add_bullet(doc, "Buka popup dan pilih Selesaikan & Simpan. Isi tanggal, uraian minimal 100 karakter, progress, kendala atau pengingat bila perlu, lalu simpan. Durasi dibuat dari waktu timer.")
    add_bullet(doc, "Hanya satu timer aktif pada satu waktu. Tugas yang sudah Disetujui tidak dapat ditimer. Menutup timer tanpa menyimpan akan membuang waktu sesi tersebut.")
    add_para(doc, "Timer bukan tempat lampiran. Bukti berkas pada tampilan saat ini diunggah di bagian Lampiran Tugas pada detail tugas dan melekat pada tugas secara keseluruhan.")
    add_heading(doc, "4.5 Timesheet", 2)
    add_para(doc, "Timesheet adalah tampilan rekap waktu mingguan, bukan formulir untuk memulai timer. Pilih Tabel, Daftar, atau Papan Status; gunakan navigasi Minggu Ini/Minggu Lalu, panah minggu, filter Proyek, dan klik sel tanggal untuk melihat detail worklog. Pilih Buka Detail Tugas untuk mencatat worklog atau memulai timer. Tombol Ekspor pada halaman ini mengunduh data worklog sebagai CSV.")
    add_placeholder(doc, "TIMESHEET", "Gambar 2. Tempat tangkapan layar Timesheet tanpa data pribadi.")
    add_heading(doc, "4.6 Template Aktivitas", 2)
    add_para(doc, "Buka Lainnya > Template Aktivitas. Staff dapat melihat template aktif yang tersedia dan memilih Pakai Template. Pilih proyek tujuan, periksa judul, lalu pilih Buat Tugas. Tugas baru akan menjadi tugas Anda; template tidak membuat worklog harian otomatis.")
    add_heading(doc, "4.7 Laporan dan Profil", 2)
    add_bullet(doc, "Laporan & Ekspor menyediakan Rekap Tugas, Rekap Worklog, dan Kelengkapan Worklog. Atur periode/filter yang tersedia, lalu pilih format PDF, Excel (.xls), atau CSV. PDF memakai dialog cetak browser; pilih simpan sebagai PDF jika tersedia. Jika hasil Excel tidak terbuka dengan baik, gunakan CSV.")
    add_bullet(doc, "Pada Profil & Pengaturan Akun, ubah nama, ganti kata sandi dengan kata sandi saat ini, serta gunakan Keluar Semua Sesi bila ingin mengakhiri sesi lain.")
    add_para(doc, "Tampilan Laporan mengikuti cakupan pengguna yang masuk. Jangan membagikan file ekspor kepada pihak yang tidak berwenang.")

    chapter(doc, "BAB V - PANDUAN KEPALA UNIT")
    add_heading(doc, "5.1 Pemantauan Unit dan Tim", 2)
    add_para(doc, "Beranda dan Timesheet menampilkan data dalam unit Anda. Menu Tim berisi anggota unit; halaman ini untuk melihat daftar anggota, role, status akun, dan waktu terakhir masuk, bukan untuk membuat atau mengubah akun.")
    add_heading(doc, "5.2 Proyek, Tugas, dan Template", 2)
    add_bullet(doc, "Pada menu Proyek atau halaman unit, pilih Tambah Proyek untuk unit Anda. Proyek dapat berupa Berbasis Proyek atau Aktivitas Rutin. Untuk proyek rutin, aplikasi melanjutkan ke pemilihan template aktivitas.")
    add_bullet(doc, "Pada proyek yang dibuka, pilih Tambah Tugas, lengkapi rincian, lalu pilih satu atau lebih PIC. Jika beberapa PIC dipilih, sistem membuat satu tugas terpisah untuk setiap PIC, bukan satu tugas bersama.")
    add_bullet(doc, "Template Aktivitas dapat dibuat dan dikelola untuk unit sendiri. Template global dapat dilihat/digunakan jika aktif, tetapi Kepala Unit tidak dapat mengubah cakupan global.")
    add_heading(doc, "5.3 Persetujuan Tugas dan Review Worklog", 2)
    add_para(doc, "Buka Persetujuan. Tab Tugas Menunggu Persetujuan berisi task dengan status SUBMITTED. Buka detail jika perlu, lalu pilih Setujui atau Revisi. Catatan revisi wajib diisi. Tab Tugas Disetujui (Buka Revisi) memungkinkan task yang telah disetujui dikembalikan ke revisi dengan catatan.")
    add_para(doc, "Tab Worklog Menunggu Review menampilkan worklog berstatus Tercatat. Pilih Setujui atau Revisi; catatan review wajib saat meminta revisi. Review task dan review worklog adalah dua keputusan terpisah dan mengubah status yang berbeda.")
    add_heading(doc, "5.4 Laporan dan Batas Akses", 2)
    add_para(doc, "Laporan dan filter anggota hanya berlaku untuk data unit sendiri. Kepala Unit tidak memiliki menu Master Data maupun Pengaturan Sistem. Pengelolaan akun, unit, workspace, role, dan kebijakan jam kerja dilakukan oleh ADMIN.")
    add_placeholder(doc, "PERSETUJUAN", "Gambar 3. Tempat tangkapan layar antrean persetujuan menggunakan data uji.")

    chapter(doc, "BAB VI - PANDUAN ADMINISTRATOR")
    add_heading(doc, "6.1 Master Data", 2)
    add_para(doc, "Buka Lainnya > Master Data. Halaman ini menyediakan pintasan ke Workspace, Unit, Pengguna, Role, dan Template Aktivitas.")
    add_bullet(doc, "Workspace: tambah atau ubah nama, kode, deskripsi, status aktif, dan lihat unit terkait.")
    add_bullet(doc, "Unit: tambah/ubah unit, tempatkan Kepala Unit, cari unit, lihat status, anggota/proyek/tugas, dan tampilkan unit nonaktif.")
    add_bullet(doc, "Pengguna: buat akun dengan NIK, nama, unit, role dan kata sandi; ubah data/status; reset kata sandi. Kata sandi yang diminta UI minimal 8 karakter dan harus memuat huruf besar, huruf kecil, angka, simbol, tanpa spasi.")
    add_bullet(doc, "Role: lihat/tambah/ubah hak akses; role bawaan ADMIN, KEPALA_UNIT, STAFF ditandai sebagai role sistem dan tidak dapat dihapus/diubah namanya melalui alur biasa.")
    add_bullet(doc, "Template Aktivitas: kelola template global atau unit, termasuk frekuensi, target/deskripsi, estimasi durasi, dan status aktif.")
    add_heading(doc, "6.2 Pengaturan Sistem", 2)
    add_para(doc, "Halaman Pengaturan Sistem menampilkan Workspace Organisasi dan Matriks Hak Akses Role. Bagian Kebijakan Jam Kerja Harian memuat Standar Harian (menit), Batas Peringatan Lembur (menit), Batas Maksimal Harian (menit), dan Toleransi Hari Masa Depan (hari). Perubahan berdampak pada validasi pencatatan worklog; sesuaikan dengan kebijakan resmi rumah sakit.")
    add_heading(doc, "6.3 Pemantauan dan Persetujuan", 2)
    add_para(doc, "ADMIN dapat memakai Beranda, Timesheet, Laporan, Tim, dan Persetujuan lintas unit. Gunakan filter Unit sebelum Anggota/Proyek untuk mempersempit antrean dan laporan. Kelola akun dan penempatan unit sebelum pengguna mulai mengisi data.")
    add_placeholder(doc, "MASTER DATA", "Gambar 4. Tempat tangkapan layar Master Data menggunakan akun uji tanpa data personal.")

    chapter(doc, "BAB VII - ALUR PENGGUNAAN YANG TERIMPLEMENTASI")
    add_heading(doc, "7.1 Alur Tugas dan Review", 2)
    add_table(doc, ["Tahap", "Peran/Tindakan", "Hasil status"], [
        ("1. Tugas dibuat", "ADMIN/KEPALA_UNIT membuat dan menugaskan; STAFF dapat membuat tugas di proyek unitnya, yang otomatis ditugaskan kepadanya.", "Draf atau Sedang Dikerjakan, sesuai pilihan yang diizinkan."),
        ("2. Pekerjaan dicatat", "PIC mencatat worklog manual atau menyimpan sesi timer; bisa memperbarui subtask/progress.", "Worklog berstatus Tercatat; task dapat menjadi Sedang Dikerjakan."),
        ("3. Task dikirim", "PIC memilih Ubah ke Menunggu Persetujuan atau mencentang Sekaligus kirim tugas untuk direview.", "Task berstatus Menunggu Persetujuan."),
        ("4. Review task", "ADMIN/KEPALA_UNIT menyetujui atau meminta revisi. Catatan revisi wajib.", "Task Disetujui atau Revisi."),
        ("5. Perbaikan", "PIC menindaklanjuti catatan dan mengirim ulang; task yang telah disetujui harus dibuka ke Revisi lebih dahulu sebelum ditambah worklog.", "Task kembali Menunggu Persetujuan atau Sedang Dikerjakan."),
    ], font_size=9)
    add_para(doc, "Transisi task yang diizinkan adalah: Draf ke Sedang Dikerjakan atau Menunggu Persetujuan; Sedang Dikerjakan ke Draf atau Menunggu Persetujuan; Menunggu Persetujuan ke Disetujui atau Revisi; Disetujui ke Revisi; dan Revisi ke Sedang Dikerjakan atau Menunggu Persetujuan. Catatan revisi wajib saat task dikembalikan ke Revisi.")
    add_heading(doc, "7.2 Alur Review Worklog (Terpisah)", 2)
    add_para(doc, "Worklog baru berstatus Tercatat. ADMIN/KEPALA_UNIT dapat menyetujuinya atau memberi status Revisi melalui tab Worklog Menunggu Review. Catatan review wajib saat memilih Revisi. Status worklog tidak menggantikan status task: satu task dapat Disetujui sementara worklognya masih menunggu review, atau sebaliknya.")
    add_heading(doc, "7.3 Alur Kegiatan Rutin", 2)
    add_para(doc, "ADMIN/KEPALA_UNIT membuat proyek jenis Aktivitas Rutin, memilih template aktivitas, lalu membuat task. Template dipakai untuk menyiapkan task; pencatatan kegiatan berulang selanjutnya dilakukan sebagai worklog harian di task, bukan membuat task baru setiap hari.")
    add_heading(doc, "7.4 Progres dan Subtask", 2)
    add_para(doc, "Jika task mempunyai subtask, checklist menghasilkan persentase berdasarkan subtask selesai, dan UI tetap menyediakan penyesuaian manual pada beberapa form. Tanpa subtask, UI meminta progres baru lebih tinggi dari progres sebelumnya saat menambah worklog (kecuali sudah 100%). Nilai progres harus bilangan bulat 0-100 sesuai form.")

    chapter(doc, "BAB VIII - PANDUAN FITUR DAN PENGELOLAAN DATA")
    add_heading(doc, "8.1 Pohon Unit, Proyek, dan Tugas", 2)
    add_para(doc, "Pohon Unit mengelompokkan data pada Unit > Proyek > Tugas dan menyediakan tampilan Ringkasan/Aktivitas, Daftar, serta Papan Status. Proyek mempunyai jenis Berbasis Proyek atau Aktivitas Rutin dan status Perencanaan, Berjalan, Ditunda, Selesai, atau Diarsipkan. Tugas menyimpan judul, target, prioritas, estimasi, PIC, status, progress, deadline, subtask, worklog, catatan/review, dan lampiran.")
    add_heading(doc, "8.2 Bukti Lampiran dan Catatan", 2)
    add_para(doc, "Pada detail tugas, bagian Lampiran Tugas menyediakan Upload Bukti, pratinjau, dan unduh. Form menerima JPG, JPEG, PNG, WEBP, PDF, TXT, CSV, DOCX, atau XLSX; tampilan frontend menyebut batas 5 MB per berkas. Hanya PIC tugas dapat mengunggah melalui UI, dan tugas yang disetujui terkunci untuk perubahan oleh Staff. Lampiran pada UI ini terkait tugas, bukan lampiran worklog per sesi.")
    add_para(doc, "Riwayat Catatan & Review menyimpan catatan/komentar terkait tugas dan keputusan. Kendala harian sebaiknya dimasukkan pada isian Kendala Hari Ini di worklog.")
    add_heading(doc, "8.3 Timesheet dan Laporan", 2)
    add_para(doc, "Timesheet mengelompokkan durasi worklog per tugas dan tanggal dalam minggu yang dipilih. Klik sel untuk membuka detail worklog; tampilan ini bersifat ringkasan dan tidak mengedit catatan. Laporan menyediakan rekap tugas, rekap worklog, serta kelengkapan worklog, dengan filter periode dan cakupan sesuai role.")
    add_heading(doc, "8.4 Notifikasi", 2)
    add_para(doc, "Ikon Notifikasi dapat memuat pemberitahuan server serta pemberitahuan turunan untuk penugasan baru, task yang menunggu review, dan hasil review worklog. Pemberitahuan turunan dibangun dari data yang sedang dimuat, dibatasi usia 14 hari dan jumlah terbaru per jenis, sedangkan status telah dibaca untuk pemberitahuan turunan disimpan pada browser. Karena itu panel ini bukan arsip seluruh aktivitas.")

    chapter(doc, "BAB IX - KENDALA DAN PENANGANAN MASALAH")
    add_table(doc, ["Kendala", "Yang dapat dilakukan"], [
        ("NIK atau kata sandi tidak diterima", "Pastikan NIK dan kata sandi benar. Gunakan Lupa Kata Sandi? untuk melihat arahan reset, lalu hubungi Admin Sistem."),
        ("Menu tidak terlihat atau akses ditolak", "Menu berbeda menurut role. Minta Administrator memeriksa role dan unit pada akun; jangan mencoba mengubah URL untuk melewati pembatasan."),
        ("Proyek tidak muncul", "Pastikan proyek berada di unit akun dan filter proyek/unit tidak membatasi hasil. Staff melihat proyek unit namun daftar task dibatasi ke tugas miliknya."),
        ("Worklog gagal disimpan", "Periksa tanggal yang diizinkan, durasi, total harian sesuai kebijakan, progress, dan uraian minimal 100 karakter pada UI. Pastikan task belum Disetujui."),
        ("Durasi harian melewati batas", "Sistem menolak jika total harian melampaui batas maksimal yang berlaku. Jika ada perbedaan kebijakan, hubungi ADMIN untuk memeriksa Pengaturan Sistem."),
        ("Timer tidak dapat dimulai", "Satu timer aktif per akun/browser. Simpan atau tutup sesi sebelumnya; task berstatus Disetujui tidak dapat ditimer."),
        ("Timer tertutup dan waktu hilang", "Timer yang ditutup tanpa menyimpan memang dibuang. Catat ulang sesuai prosedur unit; tidak ada mekanisme pemulihan sesi yang dibuang pada UI."),
        ("Lampiran gagal diunggah", "Gunakan format yang tertera pada halaman, ukuran di bawah batas UI, dan pastikan Anda PIC task yang belum Disetujui. Batas backend mengikuti konfigurasi server."),
        ("Ekspor PDF tidak terbuka", "Izinkan popup untuk situs aplikasi, ulangi Ekspor, lalu gunakan dialog cetak browser untuk menyimpan sebagai PDF. CSV dapat dipilih sebagai alternatif."),
        ("Notifikasi lama tidak ditemukan", "Panel notifikasi bukan riwayat lengkap; sebagian notifikasi turunan hanya tersedia 14 hari dan jumlahnya dibatasi. Periksa halaman tugas atau Persetujuan."),
        ("Data tidak berubah setelah aksi", "Tunggu pesan berhasil atau gagal. Gunakan Muat Ulang, periksa filter, dan buka kembali detail. Jika tetap bermasalah, catat waktu, halaman, dan pesan kesalahan lalu hubungi Admin IT."),
    ], font_size=9)
    add_heading(doc, "9.1 Batas Validasi yang Perlu Diketahui", 2)
    add_para(doc, "Layar worklog mengharuskan uraian minimal 100 karakter. Validator backend yang diperiksa hanya menetapkan minimal 3 karakter; gunakan ketentuan UI 100 karakter agar isian konsisten dan memenuhi maksud formulir. Batas konfigurasi upload dan kebijakan jam kerja di server dapat berbeda dari angka awal yang ditampilkan frontend.")

    chapter(doc, "BAB X - FAQ DAN PENUTUP")
    add_heading(doc, "10.1 Pertanyaan Umum", 2)
    faq = [
        ("Apakah Timesheet dipakai untuk memulai timer?", "Tidak. Timesheet merangkum worklog per minggu. Mulai timer dari Detail Tugas melalui Mulai Timer."),
        ("Apa perbedaan task dan worklog?", "Task adalah pekerjaan yang dikelola lintas hari; worklog adalah catatan aktivitas dan durasi pada tanggal tertentu untuk task tersebut."),
        ("Apakah status task dan worklog sama?", "Tidak. Task memiliki status Draf/Sedang Dikerjakan/Menunggu Persetujuan/Disetujui/Revisi. Worklog memiliki status Tercatat/Disetujui/Revisi dan direview terpisah."),
        ("Apakah Staff dapat melihat seluruh proyek unit?", "Daftar proyek dibatasi ke unit akun, sehingga proyek unit dapat terlihat. Daftar/detail task tetap dibatasi pada task yang ditugaskan atau dibuat Staff."),
        ("Dapatkah Staff menambah proyek?", "Tidak melalui antarmuka. Staff dapat membuat task pada proyek yang tersedia di unitnya; sistem menetapkan task baru tersebut kepada pembuat."),
        ("Apakah setiap worklog dapat memiliki lampiran?", "UI yang tersedia menampilkan lampiran pada tingkat tugas. Form worklog saat ini tidak menyediakan unggah berkas per worklog."),
        ("Kepada siapa meminta reset kata sandi?", "Hubungi Admin Sistem/Admin IT atau unit Anda; reset dikelola Administrator."),
        ("Apakah aplikasi berjalan otomatis bila tidak ada internet?", "Tidak dapat dipastikan dari implementasi. Aplikasi memerlukan koneksi ke server yang digunakan; hubungi Admin IT jika koneksi terputus."),
    ]
    for question, answer in faq:
        add_heading(doc, question, 3)
        add_para(doc, answer)
    add_heading(doc, "10.2 Penutup", 2)
    add_para(doc, "Gunakan aplikasi sesuai tugas dan role. Periksa kembali tanggal, durasi, uraian, progress, PIC, serta status sebelum menyimpan atau mengirim pekerjaan. Untuk perubahan akses, aturan unit, atau kendala yang tidak tercakup panduan ini, hubungi Administrator.")

    chapter(doc, "LAMPIRAN A - PLACEHOLDER SCREENSHOT")
    add_para(doc, "Tangkapan layar belum disertakan karena tidak tersedia sesi demo yang dapat diverifikasi tanpa memakai akun atau data pribadi. Sebelum distribusi resmi, ganti placeholder berikut dengan screenshot dari lingkungan uji yang disetujui, samarkan nama/NIK dan data sensitif, lalu perbarui caption.")
    add_placeholder(doc, "LOGIN", "Gambar A-1. Halaman Aplikasi Timesheet - Masuk.")
    add_placeholder(doc, "DETAIL TUGAS DAN TIMER", "Gambar A-2. Detail Tugas, Mulai Timer, dan form worklog.")
    add_placeholder(doc, "TEMPLATE DAN MASTER DATA", "Gambar A-3. Halaman Template Aktivitas atau Master Data.")

    output = ROOT / "Buku_Panduan_Penggunaan_Timesheet.docx"
    doc.core_properties.title = "Buku Panduan Penggunaan Timesheet Management System"
    doc.core_properties.subject = "Panduan pengguna berdasarkan audit implementasi"
    doc.core_properties.author = "RS Permata Cirebon"
    doc.save(output)
    return output


def build_audit_register():
    doc = setup_document("Inventaris Audit - Aplikasi Timesheet")
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run_font(p.add_run("INVENTARIS AUDIT DAN CATATAN VERIFIKASI"), 14, True)
    add_para(doc, "Dokumen pendamping buku panduan. Cakupan pemeriksaan: source frontend di TimesheetApp dan source backend terpisah di backend-timesheet-project-management-system. Audit tidak membaca file rahasia dan tidak mengubah source code, database, atau konfigurasi.")
    add_para(doc, "Tanggal pemeriksaan: " + DATE_LABEL)

    add_heading(doc, "1. Inventaris Halaman dan Role", 1)
    add_table(doc, ["Halaman/Route", "ADMIN", "KEPALA_UNIT", "STAFF", "Ringkasan cakupan"], [
        ("/login", "Ya", "Ya", "Ya", "Masuk dengan NIK dan kata sandi."),
        ("/dashboard", "Ya", "Ya", "Ya", "Ringkasan sesuai role/unit; filter unit hanya ADMIN."),
        ("/timesheet, /worklogs", "Ya", "Ya", "Ya", "Rekap worklog minggu; filter anggota non-Staff, unit Admin."),
        ("/spaces, /spaces/:unitId, /projects/:projectId", "Ya", "Ya", "Ya", "Hierarki unit, proyek, dan tugas; data unit-scoped."),
        ("/projects", "Ya", "Ya", "Ya", "Lihat/filter proyek; mutasi proyek hanya Admin/Kepala Unit."),
        ("/tasks, /tasks/:id", "Ya", "Ya", "Ya", "Filter/detail; Staff dibatasi task yang assigned/created."),
        ("/templates", "Ya", "Ya", "Ya", "Semua role dapat memakai template; pengelolaan hanya Admin/Kepala Unit."),
        ("/reports", "Ya", "Ya", "Ya", "Rekap tugas, worklog, kelengkapan; scope dari backend."),
        ("/teams", "Ya", "Ya", "Tidak", "Anggota unit; Admin memilih unit, Kepala Unit unit sendiri."),
        ("/users", "Ya", "Ya (route langsung, baca saja)", "Tidak", "Menu pengelolaan akun hanya Admin; Kepala Unit dapat melihat anggota unit melalui route."),
        ("/approvals", "Ya", "Ya", "Tidak", "Review task dan worklog; scope unit untuk Kepala Unit."),
        ("/profile", "Ya", "Ya", "Ya", "Ubah nama/kata sandi, keluar semua sesi."),
        ("/master; /workspaces; /units; /users; /roles; /settings", "Ya", "Tidak", "Tidak", "Admin mengelola data dan kebijakan."),
    ], font_size=9)

    add_heading(doc, "2. Catatan Temuan dan Verifikasi", 1)
    add_table(doc, ["ID", "Temuan berbasis source", "Dampak/cara menyampaikan"], [
        ("V-01", "Form worklog frontend menolak uraian kurang dari 100 karakter; validator backend hanya minimum 3 karakter.", "Panduan meminta 100 karakter sesuai layar. Ada ketidaksamaan frontend/backend yang sebaiknya diverifikasi sebelum menyatakan batas server seragam."),
        ("V-02", "Detail Tugas mengunggah attachment sebagai bukti tugas keseluruhan; form worklog dan timer tidak memiliki kontrol upload.", "Jelaskan lampiran task-level; jangan menyebut lampiran per-worklog tersedia pada UI."),
        ("V-03", "Frontend menampilkan batas unggah 5 MB; middleware backend mengambil MAX_FILE_SIZE_MB dari konfigurasi server.", "Angka backend aktual tidak dipastikan tanpa konfigurasi runtime. Panduan menyebut batas UI dan mengarahkan jika ditolak."),
        ("V-04", "Sebagian notifikasi dibuat dari data task/worklog di frontend, usia maksimal 14 hari; ID baca turunan disimpan di localStorage; panggilan daftar membatasi jumlah item.", "Notifikasi bukan arsip lengkap dan status baca tidak dijamin tersinkron antarperangkat."),
        ("V-05", "Admin/Kepala Unit dapat membuat beberapa task dari pilihan beberapa PIC; frontend mengirim permintaan terpisah untuk tiap PIC.", "Jelaskan sebagai satu task per PIC, bukan task bersama. Sebagian berhasil dapat tetap tersimpan jika permintaan lain gagal."),
        ("V-06", "Staff melihat proyek dalam scope unit, tetapi list task memfilter assignee atau creator. API create task memaksa PIC Staff ke dirinya sendiri.", "Jawaban akses Staff: dapat melihat proyek unit dan membuat task di proyek yang tersedia, namun daftar task bukan seluruh task unit."),
        ("V-07", "Status task dan worklog mempunyai field/status review terpisah. Worklog baru berstatus RECORDED; pengiriman task tidak mengubah status worklog menjadi SUBMITTED.", "Instruksi membedakan Persetujuan Tugas dan Worklog Menunggu Review."),
        ("V-08", "Timer tersimpan pada localStorage browser, satu timer aktif per akun/sesi provider; menutup timer tanpa menyimpan membuang sesi.", "Sesi timer tidak disamakan dengan worklog tersimpan. Perangkat/browser yang sama diperlukan untuk meneruskan sesi."),
        ("V-09", "Route/menu operasional memiliki tiga role bawaan; halaman Role memungkinkan pembuatan role tambahan, tetapi route dan menu menguji nama role bawaan.", "Role kustom perlu diuji dan diotorisasi terlebih dahulu; jangan menganggap mendapat halaman/akses setara."),
        ("V-10", "Tidak ada URL deployment atau akun demo aman yang diberikan untuk membuka aplikasi.", "Screenshot tidak diambil agar tidak memakai akun/data pribadi. Buku panduan memiliki placeholder yang wajib diganti dengan screenshot lingkungan uji yang disetujui."),
        ("V-11", "Route /users diizinkan bagi ADMIN dan KEPALA_UNIT, tetapi pintasan Master Data dan tindakan pengelolaan akun hanya ditampilkan untuk ADMIN.", "Kepala Unit dapat membuka route tersebut dan melihat anggota unit secara baca saja; halaman Tim tetap menjadi menu navigasi yang disediakan."),
        ("V-12", "Pilihan Excel (.xls) pada Laporan dibuat sebagai HTML dengan MIME Excel, sedangkan CSV tersedia melalui fungsi ekspor CSV.", "Panduan menyebut format seperti yang ditampilkan UI dan menyarankan CSV jika berkas .xls tidak terbuka sesuai harapan."),
    ], font_size=9)

    add_heading(doc, "3. Sumber Pemeriksaan", 1)
    add_bullet(doc, "Frontend: src/App.jsx; src/components/layout/AppLayout.jsx; src/components/layout/FloatingTimerWidget.jsx; src/features/*; src/lib/derivedNotifications.js; src/constants/roles.js; src/constants/statuses.js.")
    add_bullet(doc, "Backend: src/routes/*; src/middleware/authorize.js; src/services/task.service.js; src/services/project.service.js; src/services/worklog.service.js; src/services/template.service.js; src/services/dashboard.service.js; src/validators/*; src/constants/statuses.js.")
    add_para(doc, "Catatan cakupan: pemetaan mengikuti implementasi source yang tersedia pada saat audit, termasuk perubahan frontend yang sudah ada di worktree. Penerapan yang sedang berjalan, nilai konfigurasi server, dan isi database runtime tidak diperiksa.")

    output = ROOT / "Inventaris_Audit_dan_Catatan_Verifikasi.docx"
    doc.core_properties.title = "Inventaris Audit dan Catatan Verifikasi Timesheet"
    doc.core_properties.subject = "Pemetaan halaman, role, dan ketidaksesuaian implementasi"
    doc.core_properties.author = "RS Permata Cirebon"
    doc.save(output)
    return output


if __name__ == "__main__":
    print(build_manual())
    print(build_audit_register())
