const express = require('express');
const fetch = require('node-fetch');
const path = require('path');
const app = express();
const PORT = 3000;

const API_KEY = '42747a502521ea7c4e43360a223f7832';

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});
app.post('/api/current-weather', async (req, res) => {
    try {
        const { city } = req.body;
        if (!city) {
            return res.status(400).json({ error: 'City name is required' });
        }
        let weatherUrl;
        const coordPattern = /^-?\d+\.?\d*,-?\d+\.?\d*$/;
        if (coordPattern.test(city)) {
            const [lat, lon] = city.split(',');
            weatherUrl = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`;
        } else {
            weatherUrl = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)}&appid=${API_KEY}&units=metric`;
        }
        const weatherResponse = await fetch(weatherUrl);
        const weatherData = await weatherResponse.json();
        if (!weatherResponse.ok) {
            return res.status(404).json({ error: weatherData.message || 'City not found' });
        }
        const currentWeather = {
            city: weatherData.name,
            country: weatherData.sys.country,
            temperature: Math.round(weatherData.main.temp),
            feelsLike: Math.round(weatherData.main.feels_like),
            description: weatherData.weather[0].description,
            main: weatherData.weather[0].main,
            icon: weatherData.weather[0].icon,
            humidity: weatherData.main.humidity,
            pressure: weatherData.main.pressure,
            windSpeed: weatherData.wind.speed,
            windDirection: weatherData.wind.deg,
            visibility: weatherData.visibility / 1000,
            clouds: weatherData.clouds.all,
            sunrise: weatherData.sys.sunrise,
            sunset: weatherData.sys.sunset,
            timezone: weatherData.timezone,
            lat: weatherData.coord.lat,
            lon: weatherData.coord.lon
        };
        res.json(currentWeather);
    } catch (error) {
        console.error('Current Weather API Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});
app.post('/api/forecast', async (req, res) => {
    try {
        const { lat, lon } = req.body;
        if (!lat || !lon) {
            return res.status(400).json({ error: 'Coordinates are required' });
        }
        let weatherUrl = `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`;
        try {
            weatherUrl = `https://api.openweathermap.org/data/2.5/onecall?lat=${lat}&lon=${lon}&exclude=minutely,alerts&appid=${API_KEY}&units=metric`;
            const weatherResponse = await fetch(weatherUrl);
            const weatherData = await weatherResponse.json();
            if (weatherResponse.ok && weatherData.daily) {
                const forecast = weatherData.daily.slice(0, 7).map(day => ({
                    date: new Date(day.dt * 1000).toLocaleDateString('en-US', { 
                        weekday: 'long', 
                        month: 'short', 
                        day: 'numeric' 
                    }),
                    tempMin: Math.round(day.temp.min),
                    tempMax: Math.round(day.temp.max),
                    description: day.weather[0].description,
                    icon: day.weather[0].icon,
                    main: day.weather[0].main,
                    humidity: day.humidity,
                    pressure: day.pressure,
                    windSpeed: day.wind_speed,
                    windDirection: day.wind_deg,
                    clouds: day.clouds,
                    pop: Math.round(day.pop * 100),
                    sunrise: day.sunrise,
                    sunset: day.sunset,
                    moonPhase: day.moon_phase,
                    uvi: day.uvi
                }));
                const hourlyForecast = weatherData.hourly.slice(0, 24).map(hour => ({
                    time: new Date(hour.dt * 1000).toLocaleTimeString('en-US', { 
                        hour: 'numeric',
                        hour12: true
                    }),
                    temperature: Math.round(hour.temp),
                    feelsLike: Math.round(hour.feels_like),
                    description: hour.weather[0].description,
                    icon: hour.weather[0].icon,
                    pop: Math.round(hour.pop * 100),
                    windSpeed: hour.wind_speed,
                    humidity: hour.humidity
                }));
                return res.json({
                    forecast: forecast,
                    hourly: hourlyForecast,
                    current: {
                        temperature: Math.round(weatherData.current.temp),
                        feelsLike: Math.round(weatherData.current.feels_like),
                        humidity: weatherData.current.humidity,
                        pressure: weatherData.current.pressure,
                        windSpeed: weatherData.current.wind_speed,
                        uvi: weatherData.current.uvi,
                        visibility: weatherData.current.visibility / 1000
                    }
                });
            }
        } catch (onecallError) {
            console.log('Onecall API failed, falling back to forecast API');
        }
        weatherUrl = `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`;
        const weatherResponse = await fetch(weatherUrl);
        const weatherData = await weatherResponse.json();
        if (!weatherResponse.ok) {
            return res.status(500).json({ error: 'Failed to fetch forecast data' });
        }
        const dailyData = {};
        weatherData.list.forEach(item => {
            const date = new Date(item.dt * 1000).toDateString();
            if (!dailyData[date]) {
                dailyData[date] = {
                    temps: [],
                    data: item,
                    date: new Date(item.dt * 1000).toLocaleDateString('en-US', { 
                        weekday: 'long', 
                        month: 'short', 
                        day: 'numeric' 
                    })
                };
            }
            dailyData[date].temps.push(item.main.temp);
        });
        const forecast = Object.values(dailyData).slice(0, 7).map((day, index) => ({
            date: day.date,
            tempMin: Math.round(Math.min(...day.temps)),
            tempMax: Math.round(Math.max(...day.temps)),
            description: day.data.weather[0].description,
            icon: day.data.weather[0].icon,
            main: day.data.weather[0].main,
            humidity: day.data.main.humidity,
            pressure: day.data.main.pressure,
            windSpeed: day.data.wind.speed,
            windDirection: day.data.wind.deg,
            clouds: day.data.clouds.all,
            pop: Math.round((day.data.pop || 0) * 100),
            sunrise: 0, 
            sunset: 0, 
            moonPhase: 0, 
            uvi: 0 ,
        }));
        const hourlyForecast = weatherData.list.slice(0, 24).map(hour => ({
            time: new Date(hour.dt * 1000).toLocaleTimeString('en-US', { 
                hour: 'numeric',
                hour12: true
            }),
            temperature: Math.round(hour.main.temp),
            feelsLike: Math.round(hour.main.feels_like),
            description: hour.weather[0].description,
            icon: hour.weather[0].icon,
            pop: Math.round((hour.pop || 0) * 100),
            windSpeed: hour.wind.speed,
            humidity: hour.main.humidity
        }));
        res.json({
            forecast: forecast,
            hourly: hourlyForecast,
            current: {
                temperature: Math.round(weatherData.list[0].main.temp),
                feelsLike: Math.round(weatherData.list[0].main.feels_like),
                humidity: weatherData.list[0].main.humidity,
                pressure: weatherData.list[0].main.pressure,
                windSpeed: weatherData.list[0].wind.speed,
                uvi: 0,
                visibility: (weatherData.list[0].visibility || 10000) / 1000
            }
        });
    } catch (error) {
        console.error('Forecast API Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});
app.post('/api/air-quality', async (req, res) => {
    try {
        const { lat, lon } = req.body;
        if (!lat || !lon) {
            return res.status(400).json({ error: 'Coordinates are required' });
        }
        const airQualityUrl = `https://api.openweathermap.org/data/2.5/air_pollution?lat=${lat}&lon=${lon}&appid=${API_KEY}`;
        const airResponse = await fetch(airQualityUrl);
        const airData = await airResponse.json();

        if (!airResponse.ok) {
            return res.status(500).json({ error: 'Failed to fetch air quality data' });
        }
        const aqiLabels = {
            1: { label: 'Good', color: '#50C878' },
            2: { label: 'Fair', color: '#FFD700' },
            3: { label: 'Moderate', color: '#FFA500' },
            4: { label: 'Poor', color: '#FF6347' },
            5: { label: 'Very Poor', color: '#DC143C' }
        };
        const airQuality = {
            aqi: airData.list[0].main.aqi,
            aqiLabel: aqiLabels[airData.list[0].main.aqi],
            components: {
                co: airData.list[0].components.co,
                no: airData.list[0].components.no,
                no2: airData.list[0].components.no2,
                o3: airData.list[0].components.o3,
                so2: airData.list[0].components.so2,
                pm2_5: airData.list[0].components.pm2_5,
                pm10: airData.list[0].components.pm10,
                nh3: airData.list[0].components.nh3
            }
        };
        res.json(airQuality);
    } catch (error) {
        console.error('Air Quality API Error:', error);
        res.status(500).json({ error: 'Failed to fetch air quality data' });
    }
});
app.get('/api/search-cities/:query', async (req, res) => {
    try {
        const query = req.params.query;
        if (!query || query.length < 2) {
            return res.json([]);
        }
        const geoUrl = `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(query)}&limit=5&appid=${API_KEY}`;
        const geoResponse = await fetch(geoUrl);
        const geoData = await geoResponse.json();
        const suggestions = geoData.map(city => ({
            name: city.name,
            country: city.country,
            state: city.state || '',
            lat: city.lat,
            lon: city.lon,
            displayName: `${city.name}, ${city.state ? city.state + ', ' : ''}${city.country}`
        }));
        res.json(suggestions);
    } catch (error) {
        console.error('Search Cities Error:', error);
        res.status(500).json({ error: 'Failed to search cities' });
    }
});
app.listen(PORT, () => {
    console.log(`Weather Forecast Server running on http://localhost:${PORT}`);
    console.log(`Make sure you didn't edit or delete the OpenWeather API key in server.js`);
});