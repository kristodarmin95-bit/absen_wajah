import base64
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import cv2
import numpy as np

import app


class AplikasiAbsensiTests(unittest.TestCase):
    def setUp(self):
        self.database_asli = app.DB_PATH
        self.temp_dir = tempfile.TemporaryDirectory()
        app.DB_PATH = Path(self.temp_dir.name) / "test.db"
        app.inisialisasi_db()
        app.gagal_login.clear()
        self._klien_siswa_cache = {}
        self.tamu = app.app.test_client()
        self._buat_akun("bu.guru", "rahasia1", "guru", "Bu Guru")
        self.guru = self._login("bu.guru", "rahasia1", "guru")
        self.client = self.guru  # klien bawaan = guru

    def tearDown(self):
        app.DB_PATH = self.database_asli
        self.temp_dir.cleanup()

    # ----- helper akun -----
    def _buat_akun(self, username, password, peran, nama, siswa_id=None):
        with app.koneksi_db() as conn:
            conn.execute(
                "INSERT INTO pengguna (username, password_hash, peran, nama, siswa_id) "
                "VALUES (?, ?, ?, ?, ?)",
                (username, app.generate_password_hash(password), peran, nama, siswa_id),
            )

    def _login(self, username, password, peran):
        klien = app.app.test_client()
        respons = klien.post("/api/login", json={
            "username": username, "password": password, "peran": peran})
        self.assertEqual(respons.status_code, 200, respons.json)
        return klien

    def _klien_siswa(self, nis):
        """Klien yang sudah login sebagai akun siswa milik NIS tersebut."""
        if nis in self._klien_siswa_cache:
            return self._klien_siswa_cache[nis]
        with app.koneksi_db() as conn:
            baris = conn.execute(
                "SELECT id, nama FROM siswa WHERE nis = ?", (nis,)).fetchone()
            if baris is None:
                conn.execute(
                    "INSERT INTO siswa (nis, nama, kelas) VALUES (?, ?, 'X')",
                    (nis, f"Siswa {nis}"))
                baris = conn.execute(
                    "SELECT id, nama FROM siswa WHERE nis = ?", (nis,)).fetchone()
        username = "u." + nis.lower()
        self._buat_akun(username, "rahasia1", "siswa", baris["nama"], baris["id"])
        klien = self._login(username, "rahasia1", "siswa")
        self._klien_siswa_cache[nis] = klien
        return klien

    # ----- halaman & login -----
    def test_halaman_sesuai_peran_dan_aset_tersedia(self):
        tamu = self.tamu.get("/")
        self.assertEqual(tamu.status_code, 200)
        self.assertIn(b'id="formMasuk"', tamu.data)
        self.assertIn(b'id="formDaftar"', tamu.data)
        self.assertNotIn(b'id="tabelRekap"', tamu.data)

        siswa = self._klien_siswa("PG").get("/")
        self.assertIn(b'id="ambilFotoAbsensi"', siswa.data)
        self.assertIn(b'id="fotoAbsensiPreview"', siswa.data)
        self.assertIn(b"Kenali Wajah", siswa.data)
        self.assertNotIn(b'id="tabelRekap"', siswa.data)

        guru = self.guru.get("/")
        self.assertIn(b'id="tabelRekap"', guru.data)
        self.assertIn(b'id="formAkun"', guru.data)
        self.assertIn(b'id="tabelAkun"', guru.data)
        self.assertNotIn(b'id="ambilFotoAbsensi"', guru.data)

        for aset in ("style.css", "javascript.js", "siswa.js", "login.js"):
            respons = self.tamu.get(f"/static/{aset}")
            self.assertEqual(respons.status_code, 200)
            respons.close()

    def test_login_berhasil_logout_dan_info_akun(self):
        self._buat_akun("budi", "sandi123", "siswa", "Budi")
        r = self.tamu.post("/api/login", json={
            "username": "Budi", "password": "sandi123", "peran": "siswa"})
        self.assertEqual(r.status_code, 200, r.json)
        self.assertEqual(r.json["nama"], "Budi")
        self.assertEqual(self.tamu.get("/api/saya").json["nama"], "Budi")
        self.assertIn(b'id="ambilFotoAbsensi"', self.tamu.get("/").data)

        self.assertEqual(self.tamu.post("/api/logout").status_code, 200)
        self.assertEqual(self.tamu.get("/api/saya").status_code, 401)
        self.assertIn(b'id="formMasuk"', self.tamu.get("/").data)

    def test_login_gagal(self):
        salah = self.tamu.post("/api/login", json={
            "username": "bu.guru", "password": "salah", "peran": "guru"})
        self.assertEqual(salah.status_code, 401)
        tak_ada = self.tamu.post("/api/login", json={
            "username": "hantu", "password": "x"})
        self.assertEqual(tak_ada.status_code, 401)
        # password benar tetapi memilih jenis akun yang salah
        tertukar = self.tamu.post("/api/login", json={
            "username": "bu.guru", "password": "rahasia1", "peran": "siswa"})
        self.assertEqual(tertukar.status_code, 403)
        self.assertEqual(self.tamu.get("/api/saya").status_code, 401)

    def test_login_dikunci_setelah_gagal_berulang(self):
        for _ in range(app.PERCOBAAN_MAKSIMUM):
            r = self.tamu.post("/api/login", json={
                "username": "bu.guru", "password": "salah"})
            self.assertEqual(r.status_code, 401)
        r = self.tamu.post("/api/login", json={
            "username": "bu.guru", "password": "rahasia1"})
        self.assertEqual(r.status_code, 429, r.json)

    def test_pembatasan_akses_per_peran(self):
        for metode, url in [
            ("get", "/api/siswa"), ("get", "/api/absensi"),
            ("post", "/api/absensi"), ("post", "/api/absensi/wajah"),
            ("get", "/api/akurasi"), ("delete", "/api/absensi/1"),
            ("delete", "/api/siswa/1"), ("get", "/api/pengguna"),
            ("get", "/api/kode-guru"), ("post", "/api/akun/password"),
        ]:
            r = getattr(self.tamu, metode)(url, json={})
            self.assertEqual(r.status_code, 401, (metode, url))

        siswa = self._klien_siswa("AKSES")
        for metode, url in [
            ("get", "/api/siswa"), ("get", "/api/absensi"),
            ("post", "/api/absensi"), ("get", "/api/akurasi"),
            ("put", "/api/absensi/1"), ("delete", "/api/absensi/1"),
            ("delete", "/api/siswa/1"), ("post", "/api/siswa"),
            ("get", "/api/pengguna"), ("delete", "/api/pengguna/1"),
            ("post", "/api/pengguna/1/password"), ("get", "/api/kode-guru"),
            ("post", "/api/kode-guru"),
        ]:
            r = getattr(siswa, metode)(url, json={})
            self.assertEqual(r.status_code, 403, (metode, url))

        # guru tidak ikut absen wajah (itu lewat akun siswa masing-masing)
        r = self.guru.post("/api/absensi/wajah", json={"foto": "x"})
        self.assertEqual(r.status_code, 403)

    def test_akun_dihapus_membuat_sesi_tidak_berlaku(self):
        siswa = self._klien_siswa("HAPUS")
        self.assertEqual(siswa.get("/api/saya").status_code, 200)
        with app.koneksi_db() as conn:
            conn.execute("DELETE FROM pengguna WHERE username = 'u.hapus'")
        self.assertEqual(siswa.get("/api/saya").status_code, 401)
        self.assertIn(b'id="formMasuk"', siswa.get("/").data)

    # ----- buat akun -----
    def test_daftar_siswa_memakai_nis_dan_nama_otomatis(self):
        with patch.object(app, "ekstrak_wajah", return_value=np.zeros((200, 200), np.uint8)):
            self._daftar("N100", "Nama Resmi")

        r = self.tamu.post("/api/daftar", json={
            "peran": "siswa", "nis": "N100", "nama": "Nama Palsu",
            "username": "Nama.Resmi", "password": "sandi123"})
        self.assertEqual(r.status_code, 201, r.json)
        self.assertEqual(r.json["nama"], "Nama Resmi")   # dari data siswa, bukan input
        self._login("nama.resmi", "sandi123", "siswa")

        # NIS sudah punya akun / NIS tidak ada / username dipakai / input buruk
        sama = self.tamu.post("/api/daftar", json={
            "peran": "siswa", "nis": "N100", "username": "lain.lagi", "password": "sandi123"})
        self.assertEqual(sama.status_code, 409)
        tak_ada = self.tamu.post("/api/daftar", json={
            "peran": "siswa", "nis": "TIDAKADA", "username": "x.y.z", "password": "sandi123"})
        self.assertEqual(tak_ada.status_code, 404)
        dipakai = self.tamu.post("/api/daftar", json={
            "peran": "siswa", "nis": "N100", "username": "bu.guru", "password": "sandi123"})
        self.assertEqual(dipakai.status_code, 409)
        for isi in (
            {"peran": "siswa", "nis": "N100", "username": "ab", "password": "sandi123"},
            {"peran": "siswa", "nis": "N100", "username": "ada spasi", "password": "sandi123"},
            {"peran": "siswa", "nis": "N100", "username": "valid.nama", "password": "abc"},
            {"peran": "kepsek", "username": "valid.nama", "password": "sandi123"},
        ):
            self.assertEqual(self.tamu.post("/api/daftar", json=isi).status_code, 400, isi)

    def test_daftar_guru_butuh_kode_kecuali_guru_pertama(self):
        # guru pertama (belum ada guru) bebas tanpa kode
        with app.koneksi_db() as conn:
            conn.execute("DELETE FROM pengguna")
        self.assertFalse(self.tamu.get("/api/status-pendaftaran").json["guru_ada"])
        r = self.tamu.post("/api/daftar", json={
            "peran": "guru", "nama": "Pak Satu", "username": "pak.satu", "password": "sandi123"})
        self.assertEqual(r.status_code, 201, r.json)
        self.assertTrue(self.tamu.get("/api/status-pendaftaran").json["guru_ada"])

        # guru berikutnya wajib kode yang benar
        tanpa = self.tamu.post("/api/daftar", json={
            "peran": "guru", "nama": "Bu Dua", "username": "bu.dua", "password": "sandi123"})
        self.assertEqual(tanpa.status_code, 403)
        salah = self.tamu.post("/api/daftar", json={
            "peran": "guru", "nama": "Bu Dua", "username": "bu.dua",
            "password": "sandi123", "kode": "SALAH"})
        self.assertEqual(salah.status_code, 403)

        with app.koneksi_db() as conn:
            kode = app.ambil_kode_guru(conn)
        benar = self.tamu.post("/api/daftar", json={
            "peran": "guru", "nama": "Bu Dua", "username": "bu.dua",
            "password": "sandi123", "kode": kode})
        self.assertEqual(benar.status_code, 201, benar.json)
        self._login("bu.dua", "sandi123", "guru")

    def test_kode_guru_dikunci_setelah_salah_berulang(self):
        for _ in range(app.PERCOBAAN_MAKSIMUM):
            r = self.tamu.post("/api/daftar", json={
                "peran": "guru", "nama": "Penyusup", "username": "penyusup",
                "password": "sandi123", "kode": "TEBAK"})
            self.assertEqual(r.status_code, 403)
        with app.koneksi_db() as conn:
            kode = app.ambil_kode_guru(conn)
        r = self.tamu.post("/api/daftar", json={
            "peran": "guru", "nama": "Penyusup", "username": "penyusup",
            "password": "sandi123", "kode": kode})
        self.assertEqual(r.status_code, 429, r.json)

    def test_kelola_kode_guru(self):
        awal = self.guru.get("/api/kode-guru").json["kode"]
        baru = self.guru.post("/api/kode-guru", json={}).json["kode"]
        self.assertNotEqual(awal, baru)
        manual = self.guru.post("/api/kode-guru", json={"kode": "KODEBARU-1"})
        self.assertEqual(manual.json["kode"], "KODEBARU-1")
        self.assertEqual(
            self.guru.post("/api/kode-guru", json={"kode": "abc"}).status_code, 400)

    # ----- kelola akun -----
    def test_ganti_password_sendiri(self):
        r = self.guru.post("/api/akun/password", json={
            "password_lama": "salah", "password_baru": "baru1234"})
        self.assertEqual(r.status_code, 403)
        r = self.guru.post("/api/akun/password", json={
            "password_lama": "rahasia1", "password_baru": "abc"})
        self.assertEqual(r.status_code, 400)
        r = self.guru.post("/api/akun/password", json={
            "password_lama": "rahasia1", "password_baru": "baru1234"})
        self.assertEqual(r.status_code, 200, r.json)

        self.assertEqual(self.tamu.post("/api/login", json={
            "username": "bu.guru", "password": "rahasia1"}).status_code, 401)
        self._login("bu.guru", "baru1234", "guru")

    def test_guru_reset_dan_hapus_akun(self):
        self._klien_siswa("RST")
        self._buat_akun("guru.lain", "sandi123", "guru", "Guru Lain")
        daftar = self.guru.get("/api/pengguna").json
        akun = {a["username"]: a for a in daftar}
        self.assertTrue(akun["bu.guru"]["saya"])
        self.assertEqual(akun["u.rst"]["nis"], "RST")

        # reset password siswa
        r = self.guru.post(f"/api/pengguna/{akun['u.rst']['id']}/password",
                           json={"password_baru": "sandibaru1"})
        self.assertEqual(r.status_code, 200, r.json)
        self._login("u.rst", "sandibaru1", "siswa")
        # tidak bisa mereset password guru lain
        r = self.guru.post(f"/api/pengguna/{akun['guru.lain']['id']}/password",
                           json={"password_baru": "sandibaru1"})
        self.assertEqual(r.status_code, 403)

        # hapus akun: bukan diri sendiri
        self.assertEqual(
            self.guru.delete(f"/api/pengguna/{akun['bu.guru']['id']}").status_code, 400)
        self.assertEqual(
            self.guru.delete(f"/api/pengguna/{akun['u.rst']['id']}").status_code, 200)
        self.assertEqual(self.guru.delete("/api/pengguna/9999").status_code, 404)

    def test_menghapus_siswa_ikut_menghapus_akunnya(self):
        self._klien_siswa("CAS")
        with app.koneksi_db() as conn:
            siswa_id = conn.execute(
                "SELECT id FROM siswa WHERE nis = 'CAS'").fetchone()["id"]
        self.assertEqual(self.guru.delete(f"/api/siswa/{siswa_id}").status_code, 200)
        usernames = [a["username"] for a in self.guru.get("/api/pengguna").json]
        self.assertNotIn("u.cas", usernames)

    def test_migrasi_dari_versi_akun_bersama(self):
        with app.koneksi_db() as conn:
            conn.execute("DROP TABLE pengguna")
            conn.execute("DROP TABLE pengaturan")
            conn.execute("""CREATE TABLE pengguna (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                peran TEXT NOT NULL CHECK (peran IN ('guru', 'siswa')))""")
            for nama in ("guru", "siswa"):
                conn.execute(
                    "INSERT INTO pengguna (username, password_hash, peran) VALUES (?,?,?)",
                    (nama, app.generate_password_hash("x123456"), nama))
        app.inisialisasi_db()
        with app.koneksi_db() as conn:
            baris = conn.execute("SELECT username, nama, siswa_id FROM pengguna").fetchall()
            self.assertEqual([(b["username"], b["nama"]) for b in baris], [("guru", "guru")])
            self.assertTrue(app.ambil_kode_guru(conn))
        self._login("guru", "x123456", "guru")

    def test_sampel_wajah_dilatih_dan_absensi_dicatat(self):
        wajah = np.random.default_rng(42).integers(
            0,
            256,
            (200, 200),
            dtype=np.uint8,
        )
        sampel = "data:image/jpeg;base64," + base64.b64encode(b"sampel").decode()

        with patch.object(app, "ekstrak_wajah", return_value=wajah):
            respons = self.client.post("/api/siswa", json={
                "nis": "UJI-LBPH",
                "nama": "Siswa Uji",
                "kelas": "X",
                "fotoSampel": [sampel, sampel, sampel],
            })
            self.assertEqual(respons.status_code, 201, respons.json)

            with app.koneksi_db() as conn:
                siswa_id = conn.execute(
                    "SELECT id FROM siswa WHERE nis = ?",
                    ("UJI-LBPH",),
                ).fetchone()["id"]
                jumlah_sampel = conn.execute(
                    "SELECT COUNT(*) FROM foto_siswa WHERE siswa_id = ?",
                    (siswa_id,),
                ).fetchone()[0]
            self.assertEqual(jumlah_sampel, 3)

            hadir = self._klien_siswa("UJI-LBPH").post("/api/absensi/wajah", json={"foto": sampel})
            self.assertEqual(hadir.status_code, 201, hadir.json)
            self.assertEqual(hadir.json["nis"], "UJI-LBPH")
            self.assertEqual(hadir.json["jarak"], 0)

            duplikat = self._klien_siswa("UJI-LBPH").post("/api/absensi/wajah", json={"foto": sampel})
            self.assertEqual(duplikat.status_code, 409)

        self.assertEqual(self.client.delete(f"/api/siswa/{siswa_id}").status_code, 200)
        with app.koneksi_db() as conn:
            self.assertEqual(
                conn.execute("SELECT COUNT(*) FROM foto_siswa").fetchone()[0],
                0,
            )
        self.assertEqual(self.client.get("/api/absensi").json, [])

    def test_hitung_kemiripan(self):
        self.assertEqual(app.hitung_kemiripan(0), 100.0)
        self.assertEqual(app.hitung_kemiripan(app.BATAS_JARAK), 0.0)
        self.assertEqual(app.hitung_kemiripan(app.BATAS_JARAK * 2), 0.0)
        self.assertAlmostEqual(app.hitung_kemiripan(app.BATAS_JARAK / 2), 50.0)

    def test_respons_absensi_memuat_kemiripan(self):
        wajah = np.random.default_rng(1).integers(0, 256, (200, 200), dtype=np.uint8)
        sampel = "data:image/jpeg;base64," + base64.b64encode(b"x").decode()
        with patch.object(app, "ekstrak_wajah", return_value=wajah):
            self.client.post("/api/siswa", json={
                "nis": "K1", "nama": "Siswa K", "kelas": "X",
                "fotoSampel": [sampel] * 3,
            })
            hadir = self._klien_siswa("K1").post("/api/absensi/wajah", json={"foto": sampel})
        self.assertEqual(hadir.status_code, 201, hadir.json)
        self.assertEqual(hadir.json["kemiripan"], 100.0)

    def test_evaluasi_akurasi_leave_one_out(self):
        rng = np.random.default_rng(7)
        dasar = {
            nama: rng.integers(0, 256, (200, 200), dtype=np.uint8)
            for nama in ("a", "b")
        }

        def palsu(foto):
            kunci = base64.b64decode(foto.split(",", 1)[1]).decode()
            nama = kunci[0]
            derau = np.random.default_rng(abs(hash(kunci)) % 1000).integers(
                -5, 6, (200, 200)
            )
            return np.clip(dasar[nama].astype(int) + derau, 0, 255).astype(np.uint8)

        def foto(kunci):
            return "data:image/jpeg;base64," + base64.b64encode(kunci.encode()).decode()

        with patch.object(app, "ekstrak_wajah", side_effect=palsu):
            for nama in ("a", "b"):
                respons = self.client.post("/api/siswa", json={
                    "nis": nama, "nama": f"Siswa {nama}", "kelas": "X",
                    "fotoSampel": [foto(f"{nama}{i}") for i in range(3)],
                })
                self.assertEqual(respons.status_code, 201, respons.json)

            hasil = self.client.get("/api/akurasi")

        self.assertEqual(hasil.status_code, 200, hasil.json)
        self.assertEqual(hasil.json["jumlah_uji"], 6)
        self.assertEqual(hasil.json["akurasi"], 100.0)
        self.assertEqual(len(hasil.json["per_siswa"]), 2)

    def test_evaluasi_akurasi_butuh_data_cukup(self):
        respons = self.client.get("/api/akurasi")
        self.assertEqual(respons.status_code, 400)

    def _daftar(self, nis, nama):
        sampel = "data:image/jpeg;base64," + base64.b64encode(nis.encode()).decode()
        respons = self.client.post("/api/siswa", json={
            "nis": nis, "nama": nama, "kelas": "X",
            "fotoSampel": [sampel] * 3,
        })
        self.assertEqual(respons.status_code, 201, respons.json)
        return sampel

    def test_status_manual_sakit_izin_alpha(self):
        wajah = np.random.default_rng(3).integers(0, 256, (200, 200), dtype=np.uint8)
        with patch.object(app, "ekstrak_wajah", return_value=wajah):
            self._daftar("S1", "Siswa Satu")

        r = self.client.post("/api/absensi", json={"nis": "S1", "status": "sakit"})
        self.assertEqual(r.status_code, 201, r.json)
        self.assertEqual(r.json["status"], "Sakit")

        # status sama -> 409; status beda -> diubah (200)
        self.assertEqual(
            self.client.post("/api/absensi", json={"nis": "S1", "status": "Sakit"}).status_code, 409)
        r = self.client.post("/api/absensi", json={"nis": "S1", "status": "Alpha"})
        self.assertEqual(r.status_code, 200, r.json)

        self.assertEqual(
            self.client.post("/api/absensi", json={"nis": "S1", "status": "Bolos"}).status_code, 400)
        hadir_manual = self.client.post("/api/absensi", json={"nis": "S1", "status": "Hadir"})
        self.assertEqual(hadir_manual.status_code, 400)
        self.assertIn("absensi wajah", hadir_manual.json["error"])
        self.assertEqual(
            self.client.post("/api/absensi", json={"nis": "S1"}).status_code, 400)
        self.assertEqual(
            self.client.post("/api/absensi", json={"nis": "S1", "tanggal": "2999-01-01"}).status_code, 400)
        self.assertEqual(
            self.client.post("/api/absensi", json={"nis": "ZZZ", "status": "Sakit"}).status_code, 404)

        rekap = self.client.get("/api/absensi").json
        self.assertEqual(len(rekap), 1)
        self.assertEqual(rekap[0]["status"], "Alpha")

    def test_ubah_dan_hapus_absensi(self):
        wajah = np.random.default_rng(4).integers(0, 256, (200, 200), dtype=np.uint8)
        with patch.object(app, "ekstrak_wajah", return_value=wajah):
            self._daftar("S2", "Siswa Dua")
        self.client.post("/api/absensi", json={"nis": "S2", "status": "Sakit"})
        absensi_id = self.client.get("/api/absensi").json[0]["id"]

        r = self.client.put(f"/api/absensi/{absensi_id}", json={"status": "Izin"})
        self.assertEqual(r.status_code, 200, r.json)
        self.assertEqual(self.client.get("/api/absensi").json[0]["status"], "Izin")
        # Hadir tidak boleh diset manual, status ngawur ditolak
        self.assertEqual(
            self.client.put(f"/api/absensi/{absensi_id}", json={"status": "Hadir"}).status_code, 400)
        self.assertEqual(
            self.client.put(f"/api/absensi/{absensi_id}", json={"status": "X"}).status_code, 400)
        self.assertEqual(
            self.client.put("/api/absensi/9999", json={"status": "Izin"}).status_code, 404)

        self.assertEqual(self.client.delete(f"/api/absensi/{absensi_id}").status_code, 200)
        self.assertEqual(self.client.delete(f"/api/absensi/{absensi_id}").status_code, 404)
        self.assertEqual(self.client.get("/api/absensi").json, [])

    def test_catatan_hadir_wajah_dilindungi(self):
        wajah = np.random.default_rng(9).integers(0, 256, (200, 200), dtype=np.uint8)
        with patch.object(app, "ekstrak_wajah", return_value=wajah):
            sampel = self._daftar("S9", "Siswa Sembilan")
            self.assertEqual(
                self._klien_siswa("S9").post("/api/absensi/wajah", json={"foto": sampel}).status_code, 201)

        # tidak bisa ditimpa Sakit/Izin/Alpha lewat manual maupun koreksi
        r = self.client.post("/api/absensi", json={"nis": "S9", "status": "Sakit"})
        self.assertEqual(r.status_code, 409, r.json)
        absensi_id = self.client.get("/api/absensi").json[0]["id"]
        r = self.client.put(f"/api/absensi/{absensi_id}", json={"status": "Alpha"})
        self.assertEqual(r.status_code, 409, r.json)
        self.assertEqual(self.client.get("/api/absensi").json[0]["status"], "Hadir")

        # tapi tetap bisa dihapus jika salah kenali
        self.assertEqual(self.client.delete(f"/api/absensi/{absensi_id}").status_code, 200)

    def test_wajah_mengubah_status_alpha_menjadi_hadir(self):
        wajah = np.random.default_rng(5).integers(0, 256, (200, 200), dtype=np.uint8)
        with patch.object(app, "ekstrak_wajah", return_value=wajah):
            sampel = self._daftar("S3", "Siswa Tiga")
            self.client.post("/api/absensi", json={"nis": "S3", "status": "Alpha"})
            r = self._klien_siswa("S3").post("/api/absensi/wajah", json={"foto": sampel})
        self.assertEqual(r.status_code, 201, r.json)
        rekap = self.client.get("/api/absensi").json
        self.assertEqual(len(rekap), 1)
        self.assertEqual(rekap[0]["status"], "Hadir")

    def test_hasil_ragu_ragu_ditolak(self):
        # Dua siswa dengan wajah identik -> selisih jarak 0 -> ditolak (422)
        wajah = np.random.default_rng(6).integers(0, 256, (200, 200), dtype=np.uint8)
        with patch.object(app, "ekstrak_wajah", return_value=wajah):
            sampel = self._daftar("A1", "Siswa A")
            self._daftar("B1", "Siswa B")
            r = self._klien_siswa("A1").post("/api/absensi/wajah", json={"foto": sampel})
        self.assertEqual(r.status_code, 422, r.json)
        self.assertIn("ragu-ragu", r.json["error"])
        self.assertNotIn("Siswa B", r.json["error"])
        self.assertEqual(self.client.get("/api/absensi").json, [])

    def test_wajah_harus_milik_akun_yang_login(self):
        rng = np.random.default_rng(11)
        wajah = {
            "a": rng.integers(0, 256, (200, 200), dtype=np.uint8),
            "b": np.tile(np.arange(200, dtype=np.uint8), (200, 1)),
        }

        def palsu(foto):
            return wajah[base64.b64decode(foto.split(",", 1)[1]).decode()[0]]

        def foto(kunci):
            return "data:image/jpeg;base64," + base64.b64encode(kunci.encode()).decode()

        with patch.object(app, "ekstrak_wajah", side_effect=palsu):
            for nis in ("a", "b"):
                r = self.client.post("/api/siswa", json={
                    "nis": nis, "nama": f"Siswa {nis}", "kelas": "X",
                    "fotoSampel": [foto(f"{nis}{i}") for i in range(3)]})
                self.assertEqual(r.status_code, 201, r.json)

            akun_a = self._klien_siswa("a")
            # login sebagai A tetapi wajah milik B -> ditolak, tidak tercatat
            curang = akun_a.post("/api/absensi/wajah", json={"foto": foto("b0")})
            self.assertEqual(curang.status_code, 403, curang.json)
            self.assertEqual(self.client.get("/api/absensi").json, [])
            # wajah milik A sendiri -> berhasil
            jujur = akun_a.post("/api/absensi/wajah", json={"foto": foto("a0")})
            self.assertEqual(jujur.status_code, 201, jujur.json)
            self.assertEqual(jujur.json["nis"], "a")

    def test_penolakan_jarak_menampilkan_angka(self):
        rng = np.random.default_rng(8)
        a = rng.integers(0, 256, (200, 200), dtype=np.uint8)
        b = np.tile(np.arange(200, dtype=np.uint8), (200, 1))  # gradien polos

        def palsu(foto):
            kunci = base64.b64decode(foto.split(",", 1)[1])
            return b if kunci == b"q" else a

        with patch.object(app, "ekstrak_wajah", side_effect=palsu):
            self._daftar("D1", "Siswa D")
            r = self._klien_siswa("D1").post("/api/absensi/wajah", json={
                "foto": "data:image/jpeg;base64," + base64.b64encode(b"q").decode()
            })
        self.assertEqual(r.status_code, 404, r.json)
        self.assertIn("jarak terdekat", r.json["error"])

    def test_absensi_menolak_gambar_tanpa_wajah(self):
        gambar = np.zeros((240, 320), dtype=np.uint8)
        berhasil, buffer = cv2.imencode(".jpg", gambar)
        self.assertTrue(berhasil)
        foto = "data:image/jpeg;base64," + base64.b64encode(buffer).decode()

        respons = self._klien_siswa("ZZ").post("/api/absensi/wajah", json={"foto": foto})
        self.assertEqual(respons.status_code, 400)
        self.assertIn("Wajah tidak ditemukan", respons.json["error"])


if __name__ == "__main__":
    unittest.main()
