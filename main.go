package main

import (
	"encoding/csv"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"sort"
	"strconv"
	"strings"
	"time"
)

type RingkasanData struct {
	NamaFile       string `json:"namaFile"`
	JumlahInterval int    `json:"jumlahInterval"`
	FPBIteratif    int    `json:"fpbIteratif"`
	FPBRekursif    int    `json:"fpbRekursif"`
	HasilSama      bool   `json:"hasilSama"`
}

type RequestBenchmark struct {
	Algoritma   string `json:"algoritma"`   // "iteratif", "rekursif", atau "keduanya"
	UkuranInput int    `json:"ukuranInput"` // 1 sampai 10000
	Mode        string `json:"mode"`        // "tunggal" atau "lengkap"
}

// HasilBenchmarkBaris menyimpan hasil pengukuran untuk satu ukuran input.
type HasilBenchmarkBaris struct {
	UkuranInput   int     `json:"ukuranInput"`
	JenisData     string  `json:"jenisData"`
	WaktuIteratif float64 `json:"waktuIteratif"`
	WaktuRekursif float64 `json:"waktuRekursif"`
	FPBIteratif   int     `json:"fpbIteratif"`
	FPBRekursif   int     `json:"fpbRekursif"`
}

type ResponseBenchmark struct {
	Algoritma string                `json:"algoritma"`
	Mode      string                `json:"mode"`
	Satuan    string                `json:"satuan"`
	Hasil     []HasilBenchmarkBaris `json:"hasil"`
}

const lokasiFileCSV = "data/interval_antarpuncak.csv"

var ukuranInputStandar = []int{
	1, 10, 20, 50, 100,
	500, 846, 1000, 5000, 10000,
}

var dataInterval []int
var ringkasanAwal RingkasanData
var penampungHasil int

// gcdIteratif menghitung FPB dua bilangan menggunakan perulangan (Euclidean).
// Kompleksitas Waktu: O(log(min(a,b))), Kompleksitas Ruang: O(1).
func gcdIteratif(a, b int) int {
	for b != 0 {
		a, b = b, a%b
	}

	if a < 0 {
		return -a
	}

	return a
}

// gcdRekursif menghitung FPB dua bilangan menggunakan pemanggilan rekursif.
// Kompleksitas Waktu: O(log(min(a,b))), Kompleksitas Ruang: O(log(min(a,b))).
func gcdRekursif(a, b int) int {
	if b == 0 {
		if a < 0 {
			return -a
		}
		return a
	}

	return gcdRekursif(b, a%b)
}

// hitungFPBIteratif menghitung FPB dari seluruh elemen slice dengan gcdIteratif.
func hitungFPBIteratif(data []int) int {
	if len(data) == 0 {
		return 0
	}

	hasil := gcdIteratif(data[0], 0)
	for i := 1; i < len(data); i++ {
		hasil = gcdIteratif(hasil, data[i])
	}
	return hasil
}

// hitungFPBRekursif menghitung FPB dari seluruh elemen slice dengan gcdRekursif.
func hitungFPBRekursif(data []int) int {
	if len(data) == 0 {
		return 0
	}

	hasil := gcdRekursif(data[0], 0)
	for i := 1; i < len(data); i++ {
		hasil = gcdRekursif(hasil, data[i])
	}
	return hasil
}

func bacaIntervalCSV(namaFile string) ([]int, error) {
	file, err := os.Open(namaFile)
	if err != nil {
		return nil, fmt.Errorf("gagal membuka file %s: %v", namaFile, err)
	}
	defer file.Close()

	reader := csv.NewReader(file)
	semuaBaris, err := reader.ReadAll()
	if err != nil {
		return nil, fmt.Errorf("gagal membaca CSV: %v", err)
	}

	// Mencari posisi kolom "Selisih_hari" pada baris header (baris ke-0).
	indeksKolom := -1
	for i, namaKolom := range semuaBaris[0] {
		if strings.TrimSpace(namaKolom) == "Selisih_hari" {
			indeksKolom = i
			break
		}
	}
	if indeksKolom == -1 {
		return nil, fmt.Errorf("kolom 'Selisih_hari' tidak ditemukan")
	}

	// Ubah setiap nilai interval (baris ke-1 sampai akhir) menjadi angka int.
	var hasil []int
	for i := 1; i < len(semuaBaris); i++ {
		angka, err := strconv.Atoi(strings.TrimSpace(semuaBaris[i][indeksKolom]))
		if err != nil {
			return nil, fmt.Errorf("data baris %d bukan angka: %v", i+1, err)
		}
		hasil = append(hasil, angka)
	}

	return hasil, nil
}

// siapkanDataUji membuat slice sepanjang ukuran yang diminta.
// Input <= 846 memakai data aktual, input > 846 mengulang urutan data aktual (sintetis).
func siapkanDataUji(dataAktual []int, ukuran int) ([]int, string) {
	dataUji := make([]int, ukuran)
	jumlahAktual := len(dataAktual)

	if ukuran <= jumlahAktual {
		for i := 0; i < ukuran; i++ {
			dataUji[i] = dataAktual[i]
		}
		return dataUji, "Aktual"
	}

	for i := 0; i < ukuran; i++ {
		dataUji[i] = dataAktual[i%jumlahAktual]
	}
	return dataUji, "Sintetis"
}

// jalankanBenchmark mengukur waktu eksekusi rata-rata (dalam mikrodetik)
func jalankanBenchmark(dataAktual []int, algoritma string, daftarUkuran []int) []HasilBenchmarkBaris {
	var daftarHasil []HasilBenchmarkBaris

	ujiIteratif := algoritma == "iteratif" || algoritma == "keduanya"
	ujiRekursif := algoritma == "rekursif" || algoritma == "keduanya"
	const jumlahRonde = 10

	for _, ukuran := range daftarUkuran {
		dataUji, jenisData := siapkanDataUji(dataAktual, ukuran)

		ulangPerRonde := 1000
		if ukuran <= 10 {
			ulangPerRonde = 300000
		} else if ukuran <= 100 {
			ulangPerRonde = 30000
		} else if ukuran <= 1000 {
			ulangPerRonde = 3000
		}

		for w := 0; w < 3; w++ {
			if ujiIteratif {
				penampungHasil = hitungFPBIteratif(dataUji)
			}
			if ujiRekursif {
				penampungHasil = hitungFPBRekursif(dataUji)
			}
		}

		var totalNsIteratif int64
		var totalNsRekursif int64
		fpbIteratif := 0
		fpbRekursif := 0

		for ronde := 0; ronde < jumlahRonde; ronde++ {
			if ronde%2 == 0 {
				if ujiIteratif {
					mulai := time.Now()
					for i := 0; i < ulangPerRonde; i++ {
						fpbIteratif = hitungFPBIteratif(dataUji)
					}
					totalNsIteratif += time.Since(mulai).Nanoseconds()
					penampungHasil = fpbIteratif
				}
				if ujiRekursif {
					mulai := time.Now()
					for i := 0; i < ulangPerRonde; i++ {
						fpbRekursif = hitungFPBRekursif(dataUji)
					}
					totalNsRekursif += time.Since(mulai).Nanoseconds()
					penampungHasil = fpbRekursif
				}
			} else {
				if ujiRekursif {
					mulai := time.Now()
					for i := 0; i < ulangPerRonde; i++ {
						fpbRekursif = hitungFPBRekursif(dataUji)
					}
					totalNsRekursif += time.Since(mulai).Nanoseconds()
					penampungHasil = fpbRekursif
				}
				if ujiIteratif {
					mulai := time.Now()
					for i := 0; i < ulangPerRonde; i++ {
						fpbIteratif = hitungFPBIteratif(dataUji)
					}
					totalNsIteratif += time.Since(mulai).Nanoseconds()
					penampungHasil = fpbIteratif
				}
			}
		}

		totalUlang := float64(jumlahRonde * ulangPerRonde)
		waktuIteratif := 0.0
		waktuRekursif := 0.0
		if ujiIteratif {
			waktuIteratif = float64(totalNsIteratif) / 1000.0 / totalUlang
		}
		if ujiRekursif {
			waktuRekursif = float64(totalNsRekursif) / 1000.0 / totalUlang
		}

		daftarHasil = append(daftarHasil, HasilBenchmarkBaris{
			UkuranInput:   ukuran,
			JenisData:     jenisData,
			WaktuIteratif: waktuIteratif,
			WaktuRekursif: waktuRekursif,
			FPBIteratif:   fpbIteratif,
			FPBRekursif:   fpbRekursif,
		})
	}

	return daftarHasil
}

// handleSummary mengirim ringkasan dataset dan FPB (GET /api/summary).
func handleSummary(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "Gunakan metode GET", http.StatusMethodNotAllowed)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(ringkasanAwal)
}

// handleBenchmark menjalankan pengujian sesuai pilihan pengguna (POST /api/benchmark).
func handleBenchmark(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Gunakan metode POST", http.StatusMethodNotAllowed)
		return
	}

	req := RequestBenchmark{
		Algoritma:   "keduanya",
		UkuranInput: len(dataInterval),
		Mode:        "lengkap",
	}
	json.NewDecoder(r.Body).Decode(&req)

	if req.Algoritma != "iteratif" && req.Algoritma != "rekursif" && req.Algoritma != "keduanya" {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "Pilihan algoritma tidak valid."})
		return
	}

	// Validasi batas ukuran input (1 sampai 10000) untuk mode tunggal maupun lengkap
	if req.UkuranInput < 1 || req.UkuranInput > 10000 {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "Ukuran input harus antara 1 sampai 10000."})
		return
	}

	var daftarUkuran []int
	if req.Mode == "tunggal" {
		daftarUkuran = []int{req.UkuranInput}
	} else {
		// Salin daftar ukuran standar agar tidak berubah secara permanen
		daftarUkuran = make([]int, len(ukuranInputStandar))
		copy(daftarUkuran, ukuranInputStandar)

		// Periksa apakah ukuran khusus sudah ada dalam daftar standar
		sudahAda := false
		for i := 0; i < len(daftarUkuran); i++ {
			if daftarUkuran[i] == req.UkuranInput {
				sudahAda = true
				break
			}
		}

		// Jika belum ada, tambahkan ukuran khusus lalu urutkan dari kecil ke besar
		if !sudahAda {
			daftarUkuran = append(daftarUkuran, req.UkuranInput)
			sort.Ints(daftarUkuran)
		}
	}

	hasil := jalankanBenchmark(dataInterval, req.Algoritma, daftarUkuran)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(ResponseBenchmark{
		Algoritma: req.Algoritma,
		Mode:      req.Mode,
		Satuan:    "µs",
		Hasil:     hasil,
	})
}

func main() {
	// Membaca seluruh interval dari file CSV
	var err error
	dataInterval, err = bacaIntervalCSV(lokasiFileCSV)
	if err != nil {
		fmt.Println("Error:", err)
		return
	}

	// Menghitung FPB satu kali saat program dimulai
	fpbIter := hitungFPBIteratif(dataInterval)
	fpbRek := hitungFPBRekursif(dataInterval)
	ringkasanAwal = RingkasanData{
		NamaFile:       lokasiFileCSV,
		JumlahInterval: len(dataInterval),
		FPBIteratif:    fpbIter,
		FPBRekursif:    fpbRek,
		HasilSama:      fpbIter == fpbRek,
	}

	// Baca port dari environment variable PORT (untuk Render), default 8080 saat lokal
	port := os.Getenv("PORT")
	modeLokal := false
	if port == "" {
		port = "8080"
		modeLokal = true
	}

	alamat := "0.0.0.0:" + port

	fmt.Println("==============================================")
	fmt.Println("Analisis Interval Antarpuncak Suhu Harian")
	fmt.Println("Jumlah interval :", ringkasanAwal.JumlahInterval)
	fmt.Println("FPB Iteratif    :", ringkasanAwal.FPBIteratif)
	fmt.Println("FPB Rekursif    :", ringkasanAwal.FPBRekursif)
	fmt.Println("Server aktif di :", alamat)
	if modeLokal {
		fmt.Println("Akses lokal     : http://localhost:" + port)
	}
	fmt.Println("==============================================")

	http.HandleFunc("/api/summary", handleSummary)
	http.HandleFunc("/api/benchmark", handleBenchmark)
	http.Handle("/", http.FileServer(http.Dir("static")))

	err = http.ListenAndServe(alamat, nil)
	if err != nil {
		fmt.Println("Gagal menjalankan server:", err)
	}
}
