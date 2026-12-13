// Match the Christmas Sale window configured on #offer to the Google Play schedule.
(() => {
  const offer = document.querySelector('#offer[data-sale-start][data-offer-deadline]');
  if (!offer) return;

  const parseDate = value => /(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? Date.parse(value) : NaN;
  const start = parseDate(offer.dataset.saleStart);
  const deadline = parseDate(offer.dataset.offerDeadline);
  if (!Number.isFinite(start) || !Number.isFinite(deadline) || start >= deadline) return;

  const zone = { timeZone: 'Asia/Kolkata' };
  const startDay = new Intl.DateTimeFormat('en-GB', { ...zone, day: 'numeric' }).format(start);
  const lastDay = new Intl.DateTimeFormat('en-GB', { ...zone, day: 'numeric', month: 'long' }).format(deadline - 1);
  const dates = startDay + '–' + lastDay + ' · IST';
  const startsOn = new Intl.DateTimeFormat('en-GB', { ...zone, day: 'numeric', month: 'long' }).format(start);
  const onlyOnSale = offer.querySelectorAll('[data-offer-only]');
  const salePeriod = offer.querySelectorAll('[data-sale-period]');
  const regular = offer.querySelectorAll('[data-regular-only]');
  const fields = ['days', 'hours', 'minutes', 'seconds'].map(key => offer.querySelector('[data-count="' + key + '"]'));
  const hero = document.querySelector('[data-offer-hero]');
  const nav = document.querySelector('[data-offer-nav]');
  let timer;

  offer.querySelectorAll('[data-offer-dates]').forEach(node => { node.textContent = dates; });

  function tick() {
    clearTimeout(timer);
    const now = Date.now();
    const state = now < start ? 'upcoming' : now < deadline ? 'active' : 'regular';
    const active = state === 'active';
    const seasonal = state !== 'regular';
    if (offer.dataset.saleState !== state) {
      offer.dataset.saleState = state;
      onlyOnSale.forEach(node => { node.hidden = !active; });
      salePeriod.forEach(node => { node.hidden = !seasonal; });
      regular.forEach(node => { node.hidden = seasonal; });
      offer.querySelector('[data-offer-heading]').textContent = seasonal ? 'Christmas' : 'Your lockscreen,';
      offer.querySelector('[data-offer-title]').textContent = seasonal ? 'sale.' : 'your way.';
      offer.querySelector('[data-offer-description]').textContent = active
        ? 'Unwrap the holiday offer for REI Theme Engine on Google Play.'
        : seasonal
          ? 'The holiday offer starts ' + startsOn + ' on Google Play.'
          : 'Make REI part of your everyday setup. Explore clocks, AOD and creative customization.';
      offer.querySelector('[data-offer-cta]').textContent = active ? 'Reveal price on Google Play' : 'Get REI on Google Play';
      if (nav) nav.textContent = seasonal ? 'Christmas Sale' : 'Download';
      if (hero) hero.firstChild.nodeValue = seasonal ? 'Christmas Sale ' : 'Get REI ';
    }

    if (state === 'upcoming') {
      timer = setTimeout(tick, Math.min(start - now, 2147483647));
    } else if (active) {
      const remaining = deadline - now;
      const total = Math.ceil(remaining / 1000);
      const values = [Math.floor(total / 86400), Math.floor(total / 3600) % 24, Math.floor(total / 60) % 60, total % 60];
      fields.forEach((node, i) => { node.textContent = String(values[i]).padStart(2, '0'); });
      timer = setTimeout(tick, Math.min(remaining, remaining % 1000 || 1000));
    }
  }

  tick();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  window.addEventListener('pageshow', tick);
  if (offer.dataset.saleState === 'active') showChristmasWelcome(dates, offer.dataset.saleStart);
})();

function showChristmasWelcome(dates, campaign) {
  const dialog = document.getElementById('christmas-welcome');
  if (!dialog?.showModal || (location.hash && location.hash !== '#home')) return;

  const visitKey = 'rei.christmas-gift.' + campaign;
  try {
    if (sessionStorage.getItem(visitKey)) return;
    sessionStorage.setItem(visitKey, 'seen');
  } catch {
    // The welcome still works when storage is unavailable.
  }

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stage = dialog.querySelector('.christmas-stage');
  const openButton = dialog.querySelector('[data-gift-open]');
  const boxButton = stage.querySelector('[data-gift-box]');
  const actions = dialog.querySelector('[data-gift-actions]');
  const offerLink = dialog.querySelector('[data-gift-offer]');
  let gift;
  let loadingGift = !reducedMotion;
  let revealTimer;

  dialog.querySelector('[data-christmas-dates]').textContent = dates;
  dialog.dataset.giftState = 'wrapped';
  dialog.showModal();

  function dismiss() {
    if ('leaving' in dialog.dataset || !dialog.open) return;
    dialog.dataset.leaving = '';
    clearTimeout(revealTimer);
    const close = () => {
      gift?.dispose();
      dialog.close();
    };
    if (reducedMotion) close();
    else setTimeout(close, 360);
  }

  function revealGift() {
    if ('leaving' in dialog.dataset || dialog.dataset.giftState !== 'opening') return;
    clearTimeout(revealTimer);
    const shouldFocusOffer = [openButton, boxButton].includes(document.activeElement);
    dialog.dataset.giftState = 'opened';
    openButton.hidden = true;
    boxButton.hidden = true;
    actions.hidden = false;
    if (shouldFocusOffer) offerLink.focus({ preventScroll: true });
  }

  function useStill() {
    gift?.dispose();
    gift = undefined;
    revealGift();
  }

  function animateGift() {
    clearTimeout(revealTimer);
    revealTimer = setTimeout(useStill, 4000);
    gift.open(revealGift);
  }

  function openGift() {
    if ('leaving' in dialog.dataset || dialog.dataset.giftState !== 'wrapped') return;
    dialog.dataset.giftState = 'opening';
    openButton.setAttribute('aria-disabled', 'true');
    boxButton.setAttribute('aria-disabled', 'true');
    openButton.textContent = 'Opening gift…';
    if (gift) animateGift();
    else if (loadingGift) revealTimer = setTimeout(revealGift, 900);
    else revealGift();
  }

  openButton.addEventListener('click', openGift);
  boxButton.addEventListener('click', openGift);
  dialog.querySelector('.christmas-skip').addEventListener('click', dismiss);
  dialog.querySelector('[data-gift-continue]').addEventListener('click', dismiss);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    dismiss();
  });

  if (loadingGift) {
    import('./christmas-gift.js?v=20261214-tap').then(({ createChristmasGift }) => {
      if ('leaving' in dialog.dataset || dialog.dataset.giftState === 'opened') return;
      gift = createChristmasGift(stage, useStill);
    }).catch(() => {
      // The same gift poses are available as stills without WebGL.
    }).finally(() => {
      loadingGift = false;
      if (dialog.dataset.giftState !== 'opening' || 'leaving' in dialog.dataset) return;
      if (gift) animateGift();
      else revealGift();
    });
  }
}

(() => {
  const timeElement = document.getElementById('hero-clock-time');
  const dateElement = document.getElementById('hero-clock-date');
  if (!timeElement || !dateElement) return;

  const weekdays = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  let updateTimer;

  function updateHeroClock() {
    const now = new Date();
    const hours = now.getHours();
    const minutes = now.getMinutes();
    timeElement.textContent = `${hours < 10 ? '0' : ''}${hours}:${minutes < 10 ? '0' : ''}${minutes}`;
    dateElement.textContent = `${weekdays[now.getDay()]} · ${months[now.getMonth()]} ${now.getDate()}`;

    window.clearTimeout(updateTimer);
    const nextMinute = (60 - now.getSeconds()) * 1000 - now.getMilliseconds();
    updateTimer = window.setTimeout(updateHeroClock, Math.max(1, nextMinute));
  }

  updateHeroClock();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) updateHeroClock();
  });
  window.addEventListener('pageshow', updateHeroClock);
})();

const header = document.querySelector('.site-header');
const menu = document.querySelector('.menu-toggle');
const nav = document.querySelector('#site-nav');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sections = [...document.querySelectorAll('main section[id]')];
const navLinks = [...nav.querySelectorAll('a')];
const navTargets = navLinks.map(link => {
  const destination = new URL(link.getAttribute('href'), window.location.href);
  return { link, pathname: destination.pathname, hash: destination.hash };
});
const isLandingPage = document.querySelector('#home') !== null;
let activeNavigationKey = '';

document.querySelectorAll([
  '.section-head',
  '.feature-hero-copy',
  '.feature-hero-art',
  '.feature-card',
  '.feature-more',
  '.offer-copy',
  '.offer-art',
  '.about-number',
  '.about-copy',
  '.requirements',
  '.community > .eyebrow',
  '.community > h2',
  '.community > p:not(.eyebrow)',
  '.community .telegram-link',
  '.release-heading',
  '.release-guide',
  '.release-card',
  '.release-end'
].join(',')).forEach(item => item.classList.add('reveal'));

menu.addEventListener('click', () => {
  const isOpen = nav.classList.toggle('open');
  menu.setAttribute('aria-expanded', isOpen);
});

navLinks.forEach(link => link.addEventListener('click', () => {
  nav.classList.remove('open');
  menu.setAttribute('aria-expanded', 'false');
}));

function updateHeaderAndNavigation() {
  header.classList.toggle('scrolled', window.scrollY > 16);

  if (isLandingPage) {
    let activeSection = sections[0]?.id;
    sections.forEach(section => {
      if (window.scrollY >= section.offsetTop - window.innerHeight * 0.35) {
        activeSection = section.id;
      }
    });
    setActiveNavigation(`section:${activeSection}`, activeSection);
  } else {
    setActiveNavigation(`page:${window.location.pathname}`);
  }
}

function setActiveNavigation(key, activeSection) {
  if (key === activeNavigationKey) return;
  activeNavigationKey = key;

  navTargets.forEach(({ link, pathname, hash }) => {
    const isActive = isLandingPage
      ? pathname === window.location.pathname && hash === `#${activeSection}`
      : pathname === window.location.pathname;
    if (link.classList.contains('active') !== isActive) {
      link.classList.toggle('active', isActive);
    }
  });
}

let navigationFrame = 0;
function scheduleHeaderAndNavigationUpdate() {
  if (navigationFrame) return;
  navigationFrame = requestAnimationFrame(() => {
    navigationFrame = 0;
    updateHeaderAndNavigation();
  });
}

window.addEventListener('scroll', scheduleHeaderAndNavigationUpdate, { passive: true });
window.addEventListener('resize', scheduleHeaderAndNavigationUpdate, { passive: true });
updateHeaderAndNavigation();

const revealItems = document.querySelectorAll('.reveal');
const revealIndexes = new Map();
revealItems.forEach(item => {
  const parent = item.parentElement;
  const siblingIndex = revealIndexes.get(parent) || 0;
  revealIndexes.set(parent, siblingIndex + 1);
  item.style.setProperty('--reveal-delay', `${Math.min(siblingIndex, 3) * 70}ms`);
});

if (reduceMotion || !('IntersectionObserver' in window)) {
  revealItems.forEach(item => item.classList.add('visible'));
} else {
  const revealObserver = new IntersectionObserver(entries => entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
      revealObserver.unobserve(entry.target);
    }
  }), { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  revealItems.forEach(item => revealObserver.observe(item));
}

const scene = document.querySelector('.scene');
const portrait = document.querySelector('.portrait');
if (!reduceMotion && scene && portrait && matchMedia('(pointer:fine)').matches) {
  scene.addEventListener('pointermove', event => {
    const bounds = scene.getBoundingClientRect();
    portrait.style.setProperty('--mx', `${(event.clientX - bounds.left - bounds.width / 2) * 0.025}px`);
    portrait.style.setProperty('--my', `${(event.clientY - bounds.top - bounds.height / 2) * 0.018}px`);
  });
  scene.addEventListener('pointerleave', () => {
    portrait.style.setProperty('--mx', '0px');
    portrait.style.setProperty('--my', '0px');
  });
}

document.querySelectorAll('[data-gallery-scroll]').forEach(button => {
  const rail = document.getElementById(button.dataset.galleryScroll);
  if (!rail) return;

  button.addEventListener('click', () => {
    const direction = Number(button.dataset.galleryDirection) || 1;
    rail.scrollBy({
      left: direction * Math.max(rail.clientWidth * 0.82, 220),
      behavior: reduceMotion ? 'auto' : 'smooth'
    });
  });
});

const clockGrid = document.querySelector('[data-clock-grid]');
if (clockGrid) {
  const clockTiles = [...clockGrid.querySelectorAll('.clock-tile')];
  const searchInput = document.querySelector('#clock-gallery-search');
  const resultCount = document.querySelector('#clock-gallery-result');
  const emptyState = document.querySelector('#clock-gallery-empty');
  const lightbox = document.querySelector('#clock-preview');
  const previewImage = document.querySelector('#clock-preview-image');
  const previewLabel = document.querySelector('#clock-preview-label');
  let activeStyle = 1;

  const visibleTiles = () => clockTiles.filter(tile => !tile.hidden);

  function filterClockStyles() {
    const query = searchInput.value.trim().toLowerCase().replace(/^style\s*/, '');
    let visible = 0;

    clockTiles.forEach(tile => {
      const matches = !query || tile.dataset.clockStyle.includes(query) || `style ${parseInt(tile.dataset.clockStyle, 10)}`.includes(query);
      tile.hidden = !matches;
      if (matches) visible += 1;
    });

    resultCount.textContent = `${visible} ${visible === 1 ? 'style' : 'styles'}`;
    emptyState.hidden = visible !== 0;
  }

  function showStyle(styleNumber) {
    const tile = visibleTiles().find(item => Number(item.dataset.clockStyle) === styleNumber);
    if (!tile) return;
    const image = tile.querySelector('img');
    activeStyle = styleNumber;
    previewImage.src = image.src;
    previewImage.alt = image.alt;
    previewLabel.textContent = `Style ${String(styleNumber).padStart(3, '0')}`;
  }

  clockGrid.addEventListener('click', event => {
    const tile = event.target.closest('.clock-tile');
    if (!tile || !lightbox) return;
    showStyle(Number(tile.dataset.clockStyle));
    lightbox.showModal();
  });

  document.querySelectorAll('[data-preview-direction]').forEach(button => {
    button.addEventListener('click', () => {
      const styles = visibleTiles().map(tile => Number(tile.dataset.clockStyle));
      if (!styles.length) return;
      const current = styles.indexOf(activeStyle);
      const direction = Number(button.dataset.previewDirection) || 1;
      const next = (current + direction + styles.length) % styles.length;
      showStyle(styles[next]);
    });
  });

  searchInput.addEventListener('input', filterClockStyles);
  filterClockStyles();
}
