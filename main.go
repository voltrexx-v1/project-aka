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
	Algoritma    string `json:"algoritma"`
	InputUkuran  string `json:"inputUkuran"`
	DaftarUkuran []int  `json:"daftarUkuran"`
}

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
	Satuan    string                `json:"satuan"`
	Hasil     []HasilBenchmarkBaris `json:"hasil"`
}

const (
	lokasiFileCSV    = "data/interval_antarpuncak.csv"
	ukuranMinimal    = 1
	ukuranMaksimal   = 10000
	maksJumlahUkuran = 200
)

var dataInterval []int
var ringkasanAwal RingkasanData
var penampungHasil int

func gcdIteratif(a, b int) int {
	for b != 0 {
		a, b = b, a%b
	}

	if a < 0 {
		return -a
	}

	return a
}

func gcdRekursif(a, b int) int {
	if b == 0 {
		if a < 0 {
			return -a
		}
		return a
	}

	return gcdRekursif(b, a%b)
}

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

	hasil := make([]int, 0, len(semuaBaris)-1)
	for i := 1; i < len(semuaBaris); i++ {
		angka, err := strconv.Atoi(strings.TrimSpace(semuaBaris[i][indeksKolom]))
		if err != nil {
			return nil, fmt.Errorf("data baris %d bukan angka: %v", i+1, err)
		}
		hasil = append(hasil, angka)
	}

	return hasil, nil
}

func validasiDaftarUkuran(daftar []int) ([]int, error) {
	if len(daftar) == 0 {
		return nil, fmt.Errorf("Ukuran input tidak boleh kosong.")
	}
	if len(daftar) > maksJumlahUkuran {
		return nil, fmt.Errorf("Jumlah ukuran input maksimal %d dalam sekali pengujian.", maksJumlahUkuran)
	}

	salinan := make([]int, len(daftar))
	for i, nilai := range daftar {
		if nilai == 0 {
			return nil, fmt.Errorf("Ukuran input ke-%d tidak boleh bernilai 0. Batas minimum adalah 1.", i+1)
		}
		if nilai < ukuranMinimal {
			return nil, fmt.Errorf("Ukuran input ke-%d (%d) tidak boleh bernilai negatif.", i+1, nilai)
		}
		if nilai > ukuranMaksimal {
			return nil, fmt.Errorf("Ukuran input ke-%d (%d) melebihi batas maksimal 10.000.", i+1, nilai)
		}
		salinan[i] = nilai
	}

	sort.Ints(salinan)

	unik := make([]int, 0, len(salinan))
	for _, nilai := range salinan {
		if len(unik) == 0 || unik[len(unik)-1] != nilai {
			unik = append(unik, nilai)
		}
	}
	return unik, nil
}

func parseDaftarUkuran(raw string) ([]int, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return nil, fmt.Errorf("Ukuran input tidak boleh kosong. Masukkan bilangan bulat (1–10.000) dipisahkan koma.")
	}

	bagian := strings.Split(trimmed, ",")
	if len(bagian) > maksJumlahUkuran {
		return nil, fmt.Errorf("Jumlah ukuran input maksimal %d dalam sekali pengujian.", maksJumlahUkuran)
	}

	daftar := make([]int, 0, len(bagian))
	for i, teks := range bagian {
		token := strings.TrimSpace(teks)
		if token == "" {
			return nil, fmt.Errorf("Terdapat koma ganda atau pemisah tanpa angka pada posisi ke-%d.", i+1)
		}
		if strings.Contains(token, ".") {
			return nil, fmt.Errorf("Ukuran input ke-%d ('%s') tidak boleh berupa angka desimal.", i+1, token)
		}
		if strings.HasPrefix(token, "-") {
			return nil, fmt.Errorf("Ukuran input ke-%d ('%s') tidak boleh bernilai negatif.", i+1, token)
		}

		for j := 0; j < len(token); j++ {
			if token[j] < '0' || token[j] > '9' {
				return nil, fmt.Errorf("Ukuran input ke-%d ('%s') tidak valid. Gunakan bilangan bulat dipisahkan koma.", i+1, token)
			}
		}

		nilai, err := strconv.Atoi(token)
		if err != nil {
			return nil, fmt.Errorf("Ukuran input ke-%d ('%s') melebihi batas maksimal 10.000.", i+1, token)
		}
		daftar = append(daftar, nilai)
	}

	return validasiDaftarUkuran(daftar)
}

func siapkanDataUji(dataAktual []int, ukuran int) ([]int, string) {
	dataUji := make([]int, ukuran)
	jumlahAktual := len(dataAktual)

	if ukuran <= jumlahAktual {
		copy(dataUji, dataAktual[:ukuran])
		return dataUji, "Aktual"
	}

	for i := 0; i < ukuran; i++ {
		dataUji[i] = dataAktual[i%jumlahAktual]
	}
	return dataUji, "Sintetis"
}

func jalankanBenchmark(dataAktual []int, algoritma string, daftarUkuran []int) []HasilBenchmarkBaris {
	daftarHasil := make([]HasilBenchmarkBaris, 0, len(daftarUkuran))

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

func tulisJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(payload)
}

func handleSummary(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		tulisJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "Gunakan metode GET."})
		return
	}

	tulisJSON(w, http.StatusOK, ringkasanAwal)
}

func handleBenchmark(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		tulisJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "Gunakan metode POST."})
		return
	}

	var req RequestBenchmark
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		tulisJSON(w, http.StatusBadRequest, map[string]string{"error": "Format permintaan JSON tidak valid."})
		return
	}

	if req.Algoritma == "" {
		req.Algoritma = "keduanya"
	}
	if req.Algoritma != "iteratif" && req.Algoritma != "rekursif" && req.Algoritma != "keduanya" {
		tulisJSON(w, http.StatusBadRequest, map[string]string{"error": "Pilihan algoritma tidak valid."})
		return
	}

	var daftarUkuran []int
	var err error
	if req.InputUkuran != "" {
		daftarUkuran, err = parseDaftarUkuran(req.InputUkuran)
	} else {
		daftarUkuran, err = validasiDaftarUkuran(req.DaftarUkuran)
	}
	if err != nil {
		tulisJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}

	hasil := jalankanBenchmark(dataInterval, req.Algoritma, daftarUkuran)

	tulisJSON(w, http.StatusOK, ResponseBenchmark{
		Algoritma: req.Algoritma,
		Satuan:    "µs",
		Hasil:     hasil,
	})
}

func tanpaCache(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store, no-cache, must-revalidate")
		next.ServeHTTP(w, r)
	})
}

func main() {
	var err error
	dataInterval, err = bacaIntervalCSV(lokasiFileCSV)
	if err != nil {
		fmt.Println("Error:", err)
		return
	}

	fpbIter := hitungFPBIteratif(dataInterval)
	fpbRek := hitungFPBRekursif(dataInterval)
	ringkasanAwal = RingkasanData{
		NamaFile:       lokasiFileCSV,
		JumlahInterval: len(dataInterval),
		FPBIteratif:    fpbIter,
		FPBRekursif:    fpbRek,
		HasilSama:      fpbIter == fpbRek,
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	alamat := "0.0.0.0:" + port

	fmt.Println("==============================================")
	fmt.Println("AKA Analisis Interval Suhu")
	fmt.Println("Jumlah interval :", ringkasanAwal.JumlahInterval)
	fmt.Println("FPB Iteratif    :", ringkasanAwal.FPBIteratif)
	fmt.Println("FPB Rekursif    :", ringkasanAwal.FPBRekursif)
	fmt.Println("Server aktif di : http://localhost:" + port)
	fmt.Println("==============================================")

	http.HandleFunc("/api/summary", handleSummary)
	http.HandleFunc("/api/benchmark", handleBenchmark)
	http.Handle("/", tanpaCache(http.FileServer(http.Dir("static"))))

	if err := http.ListenAndServe(alamat, nil); err != nil {
		fmt.Println("Gagal menjalankan server:", err)
	}
}
