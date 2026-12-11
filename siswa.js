// ==========================================
// HALAMAN SISWA: ABSEN WAJAH
// ==========================================

const $ = id => document.getElementById(id);

let fotoAbsensi = "";
let streamAbsensi = null;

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
        throw new Error(data.error || "Terjadi kesalahan pada server.");
    }

    return data;
}

function tampilHasil(pesan, jenis = "") {
    $("hasilPengenalan").textContent = pesan;
    $("kotakHasil").className = "hasil-besar" + (jenis ? " " + jenis : "");
}

async function bukaKamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
        alert("Kamera tidak tersedia. Jalankan melalui localhost atau HTTPS.");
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
    canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);

    return canvas.toDataURL("image/jpeg", 0.75);
}

function tungguVideoSiap(video) {
    if (video.readyState >= 2 && video.videoWidth > 0) {
        return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
        const selesai = () => {
            clearTimeout(batasWaktu);
            video.removeEventListener("loadeddata", periksa);
            video.removeEventListener("error", gagal);
        };
        const periksa = () => {
            if (video.readyState >= 2 && video.videoWidth > 0) {
                selesai();
                resolve();
            }
        };
        const gagal = () => {
            selesai();
            reject(new Error("Kamera tidak menghasilkan gambar. Periksa izin kamera lalu coba lagi."));
        };
        const batasWaktu = setTimeout(() => {
            selesai();
            reject(new Error("Gambar kamera belum siap. Tunggu sebentar lalu coba lagi."));
        }, 8000);

        video.addEventListener("loadeddata", periksa);
        video.addEventListener("error", gagal, { once: true });
        periksa();
    });
}

function resetFotoAbsensi() {
    fotoAbsensi = "";
    $("fotoAbsensiPreview").removeAttribute("src");
    $("fotoAbsensiPreview").hidden = true;
    $("prosesAbsensi").disabled = true;
    $("ulangFotoAbsensi").disabled = true;
}

// Kembali ke tampilan kamera agar siswa berikutnya bisa langsung foto.
function siapUntukSiswaBerikutnya() {
    resetFotoAbsensi();
    if (streamAbsensi) {
        $("videoAbsensi").hidden = false;
        $("ambilFotoAbsensi").disabled = false;
    }
}

$("mulaiAbsensi").addEventListener("click", async () => {
    matikanStream(streamAbsensi);
    streamAbsensi = null;
    resetFotoAbsensi();
    $("ambilFotoAbsensi").disabled = true;

    const stream = await bukaKamera();
    if (!stream) return;

    streamAbsensi = stream;
    $("videoAbsensi").srcObject = stream;
    $("videoAbsensi").hidden = false;
    $("teksAbsensi").hidden = true;

    try {
        await $("videoAbsensi").play();
        await tungguVideoSiap($("videoAbsensi"));
        $("ambilFotoAbsensi").disabled = false;
        tampilHasil("Kamera aktif. Arahkan wajah ke kamera, lalu tekan Ambil Foto.");
    } catch (error) {
        console.error("Video kamera absensi tidak dapat diputar.", error);
        matikanStream(streamAbsensi);
        streamAbsensi = null;
        $("videoAbsensi").srcObject = null;
        $("videoAbsensi").hidden = true;
        $("teksAbsensi").hidden = false;
        $("teksAbsensi").textContent = "Kamera absensi belum aktif.";
        alert(error.message || "Video kamera tidak dapat diputar.");
    }
});

$("ambilFotoAbsensi").addEventListener("click", () => {
    if (!streamAbsensi) {
        alert("Buka kamera absensi terlebih dahulu.");
        return;
    }

    try {
        fotoAbsensi = ambilFrame($("videoAbsensi"));
        $("fotoAbsensiPreview").src = fotoAbsensi;
        $("fotoAbsensiPreview").hidden = false;
        $("videoAbsensi").hidden = true;
        $("ambilFotoAbsensi").disabled = true;
        $("ulangFotoAbsensi").disabled = false;
        $("prosesAbsensi").disabled = false;
        tampilHasil("Foto berhasil diambil. Periksa pratinjau, lalu tekan Kenali Wajah & Catat Absensi.");
    } catch (error) {
        tampilHasil(error.message, "gagal");
    }
});

$("ulangFotoAbsensi").addEventListener("click", () => {
    siapUntukSiswaBerikutnya();
    tampilHasil("Arahkan wajah ke kamera lalu ambil foto lagi.");
});

$("matikanKamera").addEventListener("click", () => {
    matikanStream(streamAbsensi);
    streamAbsensi = null;
    resetFotoAbsensi();
    $("ambilFotoAbsensi").disabled = true;

    $("videoAbsensi").pause();
    $("videoAbsensi").srcObject = null;
    $("videoAbsensi").hidden = true;

    $("teksAbsensi").hidden = false;
    $("teksAbsensi").textContent = "Kamera absensi belum aktif.";

    tampilHasil("Kamera telah dimatikan.");
});

$("prosesAbsensi").addEventListener("click", async () => {
    if (!streamAbsensi) {
        alert("Buka kamera absensi terlebih dahulu.");
        return;
    }

    if (!fotoAbsensi) {
        alert("Ambil foto wajah terlebih dahulu.");
        return;
    }

    $("prosesAbsensi").disabled = true;

    try {
        const hasil = await api("/api/absensi/wajah", {
            method: "POST",
            body: JSON.stringify({ foto: fotoAbsensi })
        });

        tampilHasil(
            `${hasil.message} (kemiripan: ${hasil.kemiripan}%)`,
            "sukses"
        );
        siapUntukSiswaBerikutnya();
    } catch (error) {
        tampilHasil(error.message, "gagal");
        $("prosesAbsensi").disabled = false;
    }
});

$("keluar").addEventListener("click", async () => {
    matikanStream(streamAbsensi);
    try {
        await api("/api/logout", { method: "POST" });
    } catch (error) {
        console.error(error);
    }
    window.location.href = "/";
});

window.addEventListener("pagehide", () => {
    matikanStream(streamAbsensi);
});

// Tampilkan nama akun yang sedang masuk.
api("/api/saya")
    .then(data => {
        $("infoPengguna").textContent = `Masuk sebagai: ${data.nama}`;
    })
    .catch(error => console.error(error));
