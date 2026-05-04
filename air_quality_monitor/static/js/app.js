/* ============================================================
   Air Quality Monitor — Frontend JS
   ============================================================ */

// ── State ───────────────────────────────────────────────────────
const state = {
  lat: 12.9716,
  lon: 77.5946,
  city: "Bengaluru",
  country: "IN",
  currentAQI: null,
  currentData: null,
  weatherData: null,
  forecastData: null,
  chatHistory: [],
  chatOpen: false,
  activeDisease: "asthma",
};

// ── AQI Calculations (US EPA PM2.5 Breakpoints) ─────────────────
const AQI_BREAKPOINTS = [
  { cLow: 0.0,  cHigh: 12.0,  iLow: 0,   iHigh: 50  },
  { cLow: 12.1, cHigh: 35.4,  iLow: 51,  iHigh: 100 },
  { cLow: 35.5, cHigh: 55.4,  iLow: 101, iHigh: 150 },
  { cLow: 55.5, cHigh: 150.4, iLow: 151, iHigh: 200 },
  { cLow: 150.5,cHigh: 250.4, iLow: 201, iHigh: 300 },
  { cLow: 250.5,cHigh: 350.4, iLow: 301, iHigh: 400 },
  { cLow: 350.5,cHigh: 500.4, iLow: 401, iHigh: 500 },
];

function calcAQI(pm25) {
  const c = Math.round(pm25 * 10) / 10;
  for (const bp of AQI_BREAKPOINTS) {
    if (c >= bp.cLow && c <= bp.cHigh) {
      return Math.round(((bp.iHigh - bp.iLow) / (bp.cHigh - bp.cLow)) * (c - bp.cLow) + bp.iLow);
    }
  }
  return Math.min(500, Math.round(pm25 * 2));
}

function aqiCategory(aqi) {
  if (aqi <= 50)  return { label: "Good",                      color: "var(--good)",          dim: "var(--good-dim)",          scale: 1 };
  if (aqi <= 100) return { label: "Moderate",                  color: "var(--moderate)",       dim: "var(--moderate-dim)",      scale: 2 };
  if (aqi <= 150) return { label: "Unhealthy for Sensitive",   color: "var(--usg)",            dim: "var(--usg-dim)",           scale: 3 };
  if (aqi <= 200) return { label: "Unhealthy",                 color: "var(--unhealthy)",      dim: "var(--unhealthy-dim)",     scale: 4 };
  if (aqi <= 300) return { label: "Very Unhealthy",            color: "var(--very-unhealthy)", dim: "var(--very-unhealthy-dim)",scale: 5 };
  return           { label: "Hazardous",                       color: "var(--hazardous)",      dim: "var(--hazardous-dim)",     scale: 5 };
}

// OWM uses 1-5 scale: 1=Good, 2=Fair, 3=Moderate, 4=Poor, 5=Very Poor
function owmToAQI(owmIndex) {
  return [0, 30, 75, 125, 175, 275][Math.min(owmIndex, 5)];
}

// Pollutant sub-index thresholds for bar width (0-100%)
const POLLUTANT_LIMITS = {
  pm25: { max: 150, unit: "µg/m³", label: "PM2.5" },
  pm10: { max: 250, unit: "µg/m³", label: "PM10"  },
  co:   { max: 15400, unit: "µg/m³", label: "CO"  },
  no2:  { max: 200,  unit: "µg/m³", label: "NO₂"  },
  o3:   { max: 240,  unit: "µg/m³", label: "O₃"   },
  so2:  { max: 350,  unit: "µg/m³", label: "SO₂"  },
};

function pollutantLevel(key, val) {
  const limits = POLLUTANT_LIMITS[key];
  const pct = Math.min(100, (val / limits.max) * 100);
  let color, status;
  if (pct < 25) { color = "var(--good)"; status = "Safe"; }
  else if (pct < 50) { color = "var(--moderate)"; status = "Moderate"; }
  else if (pct < 75) { color = "var(--usg)"; status = "High"; }
  else { color = "var(--unhealthy)"; status = "Dangerous"; }
  return { pct, color, status };
}

// ── Weather Icon Map ────────────────────────────────────────────
const WEATHER_ICONS = {
  "01d": "☀️", "01n": "🌙",
  "02d": "🌤️", "02n": "🌤️",
  "03d": "☁️", "03n": "☁️",
  "04d": "☁️", "04n": "☁️",
  "09d": "🌧️", "09n": "🌧️",
  "10d": "🌦️", "10n": "🌧️",
  "11d": "⛈️", "11n": "⛈️",
  "13d": "❄️", "13n": "❄️",
  "50d": "🌫️", "50n": "🌫️",
};

// ── Disease Recommendations ─────────────────────────────────────
function getDiseaseRecs(disease, aqi) {
  const cat = aqiCategory(aqi);
  const scale = cat.scale;

  const recs = {
    asthma: {
      icon: "🫁",
      name: "Asthma",
      recs: [
        { text: "Carry your rescue inhaler at all times when AQI > 100.", type: scale >= 3 ? "warning" : "info" },
        { text: scale >= 4 ? "⚠️ Avoid all outdoor activity. Stay indoors with windows closed." : scale >= 3 ? "Limit prolonged outdoor exertion." : "Outdoor activities are generally fine today.", type: scale >= 4 ? "danger" : "info" },
        { text: "Use your controller medication as prescribed — do not skip doses.", type: "info" },
        { text: scale >= 3 ? "Consider using an N95 mask if going outside." : "A standard mask provides adequate protection.", type: scale >= 3 ? "warning" : "info" },
        { text: "Monitor your peak flow readings more frequently in elevated AQI.", type: "info" },
      ]
    },
    copd: {
      icon: "🫀",
      name: "COPD",
      recs: [
        { text: scale >= 3 ? "High risk today — stay indoors and use air purifier if available." : "Keep indoor air clean with good ventilation.", type: scale >= 3 ? "danger" : "info" },
        { text: "Have bronchodilator medication readily accessible.", type: "info" },
        { text: "Avoid dusty, smoky, or heavily trafficked areas.", type: "warning" },
        { text: scale >= 4 ? "Seek medical attention if experiencing increased breathlessness." : "Report any new or worsening symptoms to your doctor.", type: scale >= 4 ? "danger" : "info" },
        { text: "Stay well hydrated to keep airway secretions thin.", type: "info" },
      ]
    },
    allergy: {
      icon: "🤧",
      name: "Allergies",
      recs: [
        { text: "Check today's pollen count alongside AQI for full picture.", type: "info" },
        { text: scale >= 3 ? "Take antihistamines before going outside." : "Antihistamines may help on higher-pollution days.", type: scale >= 3 ? "warning" : "info" },
        { text: "Shower after outdoor exposure to remove allergens from skin and hair.", type: "info" },
        { text: "Keep windows closed during high pollen/pollution periods.", type: scale >= 2 ? "warning" : "info" },
        { text: "Wear wraparound sunglasses to protect eyes from airborne particles.", type: "info" },
      ]
    },
    bronchitis: {
      icon: "💨",
      name: "Bronchitis",
      recs: [
        { text: scale >= 3 ? "Avoid outdoor activity — particulates worsen bronchial inflammation." : "Gentle exercise is fine; avoid heavy exertion.", type: scale >= 3 ? "danger" : "info" },
        { text: "Use prescribed bronchodilators and stay on your medication schedule.", type: "info" },
        { text: "Steam inhalation can help ease bronchial irritation at home.", type: "info" },
        { text: "Avoid irritants: smoke, strong perfumes, cleaning chemicals.", type: "warning" },
        { text: "Report any blood in sputum or fever to your physician immediately.", type: "danger" },
      ]
    },
    general: {
      icon: "👤",
      name: "General Public",
      recs: [
        { text: scale <= 1 ? "Air quality is good — enjoy outdoor activities freely." : scale <= 2 ? "Generally safe; sensitive individuals should moderate prolonged exertion." : "Reduce prolonged or heavy outdoor exertion.", type: scale >= 3 ? "warning" : "info" },
        { text: "Children and elderly are more susceptible — take extra precautions.", type: "info" },
        { text: scale >= 3 ? "Wear an N95/KN95 mask outdoors." : "Masks are optional but beneficial on moderate days.", type: "info" },
        { text: "Indoor air can be 2-5x more polluted — use HEPA air purifiers.", type: "info" },
        { text: "Stay hydrated — it helps your body process and eliminate pollutants.", type: "info" },
      ]
    }
  };

  return recs[disease] || recs.general;
}

// ── API Calls ────────────────────────────────────────────────────
async function fetchAll() {
  showLoading(true);
  try {
    const [aqData, wxData, fcData] = await Promise.all([
      fetchApiJson(`/api/air-quality?lat=${state.lat}&lon=${state.lon}`),
      fetchApiJson(`/api/weather?lat=${state.lat}&lon=${state.lon}`),
      fetchApiJson(`/api/forecast?lat=${state.lat}&lon=${state.lon}`),
    ]);

    state.currentData = aqData;
    state.weatherData = wxData;
    state.forecastData = fcData;

    const comp = aqData?.list?.[0]?.components;
    state.currentAQI = comp ? calcAQI(comp.pm2_5 || 0) : null;

    renderAll();
    updateLastUpdated();
  } catch (err) {
    state.currentData = null;
    state.weatherData = null;
    state.forecastData = null;
    state.currentAQI = null;
    renderAll();
    showToast(`⚠️ ${err.message}`);
    console.error(err);
  } finally {
    showLoading(false);
  }
}

async function searchCity(city) {
  try {
    const data = await fetchApiJson(`/api/geocode?city=${encodeURIComponent(city)}`);
    state.lat = data.lat;
    state.lon = data.lon;
    state.city = data.name;
    state.country = data.country;
    document.getElementById("location-text").textContent = `${data.name}, ${data.country}`;
    await fetchAll();
  } catch (e) {
    showToast(`⚠️ ${e.message}`);
  }
}

// ── Detect Live Location ─────────────────────────────────────────
async function detectLiveLocation() {
  const locationBtn = document.getElementById("location-btn");
  if (!locationBtn) return;
  
  // Show detecting state
  locationBtn.textContent = "🔍";
  locationBtn.disabled = true;
  locationBtn.title = "Detecting location…";
  
  if (!navigator.geolocation) {
    showToast("❌ Geolocation not supported by your browser.");
    locationBtn.textContent = "🎯";
    locationBtn.disabled = false;
    locationBtn.title = "Use my current location";
    return;
  }

  navigator.geolocation.getCurrentPosition(
    async (position) => {
      try {
        const { latitude, longitude } = position.coords;
        
        // Update state
        state.lat = latitude;
        state.lon = longitude;
        
        // Reverse geocode to get city name
        const geoData = await fetchApiJson(`/api/reverse-geocode?lat=${latitude}&lon=${longitude}`);
        state.city = geoData.name;
        state.country = geoData.country;
        
        document.getElementById("location-text").textContent = state.country 
          ? `${state.city}, ${state.country}` 
          : state.city;
        
        showToast(`📍 Location detected: ${state.city}${state.country ? ', ' + state.country : ''}`);
        await fetchAll();
      } catch (err) {
        showToast("⚠️ Failed to get location name. Using coordinates.");
        await fetchAll();
      } finally {
        locationBtn.textContent = "🎯";
        locationBtn.disabled = false;
        locationBtn.title = "Use my current location";
      }
    },
    (error) => {
      locationBtn.textContent = "🎯";
      locationBtn.disabled = false;
      locationBtn.title = "Use my current location";
      
      switch (error.code) {
        case error.PERMISSION_DENIED:
          showToast("❌ Location permission denied. Enable it in browser settings.");
          break;
        case error.POSITION_UNAVAILABLE:
          showToast("❌ Location information unavailable.");
          break;
        case error.TIMEOUT:
          showToast("❌ Location request timed out. Try again.");
          break;
        default:
          showToast("❌ Failed to detect location.");
      }
    },
    {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0
    }
  );
}

// ── Render All ──────────────────────────────────────────────────
function renderAll() {
  renderAQIGauge();
  renderPollutants();
  renderWeather();
  renderHealthAlert();
  renderForecastChart();
  renderDiseaseRecs();
}

// ── AQI Gauge ───────────────────────────────────────────────────
function renderAQIGauge() {
  if (state.currentAQI == null) {
    const valEl = document.getElementById("aqi-value");
    const catEl = document.getElementById("aqi-category");
    if (valEl) valEl.textContent = "—";
    if (catEl) {
      catEl.textContent = "Unavailable";
      catEl.style.color = "var(--text-muted)";
    }
    return;
  }

  const aqi = state.currentAQI;
  const cat = aqiCategory(aqi);

  // Update AQI circle with color class
  const circle = document.getElementById("aqi-circle");
  if (circle) {
    circle.classList.remove("aqi-good", "aqi-moderate", "aqi-usg", "aqi-unhealthy", "aqi-very-unhealthy", "aqi-hazardous");
    if (aqi <= 50) circle.classList.add("aqi-good");
    else if (aqi <= 100) circle.classList.add("aqi-moderate");
    else if (aqi <= 150) circle.classList.add("aqi-usg");
    else if (aqi <= 200) circle.classList.add("aqi-unhealthy");
    else if (aqi <= 300) circle.classList.add("aqi-very-unhealthy");
    else circle.classList.add("aqi-hazardous");
  }

  const valEl = document.getElementById("aqi-value");
  const catEl = document.getElementById("aqi-category");
  if (valEl) valEl.textContent = aqi;
  if (catEl) {
    catEl.textContent = cat.label;
    catEl.style.color = cat.color;
  }
}

// ── Pollutant Cards ─────────────────────────────────────────────
function renderPollutants() {
  if (!state.currentData?.list?.[0]?.components) {
    ["pm25", "pm10", "co", "no2", "o3", "so2"].forEach((key) => {
      const valEl = document.getElementById(`poll-${key}-val`);
      const barEl = document.getElementById(`poll-${key}-bar`);
      const statusEl = document.getElementById(`poll-${key}-status`);
      if (valEl) valEl.textContent = "—";
      if (barEl) barEl.style.width = "0%";
      if (statusEl) {
        statusEl.textContent = "Unavailable";
        statusEl.style.color = "var(--text-muted)";
      }
    });
    return;
  }
  const comp = state.currentData?.list?.[0]?.components || {};
  const pollutants = [
    { key: "pm25",  val: comp.pm2_5  || 0 },
    { key: "pm10",  val: comp.pm10   || 0 },
    { key: "co",    val: comp.co     || 0 },
    { key: "no2",   val: comp.no2    || 0 },
    { key: "o3",    val: comp.o3     || 0 },
    { key: "so2",   val: comp.so2    || 0 },
  ];

  pollutants.forEach(({ key, val }) => {
    const limits = POLLUTANT_LIMITS[key];
    const { pct, color, status } = pollutantLevel(key, val);
    const formatted = key === "co" ? (val / 1000).toFixed(2) : val.toFixed(1);
    const unit = key === "co" ? "mg/m³" : limits.unit;

    const valEl = document.getElementById(`poll-${key}-val`);
    const barEl = document.getElementById(`poll-${key}-bar`);
    const statusEl = document.getElementById(`poll-${key}-status`);
    const unitEl = document.getElementById(`poll-${key}-unit`);

    if (valEl) valEl.textContent = formatted;
    if (unitEl) unitEl.textContent = unit;
    if (barEl) { barEl.style.width = pct + "%"; barEl.style.background = color; }
    if (statusEl) { statusEl.textContent = status; statusEl.style.color = color; }
  });
}

// ── Weather ─────────────────────────────────────────────────────
function renderWeather() {
  const w = state.weatherData;
  if (!w || !w.main) {
    setText("wx-icon", "—");
    setText("wx-temp", "—");
    setText("wx-desc", "Unavailable");
    setText("wx-humidity", "—");
    setText("wx-wind", "—");
    setText("wx-feels", "—");
    setText("wx-pressure", "—");
    setText("wx-visibility", "—");
    return;
  }

  const icon = WEATHER_ICONS[w.weather?.[0]?.icon] || "🌡️";
  const temp = Math.round(w.main?.temp || 0);
  const desc = w.weather?.[0]?.description || "—";
  const humidity = w.main?.humidity || 0;
  const windSpeed = ((w.wind?.speed || 0) * 3.6).toFixed(1);
  const feelsLike = Math.round(w.main?.feels_like || 0);
  const pressure = w.main?.pressure || 0;
  const visibility = ((w.visibility || 0) / 1000).toFixed(1);

  setText("wx-icon", icon);
  setText("wx-temp", `${temp}°C`);
  setText("wx-desc", desc);
  setText("wx-humidity", `${humidity}%`);
  setText("wx-wind", `${windSpeed} km/h`);
  setText("wx-feels", `${feelsLike}°C`);
  setText("wx-pressure", `${pressure} hPa`);
  setText("wx-visibility", `${visibility} km`);
}

// ── Health Alert ────────────────────────────────────────────────
function renderHealthAlert() {
  if (state.currentAQI == null) {
    const textEl = document.getElementById("alert-level-text");
    const msgEl = document.getElementById("alert-message");
    const tips = document.getElementById("health-tips");
    if (textEl) {
      textEl.textContent = "Unavailable";
      textEl.style.color = "var(--text-muted)";
    }
    if (msgEl) msgEl.textContent = "Live air quality data is unavailable right now.";
    if (tips) tips.innerHTML = "";
    return;
  }
  const aqi = state.currentAQI;
  const cat = aqiCategory(aqi);

  const alertEl = document.getElementById("alert-level");
  const dotEl = document.getElementById("alert-dot");
  const textEl = document.getElementById("alert-level-text");
  const msgEl = document.getElementById("alert-message");

  if (alertEl) {
    alertEl.style.background = cat.dim;
    alertEl.style.borderColor = cat.color;
  }
  if (dotEl) { dotEl.style.background = cat.color; dotEl.style.color = cat.color; }
  if (textEl) { textEl.textContent = cat.label; textEl.style.color = cat.color; }

  const messages = {
    1: "Air quality is satisfactory. Air pollution poses little or no risk. A great day for outdoor activities!",
    2: "Air quality is acceptable. Some pollutants may be a concern for sensitive individuals.",
    3: "Sensitive individuals may experience health effects. General public less likely to be affected.",
    4: "Health effects possible for everyone. Sensitive groups may experience serious effects.",
    5: "Health alert — everyone may experience serious health effects. Avoid prolonged outdoor exposure.",
  };

  if (msgEl) msgEl.textContent = messages[cat.scale] || messages[3];

  const tips = document.getElementById("health-tips");
  if (!tips) return;
  const scale = cat.scale;
  const tipsData = [
    scale >= 2 ? { icon: "😷", text: "Sensitive groups should wear protective masks outdoors." } : { icon: "✅", text: "Outdoor exercise is safe and encouraged today." },
    scale >= 3 ? { icon: "🏠", text: "Keep windows closed. Use air purifier if available." } : { icon: "🪟", text: "Good ventilation recommended." },
    { icon: "💧", text: "Stay well hydrated to help your body process pollutants." },
    scale >= 4 ? { icon: "🚫", text: "Cancel or postpone strenuous outdoor activities." } : { icon: "🏃", text: "Moderate outdoor exercise is fine for healthy adults." },
  ];
  tips.innerHTML = tipsData.map(t =>
    `<div class="health-tip"><span class="health-tip-icon">${t.icon}</span><span>${t.text}</span></div>`
  ).join("");
}

// ── 24h Forecast Chart ──────────────────────────────────────────
let forecastChart = null;

function renderForecastChart() {
  const list = state.forecastData?.list || [];
  if (!list.length) {
    if (forecastChart) {
      forecastChart.destroy();
      forecastChart = null;
    }
    return;
  }

  const labels = list.map((item, i) => {
    const d = new Date(item.dt * 1000);
    return i === 0 ? "Now" : d.getHours().toString().padStart(2, "0") + ":00";
  });

  const aqiVals = list.map(item => calcAQI(item.components?.pm2_5 || 0));
  const pm25Vals = list.map(item => (item.components?.pm2_5 || 0).toFixed(1));

  const ctx = document.getElementById("forecast-chart");
  if (!ctx) return;

  // Color gradient for AQI line
  const gradient = ctx.getContext("2d").createLinearGradient(0, 0, 0, 200);
  gradient.addColorStop(0, "rgba(0, 200, 255, 0.4)");
  gradient.addColorStop(1, "rgba(0, 200, 255, 0.0)");

  if (forecastChart) forecastChart.destroy();

  Chart.defaults.color = "rgba(120, 160, 200, 0.8)";
  Chart.defaults.font.family = "'Share Tech Mono', monospace";

  forecastChart = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "AQI",
          data: aqiVals,
          borderColor: "#00c8ff",
          backgroundColor: gradient,
          borderWidth: 2,
          pointRadius: 3,
          pointBackgroundColor: aqiVals.map(v => aqiCategory(v).color),
          pointBorderColor: "transparent",
          fill: true,
          tension: 0.4,
          yAxisID: "y",
        },
        {
          label: "PM2.5 µg/m³",
          data: pm25Vals,
          borderColor: "rgba(255, 145, 0, 0.7)",
          backgroundColor: "transparent",
          borderWidth: 1.5,
          pointRadius: 2,
          borderDash: [4, 4],
          fill: false,
          tension: 0.4,
          yAxisID: "y1",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: {
          display: false,
        },
        tooltip: {
          backgroundColor: "#0e1928",
          borderColor: "#1e3354",
          borderWidth: 1,
          titleColor: "#00c8ff",
          bodyColor: "#7fa0c8",
          padding: 10,
          callbacks: {
            afterLabel: (ctx) => {
              if (ctx.datasetIndex === 0) {
                return `  ${aqiCategory(ctx.raw).label}`;
              }
              return null;
            }
          }
        },
      },
      scales: {
        x: {
          grid: { color: "rgba(28, 45, 74, 0.6)" },
          ticks: { maxTicksLimit: 12, color: "rgba(120,160,200,0.6)", font: { size: 10 } },
        },
        y: {
          position: "left",
          grid: { color: "rgba(28, 45, 74, 0.6)" },
          ticks: { color: "rgba(0, 200, 255, 0.7)", font: { size: 10 } },
          title: { display: true, text: "AQI", color: "rgba(0, 200, 255, 0.5)", font: { size: 10 } },
        },
        y1: {
          position: "right",
          grid: { drawOnChartArea: false },
          ticks: { color: "rgba(255, 145, 0, 0.6)", font: { size: 10 } },
          title: { display: true, text: "PM2.5", color: "rgba(255, 145, 0, 0.5)", font: { size: 10 } },
        },
      },
    },
  });
}

// ── Disease Recommendations ─────────────────────────────────────
function renderDiseaseRecs() {
  const recs = getDiseaseRecs(state.activeDisease, state.currentAQI ?? 50);
  const container = document.getElementById("disease-recs");
  if (!container) return;

  container.innerHTML = recs.recs.map(r =>
    `<div class="rec-item ${r.type === 'warning' ? 'warning' : r.type === 'danger' ? 'danger' : ''}">
      <span>${r.text}</span>
    </div>`
  ).join("");
}

function setActiveDisease(disease) {
  state.activeDisease = disease;
  document.querySelectorAll(".disease-tab").forEach(t => {
    t.classList.toggle("active", t.dataset.disease === disease);
  });
  renderDiseaseRecs();
}

// ── Chatbot ─────────────────────────────────────────────────────
function toggleChat() {
  state.chatOpen = !state.chatOpen;
  document.getElementById("chat-panel").classList.toggle("open", state.chatOpen);
  if (state.chatOpen && state.chatHistory.length === 0) {
    addBotMsg("👋 Hi! I'm **AIRA**, your Air Intelligence & Respiratory Assistant. I can see the current air quality data for your location. What would you like to know about today's conditions or your health?");
  }
}

function addBotMsg(text) {
  state.chatHistory.push({ role: "assistant", content: text });
  appendMsg("bot", text);
}

function appendMsg(role, text) {
  const container = document.getElementById("chat-messages");
  if (!container) return;

  // Remove typing indicator if present
  const typing = container.querySelector(".typing-indicator");
  if (typing) typing.parentElement.remove();

  const div = document.createElement("div");
  div.className = `chat-msg ${role}`;
  div.innerHTML = `<div class="chat-bubble">${text.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>")}</div>`;
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
}

function showTyping() {
  const container = document.getElementById("chat-messages");
  if (!container) return;
  const div = document.createElement("div");
  div.className = "chat-msg bot";
  div.innerHTML = `<div class="typing-indicator"><div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div></div>`;
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
}

async function sendChat(text) {
  if (!text.trim()) return;
  document.getElementById("chat-input").value = "";

  appendMsg("user", text);
  state.chatHistory.push({ role: "user", content: text });
  showTyping();

  const comp = state.currentData?.list?.[0]?.components || {};
  const aqi_context = {
    city: state.city,
    aqi: state.currentAQI,
    category: state.currentAQI == null ? "Unavailable" : aqiCategory(state.currentAQI).label,
    pm25: (comp.pm2_5 || 0).toFixed(1),
    pm10: (comp.pm10  || 0).toFixed(1),
    co:   (comp.co    || 0).toFixed(1),
    no2:  (comp.no2   || 0).toFixed(1),
    temp: state.weatherData?.main?.temp?.toFixed(1) || "N/A",
    humidity: state.weatherData?.main?.humidity || "N/A",
    weather: state.weatherData?.weather?.[0]?.description || "N/A",
  };

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: state.chatHistory.slice(-10),
        aqi_context,
      }),
    });
    const data = await res.json();
    addBotMsg(data.reply || "I couldn't generate a response. Please try again.");
  } catch (err) {
    addBotMsg("⚠️ Connection error. Please check your network.");
  }
}

// ── Utilities ────────────────────────────────────────────────────
function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

async function fetchApiJson(url) {
  const res = await fetch(url);
  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.error || data.message || `Request failed (${res.status})`);
  }

  if (data?.error) {
    throw new Error(data.error);
  }

  return data;
}

function showLoading(show) {
  const el = document.getElementById("loading-overlay");
  if (el) el.classList.toggle("hidden", !show);
  const btn = document.getElementById("refresh-btn");
  if (btn) btn.classList.toggle("spinning", show);
}

let toastTimer;
function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 4000);
}

function updateLastUpdated() {
  const el = document.getElementById("last-updated");
  if (el) el.textContent = `Updated: ${new Date().toLocaleTimeString()}`;
}

// ── Authentication ──────────────────────────────────────────────
let isLoginMode = true; // true = login, false = register

function openAuthModal() {
  document.getElementById("auth-modal").classList.remove("hidden");
  isLoginMode = true;
  updateAuthUI();
}

function closeAuthModal() {
  document.getElementById("auth-modal").classList.add("hidden");
  document.getElementById("auth-form").reset();
}

function toggleAuthMode(e) {
  e.preventDefault();
  isLoginMode = !isLoginMode;
  updateAuthUI();
}

function updateAuthUI() {
  const title = document.getElementById("auth-title");
  const submit = document.getElementById("auth-submit");
  const toggle = document.getElementById("toggle-text");
  const emailLabel = document.getElementById("email-label");
  const emailInput = document.getElementById("auth-email");
  const authForm = document.getElementById("auth-form");

  if (isLoginMode) {
    title.textContent = "Login to AirWatch";
    submit.textContent = "Login";
    toggle.innerHTML = "Don't have an account? <a href=\"#\" onclick=\"toggleAuthMode(event)\">Sign up</a>";
    emailLabel.style.display = "none";
    emailInput.style.display = "none";
    emailInput.required = false;
  } else {
    title.textContent = "Create AirWatch Account";
    submit.textContent = "Sign Up";
    toggle.innerHTML = "Already have an account? <a href=\"#\" onclick=\"toggleAuthMode(event)\">Login</a>";
    emailLabel.style.display = "block";
    emailInput.style.display = "block";
    emailInput.required = true;
  }
  authForm.reset();
}

async function handleAuth(e) {
  e.preventDefault();
  const username = document.getElementById("auth-username").value.trim();
  const email = document.getElementById("auth-email").value.trim();
  const password = document.getElementById("auth-password").value;

  if (!username || !password) {
    showToast("⚠️ Please fill in all fields");
    return;
  }

  if (!isLoginMode && !email) {
    showToast("⚠️ Email is required for registration");
    return;
  }

  try {
    const endpoint = isLoginMode ? "/login" : "/register";
    const payload = isLoginMode
      ? { username, password }
      : { username, email, password };

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await res.json();

    if (res.ok) {
      showToast(`✅ ${data.message}`);
      closeAuthModal();
      updateUserUI();
    } else {
      showToast(`❌ ${data.error}`);
    }
  } catch (err) {
    showToast("❌ Auth error: " + err.message);
  }
}

async function logoutUser() {
  try {
    await fetch("/logout", { method: "POST" });
    showToast("👋 Logged out successfully");
    updateUserUI();
  } catch (err) {
    showToast("❌ Logout error");
  }
}

async function checkAuthStatus() {
  try {
    const res = await fetch("/auth-status");
    const data = await res.json();
    if (data.authenticated) {
      state.username = data.username;
      updateUserUI(true);
    } else {
      updateUserUI(false);
    }
  } catch (err) {
    console.error("Auth check failed:", err);
  }
}

function updateUserUI(isAuth = false) {
  const userProfile = document.getElementById("user-profile");
  const loginBtn = document.getElementById("login-btn");
  const userName = document.getElementById("user-name");
  const logoutBtn = document.getElementById("logout-btn");

  if (isAuth && state.username) {
    userProfile.style.display = "flex";
    loginBtn.style.display = "none";
    userName.textContent = state.username;
  } else {
    userProfile.style.display = "none";
    loginBtn.style.display = "block";
  }
}

// ── Geolocation ──────────────────────────────────────────────────
function getGeolocation() {
  if (!navigator.geolocation) {
    console.log("Geolocation not supported, using default location");
    return;
  }

  navigator.geolocation.getCurrentPosition(
    (position) => {
      const { latitude, longitude } = position.coords;
      state.lat = latitude;
      state.lon = longitude;
      console.log(`📍 Using your location: ${latitude}, ${longitude}`);
      showToast("📍 Using your current location");
      fetchAll();
    },
    (error) => {
      console.log("Geolocation error:", error.message);
      // Silently fall back to default location
      fetchAll();
    },
    { timeout: 5000, enableHighAccuracy: false }
  );
}

// ── Init ─────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", async () => {
  // Check auth status first
  await checkAuthStatus();

  // Auth buttons
  document.getElementById("login-btn")?.addEventListener("click", openAuthModal);
  document.getElementById("logout-btn")?.addEventListener("click", logoutUser);

  // Search
  const searchInput = document.getElementById("search-input");
  const searchBtn = document.getElementById("search-btn");
  if (searchBtn) searchBtn.addEventListener("click", () => searchCity(searchInput?.value));
  if (searchInput) searchInput.addEventListener("keydown", e => { if (e.key === "Enter") searchCity(e.target.value); });

  // Refresh
  document.getElementById("refresh-btn")?.addEventListener("click", fetchAll);

  // Location detection
  document.getElementById("location-btn")?.addEventListener("click", detectLiveLocation);

  // Disease tabs
  document.querySelectorAll(".disease-tab").forEach(t => {
    t.addEventListener("click", () => setActiveDisease(t.dataset.disease));
  });

  // Chat
  document.getElementById("chat-fab")?.addEventListener("click", toggleChat);
  document.getElementById("chat-close")?.addEventListener("click", toggleChat);
  document.getElementById("chat-send")?.addEventListener("click", () => sendChat(document.getElementById("chat-input")?.value));
  document.getElementById("chat-input")?.addEventListener("keydown", e => {
    if (e.key === "Enter") sendChat(e.target.value);
  });

  // Suggested questions
  document.querySelectorAll(".suggest-btn").forEach(btn => {
    btn.addEventListener("click", () => sendChat(btn.textContent));
  });

  // Auto-refresh every 10 minutes
  setInterval(fetchAll, 10 * 60 * 1000);

  // Initial load — with geolocation
  document.getElementById("location-text").textContent = `${state.city}, ${state.country}`;
  getGeolocation();
});
