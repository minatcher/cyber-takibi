export const state = () => ({
  current: {
    sunrise: 6,
    sunset: 18,
    rain: 0,
    clouds: 0,
    windSpeed: 0,
    windDeg: 0,
    snow: 0,
    temp: 15,
    city: 'undefined',
    text: '(ramdomly set)',
  },
})

export const getters = {
  getValues(state) {
    return state.current
  },
}

export const mutations = {
  setValues(state, values) {
    state.current = values
  },
}

export function describeWeatherCode(code) {
  const descriptions = {
    0: 'Clear sky',
    1: 'Mainly clear',
    2: 'Partly cloudy',
    3: 'Overcast',
    45: 'Fog',
    48: 'Rime fog',
    51: 'Light drizzle',
    53: 'Drizzle',
    55: 'Heavy drizzle',
    56: 'Light freezing drizzle',
    57: 'Freezing drizzle',
    61: 'Light rain',
    63: 'Rain',
    65: 'Heavy rain',
    66: 'Light freezing rain',
    67: 'Freezing rain',
    71: 'Light snow',
    73: 'Snow',
    75: 'Heavy snow',
    77: 'Snow grains',
    80: 'Light rain showers',
    81: 'Rain showers',
    82: 'Violent rain showers',
    85: 'Light snow showers',
    86: 'Heavy snow showers',
    95: 'Thunderstorm',
    96: 'Thunderstorm with hail',
    99: 'Heavy thunderstorm with hail',
  }

  return descriptions[code] || 'Unknown conditions'
}

function requireFiniteNumber(value, field) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(
      `Invalid Open-Meteo response: ${field} must be a number`
    )
  }
  return value
}

const cityCache = new Map()

async function getCityName(latitude, longitude) {
  const fallback = `${latitude.toFixed(2)}, ${longitude.toFixed(2)}`
  const cacheKey = `${latitude.toFixed(4)},${longitude.toFixed(4)}`
  if (cityCache.has(cacheKey)) {
    return cityCache.get(cacheKey)
  }

  const params = new URLSearchParams({
    format: 'jsonv2',
    lat: String(latitude),
    lon: String(longitude),
    zoom: '10',
    addressdetails: '1',
    'accept-language': 'en',
  })
  const controller =
    typeof AbortController === 'undefined' ? null : new AbortController()
  let timeoutId

  try {
    const timeout = new Promise((_resolve, reject) => {
      timeoutId = setTimeout(() => {
        if (controller) {
          controller.abort()
        }
        reject(new Error('Reverse geocoding request timed out'))
      }, 5000)
    })
    const request = fetch(
        `https://nominatim.openstreetmap.org/reverse?${params.toString()}`,
        {
          referrerPolicy: 'strict-origin',
          ...(controller ? { signal: controller.signal } : {}),
        }
      ).then((response) => {
        if (!response.ok) {
          throw new Error(
            `Reverse geocoding failed with status ${response.status}`
          )
        }
        return response.json()
      })
    const result = await Promise.race([request, timeout])
    const address = result && result.address
    const city =
      address &&
      (address.city ||
        address.town ||
        address.village ||
        address.municipality ||
        address.hamlet ||
        address.county)
    if (typeof city !== 'string' || city.trim() === '') {
      return fallback
    }

    cityCache.set(cacheKey, city)
    return city
  } catch (error) {
    window.console.warn('Unable to resolve city name from coordinates', error)
    return fallback
  } finally {
    clearTimeout(timeoutId)
  }
}

export const actions = {
  async initWeather({ commit }, pos) {
    const latitude = requireFiniteNumber(pos.latitude, 'latitude')
    const longitude = requireFiniteNumber(pos.longitude, 'longitude')
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      throw new Error('Invalid coordinates for Open-Meteo request')
    }

    const params = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      current:
        'temperature_2m,rain,snowfall,cloud_cover,wind_speed_10m,wind_direction_10m,weather_code',
      daily: 'sunrise,sunset',
      wind_speed_unit: 'ms',
      timeformat: 'unixtime',
      timezone: 'auto',
      forecast_days: '1',
    })
    const cityPromise = getCityName(latitude, longitude)
    const response = await fetch(
      `https://api.open-meteo.com/v1/forecast?${params.toString()}`
    )
    if (!response.ok) {
      throw new Error(`Open-Meteo request failed with status ${response.status}`)
    }
    const result = await response.json()

    if (
      !result ||
      !result.current ||
      !result.daily ||
      !Array.isArray(result.daily.sunrise) ||
      !Array.isArray(result.daily.sunset) ||
      result.daily.sunrise.length === 0 ||
      result.daily.sunset.length === 0
    ) {
      throw new Error('Invalid Open-Meteo response structure')
    }

    const current = result.current
    const windDirection = requireFiniteNumber(
      current.wind_direction_10m,
      'current.wind_direction_10m'
    )
    const values = {
      sunrise: requireFiniteNumber(result.daily.sunrise[0], 'daily.sunrise[0]'),
      sunset: requireFiniteNumber(result.daily.sunset[0], 'daily.sunset[0]'),
      rain: requireFiniteNumber(current.rain, 'current.rain'),
      clouds: requireFiniteNumber(current.cloud_cover, 'current.cloud_cover'),
      windSpeed: requireFiniteNumber(
        current.wind_speed_10m,
        'current.wind_speed_10m'
      ),
      windDeg: ((windDirection % 360) + 360) % 360,
      snow: requireFiniteNumber(current.snowfall, 'current.snowfall'),
      temp: Math.round(
        requireFiniteNumber(current.temperature_2m, 'current.temperature_2m')
      ),
      city: await cityPromise,
      text: describeWeatherCode(
        requireFiniteNumber(current.weather_code, 'current.weather_code')
      ),
    }

    commit('setValues', values)
    return true
  },
  defineWeather({ commit }, val) {
    return new Promise((resolve) => {
      window.console.log('apply defined weather', val)
      commit('setValues', val)
      resolve(true)
    })
  },
}
