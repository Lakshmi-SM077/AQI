"""
Smart Real-Time Air Quality and Respiratory Health Monitoring System
Backend: Flask + OpenWeatherMap API + OpenRouter Chatbot + Login System
"""

from flask import Flask, render_template, jsonify, request, session, redirect, url_for
from flask_cors import CORS
from flask_sqlalchemy import SQLAlchemy
from flask_login import LoginManager, UserMixin, login_user, logout_user, login_required, current_user
from werkzeug.security import generate_password_hash, check_password_hash
import requests
import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).with_name(".env"))

app = Flask(__name__)
database_url = os.environ.get("DATABASE_URL", "").strip()
if database_url.startswith("postgres://"):
    database_url = database_url.replace("postgres://", "postgresql://", 1)

app.config['SQLALCHEMY_DATABASE_URI'] = database_url or 'sqlite:///airwatch.db'
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'dev-secret-key-change-in-production')
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

db = SQLAlchemy(app)
login_manager = LoginManager()
login_manager.init_app(app)
login_manager.login_view = 'login'

CORS(app)

OWM_API_KEY = os.environ.get("OWM_API_KEY", "")
OPENROUTER_API_KEY = os.environ.get("OPENROUTER_API_KEY", "")
BASE_URL = "https://api.openweathermap.org"


def openweather_get(path, **params):
    """Fetch JSON from OpenWeather and normalize error handling."""
    if not OWM_API_KEY:
        return {
            "error": (
                "OpenWeather API key is missing. Add OWM_API_KEY to "
                "air_quality_monitor/.env and restart the server."
            )
        }, 503

    params["appid"] = OWM_API_KEY
    url = f"{BASE_URL}{path}"

    try:
        response = requests.get(url, params=params, timeout=10)
        data = response.json()
    except requests.exceptions.Timeout:
        return {"error": "OpenWeather request timed out. Please try again."}, 504
    except requests.exceptions.RequestException as e:
        return {"error": f"OpenWeather request failed: {str(e)}"}, 502
    except ValueError:
        return {"error": "OpenWeather returned an invalid response."}, 502

    if not response.ok:
        message = data.get("message", "OpenWeather request failed.")
        return {"error": message, "cod": data.get("cod", response.status_code)}, response.status_code

    return data, 200

# ─────────────────────────────────────────────
# Database Models
# ─────────────────────────────────────────────

class User(UserMixin, db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password = db.Column(db.String(255), nullable=False)
    created_at = db.Column(db.DateTime, default=db.func.now())

    def set_password(self, password):
        self.password = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password, password)


with app.app_context():
    db.create_all()


@login_manager.user_loader
def load_user(user_id):
    return User.query.get(int(user_id))


# ─────────────────────────────────────────────
# Auth Routes
# ─────────────────────────────────────────────

@app.route("/register", methods=["POST"])
def register():
    """Register a new user."""
    data = request.json
    username = data.get('username', '').strip()
    email = data.get('email', '').strip()
    password = data.get('password', '')
    
    if not username or not email or not password:
        return jsonify({"error": "Missing required fields"}), 400
    
    if User.query.filter_by(username=username).first():
        return jsonify({"error": "Username already exists"}), 409
    
    if User.query.filter_by(email=email).first():
        return jsonify({"error": "Email already registered"}), 409
    
    try:
        user = User(username=username, email=email)
        user.set_password(password)
        db.session.add(user)
        db.session.commit()
        login_user(user)
        return jsonify({"success": True, "message": "Registration successful!", "username": username}), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 500


@app.route("/login", methods=["POST"])
def login():
    """Login user."""
    data = request.json
    username = data.get('username', '').strip()
    password = data.get('password', '')
    
    if not username or not password:
        return jsonify({"error": "Missing username or password"}), 400
    
    user = User.query.filter_by(username=username).first()
    if not user or not user.check_password(password):
        return jsonify({"error": "Invalid username or password"}), 401
    
    login_user(user)
    return jsonify({"success": True, "message": "Login successful!", "username": username}), 200


@app.route("/logout", methods=["POST"])
@login_required
def logout():
    """Logout user."""
    logout_user()
    return jsonify({"success": True, "message": "Logged out successfully"}), 200


@app.route("/auth-status")
def auth_status():
    """Check if user is logged in."""
    if current_user.is_authenticated:
        return jsonify({"authenticated": True, "username": current_user.username}), 200
    return jsonify({"authenticated": False}), 200


# ─────────────────────────────────────────────
# Routes
# ─────────────────────────────────────────────

@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/geocode")
def geocode():
    """Convert city name to lat/lon coordinates."""
    city = request.args.get("city", "Bangalore")
    res, status = openweather_get("/geo/1.0/direct", q=city, limit=1)
    if status != 200:
        return jsonify(res), status
    if res:
        return jsonify({
            "lat": res[0]["lat"],
            "lon": res[0]["lon"],
            "name": res[0].get("name", city),
            "country": res[0].get("country", ""),
            "state": res[0].get("state", "")
        })
    return jsonify({"error": "City not found"}), 404


@app.route("/api/reverse-geocode")
def reverse_geocode():
    """Convert lat/lon coordinates to city name."""
    lat = request.args.get("lat")
    lon = request.args.get("lon")
    
    if not lat or not lon:
        return jsonify({"error": "Missing lat/lon parameters"}), 400
    
    res, status = openweather_get("/geo/1.0/reverse", lat=lat, lon=lon, limit=1)
    if status != 200:
        return jsonify(res), status
    if res:
        return jsonify({
            "lat": float(lat),
            "lon": float(lon),
            "name": res[0].get("name", "Unknown Location"),
            "country": res[0].get("country", ""),
            "state": res[0].get("state", "")
        })
    return jsonify({"error": "Location not found"}), 404


@app.route("/api/air-quality")
def air_quality():
    """Fetch current air pollution data."""
    lat = request.args.get("lat", "12.9716")
    lon = request.args.get("lon", "77.5946")
    res, status = openweather_get("/data/2.5/air_pollution", lat=lat, lon=lon)
    return jsonify(res), status


@app.route("/api/weather")
def weather():
    """Fetch current weather data."""
    lat = request.args.get("lat", "12.9716")
    lon = request.args.get("lon", "77.5946")
    res, status = openweather_get("/data/2.5/weather", lat=lat, lon=lon, units="metric")
    return jsonify(res), status


@app.route("/api/forecast")
def forecast():
    """Fetch 24-hour air quality forecast."""
    lat = request.args.get("lat", "12.9716")
    lon = request.args.get("lon", "77.5946")
    res, status = openweather_get("/data/2.5/air_pollution/forecast", lat=lat, lon=lon)
    if status != 200:
        return jsonify(res), status
    # Limit to next 24 hourly data points
    if "list" in res:
        res["list"] = res["list"][:24]
    return jsonify(res)


@app.route("/api/chat", methods=["POST"])
def chat():
    """Chatbot powered by OpenRouter (Tencent Hy3)."""
    if not OPENROUTER_API_KEY:
        return jsonify({
            "reply": (
                "⚠️ Chatbot not configured. Please add your OPENROUTER_API_KEY "
                "to the .env file and restart the server."
            )
        }), 503

    try:
        data = request.json
        messages = data.get("messages", [])
        ctx = data.get("aqi_context", {})

        system_prompt = f"""You are AIRA (Air Intelligence & Respiratory Assistant), a friendly expert in air quality monitoring and respiratory health.

📍 Current Environmental Data for {ctx.get('city', 'the location')}:
- AQI: {ctx.get('aqi', 'N/A')} — {ctx.get('category', 'Unknown')}
- PM2.5: {ctx.get('pm25', 'N/A')} µg/m³  |  PM10: {ctx.get('pm10', 'N/A')} µg/m³
- CO: {ctx.get('co', 'N/A')} µg/m³  |  NO₂: {ctx.get('no2', 'N/A')} µg/m³
- Temperature: {ctx.get('temp', 'N/A')}°C  |  Humidity: {ctx.get('humidity', 'N/A')}%
- Weather: {ctx.get('weather', 'N/A')}

Your role:
• Give personalized health advice based on the LIVE data above.
• Provide specific guidance for respiratory patients (asthma, COPD, bronchitis, allergies).
• Suggest outdoor activity adjustments, mask use, and protective measures.
• Flag when conditions are dangerous and recommend medical consultation.
• Keep responses concise (under 150 words) and action-focused unless asked for more.
• Use emojis sparingly to highlight key points."""

        # Prepare messages for OpenRouter (system prompt must be in messages array)
        api_messages = [{"role": "system", "content": system_prompt}]
        api_messages.extend([{"role": m["role"], "content": m["content"]} for m in messages])

        headers = {
            "Authorization": f"Bearer {OPENROUTER_API_KEY}",
            "Content-Type": "application/json",
            "HTTP-Referer": "http://localhost:5000",
            "X-Title": "AirWatch Air Quality Monitor"
        }

        payload = {
            "model": "openai/gpt-4o-mini",
            "messages": api_messages,
            "temperature": 0.7,
            "max_tokens": 600
        }

        response = requests.post(
            "https://openrouter.ai/api/v1/chat/completions",
            headers=headers,
            json=payload,
            timeout=30
        )

        if response.status_code != 200:
            error_msg = response.json().get('error', {}).get('message', 'Unknown error')
            return jsonify({"reply": f"⚠️ API Error: {error_msg}"}), response.status_code

        result = response.json()
        reply = result.get('choices', [{}])[0].get('message', {}).get('content', 'No response generated')
        return jsonify({"reply": reply})

    except requests.exceptions.Timeout:
        return jsonify({"reply": "⚠️ Request timed out. Please try again."}), 504
    except Exception as e:
        return jsonify({"reply": f"⚠️ Chatbot error: {str(e)}"}), 500


# ─────────────────────────────────────────────
# Entry point
# ─────────────────────────────────────────────

if __name__ == "__main__":
    print("=" * 50)
    print("  Air Quality Monitor — starting on :5000")
    print("  OpenRouter Chatbot (Tencent Hy3) enabled")
    print("  Login system active")
    print("=" * 50)
    app.run(
        debug=os.environ.get("FLASK_DEBUG", "").lower() in {"1", "true", "yes"},
        port=int(os.environ.get("PORT", 5000)),
        host="0.0.0.0",
    )
