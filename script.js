const sheetIdInput = document.getElementById('sheetId');
const sheetNameInput = document.getElementById('sheetName');
const apiKeyInput = document.getElementById('apiKey');
const locationColumnInput = document.getElementById('locationColumn');
const loadButton = document.getElementById('loadButton');
const refreshButton = document.getElementById('refreshButton');
const statusEl = document.getElementById('status');
const filterWeekInput = document.getElementById('filterWeek');
const filterSearchInput = document.getElementById('filterSearch');
const tableBody = document.querySelector('#dataTable tbody');

let map;
let markersLayer;
let sheetData = [];
let refreshTimer;
const RADIUS_METERS = 200;
const AUTO_REFRESH_MS = 60000;

function createMap() {
  map = L.map('map').setView([0, 0], 2);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors',
    maxZoom: 19,
  }).addTo(map);

  markersLayer = L.layerGroup().addTo(map);
}

function setStatus(message, error = false) {
  statusEl.textContent = message;
  statusEl.style.color = error ? '#b91c1c' : '#4f5a6b';
}

function normalizeHeader(header) {
  return header.trim().toLowerCase().replace(/\s+/g, '_');
}

function parseLocation(value) {
  if (!value) return null;
  const cleaned = value.trim().replace(/\s+/g, '');
  const parts = cleaned.split(',');
  if (parts.length !== 2) return null;
  const lat = parseFloat(parts[0]);
  const lng = parseFloat(parts[1]);
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    return { lat, lng };
  }
  return null;
}

function findColumnIndex(headers, desiredNames) {
  for (const desired of desiredNames) {
    const index = headers.findIndex(header => normalizeHeader(header) === normalizeHeader(desired));
    if (index >= 0) {
      return index;
    }
  }
  return -1;
}

function buildRecord(row, headerMap) {
  return {
    morbidityWeek: row[headerMap.morbidityWeek] || '',
    fullName: row[headerMap.fullName] || '',
    caseId: row[headerMap.caseId] || '',
    rawLocation: row[headerMap.location] || '',
    location: parseLocation(row[headerMap.location] || ''),
  };
}

function filterRecords(records) {
  const weekValue = filterWeekInput.value.trim().toLowerCase();
  const searchValue = filterSearchInput.value.trim().toLowerCase();

  return records.filter(record => {
    const matchesWeek = !weekValue || record.morbidityWeek.toLowerCase().includes(weekValue);
    const matchesSearch = !searchValue ||
      record.fullName.toLowerCase().includes(searchValue) ||
      record.caseId.toLowerCase().includes(searchValue);
    return matchesWeek && matchesSearch;
  });
}

function updateTable(records) {
  tableBody.innerHTML = '';
  if (!records.length) {
    tableBody.innerHTML = '<tr><td colspan="4">No records found.</td></tr>';
    return;
  }

  for (const record of records) {
    const row = document.createElement('tr');
    row.innerHTML = `
      <td>${record.morbidityWeek}</td>
      <td>${record.fullName}</td>
      <td>${record.caseId}</td>
      <td>${record.rawLocation}</td>
    `;
    tableBody.appendChild(row);
  }
}

function updateMap(records) {
  markersLayer.clearLayers();
  const validPoints = records.filter(record => record.location);

  if (!validPoints.length) {
    setStatus('No valid latitude/longitude points found to map.', true);
    map.setView([0, 0], 2);
    return;
  }

  const bounds = [];
  validPoints.forEach(record => {
    const { lat, lng } = record.location;
    const marker = L.circle([lat, lng], {
      radius: RADIUS_METERS,
      color: '#ef4444',
      fillColor: '#fca5a5',
      fillOpacity: 0.25,
      weight: 2,
    });
    marker.addTo(markersLayer).bindPopup(`
      <strong>${record.fullName}</strong><br />
      WEEK: ${record.morbidityWeek}<br />
      CASE_ID: ${record.caseId}<br />
      LOCATION: ${record.rawLocation}
    `);

    L.marker([lat, lng]).addTo(markersLayer);
    bounds.push([lat, lng]);
  });

  if (bounds.length === 1) {
    map.setView(bounds[0], 15);
  } else {
    map.fitBounds(bounds, { padding: [40, 40] });
  }
  setStatus(`${validPoints.length} mapped case(s) shown.`, false);
}

async function fetchSheetData() {
  const sheetId = sheetIdInput.value.trim();
  const sheetName = sheetNameInput.value.trim();
  const apiKey = apiKeyInput.value.trim();
  const locationColumn = locationColumnInput.value.trim();

  if (!sheetId || !sheetName || !apiKey || !locationColumn) {
    setStatus('Please fill in Google Sheet ID, Sheet Name, API Key, and Location Column.', true);
    return;
  }

  const range = encodeURIComponent(`${sheetName}`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${range}?key=${apiKey}`;

  setStatus('Loading sheet data...');

  try {
    const response = await fetch(url);
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error?.message || response.statusText);
    }
    const data = await response.json();
    if (!Array.isArray(data.values) || data.values.length < 2) {
      throw new Error('Sheet must include a header row and at least one data row.');
    }

    const headers = data.values[0];
    const rows = data.values.slice(1);
    const headerMap = {
      morbidityWeek: findColumnIndex(headers, ['MORBIDITY_WEEK', 'morbidity_week', 'morbidity week']),
      fullName: findColumnIndex(headers, ['FULL NAME', 'FULL_NAME', 'FULLNAME', 'NAME']),
      caseId: findColumnIndex(headers, ['CASE_ID', 'CASE ID', 'CASEID']),
      location: findColumnIndex(headers, [locationColumn]),
    };

    if (headerMap.location < 0) {
      throw new Error(`Location column '${locationColumn}' was not found in the sheet header.`);
    }
    if (headerMap.morbidityWeek < 0 || headerMap.fullName < 0 || headerMap.caseId < 0) {
      throw new Error('Sheet must include MORBIDITY_WEEK, FULL NAME, and CASE_ID columns.');
    }

    sheetData = rows.map(row => buildRecord(row, headerMap));
    refreshView();
    setStatus('Sheet data loaded. Map and table are updated.');
  } catch (err) {
    setStatus(`Unable to load sheet: ${err.message}`, true);
    console.error(err);
  }
}

function refreshView() {
  const filtered = filterRecords(sheetData);
  updateTable(filtered);
  updateMap(filtered);
}

function startAutoRefresh() {
  if (refreshTimer) {
    clearInterval(refreshTimer);
  }
  refreshTimer = setInterval(() => {
    if (sheetIdInput.value && sheetNameInput.value && apiKeyInput.value) {
      fetchSheetData();
    }
  }, AUTO_REFRESH_MS);
}

loadButton.addEventListener('click', async () => {
  await fetchSheetData();
  startAutoRefresh();
});

refreshButton.addEventListener('click', () => fetchSheetData());
filterWeekInput.addEventListener('input', refreshView);
filterSearchInput.addEventListener('input', refreshView);

createMap();
setStatus('Ready. Enter Google Sheet settings to load cases.');
