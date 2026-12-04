// ===== 1. Настройки =====
// Open-Meteo — бесплатный API погоды: без регистрации и ключа
const GEO_URL = "https://geocoding-api.open-meteo.com/v1/search"; // город → координаты
const WEATHER_URL = "https://api.open-meteo.com/v1/forecast";     // координаты → погода
const DEFAULT_CITY = "Bishkek"; // город при открытии сайта (можно поменять на свой)

// ===== 2. Элементы страницы =====
const form = document.getElementById("search-form");
const input = document.getElementById("city-input");
const statusEl = document.getElementById("status");
const weatherEl = document.getElementById("weather");
const favToggle = document.getElementById("fav-toggle");
const favoritesEl = document.getElementById("favorites");
const nearbyEl = document.getElementById("nearby");
let currentCity = ""; // город на экране (нужен для «избранного»); let — потому что значение меняется

// ===== 3. Код погоды (WMO) → текст и иконка =====
// API возвращает погоду числом (weather_code), мы переводим его в понятный вид
function describe(code) {
  if (code === 0) return ["Ясно", "☀️"];
  if (code <= 2) return ["Малооблачно", "🌤️"];
  if (code === 3) return ["Пасмурно", "☁️"];
  if (code <= 48) return ["Туман", "🌫️"];
  if (code <= 57) return ["Морось", "🌦️"];
  if (code <= 67) return ["Дождь", "🌧️"];
  if (code <= 77) return ["Снег", "🌨️"];
  if (code <= 82) return ["Ливень", "🌧️"];
  if (code <= 86) return ["Снегопад", "🌨️"];
  return ["Гроза", "⛈️"];
}

// ===== 4. Запросы к API =====
async function getJSON(url) {
  const response = await fetch(url); // отправляем запрос
  if (!response.ok) throw new Error("Ошибка сервера: " + response.status);
  return response.json(); // ответ (JSON) → объект JavaScript
}

async function loadWeather(city) {
  weatherEl.hidden = true;
  nearbyEl.hidden = true;
  statusEl.textContent = "Загрузка…";

  try {
    // Шаг 1: город → координаты
    const geo = await getJSON(
      `${GEO_URL}?name=${encodeURIComponent(city)}&count=1&language=ru`
    );
    if (!geo.results) {
      statusEl.textContent = "Город не найден. Проверьте название.";
      return;
    }
    const { name, country, latitude, longitude } = geo.results[0];

    // Шаг 2: координаты → погода
    const data = await getJSON(
      `${WEATHER_URL}?latitude=${latitude}&longitude=${longitude}` +
      `&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
      `&timezone=auto&forecast_days=5`
    );

    render(name, country, data);
    loadNeighbors(latitude, longitude, data.current.temperature_2m); // сравнение с соседними городами
    statusEl.textContent = "";
  } catch (error) {
    console.error(error);
    statusEl.textContent = "Не удалось загрузить данные. Проверьте подключение к интернету.";
  }
}

// ===== 5. Вывод данных на страницу =====
function render(name, country, data) {
  const now = data.current;
  const [text, icon] = describe(now.weather_code);

  const rainChance = data.daily.precipitation_probability_max[0] ?? 0; // шанс дождя сегодня, %
  currentCity = name;                                 // запоминаем город на экране
  favToggle.checked = getFavorites().includes(name);  // галочка стоит, если город уже в избранном
  document.getElementById("advice").textContent =
    advice(now.apparent_temperature, now.weather_code, rainChance);

  document.getElementById("city").textContent = country ? `${name}, ${country}` : name;
  document.getElementById("temp").textContent = Math.round(now.temperature_2m) + "°";
  document.getElementById("desc").textContent = text;
  document.getElementById("icon").textContent = icon;
  document.getElementById("feels").textContent = Math.round(now.apparent_temperature) + "°";
  document.getElementById("humidity").textContent = now.relative_humidity_2m + "%";
  document.getElementById("wind").textContent = Math.round(now.wind_speed_10m) + " км/ч";

  // Прогноз: по одной строке на каждый день
  const days = data.daily;
  document.getElementById("forecast").innerHTML = days.time.map((date, i) => {
    const day = i === 0
      ? "Сегодня"
      : new Date(date + "T12:00:00").toLocaleDateString("ru-RU", { weekday: "long" });
    const [, dayIcon] = describe(days.weather_code[i]);
    const max = Math.round(days.temperature_2m_max[i]);
    const min = Math.round(days.temperature_2m_min[i]);
    return `<li><span class="day">${day}</span><span class="ico">${dayIcon}</span><span class="range"><b>${max}°</b>${min}°</span></li>`;
  }).join("");

  weatherEl.hidden = false;
}

// ===== 6. Избранное (хранится в браузере — localStorage) =====
function getFavorites() {
  try {
    return JSON.parse(localStorage.getItem("favorites")) || []; // строка JSON → массив
  } catch {
    return []; // данных нет или они повреждены
  }
}

function saveFavorites(list) {
  localStorage.setItem("favorites", JSON.stringify(list)); // массив → строка JSON
}

// Рисуем кнопки избранных городов под поиском
function renderFavorites() {
  favoritesEl.innerHTML = ""; // убираем старые кнопки
  getFavorites().forEach((city) => {
    const button = document.createElement("button"); // создаём элемент
    button.type = "button";
    button.textContent = city;
    button.addEventListener("click", () => loadWeather(city));
    favoritesEl.appendChild(button); // добавляем на страницу
  });
}

// ===== 7. Подсказка: что надеть и брать ли зонт =====
function advice(feels, code, rainChance) {
  let clothes;
  if (feels < -10) clothes = "Очень холодно: тёплая куртка, шапка, шарф и перчатки";
  else if (feels < 0) clothes = "Мороз: зимняя куртка и шапка";
  else if (feels < 10) clothes = "Холодно: тёплая куртка";
  else if (feels < 18) clothes = "Прохладно: лёгкая куртка или свитер";
  else if (feels < 25) clothes = "Тепло: футболка и лёгкая одежда";
  else clothes = "Жарко: лёгкая одежда и головной убор";

// дождь по коду погоды: морось и дождь (51–67), ливень (80–82), гроза (95+)
  const rainy = (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;
  // снег по коду погоды: снег (71–77), снегопад (85–86)
  const snowy = (code >= 71 && code <= 77) || (code >= 85 && code <= 86);

  let umbrella = "Зонт не нужен";
  if (rainy) umbrella = "Возьмите зонт";
  else if (snowy) umbrella = "Идёт снег — возьмите зонт";
  else if (rainChance >= 50) umbrella = "Возможны осадки — зонт не помешает";

  return `${clothes}. ${umbrella}.`;
}

// ===== 8. Соседние города =====
// Небольшой список городов: [название, широта, долгота]
const CITIES = [
  ["Лондон", 51.51, -0.13], ["Париж", 48.86, 2.35], ["Берлин", 52.52, 13.41],
  ["Мадрид", 40.42, -3.7], ["Рим", 41.9, 12.5], ["Стамбул", 41.01, 28.98],
  ["Варшава", 52.23, 21.01], ["Киев", 50.45, 30.52], ["Минск", 53.9, 27.57],
  ["Москва", 55.76, 37.62], ["Санкт-Петербург", 59.93, 30.34], ["Баку", 40.41, 49.87],
  ["Тбилиси", 41.72, 44.79], ["Ереван", 40.18, 44.51], ["Астана", 51.17, 71.43],
  ["Алматы", 43.24, 76.89], ["Ташкент", 41.3, 69.24], ["Бишкек", 42.87, 74.59],
  ["Душанбе", 38.56, 68.77], ["Ашхабад", 37.96, 58.33], ["Тегеран", 35.69, 51.39],
  ["Дубай", 25.2, 55.27], ["Дели", 28.61, 77.21], ["Пекин", 39.9, 116.41],
  ["Токио", 35.68, 139.69], ["Сеул", 37.57, 126.98], ["Бангкок", 13.76, 100.5],
  ["Сингапур", 1.35, 103.82], ["Каир", 30.04, 31.24], ["Нью-Йорк", 40.71, -74.01],
  ["Лос-Анджелес", 34.05, -118.24], ["Мехико", 19.43, -99.13], ["Сан-Паулу", -23.55, -46.63],
  ["Йоханнесбург", -26.2, 28.05], ["Сидней", -33.87, 151.21],
];

// Находим 3 ближайших к точке города из списка
function nearestCities(lat, lon) {
  return CITIES
    .map(([name, cLat, cLon]) => {
      // расстояние в км по теореме Пифагора (1° ≈ 111 км); долготу «сжимаем» косинусом широты
      const km = Math.hypot(cLat - lat, (cLon - lon) * Math.cos(lat * Math.PI / 180)) * 111;
      return { name, lat: cLat, lon: cLon, km };
    })
    .filter((city) => city.km > 30 && city.km < 2000) // не сам город и не слишком далеко
    .sort((a, b) => a.km - b.km)                       // от ближайшего к дальнему
    .slice(0, 3);                                      // берём первые три
}

async function loadNeighbors(lat, lon, temp) {
  const near = nearestCities(lat, lon);
  if (near.length === 0) return; // рядом нет городов из списка — блок не показываем

  try {
    // Promise.all отправляет все запросы одновременно и ждёт, пока придут все ответы
    const results = await Promise.all(near.map((city) =>
      getJSON(`${WEATHER_URL}?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,weather_code`)
    ));

    document.getElementById("nearby-list").innerHTML = near.map((city, i) => {
      const t = results[i].current.temperature_2m;
      const [, icon] = describe(results[i].current.weather_code);
      const diff = Math.round(t) - Math.round(temp); // разница с выбранным городом
      const sign = diff > 0 ? "+" : "";
      return `<li><span class="day">${city.name}<small>≈ ${Math.round(city.km)} км</small></span><span class="ico">${icon}</span><span class="range"><b>${Math.round(t)}°</b>${sign}${diff}°</span></li>`;
    }).join("");
    nearbyEl.hidden = false;
  } catch (error) {
    console.error(error); // сравнение — дополнение: при ошибке просто не показываем
  }
}

// ===== 9. События =====
form.addEventListener("submit", (event) => {
  event.preventDefault(); // страница не перезагружается
  const city = input.value.trim();
  if (city) loadWeather(city);
});

// Галочка «В избранное»
favToggle.addEventListener("change", () => {
  const list = getFavorites().filter((city) => city !== currentCity); // убираем город из списка (если он там был)
  if (favToggle.checked) list.push(currentCity);                      // а если галочка стоит — добавляем
  saveFavorites(list);
  renderFavorites();
});

renderFavorites();                                  // показываем сохранённые города
loadWeather(getFavorites()[0] || DEFAULT_CITY);     // при открытии: первый избранный город или город по умолчанию
