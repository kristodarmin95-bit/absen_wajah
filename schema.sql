PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS siswa (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nis TEXT NOT NULL UNIQUE,
    nama TEXT NOT NULL,
    kelas TEXT NOT NULL,
    foto TEXT,
    dibuat_pada TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS absensi (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    siswa_id INTEGER NOT NULL,
    tanggal TEXT NOT NULL,
    waktu TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Hadir',
    dibuat_pada TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (siswa_id) REFERENCES siswa(id) ON DELETE CASCADE,
    UNIQUE (siswa_id, tanggal)
);

CREATE TABLE IF NOT EXISTS foto_siswa (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    siswa_id INTEGER NOT NULL,
    foto TEXT NOT NULL,
    dibuat_pada TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (siswa_id) REFERENCES siswa(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pengguna (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    peran TEXT NOT NULL CHECK (peran IN ('guru', 'siswa')),
    nama TEXT NOT NULL DEFAULT '',
    siswa_id INTEGER REFERENCES siswa(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pengaturan (
    kunci TEXT PRIMARY KEY,
    nilai TEXT NOT NULL
);
