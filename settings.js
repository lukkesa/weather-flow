const STORAGE_KEY = 'wf_theme';
const TIME_RANGE_KEY = 'wf_time_range';
const SAVED_LOCATIONS_KEY = 'wf_saved_locations';
const SELECTED_LOCATION_KEY = 'wf_selected_location_id';
const MANUAL_CITY_KEY = 'wf_manual_city';
const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
const themeInputs = Array.from(document.querySelectorAll('input[name="theme"]'));
const timeStart = document.getElementById('time-start');
const timeEnd = document.getElementById('time-end');
const timeSettings = document.getElementById('time-settings');
const cityInput = document.getElementById('manual-city');
const cityStatus = document.getElementById('city-settings-status');
const citySuggestions = document.getElementById('city-suggestions');
const useGpsButton = document.getElementById('use-gps');
let citySearchTimeout = null;

function getSavedTimeRange() {
  const saved = localStorage.getItem(TIME_RANGE_KEY);
  if (!saved) return { start: 7, end: 20 };
  try {
    return JSON.parse(saved);
  } catch {
    return { start: 7, end: 20 };
  }
}

function saveTimeRange(range) {
  localStorage.setItem(TIME_RANGE_KEY, JSON.stringify(range));
}

function getSelectedLocationId() {
  return localStorage.getItem(SELECTED_LOCATION_KEY) || null;
}

function getSavedLocation() {
  const saved = localStorage.getItem(SAVED_LOCATIONS_KEY);
  if (saved) {
    try {
      const locations = JSON.parse(saved);
      if (!Array.isArray(locations) || !locations.length) return null;
      const selectedId = getSelectedLocationId();
      const selected = locations.find(location => location.id === selectedId) || locations[0];
      localStorage.setItem(SAVED_LOCATIONS_KEY, JSON.stringify([selected]));
      localStorage.setItem(SELECTED_LOCATION_KEY, selected.id);
      return selected;
    } catch {
      return null;
    }
  }

  const legacy = localStorage.getItem(MANUAL_CITY_KEY);
  if (!legacy) return null;

  try {
    const parsed = JSON.parse(legacy);
    if (parsed?.name) {
      const migrated = { id: `city-${parsed.name}-${parsed.lat}-${parsed.lon}`, type: 'city', name: parsed.name, lat: parsed.lat, lon: parsed.lon };
      localStorage.setItem(SAVED_LOCATIONS_KEY, JSON.stringify([migrated]));
      localStorage.setItem(SELECTED_LOCATION_KEY, migrated.id);
      localStorage.removeItem(MANUAL_CITY_KEY);
      return migrated;
    }
  } catch {
      return null;
  }

  return null;
}

function saveLocation(location) {
  localStorage.setItem(SAVED_LOCATIONS_KEY, JSON.stringify([location]));
  localStorage.setItem(SELECTED_LOCATION_KEY, location.id);
  if (location.type === 'gps' && cityInput) cityInput.value = '';
  if (cityStatus) {
    cityStatus.textContent = location.type === 'gps'
      ? 'Počasí se bude načítat podle aktuální polohy GPS.'
      : `Uloženo město: ${location.name}`;
  }
}

async function searchCitySuggestions(query) {
  const trimmed = query.trim();
  if (!trimmed || trimmed.length < 2) {
    if (citySuggestions) citySuggestions.innerHTML = '';
    if (citySuggestions) citySuggestions.hidden = true;
    return;
  }

  try {
    const params = new URLSearchParams({ name: trimmed, count: '5', language: 'cs', format: 'json' });
    const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`);
    if (!res.ok) throw new Error('Nepodařilo se načíst návrhy.');
    const data = await res.json();
    const results = data.results || [];

    if (!results.length) {
      if (citySuggestions) citySuggestions.innerHTML = '<li class="settings-suggestion-item settings-suggestion-item--empty">Žádné výsledky</li>';
      if (citySuggestions) citySuggestions.hidden = false;
      return;
    }

    if (citySuggestions) {
      citySuggestions.innerHTML = '';
      results.forEach(result => {
        const li = document.createElement('li');
        li.className = 'settings-suggestion-item';
        const country = [result.admin1, result.country].filter(Boolean).join(', ');
        const name = document.createElement('strong');
        name.textContent = result.name;
        const countryLabel = document.createElement('span');
        countryLabel.textContent = country;
        li.append(name, countryLabel);
        li.addEventListener('click', () => {
          if (cityInput) cityInput.value = result.name;
          if (citySuggestions) {
            citySuggestions.innerHTML = '';
            citySuggestions.hidden = true;
          }
          saveLocation({ id: `city-${result.name}-${result.latitude}-${result.longitude}`, type: 'city', name: result.name, country: result.country, lat: result.latitude, lon: result.longitude });
        });
        citySuggestions.appendChild(li);
      });
      citySuggestions.hidden = false;
    }
  } catch {
    if (citySuggestions) {
      citySuggestions.innerHTML = '<li class="settings-suggestion-item settings-suggestion-item--empty">Nelze načíst návrhy</li>';
      citySuggestions.hidden = false;
    }
  }
}

function toggleTimeControls(visible) {
  if (timeSettings) {
    timeSettings.hidden = !visible;
    timeSettings.style.display = visible ? 'flex' : 'none';
    timeSettings.setAttribute('aria-hidden', String(!visible));
  }
}

function getTimeBasedTheme() {
  const hour = new Date().getHours();
  const { start, end } = getSavedTimeRange();
  const normalizedStart = Number(start);
  const normalizedEnd = Number(end);

  if (normalizedStart < normalizedEnd) {
    return hour >= normalizedStart && hour < normalizedEnd ? 'light' : 'dark';
  }

  return hour >= normalizedStart || hour < normalizedEnd ? 'light' : 'dark';
}

function applyTheme(theme) {
  let isDark = false;

  if (theme === 'dark') {
    isDark = true;
  } else if (theme === 'light') {
    isDark = false;
  } else if (theme === 'time') {
    isDark = getTimeBasedTheme() === 'dark';
  } else {
    isDark = mediaQuery.matches;
  }

  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  const metaTheme = document.getElementById('meta-theme-color');
  if (metaTheme) {
    metaTheme.content = isDark ? '#0B1121' : '#3B82F6';
  }
  localStorage.setItem(STORAGE_KEY, theme);
  themeInputs.forEach(input => {
    input.checked = input.value === theme;
  });

  toggleTimeControls(theme === 'time');
}

function initSettings() {
  const savedTheme = localStorage.getItem(STORAGE_KEY) || 'auto';
  const savedRange = getSavedTimeRange();
  const selectedLocation = getSavedLocation();

  if (timeStart) timeStart.value = String(savedRange.start);
  if (timeEnd) timeEnd.value = String(savedRange.end);
  if (cityInput) cityInput.value = selectedLocation?.type === 'city' ? selectedLocation.name : '';

  toggleTimeControls(savedTheme === 'time');
  if (cityStatus) {
    cityStatus.textContent = selectedLocation?.type === 'gps'
      ? 'Počasí se načítá podle aktuální polohy GPS.'
      : selectedLocation?.name
        ? `Uloženo město: ${selectedLocation.name}`
        : 'Zadejte město, nebo zvolte GPS.';
  }
  applyTheme(savedTheme);

  themeInputs.forEach(input => {
    input.addEventListener('change', () => {
      if (input.checked) {
        applyTheme(input.value);
      }
    });
  });

  [timeStart, timeEnd].forEach(input => {
    input?.addEventListener('change', () => {
      const range = {
        start: Number(timeStart?.value ?? 7),
        end: Number(timeEnd?.value ?? 20),
      };
      saveTimeRange(range);
      if (localStorage.getItem(STORAGE_KEY) === 'time') {
        applyTheme('time');
      }
    });
  });

  if (useGpsButton) {
    useGpsButton.addEventListener('click', () => {
      saveLocation({ id: 'gps', type: 'gps', name: 'GPS', country: 'Aktuální poloha' });
    });
  }

  if (cityInput) {
    cityInput.addEventListener('input', () => {
      if (citySearchTimeout) clearTimeout(citySearchTimeout);
      citySearchTimeout = setTimeout(() => searchCitySuggestions(cityInput.value), 250);
    });

    cityInput.addEventListener('blur', () => {
      setTimeout(() => {
        if (citySuggestions) {
          citySuggestions.innerHTML = '';
          citySuggestions.hidden = true;
        }
      }, 150);
    });
  }

  mediaQuery.addEventListener('change', () => {
    const currentTheme = localStorage.getItem(STORAGE_KEY) || 'auto';
    if (currentTheme === 'auto') {
      applyTheme('auto');
    }
  });

  setInterval(() => {
    const currentTheme = localStorage.getItem(STORAGE_KEY) || 'auto';
    if (currentTheme === 'time') {
      applyTheme('time');
    }
  }, 60000);
}

initSettings();
