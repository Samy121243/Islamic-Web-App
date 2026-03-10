// Theme & basic helpers
const body = document.body;
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

// Global data variables
let SLIDER_ITEMS = [];
let SURAH_METADATA = [];
let AZKAR_ITEMS = [];
let ARTICLES = [];
let ISLAMIC_EVENTS = [];

async function loadData() {
  try {
    const res = await fetch('http://localhost:5000/api/data');
    if (!res.ok) throw new Error('Failed to load data');
    const data = await res.json();
    SLIDER_ITEMS = data.sliderItems || [];
    SURAH_METADATA = data.surahMetadata || [];
    AZKAR_ITEMS = data.azkarItems || [];
    ARTICLES = data.articles || [];
    ISLAMIC_EVENTS = data.islamicEvents || [];
  } catch (err) {
    console.error('Error loading data:', err);
    // Fallback to static if API fails
    SLIDER_ITEMS = window.SLIDER_ITEMS || [];
    SURAH_METADATA = window.SURAH_METADATA || [];
    AZKAR_ITEMS = window.AZKAR_ITEMS || [];
    ARTICLES = window.ARTICLES || [];
    ISLAMIC_EVENTS = window.ISLAMIC_EVENTS || [];
  }
}

function initTheme() {
  const saved = localStorage.getItem("manara-theme");
  if (saved === "dark") body.classList.add("dark");
  const btn = $("#themeToggle");
  if (btn) {
    btn.textContent = body.classList.contains("dark") ? "☀️" : "🌙";
    btn.addEventListener("click", () => {
      body.classList.toggle("dark");
      const isDark = body.classList.contains("dark");
      btn.textContent = isDark ? "☀️" : "🌙";
      localStorage.setItem("manara-theme", isDark ? "dark" : "light");
    });
  }
}

function initNav() {
  const nav = document.querySelector(".main-nav");
  const toggle = $("#navToggle");
  if (!nav || !toggle) return;
  toggle.addEventListener("click", () => {
    nav.classList.toggle("open");
  });
  nav.addEventListener("click", (e) => {
    if (e.target.tagName === "A") {
      nav.classList.remove("open");
    }
  });
}

// Hero slider
function initSlider() {
  const container = $("#verseSlider");
  if (!container || !SLIDER_ITEMS.length) return;
  let idx = 0;
  function render() {
    const item = SLIDER_ITEMS[idx];
    container.innerHTML = `
      <div class="slider-card">
        <div class="slider-ayah">${item.text}</div>
        <div class="slider-ref">${item.ref}</div>
      </div>`;
  }
  render();
  setInterval(() => {
    idx = (idx + 1) % SLIDER_ITEMS.length;
    render();
  }, 7000);
}

// Quran section
let currentSurah = null;
let currentAyahs = [];
let currentAudio = null;
let currentSurahAudioList = [];
let currentSurahAudioIndex = 0;

async function fetchSurah(number) {
  const cacheKey = `surah-${number}`;
  const cached = localStorage.getItem(cacheKey);
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch {
      localStorage.removeItem(cacheKey);
    }
  }
  const res = await fetch(`https://api.alquran.cloud/v1/surah/${number}/ar.alafasy`);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const json = await res.json();
  if (json.status === "OK") {
    localStorage.setItem(cacheKey, JSON.stringify(json.data));
    return json.data;
  }
  throw new Error("فشل تحميل السورة");
}

function renderSurahList() {
  const list = $("#surahList");
  if (!list || !SURAH_METADATA.length) return;
  list.innerHTML = "";
  SURAH_METADATA.forEach((s) => {
    const li = document.createElement("li");
    li.className = "surah-item";
    li.dataset.number = s.number;
    li.innerHTML = `
      <span>
        <span class="surah-number">${s.number}</span>
        <span>${s.name}</span>
      </span>
      <span class="surah-ayahs">${s.ayahs}</span>
    `;
    list.appendChild(li);
  });

  list.addEventListener("click", async (e) => {
    const item = e.target.closest(".surah-item");
    if (!item) return;
    const num = Number(item.dataset.number);
    await loadSurah(num);
  });
}

async function loadSurah(number) {
  try {
    $("#quranContent").textContent = "جاري تحميل السورة...";
    const data = await fetchSurah(number);
    currentSurah = data;
    currentAyahs = data.ayahs || [];
    $("#currentSurahName").textContent = data.englishName
      ? `${data.name} - ${data.englishName}`
      : data.name;
    highlightActiveSurah(number);
    renderAyahs(currentAyahs);
    initSurahAudio(data);
  } catch (err) {
    const isFile = window.location && window.location.protocol === "file:";
    $("#quranContent").innerHTML = isFile
      ? `
        <div>
          <p><strong>مشكلة شائعة:</strong> أنت تفتح الموقع مباشرة من الملف (file://)، والمتصفح يمنع تحميل القرآن من الإنترنت.</p>
          <p>شغّل الموقع عبر سيرفر محلي ثم أعد المحاولة. مثال:</p>
          <p><code>python -m http.server 8000</code></p>
          <p>ثم افتح: <code>http://localhost:8000/</code></p>
        </div>
      `
      : "حدث خطأ أثناء تحميل السورة، تأكد من اتصالك بالإنترنت أو جرّب لاحقاً.";
  }
}

function highlightActiveSurah(number) {
  $$("#surahList .surah-item").forEach((li) => {
    li.classList.toggle("active", Number(li.dataset.number) === number);
  });
}

function renderAyahs(ayahs, searchTerm = "") {
  const container = $("#quranContent");
  if (!container) return;
  const term = searchTerm.trim();
  container.innerHTML = "";
  ayahs.forEach((a) => {
    let text = a.text;
    if (term) {
      const re = new RegExp(term, "gi");
      text = text.replace(re, (m) => `<mark>${m}</mark>`);
    }
    const span = document.createElement("span");
    span.className = "ayah";
    span.innerHTML = `${text} <span class="ayah-number">﴿${a.numberInSurah}﴾</span>`;
    container.appendChild(span);
  });
}

function initQuranSearch() {
  const surahSearch = $("#quranSearch");
  const ayahSearch = $("#ayahSearch");

  if (surahSearch) {
    surahSearch.addEventListener("input", () => {
      const term = surahSearch.value.trim();
      $$("#surahList .surah-item").forEach((li) => {
        const name = li.innerText || li.textContent;
        li.style.display = name.includes(term) ? "" : "none";
      });
    });
  }

  if (ayahSearch) {
    ayahSearch.addEventListener("input", () => {
      if (!currentAyahs.length) return;
      renderAyahs(currentAyahs, ayahSearch.value);
    });
  }
}

function initSurahAudio(data) {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  currentSurahAudioList = [];
  currentSurahAudioIndex = 0;
  if (!data || !data.ayahs) {
    $("#quranPlayBtn").disabled = true;
    $("#quranStopBtn").disabled = true;
    return;
  }
  currentSurahAudioList = data.ayahs
    .map((a) => a.audio)
    .filter((src) => typeof src === "string" && src.length > 0);
  if (!currentSurahAudioList.length) {
    $("#quranPlayBtn").disabled = true;
    $("#quranStopBtn").disabled = true;
    return;
  }
  currentAudio = new Audio(currentSurahAudioList[0]);
  $("#quranPlayBtn").disabled = false;
  $("#quranStopBtn").disabled = false;
}

function initQuranControls() {
  const nightToggle = $("#quranNightModeToggle");
  const reader = $("#quranReader");
  nightToggle?.addEventListener("click", () => {
    reader.classList.toggle("night");
  });

  $("#quranPlayBtn")?.addEventListener("click", () => {
    if (!currentSurahAudioList.length) return;
    // ابدأ من بداية السورة دائماً
    if (currentAudio) {
      currentAudio.pause();
      currentAudio = null;
    }
    currentSurahAudioIndex = 0;
    const playNext = () => {
      if (currentSurahAudioIndex >= currentSurahAudioList.length) {
        // انتهت السورة
        return;
      }
      const src = currentSurahAudioList[currentSurahAudioIndex];
      currentAudio = new Audio(src);
      currentAudio.onended = () => {
        currentSurahAudioIndex += 1;
        playNext();
      };
      currentAudio.play();
    };
    playNext();
  });
  $("#quranStopBtn")?.addEventListener("click", () => {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    }
    currentSurahAudioIndex = 0;
  });
}

// Azkar
function getAzkarState() {
  try {
    return JSON.parse(localStorage.getItem("manara-azkar") || "{}");
  } catch {
    return {};
  }
}

function setAzkarState(state) {
  localStorage.setItem("manara-azkar", JSON.stringify(state));
}

function renderAzkar() {
  const container = $("#azkarList");
  if (!container || !AZKAR_ITEMS.length) return;
  const state = getAzkarState();
  container.innerHTML = "";
  AZKAR_ITEMS.forEach((z) => {
    const currentCount = state[z.id]?.count ?? 0;
    const favorite = !!state[z.id]?.favorite;
    const card = document.createElement("article");
    card.className = "azkar-card";
    card.dataset.id = z.id;
    card.dataset.category = z.category;
    card.innerHTML = `
      <div class="azkar-title-row">
        <span class="azkar-category">${labelForCategory(z.category)}</span>
        <button class="bookmark-btn" aria-label="إضافة إلى المفضلة">${
          favorite ? "★" : "☆"
        }</button>
      </div>
      <div class="azkar-text">${z.text}</div>
      <div class="azkar-info">التكرار المقترح: ${z.count} مرة. ${z.virtue}</div>
      <div class="azkar-counter-row">
        <span class="azkar-counter">العد الحالي: <strong>${
          currentCount || 0
        }</strong></span>
        <div class="azkar-counter-buttons">
          <button class="btn btn-sm btn-outline" data-action="inc">زيادة</button>
          <button class="btn btn-sm btn-outline" data-action="reset">تصفير</button>
        </div>
      </div>
    `;
    container.appendChild(card);
  });

  container.addEventListener("click", (e) => {
    const card = e.target.closest(".azkar-card");
    if (!card) return;
    const id = card.dataset.id;
    const stateNow = getAzkarState();
    const data = stateNow[id] || { count: 0, favorite: false };
    if (e.target.matches(".bookmark-btn")) {
      data.favorite = !data.favorite;
      stateNow[id] = data;
      setAzkarState(stateNow);
      e.target.textContent = data.favorite ? "★" : "☆";
      e.target.classList.toggle("active", data.favorite);
      renderAzkarFavorites();
    }
    if (e.target.dataset.action === "inc") {
      data.count = (data.count || 0) + 1;
      stateNow[id] = data;
      setAzkarState(stateNow);
      const counter = card.querySelector(".azkar-counter strong");
      if (counter) counter.textContent = data.count;
    }
    if (e.target.dataset.action === "reset") {
      data.count = 0;
      stateNow[id] = data;
      setAzkarState(stateNow);
      const counter = card.querySelector(".azkar-counter strong");
      if (counter) counter.textContent = "0";
    }
  });
}

function labelForCategory(cat) {
  switch (cat) {
    case "morning":
      return "أذكار الصباح";
    case "evening":
      return "أذكار المساء";
    case "sleep":
      return "أذكار النوم";
    case "prayer":
      return "أذكار بعد الصلاة";
    default:
      return "ذكر عام";
  }
}

function initAzkarFilters() {
  const categorySelect = $("#azkarCategoryFilter");
  const search = $("#azkarSearch");
  const list = $("#azkarList");
  if (!categorySelect || !search || !list) return;

  function applyFilters() {
    const cat = categorySelect.value;
    const term = search.value.trim();
    $$("#azkarList .azkar-card").forEach((card) => {
      const matchesCat = cat === "all" || card.dataset.category === cat;
      const matchesTerm =
        !term ||
        (card.textContent && card.textContent.toLowerCase().includes(term.toLowerCase()));
      card.style.display = matchesCat && matchesTerm ? "" : "none";
    });
  }

  categorySelect.addEventListener("change", applyFilters);
  search.addEventListener("input", applyFilters);
}

function renderAzkarFavorites() {
  const wrapper = $("#favoriteAzkarChips");
  if (!wrapper) return;
  const state = getAzkarState();
  wrapper.innerHTML = "";
  Object.entries(state)
    .filter(([, v]) => v.favorite)
    .forEach(([id]) => {
      const azkar = (window.AZKAR_ITEMS || []).find((z) => z.id === id);
      if (!azkar) return;
      const chip = document.createElement("button");
      chip.className = "chip-pill";
      chip.textContent = azkar.title;
      chip.addEventListener("click", () => {
        const card = document.querySelector(`.azkar-card[data-id="${id}"]`);
        if (card) card.scrollIntoView({ behavior: "smooth", block: "center" });
      });
      wrapper.appendChild(chip);
    });
}

// Tasbeeh
function getTasbeehState() {
  try {
    return JSON.parse(localStorage.getItem("manara-tasbeeh") || "{}");
  } catch {
    return {};
  }
}

function setTasbeehState(state) {
  localStorage.setItem("manara-tasbeeh", JSON.stringify(state));
}

function initTasbeeh() {
  const select = $("#tasbeehPhraseSelect");
  const counterEl = $("#tasbeehCounter");
  const inc = $("#tasbeehIncrement");
  const reset = $("#tasbeehReset");
  if (!select || !counterEl || !inc || !reset) return;

  const state = getTasbeehState();
  function sync() {
    const phrase = select.value;
    const count = state[phrase] || 0;
    counterEl.textContent = count;
  }

  select.addEventListener("change", () => {
    sync();
    setTasbeehState(state);
  });

  inc.addEventListener("click", () => {
    const phrase = select.value;
    state[phrase] = (state[phrase] || 0) + 1;
    setTasbeehState(state);
    sync();
  });

  reset.addEventListener("click", () => {
    const phrase = select.value;
    state[phrase] = 0;
    setTasbeehState(state);
    sync();
  });

  sync();
}

// Prayer times & Hijri date
async function initPrayerTimes() {
  const label = $("#prayerLocationLabel");
  const table = $("#prayerTimesTable");
  if (!navigator.geolocation) {
    label.textContent = "تعذر الوصول للموقع، يُرجى السماح من المتصفح.";
    return;
  }

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const { latitude, longitude } = pos.coords;
      try {
        const url = `https://api.aladhan.com/v1/timings?latitude=${latitude}&longitude=${longitude}&method=2`;
        const res = await fetch(url);
        const json = await res.json();
        if (json.code === 200) {
          const data = json.data;
          label.textContent = `${data.date.hijri.weekday.ar} - ${data.date.hijri.date} هـ`;
          renderPrayerTable(data.timings);
          setupNextPrayerCountdown(data.timings);
          renderHijriInfo(data.date.hijri);
        } else {
          label.textContent = "تعذر تحميل مواقيت الصلاة، حاول لاحقاً.";
        }
      } catch {
        label.textContent = "خطأ في الاتصال بالخادم.";
      }
    },
    () => {
      label.textContent = "تم رفض صلاحية الموقع. يمكنك تفعيلها من إعدادات المتصفح.";
      table.innerHTML = `<tr><td colspan="2">لا يمكن تحميل المواقيت بدون تحديد موقع تقريبي.</td></tr>`;
    }
  );
}

function renderPrayerTable(timings) {
  const order = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
  const arabic = {
    Fajr: "الفجر",
    Dhuhr: "الظهر",
    Asr: "العصر",
    Maghrib: "المغرب",
    Isha: "العشاء",
  };
  const tbody = $("#prayerTimesTable");
  tbody.innerHTML = "";
  order.forEach((key) => {
    const tr = document.createElement("tr");
    tr.dataset.key = key;
    tr.innerHTML = `<td>${arabic[key]}</td><td>${timings[key]}</td>`;
    tbody.appendChild(tr);
  });
}

function setupNextPrayerCountdown(timings) {
  const nextNameEl = $("#nextPrayerName");
  const nextTimeEl = $("#nextPrayerTime");
  const countdownEl = $("#prayerCountdown");

  function calculateNext() {
    const now = new Date();
    const today = now.toISOString().split("T")[0];
    const makeDate = (timeStr) => {
      const [h, m] = timeStr.split(":").map(Number);
      const d = new Date(today);
      d.setHours(h, m, 0, 0);
      return d;
    };

    const order = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
    const arabic = {
      Fajr: "الفجر",
      Dhuhr: "الظهر",
      Asr: "العصر",
      Maghrib: "المغرب",
      Isha: "العشاء",
    };

    let nextKey = null;
    let nextDate = null;

    for (const key of order) {
      const d = makeDate(timings[key]);
      if (d > now) {
        nextKey = key;
        nextDate = d;
        break;
      }
    }
    if (!nextKey) {
      nextKey = "Fajr";
      nextDate = makeDate(timings.Fajr);
      nextDate.setDate(nextDate.getDate() + 1);
    }

    nextNameEl.textContent = arabic[nextKey];
    nextTimeEl.textContent = nextDate.toLocaleTimeString("ar-EG", {
      hour: "2-digit",
      minute: "2-digit",
    });

    function tick() {
      const diffMs = nextDate - new Date();
      if (diffMs <= 0) {
        countdownEl.textContent = "حان وقت الصلاة بإذن الله";
        return;
      }
      const totalSec = Math.floor(diffMs / 1000);
      const h = String(Math.floor(totalSec / 3600)).padStart(2, "0");
      const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, "0");
      const s = String(totalSec % 60).padStart(2, "0");
      countdownEl.textContent = `${h}:${m}:${s}`;
      requestAnimationFrame(tick);
    }
    tick();
  }

  calculateNext();
}

function renderHijriInfo(hijri) {
  const dateEl = $("#hijriDate");
  const eventsEl = $("#islamicEvents");
  if (!dateEl || !eventsEl) return;
  dateEl.textContent = `${hijri.weekday.ar}، ${hijri.day} ${hijri.month.ar} ${hijri.year} هـ`;
  eventsEl.innerHTML = "";
  ISLAMIC_EVENTS.forEach((e) => {
    const li = document.createElement("li");
    li.textContent = e;
    eventsEl.appendChild(li);
  });
}

// Articles
function renderArticles() {
  const grid = $("#articlesGrid");
  if (!grid || !ARTICLES.length) return;
  grid.innerHTML = "";
  ARTICLES.forEach((a) => {
    const card = document.createElement("article");
    card.className = "article-card";
    card.dataset.id = a.id;
    card.innerHTML = `
      <h3>${a.title}</h3>
      <div class="article-meta">
        <span>${a.date}</span>
        <span class="article-tag">${a.tag}</span>
      </div>
      <p class="article-excerpt">${a.excerpt}</p>
      <p class="article-meta">مدة القراءة: تقريباً ${a.readMinutes} دقائق</p>
      <div class="article-actions">
        <button class="btn btn-sm btn-primary" data-open-article="${a.id}">اقرأ المقال</button>
      </div>
    `;
    grid.appendChild(card);
  });
}

function initArticleModal() {
  const modal = $("#articleModal");
  const titleEl = $("#articleModalTitle");
  const dateEl = $("#articleModalDate");
  const tagEl = $("#articleModalTag");
  const readEl = $("#articleModalRead");
  const bodyEl = $("#articleModalBody");
  const grid = $("#articlesGrid");
  if (!modal || !titleEl || !dateEl || !tagEl || !readEl || !bodyEl || !grid) return;

  function open(articleId) {
    const article = ARTICLES.find((a) => a.id === articleId);
    if (!article) return;
    titleEl.textContent = article.title;
    dateEl.textContent = article.date;
    tagEl.textContent = article.tag;
    readEl.textContent = `قراءة: ${article.readMinutes} دقائق`;

    const content = article.content;
    if (Array.isArray(content)) {
      bodyEl.innerHTML = content.map((p) => `<p>${p}</p>`).join("");
    } else if (typeof content === "string" && content.trim()) {
      bodyEl.innerHTML = `<p>${content}</p>`;
    } else {
      bodyEl.innerHTML = `<p>${article.excerpt}</p>`;
    }

    modal.classList.add("open");
  }

  function close() {
    modal.classList.remove("open");
  }

  grid.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-open-article]");
    if (!btn) return;
    open(btn.dataset.openArticle);
  });

  modal.addEventListener("click", (e) => {
    if (e.target.dataset.closeArticleModal !== undefined) close();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });

  // Expose for global search to open directly
  window.__openArticleModal = open;
}

// Global search
function initGlobalSearch() {
  const btn = $("#globalSearchBtn");
  const modal = $("#searchModal");
  const input = $("#globalSearchInput");
  const results = $("#globalSearchResults");
  if (!btn || !modal || !input || !results) return;

  function openModal() {
    modal.classList.add("open");
    input.value = "";
    results.innerHTML = "";
    input.focus();
  }
  function closeModal() {
    modal.classList.remove("open");
  }

  btn.addEventListener("click", openModal);
  modal.addEventListener("click", (e) => {
    if (e.target.dataset.closeModal !== undefined) closeModal();
  });
  modal.querySelector(".modal-close")?.addEventListener("click", closeModal);

  input.addEventListener("input", () => {
    const term = input.value.trim();
    results.innerHTML = "";
    if (!term) return;
    const lower = term.toLowerCase();
    const matched = [];

    (SURAH_METADATA || []).forEach((s) => {
      if (
        s.name.includes(term) ||
        s.englishName.toLowerCase().includes(lower)
      ) {
        matched.push({
          label: `سورة ${s.name}`,
          type: "quran",
          id: s.number,
          target: "#quran",
        });
      }
    });

    (AZKAR_ITEMS || []).forEach((z) => {
      if (z.title.includes(term) || z.text.includes(term)) {
        matched.push({
          label: z.title,
          type: "azkar",
          id: z.id,
          target: "#azkar",
        });
      }
    });

    (ARTICLES || []).forEach((a) => {
      if (
        a.title.includes(term) ||
        (a.excerpt && a.excerpt.toLowerCase().includes(lower))
      ) {
        matched.push({
          label: a.title,
          type: "article",
          id: a.id,
          target: "#articles",
        });
      }
    });

    if (!matched.length) {
      results.innerHTML = "<p>لا توجد نتائج مطابقة حالياً.</p>";
      return;
    }

    matched.slice(0, 20).forEach((item) => {
      const div = document.createElement("div");
      div.className = "search-result-item";
      div.dataset.type = item.type;
      div.dataset.id = item.id;
      div.dataset.target = item.target;
      div.innerHTML = `
        <div>${item.label}</div>
        <div class="search-result-label">${labelForType(item.type)}</div>
      `;
      results.appendChild(div);
    });

    results.addEventListener("click", async (e) => {
      const item = e.target.closest(".search-result-item");
      if (!item) return;
      closeModal();
      const type = item.dataset.type;
      const id = item.dataset.id;
      const section = document.querySelector(item.dataset.target);
      section?.scrollIntoView({ behavior: "smooth", block: "start" });

      if (type === "quran") {
        await loadSurah(Number(id));
      } else if (type === "azkar") {
        const card = document.querySelector(`.azkar-card[data-id="${id}"]`);
        if (card) card.scrollIntoView({ behavior: "smooth", block: "center" });
      } else if (type === "article") {
        const card = document.querySelector(`.article-card[data-id="${id}"]`);
        if (card) card.scrollIntoView({ behavior: "smooth", block: "center" });
        if (typeof window.__openArticleModal === "function") {
          window.__openArticleModal(id);
        }
      }
    });
  });
}

function labelForType(type) {
  if (type === "quran") return "القرآن الكريم";
  if (type === "azkar") return "الأذكار";
  if (type === "article") return "مقالة";
  return "";
}

// Service worker
function initServiceWorker() {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker
        .register("./sw.js")
        .catch(() => {
          // ignore registration errors
        });
    });
  }
}

// Init
document.addEventListener("DOMContentLoaded", async () => {
  await loadData();
  initTheme();
  initNav();
  initSlider();
  renderSurahList();
  initQuranSearch();
  initQuranControls();
  renderAzkar();
  initAzkarFilters();
  renderAzkarFavorites();
  initTasbeeh();
  initPrayerTimes();
  renderArticles();
  initArticleModal();
  initGlobalSearch();
  initServiceWorker();
  const yearEl = $("#year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();
});

