// The desktop lives behind this flow: server.js only serves it once /api/setup
// has handed out a session cookie. Without the Node backend the check falls
// back to a hash comparison, which is cosmetic — the real gate is the server.
const KEY_HASHES = [
  '01b2510065bec7ddc3759e22b3a821dfeee67ffee783ddf832c3c520dc1cfaaa'
];
const KEY_GROUP_SIZE = 4;
const KEY_GROUPS = 3;
const KEY_MAX_LENGTH = KEY_GROUP_SIZE * KEY_GROUPS;

const $ = id => document.getElementById(id);
const screens = document.querySelectorAll('.screen');
const installMusic = $('install-audio');
const shutdownAudio = $('shutdown-audio');
const keyField = $('key-field');
const PANIC_URL = 'https://classroom.google.com/';
const TIMEZONE_KEY = 'timezone';
const TIMEZONE_OFFSET_KEY = 'timezoneOffset';
const TIMEZONE_DST_KEY = 'timezoneDST';
let unlocked = false;

function show(id) {
  screens.forEach(screen => screen.classList.remove('show'));
  $(id).classList.add('show');
}

function savedPanicURL() {
  try {
    return JSON.parse(localStorage.getItem('panicURL')) || PANIC_URL;
  } catch (e) {
    return PANIC_URL;
  }
}

function beginShutdown() {
  $('click-overlay').style.display = 'none';
  $('help-ui').classList.add('hide');
  installMusic.pause();
  show('shutdown-screen');
  shutdownAudio.currentTime = 0;
  shutdownAudio.play().catch(() => {});

  setTimeout(() => {
    window.close();
    window.location.replace(savedPanicURL());
  }, 5200);
}

async function sha256(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function normalizeKey(value) {
  return String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, KEY_MAX_LENGTH);
}

function formatKey(value) {
  const normalized = normalizeKey(value);
  return normalized.match(new RegExp(`.{1,${KEY_GROUP_SIZE}}`, 'g'))?.join('-') ?? '';
}

keyField.addEventListener('input', () => {
  keyField.value = formatKey(keyField.value);
});

// Returns true when the key is accepted. The server sets the session cookie;
// if it is not running (static hosting) we compare hashes locally instead.
async function submitKey(key) {
  const normalizedKey = normalizeKey(key);
  try {
    const res = await fetch(new URL('api/setup', document.baseURI), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: normalizedKey })
    });
    if (res.status === 404 || res.status === 405) throw new Error('no backend');
    return res.ok;
  } catch (e) {
    return KEY_HASHES.includes(await sha256(normalizedKey));
  }
}

$('install-now-btn').addEventListener('click', () => {
  $('click-overlay').style.display = 'none';
  installMusic.play().catch(() => {});
  show('startup-screen');
  setTimeout(() => {
    show('name-screen');
    $('help-ui').classList.remove('hide');
    $('name-field').focus();
  }, 5000);
});


const NAME_KEY = 'idkUserName';
const nameField = $('name-field');

function savedName() {
  try { return JSON.parse(localStorage.getItem(NAME_KEY)) || ''; } catch (e) { return ''; }
}

nameField.addEventListener('keydown', event => {
  if (event.key === 'Enter') $('name-next').click();
});

$('name-next').addEventListener('click', () => {
  const chosen = nameField.value.trim().slice(0, 24);
  if (!chosen) {
    $('name-error-text').style.display = 'block';
    nameField.focus();
    return;
  }
  $('name-error-text').style.display = 'none';
  try { localStorage.setItem(NAME_KEY, JSON.stringify(chosen)); } catch (e) {}
  show('setup3');
  keyField.focus();
});

$('key-next').addEventListener('click', async () => {
  const button = $('key-next');
  button.disabled = true;
  unlocked = await submitKey(keyField.value);
  button.disabled = false;

  if (!unlocked) {
    $('error-text').style.display = 'block';
    return;
  }
  $('error-text').style.display = 'none';
  show('region-screen');
});

function timezoneOffsetMinutes(zone, date = new Date()) {
  try {
    const part = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' })
      .formatToParts(date)
      .find(item => item.type === 'timeZoneName')?.value || 'GMT';
    if (part === 'GMT' || part === 'UTC') return 0;
    const match = part.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
    if (!match) return 0;
    return (match[1] === '-' ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3] || 0));
  } catch (e) {
    return 0;
  }
}

function formatOffset(minutes) {
  const sign = minutes < 0 ? '-' : '+';
  const absolute = Math.abs(minutes);
  return `GMT${sign}${String(Math.floor(absolute / 60)).padStart(2, '0')}:${String(absolute % 60).padStart(2, '0')}`;
}

function friendlyTimezone(zone) {
  if (zone === 'UTC') return 'Coordinated Universal Time';
  return zone.split('/').slice(-1)[0].replace(/_/g, ' ');
}

function populateTimezones() {
  const select = $('timezone-select');
  const known = new Set([...select.options].map(option => option.value));
  try {
    Intl.supportedValuesOf('timeZone').forEach(zone => {
      if (known.has(zone)) return;
      const option = document.createElement('option');
      option.value = zone;
      option.textContent = `(${formatOffset(timezoneOffsetMinutes(zone))}) ${friendlyTimezone(zone)}`;
      select.append(option);
    });
  } catch (e) {
    // The common zones above keep the selector usable in older browsers.
  }

  let preferred = 'America/Los_Angeles';
  try {
    const saved = localStorage.getItem(TIMEZONE_KEY);
    preferred = saved ? JSON.parse(saved) : Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch (e) {}
  if ([...select.options].some(option => option.value === preferred)) select.value = preferred;
  try {
    const savedDST = localStorage.getItem(TIMEZONE_DST_KEY);
    if (savedDST !== null) $('timezone-dst').checked = JSON.parse(savedDST);
  } catch (e) {}
  updateTimezoneOffset();
}

function updateTimezoneOffset() {
  $('timezone-offset').textContent = `Selected offset: ${formatOffset(timezoneOffsetMinutes($('timezone-select').value))}`;
}

$('timezone-select').addEventListener('change', updateTimezoneOffset);
$('timezone-next').addEventListener('click', () => {
  const zone = $('timezone-select').value;
  const offset = timezoneOffsetMinutes(zone);
  try {
    localStorage.setItem(TIMEZONE_KEY, JSON.stringify(zone));
    localStorage.setItem(TIMEZONE_OFFSET_KEY, JSON.stringify(offset));
    localStorage.setItem(TIMEZONE_DST_KEY, JSON.stringify($('timezone-dst').checked));
  } catch (e) {
    // Continue setup when browser storage is unavailable.
  }
  $('help-ui').classList.add('hide');
  show('welcome-screen');
  try { installMusic.pause(); installMusic.currentTime = 0; } catch (e) {}
  const chime = new Audio('idk-startup-sound.mp3');
  chime.volume = 0.7;
  let entered = false;
  const enterOnce = () => {
    if (!entered) {
      entered = true;
      enterDesktop();
    }
  };
  // Let the chime play all the way through, then move on.
  chime.addEventListener('ended', enterOnce);
  chime.play().catch(() => {});
  // Fallback in case autoplay is blocked or the ended event never fires.
  setTimeout(enterOnce, 8500);
});

// Register the chosen name with the server so Messenger, Calls, and Friends
// can find this desktop without any account or password.
fetch(new URL('api/identity', document.baseURI), {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  credentials: 'same-origin',
  body: JSON.stringify({ name: savedName() })
}).catch(() => {});

populateTimezones();

const TRANSLATIONS = {
  ES: {
    title: 'Seleccione Región y Estado',
    desc: 'Elija su ubicación para configurar el idioma.',
    region: 'Región:',
    state: 'Estado / Provincia:',
    next: 'Siguiente'
  },
  FR: {
    title: "Sélectionnez la région et l'état",
    desc: 'Choisissez votre emplacement pour définir la langue.',
    region: 'Région :',
    state: 'État / Province :',
    next: 'Suivant'
  },
  DE: {
    title: 'Region und Bundesland auswählen',
    desc: 'Wählen Sie Ihren Standort aus.',
    region: 'Region:',
    state: 'Bundesland:',
    next: 'Weiter'
  },
  JP: {
    title: '地域と州を選択してください',
    desc: '言語を設定する場所を選択します。',
    region: '地域:',
    state: '州 / 県:',
    next: '次へ'
  },
  US: {
    title: 'Select Region and State',
    desc: 'Choose your location to set the language.',
    region: 'Region:',
    state: 'State / Province:',
    next: 'Next'
  }
};

$('region-select').addEventListener('change', () => {
  const copy = TRANSLATIONS[$('region-select').value] || TRANSLATIONS.US;
  $('region-title').textContent = copy.title;
  $('region-desc').textContent = copy.desc;
  $('region-label').textContent = copy.region;
  $('state-label').textContent = copy.state;
  $('region-btn').textContent = copy.next;
});

function enterDesktop() {
  window.location.replace(new URL('desktop.html', document.baseURI).href);
}

$('region-btn').addEventListener('click', () => {
  try { localStorage.setItem('idkLanguage', JSON.stringify($('region-select').value)); } catch (e) {}
  show('timezone-screen');
});


if (new URLSearchParams(window.location.search).get('shutdown') === '1') {
  beginShutdown();
}

$('help-ui').addEventListener('click', () => {
  const help = {
    'name-screen': 'Type the name to use on this desktop, then click Next.',
    setup3: 'Enter the product key. Ask the owner for it.',
    'region-screen': 'Select your region and state to set your preferred language.',
    'timezone-screen': 'Choose a global time zone and decide whether the clock should follow daylight saving changes.'
  };
  const current = [...screens].find(screen => screen.classList.contains('show'));
    alert(`IDK 10.0 ASSISTANCE:\n\n${help[current?.id] ?? "Click 'start now' to begin."}`);
});
