(() => {
  'use strict';

  /* Reveal on scroll, with an immediate fallback. */
  const revealElements = Array.from(document.querySelectorAll('.reveal'));
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (revealElements.length > 0) {
    if (reduceMotion || !('IntersectionObserver' in window)) {
      revealElements.forEach((element) => element.classList.add('is-visible'));
    } else {
      const observer = new IntersectionObserver((entries, instance) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          instance.unobserve(entry.target);
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

      revealElements.forEach((element) => observer.observe(element));
    }
  }

  /* Mobile navigation: close on link click, Escape and outside click. */
  const mobileNav = document.querySelector('.mobile-nav');
  if (mobileNav) {
    const summary = mobileNav.querySelector('summary');

    mobileNav.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        mobileNav.open = false;
      });
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && mobileNav.open) {
        mobileNav.open = false;
        if (summary) summary.focus();
      }
    });

    document.addEventListener('click', (event) => {
      if (mobileNav.open && !mobileNav.contains(event.target)) {
        mobileNav.open = false;
      }
    });
  }

  /* Copy buttons with Clipboard API and a textarea fallback. */
  const copyStatus = document.getElementById('copy-status');

  function legacyCopy(text) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    textarea.remove();
    return copied;
  }

  async function copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (error) {
        return legacyCopy(text);
      }
    }
    return legacyCopy(text);
  }

  document.querySelectorAll('.copy-button').forEach((button) => {
    const originalLabel = button.textContent;
    let resetTimer;

    button.addEventListener('click', async () => {
      const targetId = button.getAttribute('data-copy-target');
      const target = targetId ? document.getElementById(targetId) : null;
      if (!target) return;

      const copied = await copyText(target.textContent || '');
      button.dataset.copied = copied ? 'true' : 'false';
      button.textContent = copied ? 'Copied!' : 'Copy failed';

      if (copyStatus) {
        copyStatus.textContent = copied
          ? 'Commands copied to clipboard.'
          : 'Could not copy commands.';
      }

      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        button.textContent = originalLabel;
        delete button.dataset.copied;
        if (copyStatus) copyStatus.textContent = '';
      }, 2200);
    });
  });

  /* Screenshot lightbox. Without JS, anchors open the full image directly. */
  const lightbox = document.getElementById('lightbox');
  if (lightbox && typeof lightbox.showModal === 'function') {
    const lightboxMedia = document.getElementById('lightbox-media');
    const lightboxCaption = document.getElementById('lightbox-caption');
    const closeButton = lightbox.querySelector('.lightbox-close');
    let lastTrigger = null;

    const closeLightbox = () => {
      if (lightbox.open) lightbox.close();
    };

    document.querySelectorAll('[data-lightbox]').forEach((trigger) => {
      trigger.addEventListener('click', (event) => {
        event.preventDefault();
        const image = trigger.querySelector('img');
        lastTrigger = trigger;

        if (lightboxMedia && image) {
          const fullImage = document.createElement('img');
          fullImage.id = 'lightbox-image';
          fullImage.src = trigger.getAttribute('href') || image.currentSrc || image.src;
          fullImage.alt = image.alt || '';
          lightboxMedia.replaceChildren(fullImage);
        }
        if (lightboxCaption) {
          lightboxCaption.textContent = trigger.getAttribute('data-caption') || '';
        }

        lightbox.showModal();
        document.body.classList.add('lightbox-open');
      });
    });

    if (closeButton) {
      closeButton.addEventListener('click', closeLightbox);
    }

    lightbox.addEventListener('click', (event) => {
      if (event.target === lightbox) closeLightbox();
    });

    lightbox.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeLightbox();
    });

    lightbox.addEventListener('close', () => {
      document.body.classList.remove('lightbox-open');
      if (lightboxMedia) lightboxMedia.replaceChildren();
      if (lastTrigger && typeof lastTrigger.focus === 'function') {
        lastTrigger.focus();
      }
      lastTrigger = null;
    });
  }
})();
