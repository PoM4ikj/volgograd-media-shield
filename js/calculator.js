(function () {
  'use strict';

  var app = window.VlgApp;
  if (!app) return;

  function quote(data, input) {
    var format = data.formats.find(function (item) { return item.id === input.format; });
    var zone = data.zones.find(function (item) { return item.id === input.zone; });
    var months = input.months;
    var sides = input.sides;

    if (!format || !zone || !Number.isInteger(months) || months < 1 || months > 12 ||
        !Number.isInteger(sides) || sides < 1 || sides > 10) {
      throw new Error('Проверьте параметры расчёта.');
    }

    if (input.site) {
      var site = data.sites.find(function (item) { return item.id === input.site; });
      if (!site || site.free === false || site.zone !== zone.id || site.format !== format.id) {
        throw new Error('Проверьте параметры выбранной площадки.');
      }
    }

    var rate = Math.round(format.price * zone.coefficient);
    var rent = rate * months * sides;
    var tier = data.discounts.find(function (item) { return months >= item.months; });
    var percent = tier ? tier.percent : 0;
    var discount = Math.round(rent * percent / 100);
    var print = input.print ? sides * format.print : 0;
    var install = input.install ? sides * format.install : 0;

    return {
      rate: rate,
      rent: rent,
      percent: percent,
      discount: discount,
      print: print,
      install: install,
      total: rent - discount + print + install
    };
  }

  app.getCatalog().then(function (db) {
    var el = app.el;
    var rub = app.rub;
    var node = app.node;
    var option = app.option;

    var formatOf = function (id) {
      return db.formats.find(function (item) { return item.id === id; });
    };
    var zoneOf = function (id) {
      return db.zones.find(function (item) { return item.id === id; });
    };
    var siteOf = function (id) {
      return db.sites.find(function (item) { return item.id === id; });
    };

    function input() {
      return {
        format: el('format').value,
        zone: el('zone').value,
        site: el('location').value,
        months: Number(el('duration').value),
        sides: Number(el('sides').value),
        print: el('print').checked,
        install: el('install').checked
      };
    }

    function loadSites(id) {
      var select = el('location');
      select.replaceChildren();
      option(select, '', 'Без выбора конкретной точки');
      db.sites
        .filter(function (s) {
          return s.free !== false && s.format === el('format').value && s.zone === el('zone').value;
        })
        .forEach(function (s) {
          option(select, s.id, s.name);
        });
      select.value = id || '';
    }

    function update() {
      var f = formatOf(el('format').value);
      ['print', 'install'].forEach(function (key) {
        el(key).disabled = !f[key];
        if (!f[key]) el(key).checked = false;
      });
      var args = input();
      var q = quote(db, args);
      var rows = [
        ['Аренда · ' + args.months + ' мес. × ' + args.sides + ' стор.', q.rent],
        ['Скидка ' + q.percent + '%', -q.discount],
        ['Печать', q.print],
        ['Монтаж', q.install]
      ];
      el('breakdown').replaceChildren.apply(
        el('breakdown'),
        rows.map(function (entry) {
          var row = node('div', '');
          row.append(node('span', entry[0]), node('b', rub(entry[1])));
          return row;
        })
      );
      el('sum').textContent = rub(q.total);
    }

    function pick(format, zone, id) {
      el('format').value = format;
      el('zone').value = zone;
      loadSites(id);
      update();
      app.scrollToHash('#calc');
      el('duration').focus({ preventScroll: true });
    }

    db.formats.forEach(function (f) {
      option(el('format'), f.id, f.name);

      var card = node('article', '');
      card.className = 'row formatCard';

      var icon = document.createElement('img');
      icon.className = 'format-icon';
      icon.src = 'images/formats/' + f.id + '.svg';
      icon.alt = '';
      icon.width = 82;
      icon.height = 62;

      var list = node('ul', '');
      f.specs.forEach(function (spec) {
        list.append(node('li', spec));
      });

      var btn = node('button', 'Выбрать формат');
      btn.type = 'button';
      btn.className = 'textBtn';
      btn.onclick = function () {
        pick(f.id, el('zone').value, '');
      };

      card.append(icon, node('small', f.category), node('h3', f.name), node('p', f.description), list, btn);
      el('rows').append(card);

      [['Центр', 1.2], ['Другие районы', 1]].forEach(function (pair) {
        var zoneLabel = pair[0];
        var coefficient = pair[1];
        var row = node('tr', '');
        [
          f.name,
          zoneLabel,
          rub(f.price * coefficient),
          rub(f.price * coefficient * 0.9),
          rub(f.price * coefficient * 0.85),
          f.print ? rub(f.print) : '—',
          f.install ? rub(f.install) : '—'
        ].forEach(function (value) {
          row.append(node('td', value));
        });
        el('tariffs').append(row);
      });
    });

    db.zones.forEach(function (z) {
      option(el('zone'), z.id, z.name);
    });
    for (var i = 1; i <= 12; i++) option(el('duration'), i, i);
    for (var j = 1; j <= 10; j++) option(el('sides'), j, j);

    el('zone').onchange = el('format').onchange = function () {
      loadSites('');
      update();
    };
    ['location', 'duration', 'sides', 'print', 'install'].forEach(function (id) {
      el(id).onchange = update;
    });

    el('save').onclick = function () {
      var v = input();
      var q = quote(db, v);
      var selectedSite = siteOf(v.site);
      var text = [
        'Волгоград Медиа Щит · Предварительный расчёт',
        formatOf(v.format).name,
        zoneOf(v.zone).name,
        selectedSite ? selectedSite.name : 'Без конкретной точки',
        v.months + ' мес. × ' + v.sides + ' стор.',
        'Аренда: ' + rub(q.rent),
        'Скидка: ' + rub(q.discount),
        'Печать: ' + rub(q.print),
        'Монтаж: ' + rub(q.install),
        'Итого: ' + rub(q.total),
        'Учебные тарифы.'
      ].join('\r\n');
      var url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: 'text/plain;charset=utf-8' }));
      var link = document.createElement('a');
      link.href = url;
      link.download = 'Расчёт размещения.txt';
      link.click();
      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 2000);
    };

    loadSites('');
    update();

    app.pickSite = pick;
    app.getCalcSummary = function () {
      var v = input();
      var q = quote(db, v);
      var selectedSite = siteOf(v.site);
      return {
        params: v,
        calculation: q,
        readable: [
          'Формат: ' + formatOf(v.format).name,
          'Район: ' + zoneOf(v.zone).name,
          'Площадка: ' + (selectedSite ? selectedSite.name : 'Без конкретной точки'),
          'Срок и стороны: ' + v.months + ' мес. × ' + v.sides + ' стор.',
          'Итого: ' + rub(q.total)
        ]
      };
    };
  }).catch(function () {
    var sum = app.el('sum');
    if (sum) {
      sum.textContent = '—';
    }
  });
})();
