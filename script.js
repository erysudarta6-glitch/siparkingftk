/**
 * ============================================================================
 * SIPARKIR FTK - Sistem Informasi Ketersediaan Parkir FTK
 * Logika Utama, Manajemen State, LocalStorage & Sinkronisasi Real-Time
 * ============================================================================
 */

const STORAGE_KEY = 'siparkir_ftk_data_v1';
const AUTH_KEY = 'siparkir_ftk_officer_logged_in';

// Data awal (Default) sesuai spesifikasi FTK & Link Google Maps
const DEFAULT_DATA = {
  gateOpen: true, // true = BUKA, false = TUTUP
  lastUpdated: formatWaktuSekarang(),
  zones: [
    {
      id: 'motor-lapangan',
      name: 'PARKIR MOTOR (LAPANGAN FTK)',
      shortLocation: 'Lapangan FTK',
      type: 'motor',
      capacity: 80,
      occupied: 32, // Slot terisi awal -> sisa 48 slot kosong (60% -> TERSEDIA)
      updatedBy: 'Satpam FTK',
      description: 'Area parkir utama kendaraan roda dua mahasiswa dan dosen di Lapangan FTK.',
      mapsUrl: 'https://maps.app.goo.gl/R35QTqkGfeuSzjFy7?g_st=ic',
      embedUrl: 'https://maps.google.com/maps?q=Fakultas+Teknik+dan+Kejuruan+Undiksha+Lapangan&t=k&z=18&output=embed'
    },
    {
      id: 'mobil-dekanat',
      name: 'PARKIR MOBIL (DEPAN GEDUNG DEKANAT FTK)',
      shortLocation: 'Depan Gedung Dekanat FTK',
      type: 'mobil',
      capacity: 25,
      occupied: 20, // Slot terisi awal -> sisa 5 slot kosong (20% -> HAMPIR PENUH)
      updatedBy: 'Satpam FTK',
      description: 'Area parkir kendaraan roda empat di halaman depan Gedung Dekanat FTK.',
      mapsUrl: 'https://maps.app.goo.gl/35Fd8r82b1HjDaRV6?g_st=ic',
      embedUrl: 'https://maps.google.com/maps?q=Dekanat+Fakultas+Teknik+dan+Kejuruan+Undiksha&t=k&z=18&output=embed'
    }
  ],
  history: [
    {
      time: formatWaktuSekarang(),
      action: 'Inisialisasi Sistem',
      type: 'Sistem',
      location: 'Semua Zona FTK',
      remaining: '-',
      officer: 'System'
    }
  ]
};

// State aplikasi aktif (deklarasikan dulu sebelum dipanggil)
let appState = null;
let currentFilter = 'all';

/**
 * Memuat data dari LocalStorage atau menggunakan DEFAULT_DATA jika belum ada
 */
function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      // Pastikan mapsUrl dan embedUrl tetap terisi meski memakai data LocalStorage lama
      if (parsed.zones) {
        parsed.zones = parsed.zones.map(z => {
          const defZone = DEFAULT_DATA.zones.find(d => d.id === z.id);
          return {
            ...z,
            mapsUrl: z.mapsUrl || (defZone ? defZone.mapsUrl : ''),
            embedUrl: z.embedUrl || (defZone ? defZone.embedUrl : '')
          };
        });
      }
      return parsed;
    }
  } catch (e) {
    console.error('Gagal membaca LocalStorage:', e);
  }
  const initialData = JSON.parse(JSON.stringify(DEFAULT_DATA));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(initialData));
  return initialData;
}

// Isi nilai appState setelah fungsi siap
appState = loadState();

/**
 * Menyimpan data ke LocalStorage dan memperbarui seluruh tampilan
 */
function saveState(newState = appState) {
  appState = newState;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
  renderAll();
}

/**
 * Format waktu lokal Indonesia (HH:MM:SS - DD/MM/YYYY)
 */
function formatWaktuSekarang() {
  const now = new Date();
  const jam = String(now.getHours()).padStart(2, '0');
  const menit = String(now.getMinutes()).padStart(2, '0');
  const detik = String(now.getSeconds()).padStart(2, '0');
  const tgl = String(now.getDate()).padStart(2, '0');
  const bln = String(now.getMonth() + 1).padStart(2, '0');
  const thn = now.getFullYear();
  return `${jam}:${menit}:${detik} (${tgl}/${bln}/${thn})`;
}

/**
 * Menghitung status parkir berdasarkan persentase slot kosong:
 * - Slot kosong > 30% -> TERSEDIA (Hijau)
 * - Slot kosong 1% - 30% -> HAMPIR PENUH (Oranye)
 * - Slot kosong 0 -> PENUH (Merah)
 */
function getZoneStatusInfo(zone) {
  const empty = Math.max(0, zone.capacity - zone.occupied);
  const emptyPercent = zone.capacity > 0 ? (empty / zone.capacity) * 100 : 0;

  if (empty === 0) {
    return {
      empty,
      emptyPercent: 0,
      label: 'PENUH',
      badgeClass: 'badge-full',
      cardClass: 'status-full',
      textClass: 'text-red',
      fillClass: 'fill-red'
    };
  } else if (emptyPercent <= 30) {
    return {
      empty,
      emptyPercent: Math.round(emptyPercent),
      label: 'HAMPIR PENUH',
      badgeClass: 'badge-warning',
      cardClass: 'status-warning',
      textClass: 'text-orange',
      fillClass: 'fill-orange'
    };
  } else {
    return {
      empty,
      emptyPercent: Math.round(emptyPercent),
      label: 'TERSEDIA',
      badgeClass: 'badge-available',
      cardClass: 'status-available',
      textClass: 'text-green',
      fillClass: 'fill-green'
    };
  }
}

/**
 * ============================================================================
 * FUNGSI RENDER UI (BERANDA, LOKASI, PETUGAS, RIWAYAT)
 * ============================================================================
 */
function renderAll() {
  renderGateAndHeader();
  renderSummaryCards();
  renderZoneCards();
  renderLocationPage();
  renderOfficerPanel();
  renderHistoryTables();
}

function renderGateAndHeader() {
  const gateBar = document.getElementById('gateStatusBar');
  const gateText = document.getElementById('gateStatusText');
  const lastUpdatedEl = document.getElementById('lastUpdatedTime');

  if (appState.gateOpen) {
    gateBar.classList.remove('closed');
    gateText.textContent = 'BUKA';
  } else {
    gateBar.classList.add('closed');
    gateText.textContent = 'TUTUP';
  }

  lastUpdatedEl.textContent = appState.lastUpdated;
}

function renderSummaryCards() {
  const motorZones = appState.zones.filter(z => z.type === 'motor');
  const mobilZones = appState.zones.filter(z => z.type === 'mobil');

  // Hitung total motor
  const motorCap = motorZones.reduce((acc, z) => acc + z.capacity, 0);
  const motorOcc = motorZones.reduce((acc, z) => acc + z.occupied, 0);
  const motorEmpty = Math.max(0, motorCap - motorOcc);
  const motorPct = motorCap > 0 ? Math.round((motorEmpty / motorCap) * 100) : 0;
  const motorActiveCount = motorZones.filter(z => (z.capacity - z.occupied) > 0).length;

  // Hitung total mobil
  const mobilCap = mobilZones.reduce((acc, z) => acc + z.capacity, 0);
  const mobilOcc = mobilZones.reduce((acc, z) => acc + z.occupied, 0);
  const mobilEmpty = Math.max(0, mobilCap - mobilOcc);
  const mobilPct = mobilCap > 0 ? Math.round((mobilEmpty / mobilCap) * 100) : 0;
  const mobilActiveCount = mobilZones.filter(z => (z.capacity - z.occupied) > 0).length;

  // Update DOM Motor
  document.getElementById('motorEmptyTotal').textContent = motorEmpty;
  document.getElementById('motorActiveZones').textContent = `${motorActiveCount} ZONA AKTIF`;
  document.getElementById('ringMotor').style.setProperty('--pct', motorPct);
  document.getElementById('pctMotorText').textContent = `${motorPct}%`;

  // Update DOM Mobil
  document.getElementById('mobilEmptyTotal').textContent = mobilEmpty;
  document.getElementById('mobilActiveZones').textContent = `${mobilActiveCount} ZONA TERSEDIA`;
  document.getElementById('ringMobil').style.setProperty('--pct', mobilPct);
  document.getElementById('pctMobilText').textContent = `${mobilPct}%`;
}

function renderZoneCards() {
  const container = document.getElementById('zoneListContainer');
  const filteredZones = appState.zones.filter(zone => {
    if (currentFilter === 'all') return true;
    return zone.type === currentFilter;
  });

  container.innerHTML = filteredZones.map(zone => {
    const info = getZoneStatusInfo(zone);
    const occupiedPct = zone.capacity > 0 ? Math.min(100, Math.round((zone.occupied / zone.capacity) * 100)) : 0;

    return `
      <article class="zone-card ${info.cardClass}">
        <div class="zone-card-top">
          <div>
            <div class="badge-row">
              <span class="status-badge ${info.badgeClass}">${info.label}</span>
              <span class="vehicle-type-tag">${zone.type === 'motor' ? 'MOTOR' : 'MOBIL'}</span>
            </div>
            <h3 class="zone-title">${zone.name}</h3>
            <p class="zone-sub-info">Terisi: <strong>${zone.occupied}</strong> kendaraan • Kosong: <strong>${info.empty}</strong> slot</p>
          </div>
          <div class="zone-slot-counter">
            <span class="slot-available-num ${info.textClass}">${info.empty}</span>
            <span class="slot-capacity-num">/ ${zone.capacity} SLOT</span>
          </div>
        </div>

        <!-- Progress bar menunjukkan tingkat keterisian parkir -->
        <div class="progress-track" title="Keterisian: ${occupiedPct}%">
          <div class="progress-fill ${info.fillClass}" style="width: ${occupiedPct}%"></div>
        </div>

        <div class="zone-card-bottom">
          <div class="updated-by">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
            </svg>
            <span>Diperbarui oleh ${zone.updatedBy}</span>
          </div>
          <button class="btn-location" onclick="openLocationModal('${zone.id}')">
            LIHAT LOKASI &rarr;
          </button>
        </div>
      </article>
    `;
  }).join('');
}

function renderLocationPage() {
  const motorZone = appState.zones.find(z => z.id === 'motor-lapangan');
  const mobilZone = appState.zones.find(z => z.id === 'mobil-dekanat');

  if (motorZone) {
    const mInfo = getZoneStatusInfo(motorZone);
    document.getElementById('mapMotorInfo').textContent = `Kosong: ${mInfo.empty} / ${motorZone.capacity} Slot (${mInfo.label})`;
  }
  if (mobilZone) {
    const cInfo = getZoneStatusInfo(mobilZone);
    document.getElementById('mapMobilInfo').textContent = `Kosong: ${cInfo.empty} / ${mobilZone.capacity} Slot (${cInfo.label})`;
  }

  const detailsContainer = document.getElementById('locationDetailsContainer');
  detailsContainer.innerHTML = appState.zones.map(zone => {
    const info = getZoneStatusInfo(zone);
    return `
      <div class="control-card">
        <div class="badge-row">
          <span class="status-badge ${info.badgeClass}">${info.label}</span>
          <span class="vehicle-type-tag">${zone.type.toUpperCase()}</span>
        </div>
        <h3>${zone.shortLocation}</h3>
        <p class="card-desc">${zone.description}</p>
        <ul class="modal-detail-list">
          <li><span>Kapasitas Maksimal</span><strong>${zone.capacity} Kendaraan</strong></li>
          <li><span>Kendaraan Terparkir</span><strong>${zone.occupied} Kendaraan</strong></li>
          <li><span>Slot Kosong Tersedia</span><strong class="${info.textClass}">${info.empty} Slot</strong></li>
        </ul>
        <a href="${zone.mapsUrl}" target="_blank" rel="noopener noreferrer"
           style="display:block;text-align:center;background:#2563eb;color:#ffffff;font-weight:700;font-size:0.82rem;padding:11px;border-radius:8px;text-decoration:none;margin-top:14px;">
           📍 BUKA TITIK LOKASI DI GOOGLE MAPS
        </a>
      </div>
    `;
  }).join('');
}

function renderOfficerPanel() {
  const isLoggedIn = sessionStorage.getItem(AUTH_KEY) === 'true';
  const loginPanel = document.getElementById('officerLoginPanel');
  const dashPanel = document.getElementById('officerDashboardPanel');

  loginPanel.hidden = isLoggedIn;
  dashPanel.hidden = !isLoggedIn;

  if (!isLoggedIn) return;

  const motorZone = appState.zones.find(z => z.id === 'motor-lapangan');
  const mobilZone = appState.zones.find(z => z.id === 'mobil-dekanat');

  document.getElementById('officerMotorParked').textContent = `${motorZone.occupied} / ${motorZone.capacity}`;
  document.getElementById('officerMobilParked').textContent = `${mobilZone.occupied} / ${mobilZone.capacity}`;
  document.getElementById('officerTotalParked').textContent = `${motorZone.occupied + mobilZone.occupied} Kendaraan`;

  // Status Gerbang di Dashboard Petugas
  const gateLabel = document.getElementById('officerGateLabel');
  const btnToggleGate = document.getElementById('btnToggleGate');
  if (appState.gateOpen) {
    gateLabel.textContent = 'GERBANG BUKA';
    gateLabel.className = 'gate-label-open';
    btnToggleGate.textContent = 'UBAH KE TUTUP';
  } else {
    gateLabel.textContent = 'GERBANG TUTUP';
    gateLabel.className = 'gate-label-closed';
    btnToggleGate.textContent = 'UBAH KE BUKA';
  }

  // Isi nilai input kapasitas
  document.getElementById('capMotorInput').value = motorZone.capacity;
  document.getElementById('capMobilInput').value = mobilZone.capacity;
}

function renderHistoryTables() {
  const recentTbody = document.getElementById('officerRecentLogs');
  const fullTbody = document.getElementById('fullHistoryTableBody');

  const fullRowsHtml = appState.history.map(item => {
    const isMasuk = item.action.includes('Masuk');
    const isKeluar = item.action.includes('Keluar');
    const badgeClass = isMasuk ? 'log-badge-in' : (isKeluar ? 'log-badge-out' : '');

    return `
      <tr>
        <td>${item.time}</td>
        <td><span class="${badgeClass}">${item.action}</span></td>
        <td>${item.type}</td>
        <td>${item.location}</td>
        <td><strong>${item.remaining}</strong></td>
        <td>${item.officer || 'Satpam FTK'}</td>
      </tr>
    `;
  }).join('');

  if (recentTbody) {
    recentTbody.innerHTML = appState.history.slice(0, 5).map(item => `
      <tr>
        <td>${item.time.split(' ')[0]}</td>
        <td>${item.action}</td>
        <td>${item.type}</td>
        <td>${item.location}</td>
        <td><strong>${item.remaining}</strong></td>
      </tr>
    `).join('');
  }

  if (fullTbody) {
    fullTbody.innerHTML = fullRowsHtml || `<tr><td colspan="6" style="text-align:center;color:#94a3b8;">Belum ada riwayat aktivitas.</td></tr>`;
  }
}

/**
 * ============================================================================
 * LOGIKA INTERAKSI PETUGAS & KONTROL PARKIR
 * ============================================================================
 */
function showFeedback(message) {
  const toast = document.getElementById('officerFeedback');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 3500);
}

function addHistoryLog(action, type, location, remaining) {
  appState.history.unshift({
    time: formatWaktuSekarang(),
    action,
    type,
    location,
    remaining,
    officer: 'Satpam FTK'
  });
  // Batasi maksimal 100 riwayat tersimpan
  if (appState.history.length > 100) {
    appState.history.pop();
  }
}

// Sinkronisasi pilihan jenis kendaraan dengan lokasi parkir otomatis
document.getElementById('selectVehicleType').addEventListener('change', (e) => {
  const locSelect = document.getElementById('selectParkingLocation');
  locSelect.value = e.target.value === 'motor' ? 'motor-lapangan' : 'mobil-dekanat';
});

document.getElementById('selectParkingLocation').addEventListener('change', (e) => {
  const typeSelect = document.getElementById('selectVehicleType');
  typeSelect.value = e.target.value === 'motor-lapangan' ? 'motor' : 'mobil';
});

// Tombol TAMBAH KENDARAAN MASUK (Slot kosong berkurang 1 / occupied bertambah 1)
document.getElementById('btnVehicleIn').addEventListener('click', () => {
  const zoneId = document.getElementById('selectParkingLocation').value;
  const zone = appState.zones.find(z => z.id === zoneId);
  if (!zone) return;

  if (!appState.gateOpen) {
    showFeedback('Peringatan: Gerbang FTK sedang TUTUP! Buka gerbang terlebih dahulu.');
    return;
  }

  if (zone.occupied >= zone.capacity) {
    showFeedback(`Gagal! ${zone.shortLocation} sudah PENUH (${zone.capacity}/${zone.capacity}).`);
    return;
  }

  zone.occupied += 1;
  zone.updatedBy = 'Satpam FTK';
  appState.lastUpdated = formatWaktuSekarang();

  const remaining = zone.capacity - zone.occupied;
  addHistoryLog('Kendaraan Masuk', zone.type.toUpperCase(), zone.shortLocation, `${remaining} / ${zone.capacity}`);
  saveState();
  showFeedback(`1 ${zone.type} masuk ke ${zone.shortLocation}. Sisa slot kosong: ${remaining}.`);
});

// Tombol KENDARAAN KELUAR (Slot kosong bertambah 1 / occupied berkurang 1)
document.getElementById('btnVehicleOut').addEventListener('click', () => {
  const zoneId = document.getElementById('selectParkingLocation').value;
  const zone = appState.zones.find(z => z.id === zoneId);
  if (!zone) return;

  if (zone.occupied <= 0) {
    showFeedback(`Tidak ada kendaraan terparkir di ${zone.shortLocation} (Slot sudah kosong 100%).`);
    return;
  }

  zone.occupied -= 1;
  zone.updatedBy = 'Satpam FTK';
  appState.lastUpdated = formatWaktuSekarang();

  const remaining = zone.capacity - zone.occupied;
  addHistoryLog('Kendaraan Keluar', zone.type.toUpperCase(), zone.shortLocation, `${remaining} / ${zone.capacity}`);
  saveState();
  showFeedback(`1 ${zone.type} keluar dari ${zone.shortLocation}. Sisa slot kosong: ${remaining}.`);
});

// Ubah Status Gerbang (BUKA / TUTUP)
document.getElementById('btnToggleGate').addEventListener('click', () => {
  appState.gateOpen = !appState.gateOpen;
  appState.lastUpdated = formatWaktuSekarang();
  const statusText = appState.gateOpen ? 'BUKA' : 'TUTUP';

  addHistoryLog(`Gerbang Diubah: ${statusText}`, '-', 'Gerbang Utama FTK', '-');
  saveState();
  showFeedback(`Status Gerbang FTK berhasil diubah menjadi ${statusText}.`);
});

// Simpan Perubahan Kapasitas Motor
document.getElementById('btnSaveCapMotor').addEventListener('click', () => {
  const newCap = parseInt(document.getElementById('capMotorInput').value, 10);
  const zone = appState.zones.find(z => z.id === 'motor-lapangan');

  if (isNaN(newCap) || newCap < 1) {
    showFeedback('Kapasitas harus berupa angka minimal 1.');
    return;
  }

  zone.capacity = newCap;
  // Pastikan kendaraan terparkir tidak melebihi kapasitas baru
  if (zone.occupied > newCap) {
    zone.occupied = newCap;
  }
  appState.lastUpdated = formatWaktuSekarang();
  addHistoryLog(`Ubah Kapasitas (${newCap})`, 'MOTOR', zone.shortLocation, `${zone.capacity - zone.occupied} / ${newCap}`);
  saveState();
  showFeedback(`Kapasitas Parkir Motor diperbarui menjadi ${newCap} slot.`);
});

// Simpan Perubahan Kapasitas Mobil
document.getElementById('btnSaveCapMobil').addEventListener('click', () => {
  const newCap = parseInt(document.getElementById('capMobilInput').value, 10);
  const zone = appState.zones.find(z => z.id === 'mobil-dekanat');

  if (isNaN(newCap) || newCap < 1) {
    showFeedback('Kapasitas harus berupa angka minimal 1.');
    return;
  }

  zone.capacity = newCap;
  if (zone.occupied > newCap) {
    zone.occupied = newCap;
  }
  appState.lastUpdated = formatWaktuSekarang();
  addHistoryLog(`Ubah Kapasitas (${newCap})`, 'MOBIL', zone.shortLocation, `${zone.capacity - zone.occupied} / ${newCap}`);
  saveState();
  showFeedback(`Kapasitas Parkir Mobil diperbarui menjadi ${newCap} slot.`);
});

// Reset Data ke Awal
document.getElementById('btnResetDefault').addEventListener('click', () => {
  if (confirm('Kembalikan seluruh data kapasitas dan slot parkir ke pengaturan awal?')) {
    const fresh = JSON.parse(JSON.stringify(DEFAULT_DATA));
    fresh.lastUpdated = formatWaktuSekarang();
    fresh.history[0].time = fresh.lastUpdated;
    saveState(fresh);
    showFeedback('Data berhasil di-reset ke pengaturan awal.');
  }
});

// Hapus Riwayat
document.getElementById('btnClearHistory').addEventListener('click', () => {
  if (confirm('Hapus semua catatan riwayat masuk/keluar?')) {
    appState.history = [];
    saveState();
  }
});

/**
 * ============================================================================
 * AUTENTIKASI LOGIN PETUGAS
 * ============================================================================
 */
document.getElementById('loginForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const user = document.getElementById('usernameInput').value.trim();
  const pass = document.getElementById('passwordInput').value.trim();
  const errEl = document.getElementById('loginErrorMsg');

  // Kredensial Petugas FTK
  if (user === 'admin' && pass === 'ftk2026') {
    sessionStorage.setItem(AUTH_KEY, 'true');
    errEl.hidden = true;
    document.getElementById('loginForm').reset();
    renderOfficerPanel();
  } else {
    errEl.hidden = false;
  }
});

document.getElementById('logoutBtn').addEventListener('click', () => {
  sessionStorage.removeItem(AUTH_KEY);
  renderOfficerPanel();
});

/**
 * ============================================================================
 * NAVIGASI HALAMAN, TAB FILTER & MODAL DETAIL LOKASI + GOOGLE MAPS
 * ============================================================================
 */
function switchView(targetView) {
  // Update section aktif
  document.querySelectorAll('.view-section').forEach(sec => {
    sec.classList.toggle('active', sec.id === `view-${targetView}`);
  });

  // Update tombol navigasi desktop & mobile
  document.querySelectorAll('.nav-btn, .bottom-nav-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.target === targetView);
  });

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Event listener untuk semua tombol navigasi
document.querySelectorAll('[data-target]').forEach(btn => {
  btn.addEventListener('click', () => {
    switchView(btn.dataset.target);
  });
});

document.getElementById('headerProfileBtn').addEventListener('click', () => {
  switchView('petugas');
});

// Event listener Tab Filter (SEMUA, MOTOR, MOBIL)
document.querySelectorAll('.tab-btn').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    currentFilter = tab.dataset.filter;
    renderZoneCards();
  });
});

// Modal Detail Lokasi saat tombol "LIHAT LOKASI" diklik
function openLocationModal(zoneId) {
  const zone = appState.zones.find(z => z.id === zoneId);
  if (!zone) return;

  const info = getZoneStatusInfo(zone);
  const mapEmbed = zone.embedUrl || 'https://maps.google.com/maps?q=Fakultas+Teknik+dan+Kejuruan+Undiksha&t=k&z=18&output=embed';
  const mapLink = zone.mapsUrl || 'https://maps.app.goo.gl/R35QTqkGfeuSzjFy7?g_st=ic';

  document.getElementById('modalZoneTitle').textContent = zone.shortLocation;
  document.getElementById('modalZoneBody').innerHTML = `
    <p style="color:#94a3b8;font-size:0.88rem;margin-bottom:12px;">${zone.description}</p>
    
    <!-- Tampilan Peta Satelit Interaktif -->
    <div style="border-radius:10px;overflow:hidden;border:1px solid #334155;margin-bottom:14px;">
      <iframe 
        src="${mapEmbed}" 
        width="100%" 
        height="185" 
        style="border:0;display:block;" 
        loading="lazy" 
        referrerpolicy="no-referrer-when-downgrade">
      </iframe>
    </div>

    <ul class="modal-detail-list">
      <li><span>Jenis Kendaraan</span><strong>${zone.type.toUpperCase()}</strong></li>
      <li><span>Status Saat Ini</span><span class="status-badge ${info.badgeClass}">${info.label}</span></li>
      <li><span>Slot Kosong</span><strong class="${info.textClass}">${info.empty} Slot (${info.emptyPercent}%)</strong></li>
      <li><span>Slot Terisi</span><strong>${zone.occupied} Kendaraan</strong></li>
      <li><span>Total Kapasitas</span><strong>${zone.capacity} Slot</strong></li>
      <li><span>Pembaruan Terakhir</span><strong>${appState.lastUpdated}</strong></li>
    </ul>

    <!-- Tombol Navigasi Langsung ke Pin Google Maps -->
    <a href="${mapLink}" target="_blank" rel="noopener noreferrer" 
       style="display:block;text-align:center;background:#2563eb;color:#ffffff;font-weight:700;font-size:0.85rem;padding:12px;border-radius:8px;text-decoration:none;margin-top:16px;">
       📍 BUKA RUTE DI GOOGLE MAPS
    </a>
  `;
  document.getElementById('locationModal').hidden = false;
}

document.getElementById('closeModalBtn').addEventListener('click', () => {
  document.getElementById('locationModal').hidden = true;
});

document.getElementById('locationModal').addEventListener('click', (e) => {
  if (e.target.id === 'locationModal') {
    document.getElementById('locationModal').hidden = true;
  }
});

// Sinkronisasi otomatis jika petugas membuka halaman di tab browser berbeda
window.addEventListener('storage', (e) => {
  if (e.key === STORAGE_KEY) {
    appState = loadState();
    renderAll();
  }
});

// Jalankan render pertama kali saat halaman dimuat
renderAll();