let grafikBenchmark = null;
let jumlahDataAktual = 846;

function tampilkanError(pesan) {
  const kotak = document.getElementById("pesan-error");
  kotak.textContent = pesan;
  kotak.classList.remove("tersembunyi");
}

function sembunyikanError() {
  document.getElementById("pesan-error").classList.add("tersembunyi");
}

// 1. Memuat ringkasan dataset dari backend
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

    perbaruiInfoUkuran();
  } catch (err) {
    tampilkanError("Gagal memuat ringkasan: " + err.message);
  }
}

// 2. Membaca dan memvalidasi daftar ukuran input dipisahkan koma
function parseDaftarUkuran(raw) {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return {
      valid: false,
      error: "Ukuran input tidak boleh kosong. Masukkan bilangan bulat (1–10.000) dipisahkan koma."
    };
  }

  const bagian = trimmed.split(",");
  const daftar = [];

  for (let i = 0; i < bagian.length; i++) {
    const token = bagian[i].trim();
    if (token === "") {
      return { valid: false, error: "Terdapat koma ganda atau pemisah tanpa angka pada posisi ke-" + (i + 1) + "." };
    }
    if (token.indexOf(".") !== -1) {
      return { valid: false, error: "Ukuran input ke-" + (i + 1) + " ('" + token + "') tidak boleh berupa angka desimal." };
    }
    if (token.startsWith("-")) {
      return { valid: false, error: "Ukuran input ke-" + (i + 1) + " ('" + token + "') tidak boleh bernilai negatif." };
    }
    if (!/^\d+$/.test(token)) {
      return { valid: false, error: "Ukuran input ke-" + (i + 1) + " ('" + token + "') tidak valid. Gunakan bilangan bulat dipisahkan koma." };
    }

    const nilai = Number(token);
    if (nilai === 0) {
      return { valid: false, error: "Ukuran input ke-" + (i + 1) + " tidak boleh bernilai 0. Batas minimum adalah 1." };
    }
    if (!Number.isSafeInteger(nilai) || nilai > 10000) {
      return { valid: false, error: "Ukuran input ke-" + (i + 1) + " ('" + token + "') melebihi batas maksimal 10.000." };
    }

    daftar.push(nilai);
  }

  daftar.sort(function (a, b) {
    return a - b;
  });

  const unik = [];
  for (let i = 0; i < daftar.length; i++) {
    if (unik.length === 0 || unik[unik.length - 1] !== daftar[i]) {
      unik.push(daftar[i]);
    }
  }

  return { valid: true, daftar: unik };
}

function perbaruiInfoUkuran() {
  const raw = document.getElementById("input-ukuran").value;
  const infoEl = document.getElementById("info-jenis-data");
  const hasil = parseDaftarUkuran(raw);

  if (!hasil.valid) {
    infoEl.className = "info-jenis-data teks-error";
    infoEl.textContent = hasil.error;
    return;
  }

  let jumlahAktual = 0;
  let jumlahSintetis = 0;
  for (let i = 0; i < hasil.daftar.length; i++) {
    if (hasil.daftar[i] <= jumlahDataAktual) {
      jumlahAktual++;
    } else {
      jumlahSintetis++;
    }
  }

  const ringkasanJenis = [];
  if (jumlahAktual > 0) {
    ringkasanJenis.push(jumlahAktual + " Aktual (≤ " + jumlahDataAktual + ")");
  }
  if (jumlahSintetis > 0) {
    ringkasanJenis.push(jumlahSintetis + " Sintetis (> " + jumlahDataAktual + ")");
  }

  infoEl.className = "info-jenis-data";
  infoEl.textContent =
    hasil.daftar.length + " ukuran input terbaca (" + hasil.daftar.join(", ") + ") — " +
    ringkasanJenis.join(", ") + ".";
}

// 3. Mengirim permintaan benchmark ke backend
async function jalankanBenchmark() {
  sembunyikanError();

  const algoritma = document.getElementById("pilihan-algoritma").value;
  const rawInput = document.getElementById("input-ukuran").value;
  const hasilParse = parseDaftarUkuran(rawInput);

  if (!hasilParse.valid) {
    tampilkanError(hasilParse.error);
    return;
  }

  const tombol = document.getElementById("tombol-benchmark");
  const status = document.getElementById("status-benchmark");

  tombol.disabled = true;
  tombol.textContent = "Menjalankan...";
  status.textContent = "Sedang mengukur waktu eksekusi untuk " + hasilParse.daftar.length + " ukuran input...";

  try {
    const respon = await fetch("/api/benchmark", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        algoritma: algoritma,
        inputUkuran: rawInput,
        daftarUkuran: hasilParse.daftar
      })
    });

    const data = await respon.json();
    if (!respon.ok) {
      throw new Error(data.error || "Gagal menjalankan benchmark.");
    }

    if (!Array.isArray(data.hasil) || data.hasil.length === 0) {
      throw new Error("Server tidak mengembalikan hasil pengujian.");
    }

    status.textContent =
      "Benchmark selesai untuk " + data.hasil.length + " ukuran input (satuan " + data.satuan + ").";

    tampilkanTabel(data.hasil, data.algoritma);
    tampilkanGrafik(data.hasil, data.algoritma, data.satuan);
    tampilkanAnalisis(data);
  } catch (err) {
    status.textContent = "Benchmark gagal dijalankan.";
    tampilkanError("Error: " + err.message);
  } finally {
    tombol.disabled = false;
    tombol.textContent = "Jalankan Benchmark";
  }
}

// 4. Menampilkan tabel hasil perbandingan running time
function tampilkanTabel(daftarHasil, algoritma) {
  const tbody = document.getElementById("isi-tabel-benchmark");
  tbody.textContent = "";

  const pakaiIteratif = algoritma === "iteratif" || algoritma === "keduanya";
  const pakaiRekursif = algoritma === "rekursif" || algoritma === "keduanya";

  for (let i = 0; i < daftarHasil.length; i++) {
    const baris = daftarHasil[i];
    const tr = document.createElement("tr");

    const kolom = [
      String(baris.ukuranInput),
      baris.jenisData,
      pakaiIteratif ? Number(baris.waktuIteratif).toFixed(4) : "-",
      pakaiRekursif ? Number(baris.waktuRekursif).toFixed(4) : "-",
      pakaiIteratif ? String(baris.fpbIteratif) : "-",
      pakaiRekursif ? String(baris.fpbRekursif) : "-"
    ];

    for (let k = 0; k < kolom.length; k++) {
      const td = document.createElement("td");
      td.textContent = kolom[k];
      tr.appendChild(td);
    }

    tbody.appendChild(tr);
  }
}

function angkaValidChart(nilai) {
  const num = Number(nilai);
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return Number(num.toFixed(4));
}

// 5. Menampilkan grafik garis (Line Chart) dengan skala X numerik linear
function tampilkanGrafik(daftarHasil, algoritma, satuan) {
  if (grafikBenchmark !== null) {
    grafikBenchmark.destroy();
    grafikBenchmark = null;
  }

  if (typeof Chart === "undefined") {
    throw new Error("Library Chart.js belum termuat. Periksa koneksi internet atau muat ulang halaman.");
  }

  const pesan = document.getElementById("pesan-grafik");
  if (daftarHasil.length === 1) {
    pesan.textContent =
      "Catatan: Grafik tren memerlukan lebih dari satu ukuran input (saat ini hanya n = " +
      daftarHasil[0].ukuranInput + "). Masukkan beberapa ukuran input dipisahkan koma untuk melihat garis tren.";
  } else {
    pesan.textContent =
      "Grafik garis (Line Chart) perbandingan waktu eksekusi pada " + daftarHasil.length +
      " ukuran input dengan skala sumbu X numerik linear (satuan " + satuan + ").";
  }

  const titikIteratif = [];
  const titikRekursif = [];

  for (let i = 0; i < daftarHasil.length; i++) {
    const baris = daftarHasil[i];
    const nVal = Number(baris.ukuranInput);
    if (!Number.isFinite(nVal)) {
      continue;
    }
    titikIteratif.push({ x: nVal, y: angkaValidChart(baris.waktuIteratif) });
    titikRekursif.push({ x: nVal, y: angkaValidChart(baris.waktuRekursif) });
  }

  const datasets = [];
  if (algoritma === "iteratif" || algoritma === "keduanya") {
    datasets.push({
      label: "FPB Iteratif (" + satuan + ")",
      data: titikIteratif,
      borderColor: "#1d4ed8",
      backgroundColor: "rgba(29, 78, 216, 0.15)",
      borderWidth: 2,
      pointRadius: 4,
      pointHoverRadius: 6,
      showLine: true,
      fill: false,
      tension: 0.1
    });
  }
  if (algoritma === "rekursif" || algoritma === "keduanya") {
    datasets.push({
      label: "FPB Rekursif (" + satuan + ")",
      data: titikRekursif,
      borderColor: "#c2410c",
      backgroundColor: "rgba(194, 65, 12, 0.15)",
      borderWidth: 2,
      pointRadius: 4,
      pointHoverRadius: 6,
      showLine: true,
      fill: false,
      tension: 0.1
    });
  }

  grafikBenchmark = new Chart(document.getElementById("grafik-benchmark"), {
    type: "line",
    data: { datasets: datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: "nearest",
        axis: "x",
        intersect: false
      },
      plugins: {
        legend: { display: true, position: "top" },
        tooltip: {
          enabled: true,
          callbacks: {
            title: function (items) {
              if (!items || items.length === 0) {
                return "";
              }
              return "Ukuran Input n = " + items[0].parsed.x;
            },
            label: function (ctx) {
              const yVal = Number.isFinite(ctx.parsed.y) ? ctx.parsed.y.toFixed(4) : "0.0000";
              return ctx.dataset.label + ": " + yVal + " " + satuan;
            }
          }
        }
      },
      scales: {
        x: {
          type: "linear",
          title: { display: true, text: "Ukuran Input (n)" },
          ticks: { precision: 0 }
        },
        y: {
          beginAtZero: true,
          title: { display: true, text: "Waktu Eksekusi (" + satuan + ")" }
        }
      }
    }
  });
}

// 6. Menampilkan analisis dan kesimpulan berdasarkan hasil pengukuran aktual
function tampilkanAnalisis(data) {
  const kotak = document.getElementById("analisis-benchmark");
  kotak.textContent = "";

  const hasil = data.hasil;
  const awal = hasil[0];
  const akhir = hasil[hasil.length - 1];
  const satuan = data.satuan;

  const tambahParagraf = function (teks) {
    const p = document.createElement("p");
    p.textContent = teks;
    kotak.appendChild(p);
  };

  if (data.algoritma === "keduanya") {
    let iterLebihKecil = 0;
    let rekLebihKecil = 0;
    let sama = 0;
    let semuaSama = true;

    for (let i = 0; i < hasil.length; i++) {
      const h = hasil[i];
      if (h.fpbIteratif !== h.fpbRekursif) {
        semuaSama = false;
      }
      if (Math.abs(h.waktuIteratif - h.waktuRekursif) < 1e-9) {
        sama++;
      } else if (h.waktuIteratif < h.waktuRekursif) {
        iterLebihKecil++;
      } else {
        rekLebihKecil++;
      }
    }

    tambahParagraf(
      "Jumlah ukuran input yang diuji: " + hasil.length + " ukuran (dari n = " + awal.ukuranInput +
      " hingga n = " + akhir.ukuranInput + "). Kesesuaian hasil FPB: " +
      (semuaSama ? "seluruh hasil FPB Iteratif dan Rekursif sama (konsisten)." : "ditemukan perbedaan hasil FPB.")
    );

    let kesimpulanTerbesar = "waktu eksekusi keduanya sama pada pengukuran ini";
    if (akhir.waktuIteratif < akhir.waktuRekursif) {
      kesimpulanTerbesar = "algoritma Iteratif memiliki waktu lebih kecil pada pengukuran ini";
    } else if (akhir.waktuRekursif < akhir.waktuIteratif) {
      kesimpulanTerbesar = "algoritma Rekursif memiliki waktu lebih kecil pada pengukuran ini";
    }

    tambahParagraf(
      "Perbandingan waktu eksekusi: Iteratif lebih kecil pada " + iterLebihKecil + " ukuran, " +
      "Rekursif lebih kecil pada " + rekLebihKecil + " ukuran" +
      (sama > 0 ? ", dan sama pada " + sama + " ukuran" : "") + ". " +
      "Pada ukuran terbesar n = " + akhir.ukuranInput + " (" + akhir.jenisData + "), " +
      "Iteratif = " + akhir.waktuIteratif.toFixed(4) + " " + satuan + " dan Rekursif = " +
      akhir.waktuRekursif.toFixed(4) + " " + satuan + " (" + kesimpulanTerbesar + ")."
    );

    if (hasil.length > 1) {
      tambahParagraf(
        "Perubahan waktu eksekusi saat ukuran input bertambah (n = " + awal.ukuranInput + " ke n = " + akhir.ukuranInput + "): " +
        "Iteratif berubah dari " + awal.waktuIteratif.toFixed(4) + " " + satuan + " menjadi " + akhir.waktuIteratif.toFixed(4) + " " + satuan +
        ", sedangkan Rekursif berubah dari " + awal.waktuRekursif.toFixed(4) + " " + satuan + " menjadi " + akhir.waktuRekursif.toFixed(4) + " " + satuan + "."
      );
    }
  } else {
    const labelAlgo = data.algoritma === "iteratif" ? "Iteratif" : "Rekursif";
    const waktuAwal = data.algoritma === "iteratif" ? awal.waktuIteratif : awal.waktuRekursif;
    const waktuAkhir = data.algoritma === "iteratif" ? akhir.waktuIteratif : akhir.waktuRekursif;
    const fpbAkhir = data.algoritma === "iteratif" ? akhir.fpbIteratif : akhir.fpbRekursif;

    tambahParagraf(
      "Jumlah ukuran input yang diuji: " + hasil.length + " ukuran untuk algoritma " + labelAlgo +
      ". Pada n = " + akhir.ukuranInput + " (" + akhir.jenisData + "), hasil FPB = " + fpbAkhir +
      " dengan waktu eksekusi " + waktuAkhir.toFixed(4) + " " + satuan + "."
    );

    if (hasil.length > 1) {
      tambahParagraf(
        "Perubahan waktu eksekusi saat ukuran input bertambah (n = " + awal.ukuranInput + " ke n = " + akhir.ukuranInput + "): " +
        labelAlgo + " berubah dari " + waktuAwal.toFixed(4) + " " + satuan + " menjadi " + waktuAkhir.toFixed(4) + " " + satuan + "."
      );
    }
  }
}

document.addEventListener("DOMContentLoaded", function () {
  muatRingkasan();
  document.getElementById("input-ukuran").addEventListener("input", perbaruiInfoUkuran);
  document.getElementById("tombol-benchmark").addEventListener("click", jalankanBenchmark);
});
