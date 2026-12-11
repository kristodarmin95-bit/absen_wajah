// ==========================================
// JAVASCRIPT ABSENSI SISWA
// FRONTEND + BACKEND FLASK + DATABASE
// ==========================================

const $ = id => document.getElementById(id);

let siswa = [];
let absensi = [];
let fotoSampel = [];
let streamDaftar = null;
let tabRekap = "hadir";

// ==========================================
// FUNGSI TANGGAL DAN WAKTU
// ==========================================

function tanggalHariIni() {
    const now = new Date();
    const lokal = new Date(
        now.getTime() - now.getTimezoneOffset() * 60000
    );

    return lokal.toISOString().slice(0, 10);
}

function waktuSekarang() {
    return new Date().toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
    });
}

// ==========================================
// MENGAMANKAN TEKS
// ==========================================

function lencanaStatus(status) {
    const kelas = String(status || "Hadir").toLowerCase();
    return `<span class="status status-${aman(kelas)}">${aman(status)}</span>`;
}

function aman(teks) {
    return String(teks ?? "").replace(/[&<>"']/g, karakter => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[karakter]);
}

// ==========================================
// KONEKSI API BACKEND
// ==========================================

async function api(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        }
    });

    const data = await response.json().catch(() => ({}));

    if (response.status === 401) {
        window.location.href = "/";
        throw new Error("Sesi berakhir. Silakan masuk kembali.");
    }

    if (!response.ok) {
        throw new Error(
            data.error || "Terjadi kesalahan pada server."
        );
    }

    return data;
}

function tampilError(error) {
    console.error(error);
    alert(error.message || "Tidak dapat terhubung ke server.");
}

// ==========================================
// NAVIGASI MENU
// ==========================================

const namaHalaman = {
    dashboard: "Dashboard",
    siswa: "Data Siswa",
    absensi: "Absensi Manual",
    akun: "Akun",
    rekap: "Rekap Absensi"
};

function bukaHalaman(id) {
    document.querySelectorAll(".page").forEach(halaman => {
        halaman.classList.toggle("active", halaman.id === id);
    });

    document.querySelectorAll(".menu").forEach(tombol => {
        tombol.classList.toggle(
            "active",
            tombol.dataset.page === id
        );
    });

    $("judulHalaman").textContent =
        namaHalaman[id] || "Dashboard";

    renderSemua();

    if (id === "akun") {
        muatAkun();
    }
}

document.querySelectorAll(".menu").forEach(tombol => {
    tombol.addEventListener("click", () => {
        bukaHalaman(tombol.dataset.page);
    });
});

// ==========================================
// MENGAMBIL DATA DARI DATABASE
// ==========================================

async function muatData() {
    try {
        const [dataSiswa, dataAbsensi] = await Promise.all([
            api("/api/siswa"),
            api("/api/absensi")
        ]);

        siswa = dataSiswa;
        absensi = dataAbsensi;

        renderSemua();
    } catch (error) {
        tampilError(error);
    }
}

// ==========================================
// DASHBOARD DAN DATA SISWA
// ==========================================

function renderSemua() {
    const catatanHariIni = absensi.filter(data =>
        data.tanggal === tanggalHariIni()
    );
    const hadirHariIni = catatanHariIni.filter(data =>
        data.status === "Hadir"
    );
    const belumAbsen = siswa.filter(data =>
        !catatanHariIni.some(catatan => catatan.siswa_id === data.id)
    );

    const pilihanSebelumnya = $("siswaAbsensi").value;
    $("siswaAbsensi").innerHTML = `
        <option value="">Pilih siswa...</option>
        ${siswa.map(data => `
            <option value="${aman(data.nis)}">
                ${aman(data.nis)} - ${aman(data.nama)} (${aman(data.kelas)})
            </option>
        `).join("")}
    `;
    if (siswa.some(data => data.nis === pilihanSebelumnya)) {
        $("siswaAbsensi").value = pilihanSebelumnya;
    }

    $("jumlahSiswa").textContent = siswa.length;
    $("jumlahHadir").textContent = hadirHariIni.length;

    $("jumlahBelum").textContent = belumAbsen.length;

    // TABEL SISWA BELUM ABSEN
    $("tabelBelumAbsen").innerHTML = belumAbsen.length
        ? belumAbsen.map(data => `
            <tr>
                <td>${aman(data.nis)}</td>
                <td>${aman(data.nama)}</td>
                <td>${aman(data.kelas)}</td>
                <td>
                    <div class="aksi-row">
                        ${["Sakit", "Izin", "Alpha"].map(status => `
                            <button type="button" class="btn secondary small"
                                data-tandai="${aman(status)}"
                                data-nis="${aman(data.nis)}">
                                ${status}
                            </button>
                        `).join("")}
                    </div>
                </td>
            </tr>
        `).join("")
        : `
            <tr>
                <td colspan="4" class="empty">
                    ${siswa.length
                        ? "Semua siswa sudah tercatat hari ini."
                        : "Belum ada data siswa."}
                </td>
            </tr>
        `;

    // TABEL DATA SISWA
    $("tabelSiswa").innerHTML = siswa.length
        ? siswa.map(data => `
            <tr>
                <td>${aman(data.nis)}</td>
                <td>${aman(data.nama)}</td>
                <td>${aman(data.kelas)}</td>
                <td>
                    <button
                        class="btn danger"
                        data-hapus="${data.id}">
                        Hapus
                    </button>
                </td>
            </tr>
        `).join("")
        : `
            <tr>
                <td colspan="4" class="empty">
                    Belum ada data siswa.
                </td>
            </tr>
        `;

    // TABEL ABSENSI DASHBOARD
    $("tabelDashboard").innerHTML = hadirHariIni.length
        ? hadirHariIni.slice().reverse().slice(0, 5).map(data => `
            <tr>
                <td>${aman(data.nis)}</td>
                <td>${aman(data.nama)}</td>
                <td>${aman(data.kelas)}</td>
                <td>${aman(data.waktu)}</td>
                <td>${lencanaStatus(data.status)}</td>
            </tr>
        `).join("")
        : `
            <tr>
                <td colspan="5" class="empty">
                    Belum ada absensi hari ini.
                </td>
            </tr>
        `;

    renderRekap();
}

// ==========================================
// HAPUS DATA SISWA
// ==========================================

$("tabelSiswa").addEventListener("click", async event => {
    const tombol = event.target.closest("[data-hapus]");

    if (!tombol) return;

    const yakin = confirm(
        "Yakin ingin menghapus data siswa ini?"
    );

    if (!yakin) return;

    try {
        await api(`/api/siswa/${tombol.dataset.hapus}`, {
            method: "DELETE"
        });

        await muatData();

        alert("Data siswa berhasil dihapus.");
    } catch (error) {
        tampilError(error);
    }
});

// ==========================================
// REKAP ABSENSI
// ==========================================

function saringRekap() {
    const tanggal = $("filterTanggal").value;

    const kata = $("cariSiswa")
        .value.trim().toLowerCase();

    return absensi.filter(data => {
        const sesuaiTab =
            tabRekap === "semua" ||
            (tabRekap === "hadir" && data.status === "Hadir") ||
            (tabRekap === "tidak" && data.status !== "Hadir");

        const sesuaiTanggal =
            !tanggal || data.tanggal === tanggal;

        const sesuaiNama =
            String(data.nama).toLowerCase().includes(kata) ||
            String(data.nis).toLowerCase().includes(kata);

        return sesuaiTab && sesuaiTanggal && sesuaiNama;
    });
}

function metodeAbsensi(data) {
    return data.status === "Hadir" ? "Wajah" : "Manual";
}

function renderRekap() {
    const hasil = saringRekap();

    document.querySelectorAll("[data-tab]").forEach(tombol => {
        const aktif = tombol.dataset.tab === tabRekap;
        tombol.classList.toggle("primary", aktif);
        tombol.classList.toggle("secondary", !aktif);
    });

    $("tabelRekap").innerHTML = hasil.length
        ? hasil.slice().reverse().map(data => `
            <tr>
                <td>${aman(data.nis)}</td>
                <td>${aman(data.nama)}</td>
                <td>${aman(data.kelas)}</td>
                <td>${aman(data.tanggal)}</td>
                <td>${aman(data.waktu)}</td>
                <td>${lencanaStatus(data.status)}</td>
                <td>${metodeAbsensi(data)}</td>
                <td>
                    <div class="aksi-row">
                        ${data.status === "Hadir" ? "" : `
                            <select data-ubah="${data.id}">
                                ${["Sakit", "Izin", "Alpha"].map(status => `
                                    <option value="${status}"
                                        ${status === data.status ? "selected" : ""}>
                                        ${status}
                                    </option>
                                `).join("")}
                            </select>
                        `}
                        <button type="button" class="btn danger small"
                            data-hapus-absensi="${data.id}">
                            Hapus
                        </button>
                    </div>
                </td>
            </tr>
        `).join("")
        : `
            <tr>
                <td colspan="8" class="empty">
                    Data absensi tidak ditemukan.
                </td>
            </tr>
        `;
}

document.querySelectorAll("[data-tab]").forEach(tombol => {
    tombol.addEventListener("click", () => {
        tabRekap = tombol.dataset.tab;
        renderRekap();
    });
});

$("tabelBelumAbsen").addEventListener("click", async event => {
    const tombol = event.target.closest("[data-tandai]");
    if (!tombol) return;

    try {
        const hasil = await api("/api/absensi", {
            method: "POST",
            body: JSON.stringify({
                nis: tombol.dataset.nis,
                status: tombol.dataset.tandai
            })
        });
        await muatData();
    } catch (error) {
        tampilError(error);
    }
});

$("tabelRekap").addEventListener("change", async event => {
    const pilihan = event.target.closest("[data-ubah]");
    if (!pilihan) return;

    try {
        await api(`/api/absensi/${pilihan.dataset.ubah}`, {
            method: "PUT",
            body: JSON.stringify({ status: pilihan.value })
        });
        await muatData();
    } catch (error) {
        tampilError(error);
        await muatData();
    }
});

$("tabelRekap").addEventListener("click", async event => {
    const tombol = event.target.closest("[data-hapus-absensi]");
    if (!tombol) return;

    if (!confirm("Hapus catatan absensi ini?")) return;

    try {
        await api(`/api/absensi/${tombol.dataset.hapusAbsensi}`, {
            method: "DELETE"
        });
        await muatData();
    } catch (error) {
        tampilError(error);
    }
});

$("filterTanggal").value = tanggalHariIni();

$("filterTanggal").addEventListener(
    "change",
    renderRekap
);

$("cariSiswa").addEventListener(
    "input",
    renderRekap
);

// ==========================================
// TAMBAH DATA SISWA
// ==========================================

const formSiswa = $("formSiswa");

formSiswa.style.display = "none";

$("btnTambahSiswa").addEventListener("click", () => {
    bukaHalaman("siswa");

    formSiswa.style.display = "block";

    formSiswa.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
});

formSiswa.addEventListener("submit", async event => {
    event.preventDefault();

    const payload = {
        nis: $("nis").value.trim(),
        nama: $("nama").value.trim(),
        kelas: $("kelas").value.trim(),
        fotoSampel
    };

    if (!payload.nis || !payload.nama || !payload.kelas) {
        alert("Silakan lengkapi data siswa.");
        return;
    }

    if (fotoSampel.length > 0 && fotoSampel.length < 3) {
        alert("Ambil minimal tiga sampel wajah, atau hapus semua sampel untuk mendaftar tanpa foto.");
        return;
    }

    try {
        await api("/api/siswa", {
            method: "POST",
            body: JSON.stringify(payload)
        });

        formSiswa.reset();
        formSiswa.style.display = "none";

        fotoSampel = [];
        perbaruiJumlahFoto();

        $("video").pause();
        $("video").srcObject = null;
        $("video").hidden = true;
        $("cameraText").hidden = false;
        $("cameraText").textContent =
            "Kamera belum diaktifkan.";

        matikanStream(streamDaftar);
        streamDaftar = null;

        await muatData();

        alert("Data siswa berhasil disimpan ke database.");
    } catch (error) {
        tampilError(error);
    }
});

// ==========================================
// KAMERA PENDAFTARAN SISWA
// ==========================================

async function bukaKamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
        alert(
            "Kamera tidak tersedia. Jalankan melalui localhost atau HTTPS."
        );

        return null;
    }

    try {
        return await navigator.mediaDevices.getUserMedia({
            video: { facingMode: "user" },
            audio: false
        });
    } catch (error) {
        console.error("Kamera gagal dibuka.", error);
        const pesan = {
            NotAllowedError: "Izin kamera ditolak. Izinkan akses kamera di browser lalu coba lagi.",
            NotFoundError: "Kamera tidak ditemukan. Sambungkan atau aktifkan kamera terlebih dahulu.",
            NotReadableError: "Kamera sedang dipakai aplikasi lain. Tutup aplikasi tersebut lalu coba lagi."
        };
        alert(pesan[error.name] || "Kamera gagal dibuka. Periksa kamera dan izin browser.");

        return null;
    }
}

function matikanStream(stream) {
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
    }
}

function ambilFrame(video) {
    if (video.videoWidth === 0 || video.videoHeight === 0) {
        throw new Error("Tunggu sampai gambar kamera muncul, lalu coba lagi.");
    }

    const canvas = $("canvas");
    const skala = Math.min(1, 800 / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * skala);
    canvas.height = Math.round(video.videoHeight * skala);
    canvas.getContext("2d").drawImage(
        video,
        0,
        0,
        canvas.width,
        canvas.height
    );

    return canvas.toDataURL("image/jpeg", 0.75);
}

function perbaruiJumlahFoto() {
    $("jumlahFoto").textContent =
        `${fotoSampel.length} dari 5 sampel diambil.`;
    $("ambilFoto").disabled = fotoSampel.length >= 5;
}

$("bukaKamera").addEventListener("click", async () => {
    matikanStream(streamDaftar);
    streamDaftar = null;

    const stream = await bukaKamera();

    if (!stream) return;

    streamDaftar = stream;

    $("video").srcObject = stream;
    $("video").hidden = false;

    $("cameraText").hidden = true;

    try {
        await $("video").play();
    } catch (error) {
        alert("Video belum bisa diputar. Coba buka kamera kembali.");
    }
});

// ==========================================
// AMBIL FOTO WAJAH SISWA
// ==========================================

$("ambilFoto").addEventListener("click", () => {
    const video = $("video");

    if (!streamDaftar) {
        alert("Buka kamera terlebih dahulu.");
        return;
    }

    try {
        fotoSampel.push(ambilFrame(video));
        perbaruiJumlahFoto();
    } catch (error) {
        tampilError(error);
    }
});

// ==========================================
// ULANGI FOTO WAJAH
// ==========================================

$("ulangFoto").addEventListener("click", () => {
    fotoSampel = [];
    perbaruiJumlahFoto();
});

$("ujiAkurasi").addEventListener("click", async () => {
    const elemen = $("hasilAkurasi");
    elemen.textContent = "Menghitung akurasi...";

    try {
        const h = await api("/api/akurasi");
        const baris = h.per_siswa.map(
            s => `- ${s.nama}: ${s.benar}/${s.total} benar (${s.akurasi}%)`
        );
        elemen.textContent = [
            `Akurasi: ${h.akurasi}% (${h.jumlah_benar} dari ${h.jumlah_uji} sampel uji benar)`,
            `Akurasi dengan ambang jarak ${h.batas_jarak} dan selisih min. ${h.selisih_minimum}: ${h.akurasi_dengan_ambang}%`,
            `Rata-rata jarak: ${h.rata_rata_jarak}`,
            ...baris
        ].join("\n");
    } catch (error) {
        elemen.textContent = error.message || "Gagal menghitung akurasi.";
    }
});

$("catatManual").addEventListener("click", async () => {
    const nis = $("siswaAbsensi").value;
    if (!nis) {
        alert("Pilih siswa yang tidak hadir terlebih dahulu.");
        return;
    }

    try {
        const hasil = await api("/api/absensi", {
            method: "POST",
            body: JSON.stringify({ nis, status: $("statusManual").value })
        });
        $("hasilManual").textContent = hasil.message;
        await muatData();
    } catch (error) {
        tampilError(error);
    }
});

// ==========================================
// UNDUH REKAP ABSENSI KE CSV
// ==========================================

$("unduhCSV").addEventListener("click", () => {
    const hasil = saringRekap();

    const rows = [
        ["NIS", "Nama", "Kelas", "Tanggal", "Waktu", "Status", "Metode"],
        ...hasil.map(data => [
            data.nis,
            data.nama,
            data.kelas,
            data.tanggal,
            data.waktu,
            data.status,
            metodeAbsensi(data)
        ])
    ];

    const csv = rows.map(row =>
        row.map(nilai =>
            '"' + String(nilai ?? "").replace(/"/g, '""') + '"'
        ).join(",")
    ).join("\r\n");

    const blob = new Blob(
        ["\uFEFF" + csv],
        { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = `rekap_${tabRekap}_siswa.csv`;

    link.click();

    URL.revokeObjectURL(url);
});

// ==========================================
// MATIKAN KAMERA SAAT HALAMAN DITUTUP
// ==========================================

window.addEventListener("pagehide", () => {
    matikanStream(streamDaftar);
});

// ==========================================
// JALANKAN APLIKASI
// ==========================================

// ==========================================
// KELUAR & GANTI PASSWORD
// ==========================================

$("keluar").addEventListener("click", async () => {
    try {
        await api("/api/logout", { method: "POST" });
    } catch (error) {
        console.error(error);
    }
    window.location.href = "/";
});

// ==========================================
// AKUN: KODE GURU, DAFTAR AKUN, GANTI PASSWORD
// ==========================================

async function muatAkun() {
    try {
        const [kode, akun] = await Promise.all([
            api("/api/kode-guru"),
            api("/api/pengguna")
        ]);

        $("kodeGuru").textContent = kode.kode;

        $("tabelAkun").innerHTML = akun.length
            ? akun.map(data => `
                <tr>
                    <td>${aman(data.nama)}${data.saya ? " (Anda)" : ""}</td>
                    <td>${aman(data.username)}</td>
                    <td>${data.peran === "guru" ? "Guru" : "Siswa"}</td>
                    <td>${aman(data.nis || "-")}</td>
                    <td>
                        <div class="aksi-row">
                            ${data.peran === "siswa" ? `
                                <button type="button" class="btn secondary small"
                                    data-reset-akun="${data.id}"
                                    data-nama="${aman(data.nama)}">
                                    Reset Password
                                </button>
                            ` : ""}
                            ${data.saya ? "" : `
                                <button type="button" class="btn danger small"
                                    data-hapus-akun="${data.id}"
                                    data-nama="${aman(data.nama)}">
                                    Hapus
                                </button>
                            `}
                        </div>
                    </td>
                </tr>
            `).join("")
            : `<tr><td colspan="5" class="empty">Belum ada akun.</td></tr>`;
    } catch (error) {
        tampilError(error);
    }
}

$("tabelAkun").addEventListener("click", async event => {
    const reset = event.target.closest("[data-reset-akun]");
    const hapus = event.target.closest("[data-hapus-akun]");

    try {
        if (reset) {
            const baru = prompt(
                `Password baru untuk ${reset.dataset.nama} (minimal 6 karakter):`
            );
            if (!baru) return;
            const hasil = await api(
                `/api/pengguna/${reset.dataset.resetAkun}/password`,
                { method: "POST", body: JSON.stringify({ password_baru: baru }) }
            );
            alert(hasil.message);
        } else if (hapus) {
            if (!confirm(`Hapus akun ${hapus.dataset.nama}?`)) return;
            await api(`/api/pengguna/${hapus.dataset.hapusAkun}`, {
                method: "DELETE"
            });
            await muatAkun();
        }
    } catch (error) {
        tampilError(error);
    }
});

$("buatKodeBaru").addEventListener("click", async () => {
    if (!confirm("Buat kode baru? Kode lama tidak berlaku lagi.")) return;

    try {
        const hasil = await api("/api/kode-guru", {
            method: "POST",
            body: JSON.stringify({})
        });
        $("kodeGuru").textContent = hasil.kode;
    } catch (error) {
        tampilError(error);
    }
});

$("formAkun").addEventListener("submit", async event => {
    event.preventDefault();
    const elemen = $("hasilAkun");

    try {
        const hasil = await api("/api/akun/password", {
            method: "POST",
            body: JSON.stringify({
                password_lama: $("passwordLama").value,
                password_baru: $("passwordBaru").value
            })
        });
        elemen.textContent = hasil.message;
        $("passwordLama").value = "";
        $("passwordBaru").value = "";
    } catch (error) {
        elemen.textContent = error.message;
    }
});

api("/api/saya")
    .then(data => {
        $("infoPengguna").textContent = `${data.nama} (Guru)`;
    })
    .catch(error => console.error(error));

perbaruiJumlahFoto();
muatData();