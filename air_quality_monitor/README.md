# 🌬️ AirWatch — Smart Real-Time Air Quality & Respiratory Health Monitor

A full-stack web application that provides live air quality monitoring, 24-hour forecasts, 
personalized health alerts for respiratory patients, and an AI-powered health chatbot.

---

## 📸 Features

- **Real-Time AQI Dashboard** — Animated gauge showing US EPA Air Quality Index
- **6 Pollutant Monitors** — PM2.5, PM10, CO, NO₂, O₃, SO₂ with live progress bars
- **Live Weather Data** — Temperature, humidity, wind, visibility, pressure
- **24-Hour AQI Forecast** — Interactive Chart.js line chart with PM2.5 overlay
- **Health Alerts** — Color-coded alerts based on current AQI level
- **Disease-Specific Guidance** — Tailored advice for Asthma, COPD, Bronchitis, Allergies
- **AIRA Chatbot** — AI health assistant powered by OpenRouter
- **City Search** — Search any city worldwide
- **Auto-Refresh** — Data refreshes every 10 minutes

---

## 🛠️ Tech Stack

| Layer     | Technology                        |
|-----------|-----------------------------------|
| Frontend  | HTML5, CSS3, Vanilla JavaScript   |
| Charts    | Chart.js v4                       |
| Backend   | Python 3.10+ / Flask              |
| Data APIs | OpenWeatherMap (Air + Weather)    |
| Chatbot   | OpenRouter                        |
| Fonts     | Rajdhani, Share Tech Mono, Nunito |

---

## 🚀 Setup & Installation

### 1. Clone / Extract the project
```bash
cd air_quality_monitor
```

### 2. Create a virtual environment
```bash
python -m venv venv
source venv/bin/activate        # Linux/Mac
venv\Scripts\activate           # Windows
```

### 3. Install dependencies
```bash
pip install -r requirements.txt
```

### 4. Configure environment variables
```bash
cp .env.example .env
```

Edit `.env`:
```
OWM_API_KEY=your_openweather_api_key_here
OPENROUTER_API_KEY=your_openrouter_api_key_here
SECRET_KEY=your_secret_key_here
```

> Add your own values to `.env` and keep that file out of Git.

### 5. Run the application
```bash
python app.py
```

Open your browser at: **http://localhost:5000**

---

## 📁 Project Structure

```
air_quality_monitor/
├── app.py                   # Flask backend & API routes
├── requirements.txt         # Python dependencies
├── .env.example             # Environment variable template
├── README.md
├── templates/
│   └── index.html           # Main dashboard (Jinja2 template)
└── static/
    ├── css/
    │   └── style.css        # Full dashboard stylesheet
    └── js/
        └── app.js           # AQI logic, charts, chatbot, API calls
```

---

## 🔌 API Endpoints

| Endpoint               | Method | Description                     |
|------------------------|--------|---------------------------------|
| `/`                    | GET    | Serve dashboard HTML            |
| `/api/geocode?city=`   | GET    | City name → lat/lon             |
| `/api/air-quality`     | GET    | Current pollution data          |
| `/api/weather`         | GET    | Current weather                 |
| `/api/forecast`        | GET    | 24-hour AQI forecast            |
| `/api/chat`            | POST   | AIRA chatbot (OpenRouter)       |

All data endpoints accept `?lat=&lon=` query parameters.

---

## 🧮 AQI Calculation

AQI is computed from PM2.5 concentration using **US EPA breakpoints**:

| PM2.5 (µg/m³) | AQI Range | Category                    |
|--------------|-----------|------------------------------|
| 0 – 12.0     | 0 – 50    | ✅ Good                      |
| 12.1 – 35.4  | 51 – 100  | 🟡 Moderate                  |
| 35.5 – 55.4  | 101 – 150 | 🟠 Unhealthy for Sensitive    |
| 55.5 – 150.4 | 151 – 200 | 🔴 Unhealthy                 |
| 150.5 – 250.4| 201 – 300 | 🟣 Very Unhealthy             |
| 250.5+       | 301 – 500 | ⚫ Hazardous                  |

---

## 🤖 Chatbot (AIRA)

The chatbot is context-aware — it receives the current AQI, PM2.5, weather, and city data with every message. It provides:
- Outdoor activity recommendations
- Disease-specific health guidance
- Mask and medication reminders
- When to seek medical attention

Requires `OPENROUTER_API_KEY` in `.env`. The app works without it; the chatbot will display a setup message.

---

## 🔄 Future Enhancements (per project scope)

- [ ] Mobile app (React Native / Flutter)
- [ ] AI-based pollution trend prediction (LSTM/Prophet)
- [ ] Wearable health device integration
- [ ] Government API data (CPCB for India)
- [ ] Email/SMS alert subscriptions
- [ ] Historical AQI charts

---

## 📄 Reference

Mrs. Madhuri Akki et al. (2026). *The Air Pollution AQI Website*. International Research Journal on Advanced Engineering and Management, 04(01), 69–74.

---

**Built with ❤️ for cleaner air and healthier communities.**
