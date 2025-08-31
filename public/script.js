class WeatherApp {
    constructor() {
        this.currentUnit = 'metric';
        this.currentTheme = 'light';
        this.currentLocation = null;
        this.searchTimeout = null;
        this.lastUpdated = null;
        this.map = null;
        this.currentWeatherLayer = null;
        this.init();
    }
    init() {
        this.bindEvents();
        this.updateDateTime();
        this.loadSavedSettings();
        this.setInterval();
    }
    bindEvents() {
        document.querySelectorAll('.nav-item').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const tab = e.currentTarget.dataset.tab;
                this.switchTab(tab);
            });
        });
        const cityInput = document.getElementById('cityInput');
        const searchSuggestions = document.getElementById('searchSuggestions');
        const locationBtn = document.getElementById('locationBtn');
        cityInput.addEventListener('input', (e) => {
            clearTimeout(this.searchTimeout);
            const query = e.target.value.trim(); 
            if (query.length >= 2) {
                this.searchTimeout = setTimeout(() => {
                    this.searchCities(query);
                }, 300);
            } else {
                this.hideSuggestions();
            }
        });
        cityInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                const query = e.target.value.trim();
                if (query) {
                    this.hideSuggestions();
                    this.getWeatherByCity(query);
                }
            }
        });
        cityInput.addEventListener('blur', () => {
            setTimeout(() => this.hideSuggestions(), 200);
        });
        locationBtn.addEventListener('click', () => {
            this.getCurrentLocation();
        });
        document.getElementById('themeToggle').addEventListener('click', () => {
            this.toggleTheme();
        });
        document.querySelectorAll('.unit-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const unit = e.currentTarget.dataset.unit;
                this.switchUnit(unit);
            });
        });
        document.querySelectorAll('.map-layer-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const layer = e.currentTarget.dataset.layer;
                this.switchMapLayer(layer);
            });
        });
        document.getElementById('retryBtn').addEventListener('click', () => {
            if (this.currentLocation) {
                this.getWeatherByCoords(this.currentLocation.lat, this.currentLocation.lon);
            }
        });
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.search-container')) {
                this.hideSuggestions();
            }
        });
    }
    setInterval() {
        setInterval(() => {
            this.updateDateTime();
        }, 60000);
        
        setInterval(() => {
            if (this.currentLocation) {
                this.getWeatherByCoords(this.currentLocation.lat, this.currentLocation.lon, false);
            }
        }, 600000);
    }
    loadSavedSettings() {
        let savedTheme = 'light';
        let savedUnit = 'metric';
        try {
            savedTheme = localStorage.getItem('weather-theme') || 'light';
            savedUnit = localStorage.getItem('weather-unit') || 'metric';
        } catch (e) {
            console.warn('localStorage not available, using defaults');
        }
        this.currentTheme = savedTheme;
        this.currentUnit = savedUnit;
        document.documentElement.setAttribute('data-theme', savedTheme);
        document.querySelectorAll('.unit-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.unit === savedUnit);
        });
        this.updateThemeIcon();
    }
    switchTab(tabName) {
        document.querySelectorAll('.nav-item').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === tabName);
        });
        document.querySelectorAll('.tab-content').forEach(content => {
            content.classList.toggle('active', content.id === tabName);
        });
        if (tabName === 'forecast' && this.currentLocation) {
            this.loadForecastData();
        } else if (tabName === 'hourly' && this.currentLocation) {
            this.loadHourlyData();
        } else if (tabName === 'maps') {
            setTimeout(() => {
                this.initializeMap();
            }, 100); 
        }
    }
    async searchCities(query) {
        try {
            const response = await fetch(`/api/search-cities/${encodeURIComponent(query)}`);
            const cities = await response.json();
            this.displaySuggestions(cities);
        } catch (error) {
            console.error('Search error:', error);
        }
    }
    displaySuggestions(cities) {
        const suggestionsContainer = document.getElementById('searchSuggestions');
        if (cities.length === 0) {
            this.hideSuggestions();
            return;
        }
        suggestionsContainer.innerHTML = cities.map(city => `
            <div class="suggestion-item" onclick="app.selectCity('${city.name}', '${city.country}', ${city.lat}, ${city.lon})">
                <i class="fas fa-map-marker-alt"></i>
                <div class="suggestion-text">
                    <div class="suggestion-name">${city.name}</div>
                    <div class="suggestion-location">${city.displayName}</div>
                </div>
            </div>
        `).join('');
        suggestionsContainer.style.display = 'block';
    }
    hideSuggestions() {
        document.getElementById('searchSuggestions').style.display = 'none';
    }
    selectCity(name, country, lat, lon) {
        document.getElementById('cityInput').value = `${name}, ${country}`;
        this.hideSuggestions();
        this.getWeatherByCoords(lat, lon);
    }
    async getCurrentLocation() {
        const locationBtn = document.getElementById('locationBtn');
        const originalHTML = locationBtn.innerHTML;
        locationBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
        locationBtn.disabled = true;
        if (!navigator.geolocation) {
            this.showError('Geolocation is not supported by this browser');
            locationBtn.innerHTML = originalHTML;
            locationBtn.disabled = false;
            return;
        }
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const { latitude, longitude } = position.coords;
                this.getWeatherByCoords(latitude, longitude);
                locationBtn.innerHTML = originalHTML;
                locationBtn.disabled = false;
            },
            (error) => {
                let message = 'Unable to get your location';
                switch (error.code) {
                    case error.PERMISSION_DENIED:
                        message = 'Location access denied by user';
                        break;
                    case error.POSITION_UNAVAILABLE:
                        message = 'Location information is unavailable';
                        break;
                    case error.TIMEOUT:
                        message = 'Location request timed out';
                        break;
                }
                this.showError(message);
                locationBtn.innerHTML = originalHTML;
                locationBtn.disabled = false;
            },
            { timeout: 10000, enableHighAccuracy: true }
        );
    }
    async getWeatherByCity(city) {
        this.showLoading();
        try {
            const response = await fetch('/api/current-weather', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ city })
            });
            const data = await response.json();
            
            if (!response.ok) {
                throw new Error(data.error || 'Failed to fetch weather data');
            }
            this.currentLocation = { lat: data.lat, lon: data.lon };
            this.displayCurrentWeather(data);
            this.loadAdditionalData();
            this.hideLoading();
        } catch (error) {
            this.hideLoading();
            this.showError(error.message);
        }
    }
    async getWeatherByCoords(lat, lon, showLoading = true) {
        if (showLoading) this.showLoading();
        this.currentLocation = { lat, lon };
        try {
            const response = await fetch('/api/current-weather', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ city: `${lat},${lon}` })
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || 'Failed to fetch weather data');
            }
            this.currentLocation = { lat: data.lat, lon: data.lon };
            this.displayCurrentWeather(data);
            this.loadAdditionalData();
            this.hideLoading();
        } catch (error) {
            this.hideLoading();
            this.showError('Failed to get weather for your location');
        }
    }
    async loadAdditionalData() {
        if (!this.currentLocation) return;
        try {
            await this.loadForecastData();
            await this.loadAirQuality();
        } catch (error) {
            console.error('Error loading additional data:', error);
        }
    }
    async loadForecastData() {
        if (!this.currentLocation) return;
        try {
            const response = await fetch('/api/forecast', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(this.currentLocation)
            });
            const data = await response.json();
            if (response.ok) {
                this.displayForecast(data.forecast);
                this.displayHourlyForecast(data.hourly);
                this.displayQuickForecast(data.forecast.slice(0, 3));
            }
        } catch (error) {
            console.error('Forecast error:', error);
        }
    }
    async loadHourlyData() {
        return;
    }
    async loadAirQuality() {
        if (!this.currentLocation) return;
        try {
            const response = await fetch('/api/air-quality', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(this.currentLocation)
            });
            const data = await response.json();
            if (response.ok) {
                this.displayAirQuality(data);
            }
        } catch (error) {
            console.error('Air quality error:', error);
        }
    }
    displayCurrentWeather(data) {
        document.getElementById('currentLocation').textContent = `${data.city}, ${data.country}`;
        const iconElement = document.getElementById('currentWeatherIcon');
        iconElement.innerHTML = this.getWeatherIcon(data.icon, data.main);
        document.getElementById('currentTemperature').textContent = `${data.temperature}°`;
        document.getElementById('feelsLike').textContent = data.feelsLike;
        document.getElementById('weatherDescription').textContent = this.capitalize(data.description);
        document.getElementById('visibility').textContent = `${data.visibility} km`;
        document.getElementById('windSpeed').textContent = `${data.windSpeed} m/s`;
        document.getElementById('humidity').textContent = `${data.humidity}%`;
        document.getElementById('pressure').textContent = `${data.pressure} hPa`;
        document.getElementById('cloudCover').textContent = `${data.clouds}%`;
        document.getElementById('windDirection').textContent = this.getWindDirection(data.windDirection);
        document.getElementById('sunrise').textContent = this.formatTime(data.sunrise, data.timezone);
        document.getElementById('sunset').textContent = this.formatTime(data.sunset, data.timezone);
        this.updateHeroBackground(data.main, data.icon);
        this.hideError();
        document.querySelector('.tab-content.active').style.display = 'block';
        this.lastUpdated = new Date();
        this.updateLastUpdatedTime();
        this.updateMapLocation(data.lat, data.lon);
    }
    displayForecast(forecast) {
        const forecastGrid = document.getElementById('forecastGrid');   
        forecastGrid.innerHTML = forecast.map((day, index) => `
            <div class="forecast-card ${index === 0 ? 'today' : ''}">
                <div class="forecast-header">
                    <div class="forecast-day">${index === 0 ? 'Today' : day.date.split(',')[0]}</div>
                    <div class="forecast-date">${index === 0 ? day.date.split(',')[1]?.trim() : day.date.split(' ').slice(1).join(' ')}</div>
                </div>
                <div class="forecast-body">
                    <div class="forecast-icon">${this.getWeatherIcon(day.icon, day.main)}</div>
                    <div class="forecast-temps">
                        <span class="temp-high">${day.tempMax}°</span>
                        <span class="temp-low">${day.tempMin}°</span>
                    </div>
                    <div class="forecast-description">${this.capitalize(day.description)}</div>
                    <div class="forecast-details">
                        <div class="forecast-detail">
                            <div class="detail-label">Rain</div>
                            <div class="detail-value">${day.pop}%</div>
                        </div>
                        <div class="forecast-detail">
                            <div class="detail-label">Humidity</div>
                            <div class="detail-value">${day.humidity}%</div>
                        </div>
                        <div class="forecast-detail">
                            <div class="detail-label">Wind</div>
                            <div class="detail-value">${day.windSpeed} m/s</div>
                        </div>
                        <div class="forecast-detail">
                            <div class="detail-label">UV Index</div>
                            <div class="detail-value">${Math.round(day.uvi)}</div>
                        </div>
                    </div>
                </div>
            </div>
        `).join('');
    }
    displayHourlyForecast(hourly) {
        const hourlyContainer = document.getElementById('hourlyForecast');   
        hourlyContainer.innerHTML = hourly.map(hour => `
            <div class="hourly-item">
                <div class="hourly-time">${hour.time}</div>
                <div class="hourly-icon">${this.getWeatherIcon(hour.icon)}</div>
                <div class="hourly-temp">${hour.temperature}°</div>
                <div class="hourly-details">
                    <div class="hourly-detail">
                        <i class="fas fa-tint"></i>
                        <span>${hour.pop}%</span>
                    </div>
                    <div class="hourly-detail">
                        <i class="fas fa-wind"></i>
                        <span>${hour.windSpeed} m/s</span>
                    </div>
                    <div class="hourly-detail">
                        <i class="fas fa-eye"></i>
                        <span>${hour.humidity}%</span>
                    </div>
                </div>
            </div>
        `).join('');
    }
    displayQuickForecast(forecast) {
        const quickContainer = document.getElementById('quickForecast');   
        quickContainer.innerHTML = forecast.map(day => `
            <div class="quick-forecast-item">
                <div class="forecast-time">${day.date.split(',')[0]}</div>
                <div class="forecast-temp">${day.tempMax}°/${day.tempMin}°</div>
            </div>
        `).join('');
    }
    displayAirQuality(data) {
        const aqiValue = document.getElementById('aqiValue');
        const aqiLabel = document.getElementById('aqiLabel');
        const airComponents = document.getElementById('airComponents');
        aqiValue.textContent = data.aqi;
        aqiValue.style.color = data.aqiLabel.color;
        aqiLabel.textContent = data.aqiLabel.label;
        aqiLabel.style.backgroundColor = data.aqiLabel.color;
        aqiLabel.style.color = 'white';
        const components = [
            { name: 'PM2.5', value: data.components.pm2_5, unit: 'μg/m³' },
            { name: 'PM10', value: data.components.pm10, unit: 'μg/m³' },
            { name: 'NO₂', value: data.components.no2, unit: 'μg/m³' },
            { name: 'O₃', value: data.components.o3, unit: 'μg/m³' }
        ];   
        airComponents.innerHTML = components.map(comp => `
            <div class="air-component">
                <div class="component-name">${comp.name}</div>
                <div class="component-value">${Math.round(comp.value)} ${comp.unit}</div>
            </div>
        `).join('');
    }
    updateHeroBackground(weatherMain, icon) {
        const heroBackground = document.getElementById('heroBackground');
        const weatherHero = document.querySelector('.weather-hero');
        let gradient;
        const isNight = icon.includes('n');
        switch (weatherMain.toLowerCase()) {
            case 'clear':
                gradient = isNight 
                    ? 'linear-gradient(135deg, #2c3e50, #34495e)'
                    : 'linear-gradient(135deg, #74b9ff, #0984e3)';
                break;
            case 'clouds':
                gradient = isNight
                    ? 'linear-gradient(135deg, #57606f, #3d4454)'
                    : 'linear-gradient(135deg, #a4b0be, #747d8c)';
                break;
            case 'rain':
            case 'drizzle':
                gradient = 'linear-gradient(135deg, #636e72, #2d3436)';
                break;
            case 'thunderstorm':
                gradient = 'linear-gradient(135deg, #2d3436, #636e72)';
                break;
            case 'snow':
                gradient = 'linear-gradient(135deg, #ddd6fe, #a78bfa)';
                break;
            case 'mist':
            case 'fog':
                gradient = 'linear-gradient(135deg, #b2bec3, #636e72)';
                break;
            default:
                gradient = 'linear-gradient(135deg, #667eea, #764ba2)';
        }   
        weatherHero.style.background = gradient;
    }
    getWeatherIcon(iconCode, weatherMain = '') {
        const iconMap = {
            '01d': '☀️', '01n': '🌙',
            '02d': '⛅', '02n': '☁️',
            '03d': '☁️', '03n': '☁️',
            '04d': '☁️', '04n': '☁️',
            '09d': '🌧️', '09n': '🌧️',
            '10d': '🌦️', '10n': '🌧️',
            '11d': '⛈️', '11n': '⛈️',
            '13d': '❄️', '13n': '❄️',
            '50d': '🌫️', '50n': '🌫️'
        };   
        
        return iconMap[iconCode] || this.getWeatherEmojiByMain(weatherMain);
    }
    getWeatherEmojiByMain(weatherMain) {
        const emojiMap = {
            'Clear': '☀️',
            'Clouds': '☁️',
            'Rain': '🌧️',
            'Drizzle': '🌦️',
            'Thunderstorm': '⛈️',
            'Snow': '❄️',
            'Mist': '🌫️',
            'Smoke': '🌫️',
            'Haze': '🌫️',
            'Dust': '🌫️',
            'Fog': '🌫️',
            'Sand': '🌫️',
            'Ash': '🌫️',
            'Squall': '💨',
            'Tornado': '🌪️'
        };   
        
        return emojiMap[weatherMain] || '🌤️';
    }
    getWindDirection(degree) {
        const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
        const index = Math.round(degree / 22.5) % 16;
        return directions[index];
    }
    formatTime(timestamp, timezone) {
        const date = new Date((timestamp + timezone) * 1000);
        return date.toLocaleTimeString('en-US', { 
            hour: 'numeric', 
            minute: '2-digit',
            hour12: true,
            timeZone: 'UTC'
        });
    }
    updateDateTime() {
        const now = new Date();
        const options = {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
            hour12: true
        };   
        document.getElementById('currentDateTime').textContent = now.toLocaleDateString('en-US', options);
    }
    updateLastUpdatedTime() {
        const lastUpdatedElement = document.getElementById('lastUpdated');
        if (this.lastUpdated && lastUpdatedElement) {
            const timeString = this.lastUpdated.toLocaleTimeString('en-US', {
                hour: 'numeric',
                minute: '2-digit',
                hour12: true
            });
            lastUpdatedElement.textContent = timeString;
        }
    }
    toggleTheme() {
        this.currentTheme = this.currentTheme === 'light' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', this.currentTheme);
        try {
            localStorage.setItem('weather-theme', this.currentTheme);
        } catch (e) {
            console.warn('Could not save theme preference');
        }
        this.updateThemeIcon();
    }
    updateThemeIcon() {
        const themeToggle = document.getElementById('themeToggle');
        const icon = themeToggle.querySelector('i');   
        
        if (this.currentTheme === 'dark') {
            icon.className = 'fas fa-moon';
        } else {
            icon.className = 'fas fa-sun';
        }
    }
    switchUnit(unit) {
        if (unit === this.currentUnit) return;
        this.currentUnit = unit;
        try {
            localStorage.setItem('weather-unit', unit);
        } catch (e) {
            console.warn('Could not save unit preference');
        }
        document.querySelectorAll('.unit-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.unit === unit);
        });    
        if (this.currentLocation) {
            this.getWeatherByCoords(this.currentLocation.lat, this.currentLocation.lon);
        }
    }
    switchMapLayer(layer) {
        document.querySelectorAll('.map-layer-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.layer === layer);
        });
        if (this.map && this.currentLocation) {
            this.updateWeatherLayer(layer);
        }
    }    
    initializeMap() {
        if (document.getElementById('weatherMap') && !this.map) {
            const defaultLat = this.currentLocation ? this.currentLocation.lat : 40.7128;
            const defaultLon = this.currentLocation ? this.currentLocation.lon : -74.0060;       
            this.map = L.map('weatherMap').setView([defaultLat, defaultLon], 8);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '© OpenStreetMap contributors'
            }).addTo(this.map);
            this.updateWeatherLayer('temp');
            this.map.on('click', (e) => this.handleMapClick(e));
            if (this.currentLocation) {
                L.marker([this.currentLocation.lat, this.currentLocation.lon])
                    .addTo(this.map)
                    .bindPopup('Current Location');
            }
        }
    }
    updateWeatherLayer(layerType) {
        if (!this.map) return;
        const API_KEY = '4bfa714a120d98be446d98523f79245b'; 
        const weatherLayers = {
            temp: `https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png?appid=${API_KEY}`,
            precipitation: `https://tile.openweathermap.org/map/precipitation_new/{z}/{x}/{y}.png?appid=${API_KEY}`,
            wind: `https://tile.openweathermap.org/map/wind_new/{z}/{x}/{y}.png?appid=${API_KEY}`,
            pressure: `https://tile.openweathermap.org/map/pressure_new/{z}/{x}/{y}.png?appid=${API_KEY}`
        };
        if (this.currentWeatherLayer) {
            this.map.removeLayer(this.currentWeatherLayer);
        }
        if (weatherLayers[layerType]) {
            this.currentWeatherLayer = L.tileLayer(weatherLayers[layerType], {
                attribution: 'Weather data © OpenWeatherMap',
                opacity: 0.6
            }).addTo(this.map);
        }
    }
    async handleMapClick(e) {
        const lat = e.latlng.lat.toFixed(4);
        const lon = e.latlng.lng.toFixed(4);
        try {
            const response = await fetch('/api/current-weather', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ city: `${lat},${lon}` })
            });
            const data = await response.json();
            if (response.ok) {
                const popup = L.popup()
                    .setLatLng(e.latlng)
                    .setContent(`
                        <div style="text-align: center; min-width: 150px;">
                            <h4 style="margin: 5px 0;">${data.city}</h4>
                            <p style="margin: 5px 0; font-size: 18px;"><strong>${data.temperature}°C</strong></p>
                            <p style="margin: 5px 0; text-transform: capitalize;">${data.description}</p>
                            <p style="margin: 2px 0; font-size: 12px;">Humidity: ${data.humidity}%</p>
                            <p style="margin: 2px 0; font-size: 12px;">Wind: ${data.windSpeed} m/s</p>
                        </div>
                    `)
                    .openOn(this.map);
            }
        } catch (error) {
            console.error('Error fetching weather data for map click:', error);
        }
    }
    updateMapLocation(lat, lon) {
        if (this.map) {
            this.map.setView([lat, lon], 10);
            this.map.eachLayer(layer => {
                if (layer instanceof L.Marker) {
                    this.map.removeLayer(layer);
                }
            });
            L.marker([lat, lon])
                .addTo(this.map)
                .bindPopup('Current Location')
                .openPopup();
        }
    }
    showLoading() {
        document.getElementById('loadingOverlay').style.display = 'flex';
    }
    hideLoading() {
        document.getElementById('loadingOverlay').style.display = 'none';
    }
    showError(message) {
        document.getElementById('errorMessage').textContent = message;
        document.getElementById('errorContainer').style.display = 'flex';
        this.hideLoading();
    }
    hideError() {
        document.getElementById('errorContainer').style.display = 'none';
    }
    capitalize(str) {
        return str.charAt(0).toUpperCase() + str.slice(1);
    }
}
const app = new WeatherApp();
window.app = app;