let grafikBenchmark = null;
let jumlahDataAktual = 846;

// Menampilkan pesan error di bagian atas halaman
function tampilkanError(pesan) {
  const kotak = document.getElementById("pesan-error");
  kotak.textContent = pesan;
  kotak.classList.remove("tersembunyi");
}

// Memperbarui keterangan jenis data (Aktual / Sintetis) saat input diubah
function perbaruiInfoJenisData() {
  const ukuran = parseInt(document.getElementById("input-ukuran").value, 10);
  const infoEl = document.getElementById("info-jenis-data");

  if (isNaN(ukuran) || ukuran < 1 || ukuran > 10000) {
    infoEl.className = "info-jenis-data teks-error";
    infoEl.textContent = "Ukuran input tidak valid. Masukkan angka antara 1 sampai 10.000.";
  } else if (ukuran <= jumlahDataAktual) {
    infoEl.className = "info-jenis-data";
    infoEl.textContent = "Jenis data: Aktual (menggunakan " + ukuran + " data interval aktual).";
  } else {
    infoEl.className = "info-jenis-data";
    infoEl.textContent = "Jenis data: Sintetis (pengulangan urutan " + jumlahDataAktual + " interval aktual, bukan data cuaca baru).";
  }
}

// 1. Mengambil ringkasan dataset dari backend (GET /api/summary)
async function muatRingkasan() {
  try {
    const respon = await fetch("/api/summary");
    if (!respon.ok) {
      throw new Error("Server gagal mengirim ringkasan dataset.");
    }

    const data = await respon.json();
    jumlahDataAktual = data.jumlahInterval;

    document.getElementById("info-file").textContent = data.namaFile;
    document.getElementById("jumlah-interval").textContent = data.jumlahInterval;
    document.getElementById("fpb-iteratif").textContent = data.fpbIteratif;
    document.getElementById("fpb-rekursif").textContent = data.fpbRekursif;

    perbaruiInfoJenisData();
  } catch (err) {
    tampilkanError("Gagal memuat ringkasan: " + err.message);
  }
}

// 2. Mengirim permintaan pengujian ke backend (POST /api/benchmark)
async function jalankanPengujian(mode) {
  document.getElementById("pesan-error").classList.add("tersembunyi");

  const algoritma = document.getElementById("pilihan-algoritma").value;
  const ukuran = parseInt(document.getElementById("input-ukuran").value, 10);

  if (mode === "tunggal" && (isNaN(ukuran) || ukuran < 1 || ukuran > 10000)) {
    tampilkanError("Ukuran input harus berupa angka antara 1 sampai 10000.");
    return;
  }

  const tombolTunggal = document.getElementById("tombol-uji-tunggal");
  const tombolSemua = document.getElementById("tombol-benchmark");
  const status = document.getElementById("status-benchmark");

  tombolTunggal.disabled = true;
  tombolSemua.disabled = true;
  status.textContent = "Sedang mengukur waktu eksekusi...";

  try {
    const respon = await fetch("/api/benchmark", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        algoritma: algoritma,
        ukuranInput: ukuran,
        mode: mode
      })
    });

    const data = await respon.json();
    if (!respon.ok) {
      throw new Error(data.error || "Gagal menjalankan pengujian.");
    }

    status.textContent =
      mode === "tunggal"
        ? "Pengujian selesai untuk ukuran input n = " + ukuran + " (satuan " + data.satuan + ")."
        : "Pengujian semua ukuran input selesai (" + data.hasil.length + " ukuran, satuan " + data.satuan + ").";

    tampilkanRingkas(data);
    tampilkanTabel(data.hasil, data.algoritma);
    tampilkanGrafik(data.hasil, data.algoritma, data.mode, data.satuan);
  } catch (err) {
    status.textContent = "Pengujian gagal dijalankan.";
    tampilkanError("Error: " + err.message);
  } finally {
    tombolTunggal.disabled = false;
    tombolSemua.disabled = false;
  }
}

// Menampilkan ringkasan cepat saat uji satu ukuran
function tampilkanRingkas(data) {
  const kotak = document.getElementById("hasil-ringkas");
  if (data.mode !== "tunggal" || data.hasil.length === 0) {
    kotak.classList.add("tersembunyi");
    return;
  }

  const h = data.hasil[0];
  let teks = "<strong>Hasil n = " + h.ukuranInput + " (" + h.jenisData + "):</strong> ";

  if (data.algoritma === "iteratif") {
    teks += "Iteratif = " + h.waktuIteratif.toFixed(4) + " " + data.satuan + " (FPB = " + h.fpbIteratif + ")";
  } else if (data.algoritma === "rekursif") {
    teks += "Rekursif = " + h.waktuRekursif.toFixed(4) + " " + data.satuan + " (FPB = " + h.fpbRekursif + ")";
  } else {
    teks +=
      "Iteratif = " + h.waktuIteratif.toFixed(4) + " " + data.satuan + " (FPB = " + h.fpbIteratif + ") | " +
      "Rekursif = " + h.waktuRekursif.toFixed(4) + " " + data.satuan + " (FPB = " + h.fpbRekursif + ")";
  }

  kotak.innerHTML = "<p>" + teks + "</p>";
  kotak.classList.remove("tersembunyi");
}

// 3. Menampilkan hasil pengujian ke dalam tabel HTML
function tampilkanTabel(daftarHasil, algoritma) {
  const tbody = document.getElementById("isi-tabel-benchmark");
  tbody.innerHTML = "";

  const pakaiIteratif = algoritma === "iteratif" || algoritma === "keduanya";
  const pakaiRekursif = algoritma === "rekursif" || algoritma === "keduanya";

  for (let i = 0; i < daftarHasil.length; i++) {
    const baris = daftarHasil[i];
    const tr = document.createElement("tr");
    tr.innerHTML =
      "<td>" + baris.ukuranInput + "</td>" +
      "<td>" + baris.jenisData + "</td>" +
      "<td>" + (pakaiIteratif ? baris.waktuIteratif.toFixed(4) : "-") + "</td>" +
      "<td>" + (pakaiRekursif ? baris.waktuRekursif.toFixed(4) : "-") + "</td>" +
      "<td>" + (pakaiIteratif ? baris.fpbIteratif : "-") + "</td>" +
      "<td>" + (pakaiRekursif ? baris.fpbRekursif : "-") + "</td>";

    tbody.appendChild(tr);
  }
}

// 4. Menampilkan grafik perbandingan menggunakan Chart.js
function tampilkanGrafik(daftarHasil, algoritma, mode, satuan) {
  document.getElementById("pesan-grafik").textContent =
    "Perbandingan waktu eksekusi dalam satuan " + satuan + ".";

  const labels = [];
  const dataIteratif = [];
  const dataRekursif = [];

  for (let i = 0; i < daftarHasil.length; i++) {
    labels.push(String(daftarHasil[i].ukuranInput));
    dataIteratif.push(Number(daftarHasil[i].waktuIteratif.toFixed(4)));
    dataRekursif.push(Number(daftarHasil[i].waktuRekursif.toFixed(4)));
  }

  const datasets = [];
  if (algoritma === "iteratif" || algoritma === "keduanya") {
    datasets.push({
      label: "FPB Iteratif (" + satuan + ")",
      data: dataIteratif,
      borderColor: "#1d4ed8",
      backgroundColor: "rgba(29, 78, 216, 0.35)",
      borderWidth: 2,
      tension: 0.1
    });
  }
  if (algoritma === "rekursif" || algoritma === "keduanya") {
    datasets.push({
      label: "FPB Rekursif (" + satuan + ")",
      data: dataRekursif,
      borderColor: "#c2410c",
      backgroundColor: "rgba(194, 65, 12, 0.35)",
      borderWidth: 2,
      tension: 0.1
    });
  }

  if (grafikBenchmark !== null) {
    grafikBenchmark.destroy();
  }

  grafikBenchmark = new Chart(document.getElementById("grafik-benchmark"), {
    type: mode === "tunggal" ? "bar" : "line",
    data: { labels: labels, datasets: datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: true },
        tooltip: { enabled: true }
      },
      scales: {
        x: { title: { display: true, text: "Ukuran Input" } },
        y: { beginAtZero: true, title: { display: true, text: "Waktu Eksekusi (" + satuan + ")" } }
      }
    }
  });
}

// Menjalankan fungsi awal saat halaman selesai dimuat
document.addEventListener("DOMContentLoaded", function () {
  muatRingkasan();

  document.getElementById("input-ukuran").addEventListener("input", perbaruiInfoJenisData);
  document.getElementById("tombol-uji-tunggal").addEventListener("click", function () {
    jalankanPengujian("tunggal");
  });
  document.getElementById("tombol-benchmark").addEventListener("click", function () {
    jalankanPengujian("lengkap");
  });
});
