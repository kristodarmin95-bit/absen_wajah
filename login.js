// ==========================================
// HALAMAN LOGIN & BUAT AKUN (SISWA / GURU)
// ==========================================

const $ = id => document.getElementById(id);
let peranMasuk = "siswa";
let peranDaftar = "siswa";
let guruSudahAda = true;

function tandaiTab(atribut, nilai) {
    document.querySelectorAll(`[${atribut}]`).forEach(tombol => {
        const aktif = tombol.getAttribute(atribut) === nilai;
        tombol.classList.toggle("primary", aktif);
        tombol.classList.toggle("secondary", !aktif);
    });
}

function pilihPeranMasuk(peran) {
    peranMasuk = peran;
    tandaiTab("data-peran", peran);
    $("pesanMasuk").hidden = true;
}

function pilihPeranDaftar(peran) {
    peranDaftar = peran;
    tandaiTab("data-daftar-peran", peran);
    $("bagianSiswa").hidden = peran !== "siswa";
    $("bagianGuru").hidden = peran !== "guru";
    $("bagianKode").hidden = !guruSudahAda;
    $("catatanGuruPertama").hidden = guruSudahAda;
    $("pesanDaftar").hidden = true;
}

function tampilPanel(nama) {
    $("panelMasuk").hidden = nama !== "masuk";
    $("panelDaftar").hidden = nama !== "daftar";
}

async function kirim(url, isi) {
    const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isi)
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.error || "Terjadi kesalahan pada server.");
    }

    return data;
}

document.querySelectorAll("[data-peran]").forEach(tombol => {
    tombol.addEventListener("click", () => {
        pilihPeranMasuk(tombol.dataset.peran);
        $("username").focus();
    });
});

document.querySelectorAll("[data-daftar-peran]").forEach(tombol => {
    tombol.addEventListener("click", () => {
        pilihPeranDaftar(tombol.dataset.daftarPeran);
    });
});

$("keBuatAkun").addEventListener("click", async () => {
    $("infoMasuk").hidden = true;
    try {
        const status = await fetch("/api/status-pendaftaran")
            .then(response => response.json());
        guruSudahAda = Boolean(status.guru_ada);
    } catch (error) {
        guruSudahAda = true;
    }
    pilihPeranDaftar(peranMasuk);
    tampilPanel("daftar");
});

$("keMasuk").addEventListener("click", () => tampilPanel("masuk"));

$("formMasuk").addEventListener("submit", async event => {
    event.preventDefault();
    const pesan = $("pesanMasuk");
    pesan.hidden = true;
    $("infoMasuk").hidden = true;

    try {
        await kirim("/api/login", {
            username: $("username").value,
            password: $("password").value,
            peran: peranMasuk
        });
        window.location.href = "/";
    } catch (error) {
        pesan.textContent = error.message || "Tidak dapat terhubung ke server.";
        pesan.hidden = false;
    }
});

$("formDaftar").addEventListener("submit", async event => {
    event.preventDefault();
    const pesan = $("pesanDaftar");
    pesan.hidden = true;

    if ($("daftarPassword").value !== $("daftarPassword2").value) {
        pesan.textContent = "Password dan ulangi password tidak sama.";
        pesan.hidden = false;
        return;
    }

    try {
        const hasil = await kirim("/api/daftar", {
            peran: peranDaftar,
            nis: $("daftarNis").value,
            nama: $("daftarNama").value,
            kode: $("daftarKode").value,
            username: $("daftarUsername").value,
            password: $("daftarPassword").value
        });

        // Kembali ke form masuk dengan username terisi.
        pilihPeranMasuk(hasil.peran);
        $("username").value = hasil.username;
        $("password").value = "";
        ["daftarNis", "daftarNama", "daftarKode", "daftarUsername",
         "daftarPassword", "daftarPassword2"].forEach(id => { $(id).value = ""; });
        $("infoMasuk").textContent =
            `Akun untuk ${hasil.nama} berhasil dibuat. Silakan masuk.`;
        $("infoMasuk").hidden = false;
        tampilPanel("masuk");
        $("password").focus();
    } catch (error) {
        pesan.textContent = error.message || "Tidak dapat terhubung ke server.";
        pesan.hidden = false;
    }
});

pilihPeranMasuk("siswa");
