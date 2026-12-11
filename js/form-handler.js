(function () {
  'use strict';

  var app = window.VlgApp;
  if (!app) return;

  var STORAGE_KEY = 'vlg_media_requests';

  function generateTicketId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'req-' + Date.now().toString(16) + '-' + Math.random().toString(16).slice(2, 10);
  }

  function saveRequestLocally(record) {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      var list = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(list)) list = [];
      list.push(record);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      return false;
    }
  }

  function validatePhone(phoneInput) {
    var value = phoneInput.value.trim();
    var digits = value.replace(/\D/g, '');
    if (!/^[+\d\s()-]+$/.test(value) || !(/^[78]\d{10}$/.test(digits) || /^\d{10}$/.test(digits))) {
      phoneInput.setCustomValidity('Введите российский номер из 10 цифр или 11 цифр с 7 или 8.');
      phoneInput.reportValidity();
      return false;
    }
    return true;
  }

  function validateName(nameInput) {
    var value = nameInput.value.trim();
    if (value.length < 2 || value.length > 100) {
      nameInput.setCustomValidity('Укажите имя или название компании (от 2 до 100 символов).');
      nameInput.reportValidity();
      return false;
    }
    return true;
  }

  ['booking', 'callback'].forEach(function (formId) {
    var form = app.el(formId);
    if (!form) return;

    var nameInput = form.elements.name;
    var phoneInput = form.elements.phone;
    var consentInput = form.elements.consent;

    nameInput.addEventListener('input', function () {
      nameInput.setCustomValidity('');
    });

    phoneInput.addEventListener('input', function () {
      phoneInput.setCustomValidity('');
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();

      if (!validateName(nameInput) || !validatePhone(phoneInput)) {
        return;
      }

      if (!consentInput.checked) {
        consentInput.reportValidity();
        return;
      }

      var button = form.querySelector('button[type="submit"]');
      var feedback = form.querySelector('.feedback');
      var ticketId = generateTicketId();
      var shortCode = ticketId.slice(0, 8).toUpperCase();

      var calcSummary = formId === 'booking' && typeof app.getCalcSummary === 'function'
        ? app.getCalcSummary()
        : null;

      var payload = {
        id: ticketId,
        shortCode: shortCode,
        type: formId,
        name: nameInput.value.trim(),
        phone: phoneInput.value.trim(),
        consent: true,
        createdAt: new Date().toISOString()
      };

      if (calcSummary) {
        payload.params = calcSummary.params;
        payload.calculation = calcSummary.calculation;
      }

      if (button) button.disabled = true;

      var saved = saveRequestLocally(payload);
      var statusText = 'Заявка №' + shortCode + ' принята' + (saved ? ' и сохранена в браузере.' : '.');

      if (feedback) {
        feedback.textContent = statusText;
      }

      var details = [
        'Номер обращения: ' + shortCode,
        'Контакт: ' + payload.name + ', ' + payload.phone
      ];
      if (calcSummary && calcSummary.readable) {
        details = details.concat(calcSummary.readable);
      }

      app.openModal({
        title: formId === 'booking' ? 'Заявка на размещение отправлена' : 'Запрос обратного звонка принят',
        message: 'Спасибо! Заявка успешно оформлена и сохранена локально (демо-режим без серверного API).',
        details: details
      });

      nameInput.value = '';
      phoneInput.value = '';
      consentInput.checked = false;
      if (button) button.disabled = false;
    });
  });
})();
