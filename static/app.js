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
    infoEl.innerHTML =
      '<span class="label-error">Tidak valid</span>' +
      "<span>Masukkan angka antara 1 sampai 10.000.</span>";
  } else if (ukuran <= jumlahDataAktual) {
    infoEl.innerHTML =
      '<span class="label-aktual">Aktual</span>' +
      "<span>Menggunakan " + ukuran + " data interval aktual dari dataset.</span>";
  } else {
    infoEl.innerHTML =
      '<span class="label-sintetis">Sintetis</span>' +
      "<span>Pengulangan urutan " + jumlahDataAktual + " interval aktual (bukan data cuaca baru).</span>";
  }
}

// 1. Mengambil ringkasan dataset dari backend (GET /api/summary)
async function muatRingkasan() {
  try {
    const respon = await fetch("/api/summary");
    const data = await respon.json();

    jumlahDataAktual = data.jumlahInterval;
    document.getElementById("info-file").innerHTML =
      "Dataset sumber: <code>weatherHistory.csv</code> (Kaggle Weather Dataset, variabel utama <code>Temperature (C)</code>) &rarr; file hasil preprocessing: <code>" + data.namaFile + "</code>.";
    document.getElementById("jumlah-interval").textContent = data.jumlahInterval;
    document.getElementById("fpb-iteratif").textContent = data.fpbIteratif;
    document.getElementById("fpb-rekursif").textContent = data.fpbRekursif;
    document.getElementById("status-fpb").textContent = data.hasilSama
      ? "Konsisten dengan FPB Iteratif"
      : "Berbeda dengan FPB Iteratif";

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
  const tombolLengkap = document.getElementById("tombol-benchmark");
  const status = document.getElementById("status-benchmark");

  tombolTunggal.disabled = true;
  tombolLengkap.disabled = true;
  status.textContent = "Sedang mengukur waktu eksekusi di backend Golang...";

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
        ? "Selesai: uji satu ukuran (n = " + ukuran + "), satuan " + data.satuan + "."
        : "Selesai: benchmark lengkap (" + data.hasil.length + " ukuran standar), satuan " + data.satuan + ".";

    tampilkanRingkas(data);
    tampilkanTabel(data.hasil, data.algoritma);
    tampilkanGrafik(data.hasil, data.algoritma, data.mode, data.satuan);
    tampilkanAnalisis(data);
  } catch (err) {
    status.textContent = "Pengujian gagal dijalankan.";
    tampilkanError("Error: " + err.message);
  } finally {
    tombolTunggal.disabled = false;
    tombolLengkap.disabled = false;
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
    teks += "Iteratif = <strong>" + h.waktuIteratif.toFixed(4) + " " + data.satuan + "</strong> (FPB = " + h.fpbIteratif + ")";
  } else if (data.algoritma === "rekursif") {
    teks += "Rekursif = <strong>" + h.waktuRekursif.toFixed(4) + " " + data.satuan + "</strong> (FPB = " + h.fpbRekursif + ")";
  } else {
    teks +=
      "Iteratif = <strong>" + h.waktuIteratif.toFixed(4) + " " + data.satuan + "</strong> (FPB = " + h.fpbIteratif + ") | " +
      "Rekursif = <strong>" + h.waktuRekursif.toFixed(4) + " " + data.satuan + "</strong> (FPB = " + h.fpbRekursif + ")";
  }

  kotak.innerHTML = "<p>" + teks + "</p>";
  kotak.classList.remove("tersembunyi");
}

// 3. Menampilkan hasil ke dalam tabel HTML
function tampilkanTabel(daftarHasil, algoritma) {
  const tbody = document.getElementById("isi-tabel-benchmark");
  tbody.innerHTML = "";

  const pakaiIteratif = algoritma === "iteratif" || algoritma === "keduanya";
  const pakaiRekursif = algoritma === "rekursif" || algoritma === "keduanya";

  for (let i = 0; i < daftarHasil.length; i++) {
    const baris = daftarHasil[i];
    const kelasLabel = baris.jenisData === "Aktual" ? "label-aktual" : "label-sintetis";

    const tr = document.createElement("tr");
    tr.innerHTML =
      "<td>" + baris.ukuranInput + "</td>" +
      '<td><span class="' + kelasLabel + '">' + baris.jenisData + "</span></td>" +
      "<td>" + (pakaiIteratif ? baris.waktuIteratif.toFixed(4) : "-") + "</td>" +
      "<td>" + (pakaiRekursif ? baris.waktuRekursif.toFixed(4) : "-") + "</td>" +
      "<td>" + (pakaiIteratif ? baris.fpbIteratif : "-") + "</td>" +
      "<td>" + (pakaiRekursif ? baris.fpbRekursif : "-") + "</td>";

    tbody.appendChild(tr);
  }
}

// 4. Menampilkan grafik menggunakan Chart.js
function tampilkanGrafik(daftarHasil, algoritma, mode, satuan) {
  document.getElementById("pesan-grafik").textContent =
    "Grafik rata-rata waktu eksekusi (" + satuan + ").";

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
      borderColor: "#2563eb",
      backgroundColor: "rgba(37, 99, 235, 0.25)",
      borderWidth: 2,
      tension: 0.15
    });
  }
  if (algoritma === "rekursif" || algoritma === "keduanya") {
    datasets.push({
      label: "FPB Rekursif (" + satuan + ")",
      data: dataRekursif,
      borderColor: "#d97706",
      backgroundColor: "rgba(217, 119, 6, 0.25)",
      borderWidth: 2,
      tension: 0.15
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
      scales: {
        x: { title: { display: true, text: "Ukuran Input" } },
        y: { beginAtZero: true, title: { display: true, text: "Waktu Eksekusi (" + satuan + ")" } }
      }
    }
  });
}

// 5. Menyusun analisis hasil perbandingan secara objektif dari data pengujian aktual
function tampilkanAnalisis(data) {
  const wadah = document.getElementById("konten-analisis");
  const daftar = data.hasil;
  const satuan = data.satuan;

  if (!daftar || daftar.length === 0) {
    return;
  }

  // A. Ketepatan hasil FPB
  let teksKetepatan = "";
  if (data.algoritma === "keduanya") {
    let semuaSama = true;
    for (let i = 0; i < daftar.length; i++) {
      if (daftar[i].fpbIteratif !== daftar[i].fpbRekursif) {
        semuaSama = false;
        break;
      }
    }
    if (semuaSama) {
      teksKetepatan =
        "Pada seluruh " + daftar.length + " ukuran input yang diuji, algoritma FPB Iteratif dan FPB Rekursif menghasilkan nilai FPB yang sama persis. Hal ini mengonfirmasi kebenaran kedua implementasi.";
    } else {
      teksKetepatan =
        "Ditemukan perbedaan nilai FPB antara iteratif dan rekursif pada sebagian ukuran input. Perlu pemeriksaan ulang algoritma.";
    }
  } else if (data.algoritma === "iteratif") {
    teksKetepatan =
      "Pengujian kali ini hanya menjalankan algoritma FPB Iteratif (FPB pada ukuran terakhir = " +
      daftar[daftar.length - 1].fpbIteratif +
      "). Pilih 'Bandingkan Keduanya' untuk memverifikasi kesamaan hasil dengan versi rekursif.";
  } else {
    teksKetepatan =
      "Pengujian kali ini hanya menjalankan algoritma FPB Rekursif (FPB pada ukuran terakhir = " +
      daftar[daftar.length - 1].fpbRekursif +
      "). Pilih 'Bandingkan Keduanya' untuk memverifikasi kesamaan hasil dengan versi iteratif.";
  }

  // B. Perbandingan waktu eksekusi
  let teksWaktu = "";
  if (data.algoritma === "keduanya") {
    let iterLebihCepat = 0;
    let rekLebihCepat = 0;
    let totalIter = 0;
    let totalRek = 0;

    for (let i = 0; i < daftar.length; i++) {
      totalIter += daftar[i].waktuIteratif;
      totalRek += daftar[i].waktuRekursif;
      if (daftar[i].waktuIteratif < daftar[i].waktuRekursif) {
        iterLebihCepat++;
      } else if (daftar[i].waktuRekursif < daftar[i].waktuIteratif) {
        rekLebihCepat++;
      }
    }

    const barisTerakhir = daftar[daftar.length - 1];
    const selisihTerakhir = Math.abs(barisTerakhir.waktuIteratif - barisTerakhir.waktuRekursif);
    let lebihCepatTerakhir = "bernilai hampir sama";
    if (barisTerakhir.waktuIteratif < barisTerakhir.waktuRekursif) {
      lebihCepatTerakhir = "FPB Iteratif lebih cepat";
    } else if (barisTerakhir.waktuRekursif < barisTerakhir.waktuIteratif) {
      lebihCepatTerakhir = "FPB Rekursif lebih cepat";
    }

    if (daftar.length === 1) {
      teksWaktu =
        "Pada n = " + barisTerakhir.ukuranInput + ", " + lebihCepatTerakhir +
        " dengan selisih " + selisihTerakhir.toFixed(4) + " " + satuan +
        " (Iteratif " + barisTerakhir.waktuIteratif.toFixed(4) + " " + satuan +
        " vs Rekursif " + barisTerakhir.waktuRekursif.toFixed(4) + " " + satuan + "). " +
        "Hasil pengukuran dapat berubah pada pengujian berikutnya karena pengaruh kondisi CPU dan sistem operasi.";
    } else {
      const rataIter = totalIter / daftar.length;
      const rataRek = totalRek / daftar.length;
      const selisihRata = Math.abs(rataIter - rataRek);
      teksWaktu =
        "Dari " + daftar.length + " ukuran input, FPB Iteratif tercatat lebih cepat pada " + iterLebihCepat +
        " ukuran dan FPB Rekursif lebih cepat pada " + rekLebihCepat + " ukuran. " +
        "Rata-rata waktu Iteratif = " + rataIter.toFixed(4) + " " + satuan +
        " dan Rekursif = " + rataRek.toFixed(4) + " " + satuan +
        " (selisih rata-rata " + selisihRata.toFixed(4) + " " + satuan + "). " +
        "Pada ukuran terbesar (n = " + barisTerakhir.ukuranInput + "), " + lebihCepatTerakhir +
        " sebesar " + selisihTerakhir.toFixed(4) + " " + satuan + ". " +
        "Perlu dicatat bahwa hasil waktu eksekusi dapat berubah pada pengujian yang berbeda.";
    }
  } else if (data.algoritma === "iteratif") {
    const barisTerakhir = daftar[daftar.length - 1];
    teksWaktu =
      "Pada pengujian FPB Iteratif saja, waktu eksekusi pada n = " + barisTerakhir.ukuranInput +
      " tercatat " + barisTerakhir.waktuIteratif.toFixed(4) + " " + satuan +
      ". Pilih 'Bandingkan Keduanya' untuk melihat selisih waktu dengan FPB Rekursif. Hasil pengukuran dapat berubah pada pengujian berbeda.";
  } else {
    const barisTerakhir = daftar[daftar.length - 1];
    teksWaktu =
      "Pada pengujian FPB Rekursif saja, waktu eksekusi pada n = " + barisTerakhir.ukuranInput +
      " tercatat " + barisTerakhir.waktuRekursif.toFixed(4) + " " + satuan +
      ". Pilih 'Bandingkan Keduanya' untuk melihat selisih waktu dengan FPB Iteratif. Hasil pengukuran dapat berubah pada pengujian berbeda.";
  }

  // C. Pengaruh ukuran input
  let teksUkuran = "";
  if (daftar.length === 1) {
    const h = daftar[0];
    teksUkuran =
      "Pengujian ini hanya mengukur satu ukuran input yaitu n = " + h.ukuranInput +
      " (data " + h.jenisData + "). Jalankan 'Jalankan Benchmark Lengkap' untuk mengamati tren kenaikan waktu eksekusi dari n = 1 sampai n = 10.000 pada tabel dan grafik garis.";
  } else {
    const awal = daftar[0];
    const akhir = daftar[daftar.length - 1];
    if (data.algoritma === "keduanya") {
      teksUkuran =
        "Saat ukuran input naik dari n = " + awal.ukuranInput + " hingga n = " + akhir.ukuranInput +
        ", waktu eksekusi meningkat dari " + awal.waktuIteratif.toFixed(4) + " " + satuan +
        " menjadi " + akhir.waktuIteratif.toFixed(4) + " " + satuan + " (Iteratif) dan dari " +
        awal.waktuRekursif.toFixed(4) + " " + satuan + " menjadi " + akhir.waktuRekursif.toFixed(4) +
        " " + satuan + " (Rekursif). Berdasarkan tabel dan grafik garis, waktu eksekusi cenderung bertambah seiring meningkatnya jumlah interval yang diproses (sampai 846 data aktual, di atas 846 data sintetis).";
    } else if (data.algoritma === "iteratif") {
      teksUkuran =
        "Pada FPB Iteratif, waktu eksekusi meningkat dari " + awal.waktuIteratif.toFixed(4) + " " + satuan +
        " (n = " + awal.ukuranInput + ") menjadi " + akhir.waktuIteratif.toFixed(4) + " " + satuan +
        " (n = " + akhir.ukuranInput + "). Grafik menunjukkan tren kenaikan waktu seiring bertambahnya ukuran input.";
    } else {
      teksUkuran =
        "Pada FPB Rekursif, waktu eksekusi meningkat dari " + awal.waktuRekursif.toFixed(4) + " " + satuan +
        " (n = " + awal.ukuranInput + ") menjadi " + akhir.waktuRekursif.toFixed(4) + " " + satuan +
        " (n = " + akhir.ukuranInput + "). Grafik menunjukkan tren kenaikan waktu seiring bertambahnya ukuran input.";
    }
  }

  // D. Perbandingan teoretis
  const teksTeori =
    "Secara teoretis, algoritma Euclidean iteratif maupun rekursif memiliki kompleksitas waktu yang sama, yaitu <code>O(log(min(a,b)))</code>. " +
    "Perbedaannya ada pada kompleksitas ruang: FPB Iteratif membutuhkan ruang konstan <code>O(1)</code> karena hanya memperbarui variabel di dalam perulangan, " +
    "sedangkan FPB Rekursif membutuhkan ruang <code>O(log(min(a,b)))</code> karena setiap pemanggilan fungsi rekursif menambah frame baru pada tumpukan memori (<em>call stack</em>) hingga mencapai <em>base case</em>.";

  wadah.innerHTML =
    '<div class="grid-analisis">' +
      '<div class="item-analisis"><h3>A. Ketepatan Hasil</h3><p>' + teksKetepatan + "</p></div>" +
      '<div class="item-analisis"><h3>B. Perbandingan Waktu Eksekusi</h3><p>' + teksWaktu + "</p></div>" +
      '<div class="item-analisis"><h3>C. Pengaruh Ukuran Input</h3><p>' + teksUkuran + "</p></div>" +
      '<div class="item-analisis"><h3>D. Perbandingan Teoretis</h3><p>' + teksTeori + "</p></div>" +
    "</div>";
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
