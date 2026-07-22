// ─────────────────────────────────────────────────────────────
//  GraphiCal – newtab.js  v3.1
// ─────────────────────────────────────────────────────────────

const SHEET_ID = '1uwGgA530UQunA10uhOM2jnNJK5Nb_iajPHpEeZmoEcA';
const CSV_URL  = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=0`;

// ── Wallpaper credit — update these two lines each week ──────
const WALLPAPER_ARTIST_NAME = 'Artist Name';
const WALLPAPER_ARTIST_URL  = 'https://instagram.com/silentsagestudio';
// ─────────────────────────────────────────────────────────────

let slides      = [];
let current     = 0;
let allRows     = []; // all CSV rows, used by date navigator
let activeDate  = ''; // currently displayed date

// ── Fetch via background worker (works on managed/work devices) ──
function fetchCSV(url) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ type: 'FETCH_CSV', url }, response => {
      if (chrome.runtime.lastError) {
        // Fallback to direct fetch if messaging fails
        fetch(url).then(r => r.text()).then(resolve).catch(reject);
        return;
      }
      if (response?.ok) resolve(response.data);
      else reject(new Error(response?.error || 'Fetch failed'));
    });
  });
}
function driveToDirectUrl(url) {
  if (!url) return null;
  url = url.trim();
  // Auto-fix missing protocol
  if (url && !url.startsWith('http')) url = 'https://' + url;
  if (url.startsWith('https://lh3.googleusercontent.com/d/')) return url;
  const fileMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch) return `https://lh3.googleusercontent.com/d/${fileMatch[1]}`;
  const ucMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (ucMatch) return `https://lh3.googleusercontent.com/d/${ucMatch[1]}`;
  return url;
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function parseCSV(text) {
  const lines = text.trim().split('\n');
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCSVLine(lines[i]);
    if (!cols[0]?.trim()) continue;
    rows.push(cols.map(c => c.trim().replace(/^"|"$/g, '')));
  }
  return rows;
}

function splitCSVLine(line) {
  const result = []; let cur = ''; let inQ = false;
  for (const ch of line) {
    if (ch === '"') inQ = !inQ;
    else if (ch === ',' && !inQ) { result.push(cur); cur = ''; }
    else cur += ch;
  }
  result.push(cur);
  return result;
}

// ── Slide navigation ─────────────────────────────────────────
function goTo(idx) {
  if (idx < 0 || idx >= slides.length) return;
  current = idx;
  updateSlideUI();
}

function updateSlideUI() {
  const track   = document.getElementById('slidesTrack');
  const btnPrev = document.getElementById('btnPrev');
  const btnNext = document.getElementById('btnNext');
  if (track)   track.style.transform = `translateX(-${current * 100}%)`;
  if (btnPrev) btnPrev.disabled = current === 0;
  if (btnNext) btnNext.disabled = current === slides.length - 1;
  document.querySelectorAll('.dot').forEach((d, i) => {
    d.classList.toggle('active', i === current);
    d.setAttribute('aria-current', i === current);
  });
}

// ── Render carousel ──────────────────────────────────────────
function renderCarousel(imageUrls) {
  const mainArea      = document.getElementById('mainArea');
  const dotsContainer = document.getElementById('dotsContainer');
  const controls      = document.getElementById('controls');
  const btnPrev       = document.getElementById('btnPrev');
  const btnNext       = document.getElementById('btnNext');

  if (!imageUrls.length) {
    mainArea.innerHTML = `<div class="no-data"><strong>Nothing here yet.</strong>No images for this date.<br>Check back soon.</div>`;
    controls.style.display = 'none';
    return;
  }

  const slidesHTML = imageUrls.map((_, i) => `
    <div class="slide" id="slide-${i}">
      <div class="slide-placeholder" id="placeholder-${i}">
        <div class="spinner"></div>
      </div>
    </div>`).join('');

  mainArea.innerHTML = `<div class="slides-track" id="slidesTrack">${slidesHTML}</div>`;

  dotsContainer.innerHTML = imageUrls.map((_, i) =>
    `<button type="button" class="dot ${i===0?'active':''}" data-idx="${i}" aria-label="Go to slide ${i + 1} of ${imageUrls.length}" aria-current="${i===0}"></button>`
  ).join('');

  controls.style.display = 'flex';
  slides  = imageUrls;
  current = 0;
  updateSlideUI();

  // Load slide 1 first, rest after
  const loadImage = (url, i) => new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const ph = document.getElementById(`placeholder-${i}`);
      if (ph) ph.outerHTML = `<img src="${url}" alt="Historical graphic ${i + 1} of ${imageUrls.length} for ${activeDate}" />`;
      resolve();
    };
    img.onerror = () => {
      const ph = document.getElementById(`placeholder-${i}`);
      if (ph) ph.innerHTML = `<span style="font-size:11px;color:#aaa;padding:20px;text-align:center;">Image unavailable.</span>`;
      resolve();
    };
    img.src = url;
  });

  loadImage(imageUrls[0], 0).then(() => {
    imageUrls.slice(1).forEach((url, i) => loadImage(url, i + 1));
  });

  // Remove old listeners by cloning buttons
  const newPrev = btnPrev.cloneNode(true);
  const newNext = btnNext.cloneNode(true);
  btnPrev.replaceWith(newPrev);
  btnNext.replaceWith(newNext);

  newPrev.addEventListener('click', () => goTo(current - 1));
  newNext.addEventListener('click', () => goTo(current + 1));

  dotsContainer.addEventListener('click', e => {
    const dot = e.target.closest('.dot');
    if (dot) goTo(Number(dot.dataset.idx));
  });
}

// ── Apply wallpaper + credit from sheet row ───────────────────
function applyWallpaper(row) {
  // Columns: 0=Date, 1-5=Slides, 6=Wallpaper_URL, 7=Artist_Name, 8=Artist_URL
  let wallpaperUrl = row[9] ? row[9].trim() : null;
  const artistName = (row[10] && row[10].trim()) ? row[10].trim() : WALLPAPER_ARTIST_NAME;
  const artistUrl  = (row[11] && row[11].trim()) ? row[11].trim() : WALLPAPER_ARTIST_URL;

  if (wallpaperUrl) {
    // Auto-fix missing protocol
    if (!wallpaperUrl.startsWith('http')) wallpaperUrl = 'https://' + wallpaperUrl;
    wallpaperUrl = driveToDirectUrl(wallpaperUrl);
  }

  // Update background — must set both properties to override the CSS shorthand
  const bg = document.body;
  if (wallpaperUrl) {
    bg.style.cssText = bg.style.cssText.replace(/background-image:[^;]+;?/g, '');
    bg.style.backgroundImage = `url('${wallpaperUrl}')`;
    bg.style.backgroundSize     = 'cover';
    bg.style.backgroundPosition = 'center center';
    bg.style.backgroundRepeat   = 'no-repeat';
  }

  // Update credit label
  const credit = document.querySelector('.wallpaper-credit');
  if (credit) {
    credit.href        = artistUrl;
    credit.textContent = `Wallpaper: ${artistName}`;
  }
}

// ── Date navigator ───────────────────────────────────────────
function buildDateNav(rows, today) {
  const nav = document.getElementById('dateNav');
  if (!nav) return;

  // Get all available dates from sheet, sorted ascending
  const dates = rows
    .map(r => r[0])
    .filter(d => d && d <= today)
    .sort();

  if (!dates.length) return;

  // Show up to 7 most recent dates
  const visible = dates.slice(-7);

  nav.innerHTML = visible.map(d => {
    const dateObj = new Date(...d.split('-').map((v,i) => i===1 ? v-1 : +v));
    const day = String(dateObj.getDate()).padStart(2, '0');
    const fullLabel = dateObj.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    const isToday   = d === today;
    const isActive  = d === activeDate;
    return `<button type="button" class="date-btn ${isToday ? 'is-today' : ''} ${isActive ? 'is-active' : ''}" data-date="${d}" aria-label="${fullLabel}${isToday ? ' (today)' : ''}" aria-current="${isActive}">${day}</button>`;
  }).join('');

  // Scroll active date into view
  const activeBtn = nav.querySelector('.is-active');
  if (activeBtn) activeBtn.scrollIntoView({ inline: 'center', block: 'nearest' });

  nav.addEventListener('click', e => {
    const btn = e.target.closest('.date-btn');
    if (!btn) return;
    const date = btn.dataset.date;
    if (date === activeDate) return;
    loadDate(date, rows);
  });
}

function loadDate(date, rows) {
  activeDate = date;

  // Update active state on buttons
  document.querySelectorAll('.date-btn').forEach(b => {
    const isActive = b.dataset.date === date;
    b.classList.toggle('is-active', isActive);
    b.setAttribute('aria-current', isActive);
  });

  const row = rows.find(r => r[0] === date);
  if (!row) {
    document.getElementById('mainArea').innerHTML =
      `<div class="no-data"><strong>No entry.</strong>Nothing for this date yet.</div>`;
    document.getElementById('controls').style.display = 'none';
    return;
  }

  const imageUrls = row.slice(1, 9).filter(Boolean).map(driveToDirectUrl).filter(Boolean);
  renderCarousel(imageUrls);
  applyWallpaper(row);
}

// ── Calendar picker ──────────────────────────────────────────
let calYear  = 0;
let calMonth = 0;

function buildCalendar(rows, today) {
  const calBtn    = document.getElementById('calBtn');
  const calPopup  = document.getElementById('calPopup');
  const calPrev   = document.getElementById('calPrev');
  const calNext   = document.getElementById('calNext');

  // Build a Set of all dates that have content
  const availableDates = new Set(rows.map(r => r[0]).filter(Boolean));

  // Start calendar on current month
  const todayDate = new Date(today);
  calYear  = todayDate.getFullYear();
  calMonth = todayDate.getMonth();

  function renderCalendar() {
    const label   = document.getElementById('calMonthLabel');
    const grid    = document.getElementById('calGrid');
    const firstDay = new Date(calYear, calMonth, 1);
    const lastDay  = new Date(calYear, calMonth + 1, 0);
    const monthName = firstDay.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }).toUpperCase();

    label.textContent = monthName;

    // Disable next if we're at or beyond current month
    const nowDate = new Date(today);
    calNext.disabled = (calYear > nowDate.getFullYear()) ||
      (calYear === nowDate.getFullYear() && calMonth >= nowDate.getMonth());

    // Day name headers
    const dayNames = ['Su','Mo','Tu','We','Th','Fr','Sa'];
    let html = dayNames.map(d => `<div class="cal-day-name">${d}</div>`).join('');

    // Empty cells before first day
    for (let i = 0; i < firstDay.getDay(); i++) {
      html += `<div class="cal-day empty"></div>`;
    }

    // Day cells
    for (let d = 1; d <= lastDay.getDate(); d++) {
      const dateStr = `${calYear}-${String(calMonth+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
      const hasContent = availableDates.has(dateStr);
      const isActive   = dateStr === activeDate;
      const isToday    = dateStr === today;
      const isFuture   = dateStr > today;

      let cls = 'cal-day';
      if (hasContent)  cls += ' has-content';
      if (isActive)    cls += ' is-active';
      if (isToday)     cls += ' is-today';

      const cellDate = new Date(calYear, calMonth, d);
      const fullLabel = cellDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
      const status = !hasContent ? ' (no entry)' : isToday ? ' (today)' : '';
      html += `<button type="button" class="${cls}" data-date="${dateStr}" aria-label="${fullLabel}${status}" aria-current="${isActive}" ${(!hasContent || isFuture) ? 'disabled' : ''}>${d}</button>`;
    }

    grid.innerHTML = html;

    // Click on a day
    grid.querySelectorAll('.cal-day.has-content:not([disabled])').forEach(btn => {
      btn.addEventListener('click', () => {
        loadDate(btn.dataset.date, rows);
        calPopup.classList.remove('open');
        // Update the date strip to show surrounding dates
        updateDateNavActive(btn.dataset.date);
      });
    });
  }

  // Toggle open/close
  calBtn.addEventListener('click', e => {
    e.stopPropagation();
    // Reset to active date's month when opening
    const activeParts = activeDate.split('-').map(Number);
    calYear  = activeParts[0];
    calMonth = activeParts[1] - 1;
    renderCalendar();
    calPopup.classList.toggle('open');
  });

  calPrev.addEventListener('click', () => {
    calMonth--;
    if (calMonth < 0) { calMonth = 11; calYear--; }
    renderCalendar();
  });

  calNext.addEventListener('click', () => {
    calMonth++;
    if (calMonth > 11) { calMonth = 0; calYear++; }
    renderCalendar();
  });

  // Close when clicking outside
  document.addEventListener('click', e => {
    if (!calPopup.contains(e.target) && e.target !== calBtn) {
      calPopup.classList.remove('open');
    }
  });
}

function updateDateNavActive(date) {
  // Just update the active highlight on the strip
  document.querySelectorAll('.date-btn').forEach(b => {
    b.classList.toggle('is-active', b.dataset.date === date);
  });
}

// ── Init ─────────────────────────────────────────────────────
async function init() {
  const today = todayStr();
  activeDate  = today;

  // Set fallback wallpaper immediately while sheet loads
  document.body.style.backgroundImage    = `url('bg.jpg')`;
  document.body.style.backgroundSize     = 'cover';
  document.body.style.backgroundPosition = 'center center';
  document.body.style.backgroundRepeat   = 'no-repeat';

  // Create credit element NOW so applyWallpaper() can find it
  const credit = document.createElement('a');
  credit.href        = WALLPAPER_ARTIST_URL;
  credit.target      = '_blank';
  credit.className   = 'wallpaper-credit';
  credit.textContent = `Wallpaper: ${WALLPAPER_ARTIST_NAME}`;
  document.body.appendChild(credit);

  try {
    const res = await fetchCSV(CSV_URL);
    if (!res) throw new Error('Empty response');
    allRows = parseCSV(res);

    const row = allRows.find(r => r[0] === today);
    if (!row) {
      document.getElementById('mainArea').innerHTML =
        `<div class="no-data"><strong>No entry today.</strong>Nothing scheduled yet.<br>Check back later.</div>`;
    } else {
      const imageUrls = row.slice(1, 9).filter(Boolean).map(driveToDirectUrl).filter(Boolean);
      renderCarousel(imageUrls);
      applyWallpaper(row); // now the credit element exists ✓
    }

    buildDateNav(allRows, today);
    buildCalendar(allRows, today);

  } catch(err) {
    document.getElementById('mainArea').innerHTML =
      `<div class="no-data"><strong>Couldn't load.</strong>Check your connection and that the spreadsheet is public.<br><small style="opacity:0.5">${err.message}</small></div>`;
  }

  // Keyboard navigation
  document.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft')  goTo(current - 1);
    if (e.key === 'ArrowRight') goTo(current + 1);
  });
}

// Prevent right-click saving and dragging on carousel images
document.addEventListener('contextmenu', e => {
  if (e.target.closest('.carousel-wrap')) e.preventDefault();
});
document.addEventListener('dragstart', e => {
  if (e.target.closest('.carousel-wrap')) e.preventDefault();
});

init();
