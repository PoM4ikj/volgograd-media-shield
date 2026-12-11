(function () {
  'use strict';

  var el = function (id) {
    return document.getElementById(id);
  };

  var rub = function (n) {
    return new Intl.NumberFormat('ru-RU').format(n || 0) + ' ₽';
  };

  var node = function (tag, text) {
    var element = document.createElement(tag);
    if (text !== undefined) {
      element.textContent = text;
    }
    return element;
  };

  var option = function (select, value, text) {
    select.add(new Option(text, value));
  };

  var catalogPromise = null;
  function getCatalog() {
    if (!catalogPromise) {
      catalogPromise = fetch('data/billboards.json').then(function (response) {
        if (!response.ok) {
          throw new Error('Каталог недоступен');
        }
        return response.json();
      });
    }
    return catalogPromise;
  }

  // Навигация и бургер-меню
  var nav = el('navigation');
  var burger = el('burger');
  var footNav = el('footNav');

  if (nav && footNav) {
    footNav.innerHTML = nav.innerHTML;
  }

  function setMenuOpen(open) {
    if (!nav || !burger) return;
    nav.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
  }

  if (burger) {
    burger.addEventListener('click', function () {
      setMenuOpen(!nav.classList.contains('open'));
    });
  }

  if (nav) {
    nav.addEventListener('click', function (event) {
      if (event.target.closest('a')) {
        setMenuOpen(false);
      }
    });
  }

  // Плавный скролл по якорным ссылкам
  function scrollToHash(hash) {
    if (!hash || hash === '#') return;
    var target = document.querySelector(hash);
    if (!target) return;
    var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    if (history.replaceState) {
      history.replaceState(null, '', hash);
    }
  }

  document.addEventListener('click', function (event) {
    var link = event.target.closest('a[href^="#"]');
    if (!link) return;
    var hash = link.getAttribute('href');
    if (hash && hash.length > 1 && document.querySelector(hash)) {
      event.preventDefault();
      setMenuOpen(false);
      scrollToHash(hash);
    }
  });

  // Модальное окно подтверждения
  var modal = el('confirmModal');
  var modalTitle = el('modalTitle');
  var modalMessage = el('modalMessage');
  var modalDetails = el('modalDetails');
  var modalOk = el('modalOk');
  var lastFocusedElement = null;

  function openModal(options) {
    if (!modal) return;
    lastFocusedElement = document.activeElement;
    if (modalTitle) {
      modalTitle.textContent = options.title || 'Заявка отправлена';
    }
    if (modalMessage) {
      modalMessage.textContent = options.message || '';
    }
    if (modalDetails) {
      modalDetails.replaceChildren();
      if (Array.isArray(options.details)) {
        options.details.forEach(function (line) {
          if (line) {
            modalDetails.appendChild(node('div', line));
          }
        });
      }
    }
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    if (modalOk) {
      modalOk.focus();
    }
  }

  function closeModal() {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.style.overflow = '';
    if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
      lastFocusedElement.focus();
    }
  }

  if (modal) {
    modal.addEventListener('click', function (event) {
      if (event.target.closest('[data-modal-close]')) {
        closeModal();
      }
    });
  }

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      if (modal && !modal.hidden) {
        closeModal();
        return;
      }
      if (nav && nav.classList.contains('open')) {
        setMenuOpen(false);
        if (burger) burger.focus();
      }
    }
  });

  window.VlgApp = Object.assign(window.VlgApp || {}, {
    el: el,
    rub: rub,
    node: node,
    option: option,
    getCatalog: getCatalog,
    scrollToHash: scrollToHash,
    openModal: openModal,
    closeModal: closeModal
  });
})();
