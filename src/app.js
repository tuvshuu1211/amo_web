import LocomotiveScroll from 'locomotive-scroll';
import gsap from 'gsap';
import ScrollTrigger from 'gsap/ScrollTrigger';
import Swiper, { Autoplay, Navigation, Pagination, FreeMode } from 'swiper';
import 'swiper/swiper.min.css';
import 'swiper/modules/navigation/navigation.min.css';
import 'swiper/modules/pagination/pagination.min.css';

gsap.registerPlugin(ScrollTrigger);

// Footer copyright year
const yearEl = document.getElementById('year');
if (yearEl) {
  yearEl.textContent = String(new Date().getFullYear());
}

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const prefersReducedMotion = reducedMotionQuery.matches;

const scrollContainer = document.querySelector('[data-scroll-container]');
const locoScroll = new LocomotiveScroll({
  el: scrollContainer,
  smooth: !prefersReducedMotion,
  lerp: 0.08,
  resetNativeScroll: true,
});

locoScroll.on('scroll', ScrollTrigger.update);

ScrollTrigger.scrollerProxy('.smooth-scroll', {
  scrollTop(value) {
    return arguments.length
      ? locoScroll.scrollTo(value, 0, 0)
      : locoScroll.scroll.instance.scroll.y;
  },
  getBoundingClientRect() {
    return {
      top: 0,
      left: 0,
      width: window.innerWidth,
      height: window.innerHeight,
    };
  },
});

// Optimized scroll handler: avoid spawning new GSAP tweens & redundant DOM writes per frame
const navbar = document.querySelector('#mainNav');
const circleWrappers = document.querySelectorAll('.circleAnim__wrapper');
let lastRotateDeg = -1;
let isNavbarScrolled = false;

locoScroll.on('scroll', (args) => {
  const st = Math.floor(args.scroll.y / 10);
  if (st !== lastRotateDeg) {
    lastRotateDeg = st;
    const transform = `rotate(${st}deg)`;
    for (let i = 0; i < circleWrappers.length; i++) {
      circleWrappers[i].style.transform = transform;
    }
  }

  const shouldBeScrolled = args.scroll.y > window.innerHeight / 2;
  if (shouldBeScrolled !== isNavbarScrolled) {
    isNavbarScrolled = shouldBeScrolled;
    navbar.classList.toggle('scrolled', shouldBeScrolled);
  }
});

// Fast, non-blocking preloader + hero intro (runs on DOM ready, never waits for window.onload)
const amoMain = document.querySelector('.amo-main');
const preloader = document.querySelector('#preloader');

const introStart = () => {
  const introTL = gsap.timeline();
  introTL
    .to('.hero__content .logo-wrapper', { rotate: 0, opacity: 1, ease: 'power2.out', duration: 0.9 }, 0)
    .to('.hero__content .line', { scaleX: 1, ease: 'power4.inOut', duration: 0.9 }, 0)
    .to(
      '.hero__content .contact-information',
      { x: 0, opacity: 1, ease: 'power4.out', duration: 0.7, onComplete: () => ScrollTrigger.refresh() },
      0.25
    )
    .to('.hero__content .hero-text', { x: 0, opacity: 1, ease: 'power4.out', duration: 0.7 }, 0.25);
};

const startPreloadIntro = () => {
  if (prefersReducedMotion) {
    if (preloader) preloader.style.display = 'none';
    if (amoMain) {
      amoMain.style.height = 'auto';
      amoMain.style.clipPath = 'none';
    }
    ScrollTrigger.refresh();
    return;
  }

  gsap.set('.hero__content .logo-wrapper', { rotate: 45, opacity: 0 });
  gsap.set('.hero__content .line', { scaleX: 0, transformOrigin: 'left top' });
  gsap.set('.hero__content .contact-information', { x: '-5%', opacity: 0 });
  gsap.set('.hero__content .hero-text', { x: '-5%', opacity: 0 });

  const preloadTL = gsap.timeline();
  preloadTL
    .to(amoMain, {
      clipPath: 'polygon(40% 20%, 60% 20%, 60% 80%, 40% 80%)',
      ease: 'expo.inOut',
      duration: 0.75,
    })
    .to(
      amoMain,
      {
        clipPath: 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)',
        ease: 'expo.inOut',
        duration: 0.75,
        onStart: () => {
          if (amoMain) amoMain.style.height = 'auto';
          introStart();
        },
        onComplete: () => {
          if (preloader) preloader.style.display = 'none';
          locoScroll.update();
          ScrollTrigger.refresh();
        },
      },
      '-=0.15'
    );
};

requestAnimationFrame(startPreloadIntro);

// Responsive & motion-aware hero background video loading
const initHeroVideo = () => {
  const video = document.querySelector('.header-background .video');
  if (!video) return;

  const conn = navigator.connection;
  const saveData = Boolean(conn && conn.saveData);
  const slowConn = Boolean(conn && /2g/.test(conn.effectiveType || ''));

  if (prefersReducedMotion || saveData || slowConn) {
    return; // Keep lightweight WebP poster image only
  }

  const isSmallScreen = window.innerWidth < 768;
  const src = isSmallScreen ? video.dataset.respSource || video.dataset.source : video.dataset.source;
  if (!src) return;

  const sourceEl = document.createElement('source');
  sourceEl.type = 'video/mp4';
  sourceEl.src = src;
  video.appendChild(sourceEl);
  video.preload = 'metadata';
  video.load();

  const tryPlay = () => {
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {});
    }
  };

  tryPlay();

  // Pause hero video when scrolled out of viewport to save CPU/GPU
  if ('IntersectionObserver' in window) {
    const videoObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && !reducedMotionQuery.matches) {
            tryPlay();
          } else {
            video.pause();
          }
        }
      },
      { threshold: 0.1 }
    );
    videoObserver.observe(video);
  }

  reducedMotionQuery.addEventListener('change', (event) => {
    if (event.matches) {
      video.pause();
    } else {
      tryPlay();
    }
  });
};

// Defer video network request until after initial paint so it never competes with LCP poster
if ('requestIdleCallback' in window) {
  requestIdleCallback(initHeroVideo, { timeout: 1500 });
} else {
  setTimeout(initHeroVideo, 300);
}

// Navigation menu
const burgerMenu = document.querySelector('.navbar-toggle');
const menuContainer = document.querySelector('#amoMenu');
const anchors = document.querySelectorAll('.menu-link');
let isMenuOpen = false;

const menuTL = gsap.timeline({ paused: true });
menuTL.from('.stagger-item', { opacity: 0, y: 50, ease: 'power4.out', stagger: 0.08, duration: 0.5 });

const menuOpen = () => {
  menuContainer.classList.add('active');
  menuTL.play();
};

const menuClose = () => {
  menuTL.reverse();
  menuContainer.classList.remove('active');
};

anchors.forEach((el) => {
  el.addEventListener('click', (e) => {
    e.preventDefault();
    const href = el.getAttribute('href');
    const target = href ? document.querySelector(href) : null;
    if (isMenuOpen) {
      isMenuOpen = false;
      burgerMenu.classList.remove('active');
      menuClose();
    }
    if (target) {
      locoScroll.scrollTo(target);
    }
  });
});

const toggleMenu = () => {
  isMenuOpen = !isMenuOpen;
  burgerMenu.classList.toggle('active', isMenuOpen);
  if (isMenuOpen) {
    menuOpen();
  } else {
    menuClose();
  }
};

burgerMenu.addEventListener('click', toggleMenu);
burgerMenu.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    toggleMenu();
  }
});

// Helper to pause Swiper autoplay when offscreen
const observeSwiperVisibility = (selector, swiperInstance) => {
  if (!('IntersectionObserver' in window) || !swiperInstance || !swiperInstance.autoplay) return;
  const el = document.querySelector(selector);
  if (!el) return;

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && !reducedMotionQuery.matches) {
          swiperInstance.autoplay.start();
        } else {
          swiperInstance.autoplay.stop();
        }
      }
    },
    { threshold: 0.05 }
  );
  observer.observe(el);
};

// Swipers (tree-shaken modules from local npm package)
const mainSwiper = new Swiper('.amosign-huge-slider', {
  modules: [Autoplay, Navigation, Pagination],
  spaceBetween: 0,
  centeredSlides: true,
  speed: 700,
  autoplay: prefersReducedMotion
    ? false
    : {
        delay: 2500,
        disableOnInteraction: false,
        pauseOnMouseEnter: true,
      },
  slidesPerView: 'auto',
  loop: true,
  grabCursor: true,
  pagination: {
    el: '.swiper-pagination',
    clickable: true,
  },
  navigation: {
    nextEl: '.swiper-button-next',
    prevEl: '.swiper-button-prev',
  },
});
observeSwiperVisibility('.amosign-huge-slider', mainSwiper);

const partnerSwiper = new Swiper('.partner-slider', {
  modules: [Autoplay, FreeMode],
  spaceBetween: 0,
  speed: 5000,
  slidesPerView: 6,
  autoplay: prefersReducedMotion
    ? false
    : {
        delay: 1,
        disableOnInteraction: false,
        pauseOnMouseEnter: true,
      },
  loop: true,
  grabCursor: true,
  freeMode: {
    enabled: true,
    sticky: false,
    minimumVelocity: 0.01,
  },
  breakpoints: {
    320: { slidesPerView: 2, spaceBetween: 10 },
    480: { slidesPerView: 3, spaceBetween: 20 },
    640: { slidesPerView: 4, spaceBetween: 20 },
  },
});
observeSwiperVisibility('.partner-slider', partnerSwiper);

const footerSwiper = new Swiper('.footer-slider', {
  modules: [Autoplay, FreeMode],
  spaceBetween: 20,
  speed: 5000,
  slidesPerView: 4,
  autoplay: prefersReducedMotion
    ? false
    : {
        delay: 1,
        disableOnInteraction: false,
        pauseOnMouseEnter: true,
      },
  breakpoints: {
    320: { slidesPerView: 2, spaceBetween: 10 },
    480: { slidesPerView: 3, spaceBetween: 20 },
    640: { slidesPerView: 4, spaceBetween: 20 },
  },
  loop: true,
  grabCursor: true,
  freeMode: {
    enabled: true,
    sticky: false,
    minimumVelocity: 0.01,
  },
});
observeSwiperVisibility('.footer-slider', footerSwiper);

const headerTL = gsap.timeline({
  scrollTrigger: {
    trigger: '.hero__content',
    scroller: '.smooth-scroll',
    start: 'top top',
    end: 'bottom top',
    scrub: 0.4,
  },
});

headerTL.to('.hero__content .line', { scaleX: 0, transformOrigin: 'right top' });

ScrollTrigger.addEventListener('refresh', () => locoScroll.update());
ScrollTrigger.refresh();

window.addEventListener(
  'load',
  () => {
    locoScroll.update();
    ScrollTrigger.refresh();
  },
  { once: true }
);
