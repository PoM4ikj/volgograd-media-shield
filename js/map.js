(function () {
  'use strict';

  var app = window.VlgApp;
  if (!app) return;

  function createMap(root, sites, onSelect) {
    var tiles = document.createElement('div');
    var pins = document.createElement('div');
    root.prepend(tiles, pins);

    var plus = root.querySelector('[data-zoom="in"]');
    var minus = root.querySelector('[data-zoom="out"]');
    var tileSize = 256;
    var minZoom = 9;
    var maxZoom = 19;

    var clamp = function (n, min, max) {
      return Math.min(max, Math.max(min, n));
    };

    var points = new Map(sites.map(function (s) {
      return [
        s.id,
        {
          x: (s.lng + 180) / 360,
          y: (1 - Math.asinh(Math.tan(s.lat * Math.PI / 180)) / Math.PI) / 2
        }
      ];
    }));

    var labels = new Map(sites.map(function (s, i) {
      return [s.id, i + 1];
    }));

    var center = { x: 0.5, y: 0.5 };
    var visible = sites;
    var zoom = 12;
    var selected;
    var signature = '';
    var buttons = [];
    var groups = [];
    var raf = 0;
    var images = new Map();
    var pointers = new Map();

    function fit() {
      if (!visible.length || !root.clientWidth || !root.clientHeight) return;
      var px = visible.map(function (s) { return points.get(s.id); });
      var xs = px.map(function (p) { return p.x; });
      var ys = px.map(function (p) { return p.y; });
      var x0 = Math.min.apply(null, xs);
      var x1 = Math.max.apply(null, xs);
      var y0 = Math.min.apply(null, ys);
      var y1 = Math.max.apply(null, ys);
      center.x = (x0 + x1) / 2;
      center.y = (y0 + y1) / 2;
      zoom = clamp(
        Math.floor(Math.log2(Math.min((root.clientWidth - 64) / Math.max(x1 - x0, 1e-8), (root.clientHeight - 64) / Math.max(y1 - y0, 1e-8)) / tileSize)),
        minZoom,
        16
      );
      draw();
    }

    function draw() {
      var w = root.clientWidth;
      var h = root.clientHeight;
      if (!w || !h) return;

      var count = Math.pow(2, zoom);
      var scale = count * tileSize;
      center.x = clamp(center.x, 0, 1);
      center.y = clamp(center.y, 0, 1);

      var left = center.x * scale - w / 2;
      var top = center.y * scale - h / 2;
      var needed = new Set();

      for (var x = Math.max(0, Math.floor(left / 256)); x <= Math.min(count - 1, Math.floor((left + w) / 256)); x++) {
        for (var y = Math.max(0, Math.floor(top / 256)); y <= Math.min(count - 1, Math.floor((top + h) / 256)); y++) {
          var key = zoom + '/' + x + '/' + y;
          needed.add(key);
          var img = images.get(key);
          if (!img) {
            img = new Image();
            img.alt = '';
            img.draggable = false;
            img.className = 'mapTile';
            (function (imageEl) {
              imageEl.onload = function () {
                imageEl.style.opacity = '1';
              };
            })(img);
            img.src = 'https://tile.openstreetmap.org/' + key + '.png';
            images.set(key, img);
            tiles.append(img);
          }
          img.style.transform = 'translate(' + Math.round(x * 256 - left) + 'px,' + Math.round(y * 256 - top) + 'px)';
        }
      }

      images.forEach(function (tileImg, tileKey) {
        if (!needed.has(tileKey)) {
          images.delete(tileKey);
          tileImg.remove();
        }
      });

      var groupKey = zoom + ':' + visible.map(function (s) { return s.id; }).join(',');
      if (groupKey !== signature) {
        signature = groupKey;
        groups = [];
        visible.forEach(function (site) {
          var p = points.get(site.id);
          var near = zoom < maxZoom && groups.find(function (g) {
            return Math.hypot((p.x - g.x) * scale, (p.y - g.y) * scale) < 39;
          });
          if (near) {
            near.sites.push(site);
            var n = near.sites.length;
            near.x += (p.x - near.x) / n;
            near.y += (p.y - near.y) / n;
          } else {
            groups.push({ x: p.x, y: p.y, sites: [site] });
          }
        });

        buttons = groups.map(function (g) {
          var clustered = g.sites.length > 1;
          var first = g.sites[0];
          var button = document.createElement('button');
          button.type = 'button';
          button.className = clustered ? 'sitePin clusterPin' : 'sitePin';
          button.textContent = clustered ? g.sites.length : labels.get(first.id);
          button.title = clustered ? 'Приблизить группу. Щитов: ' + g.sites.length : first.name;
          button.setAttribute('aria-label', button.title);
          button.onclick = function () {
            if (clustered) {
              center.x = g.x;
              center.y = g.y;
              zoom = Math.min(maxZoom, zoom + 2);
              draw();
            } else {
              onSelect(first);
            }
          };
          return button;
        });
        pins.replaceChildren.apply(pins, buttons);
      }

      groups.forEach(function (g, i) {
        var b = buttons[i];
        b.style.left = (g.x * scale - left) + 'px';
        b.style.top = (g.y * scale - top) + 'px';
        var active = g.sites.length === 1 && g.sites[0].id === selected;
        b.classList.toggle('activePin', active);
        if (g.sites.length === 1) {
          b.setAttribute('aria-pressed', String(active));
        }
      });

      if (plus) plus.disabled = zoom === maxZoom;
      if (minus) minus.disabled = zoom === minZoom;
    }

    function schedule() {
      if (!raf) {
        raf = requestAnimationFrame(function () {
          raf = 0;
          draw();
        });
      }
    }

    function changeZoom(delta, x, y) {
      var targetX = x !== undefined ? x : root.clientWidth / 2;
      var targetY = y !== undefined ? y : root.clientHeight / 2;
      var old = tileSize * Math.pow(2, zoom);
      zoom = clamp(zoom + delta, minZoom, maxZoom);
      var factor = 1 / old - 1 / (tileSize * Math.pow(2, zoom));
      center.x += (targetX - root.clientWidth / 2) * factor;
      center.y += (targetY - root.clientHeight / 2) * factor;
      draw();
    }

    if (plus) plus.onclick = function () { changeZoom(1); };
    if (minus) minus.onclick = function () { changeZoom(-1); };

    function local(e) {
      var r = root.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    root.ondblclick = function (e) {
      if (!e.target.closest('button,a')) {
        var p = local(e);
        changeZoom(1, p.x, p.y);
      }
    };

    var lastWheel = 0;
    var pinchStart = 0;

    root.addEventListener('wheel', function (e) {
      if (!e.deltaY) return;
      e.preventDefault();
      if (performance.now() - lastWheel < 130) return;
      lastWheel = performance.now();
      var p = local(e);
      changeZoom(Math.sign(-e.deltaY), p.x, p.y);
    }, { passive: false });

    root.onpointerdown = function (e) {
      if (e.button !== 0 || e.target.closest('button,a')) return;
      pointers.set(e.pointerId, local(e));
      root.setPointerCapture(e.pointerId);
      if (pointers.size === 2) {
        var vals = Array.from(pointers.values());
        pinchStart = Math.hypot(vals[0].x - vals[1].x, vals[0].y - vals[1].y);
      }
    };

    root.onpointermove = function (e) {
      var old = pointers.get(e.pointerId);
      if (!old) return;
      var p = local(e);
      pointers.set(e.pointerId, p);
      if (pointers.size === 1) {
        var scale = tileSize * Math.pow(2, zoom);
        center.x += (old.x - p.x) / scale;
        center.y += (old.y - p.y) / scale;
        schedule();
      } else if (pointers.size === 2) {
        var vals = Array.from(pointers.values());
        var dist = Math.hypot(vals[0].x - vals[1].x, vals[0].y - vals[1].y);
        if (dist > pinchStart * 1.5 || dist < pinchStart / 1.5) {
          changeZoom(dist > pinchStart ? 1 : -1, (vals[0].x + vals[1].x) / 2, (vals[0].y + vals[1].y) / 2);
          pinchStart = dist;
        }
      }
    };

    root.onlostpointercapture = function (e) {
      pointers.delete(e.pointerId);
    };

    root.onkeydown = function (e) {
      if (e.target !== root) return;
      var dirs = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1]
      };
      var dir = dirs[e.key];
      if (dir) {
        e.preventDefault();
        var step = 70 / (tileSize * Math.pow(2, zoom));
        center.x += dir[0] * step;
        center.y += dir[1] * step;
        draw();
      } else if (['+', '=', '-'].indexOf(e.key) !== -1) {
        e.preventDefault();
        changeZoom(e.key === '-' ? -1 : 1);
      }
    };

    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(draw).observe(root);
    }
    fit();

    return {
      fit: fit,
      show: function (s) {
        visible = s;
        draw();
      },
      select: function (id) {
        selected = id;
        draw();
      }
    };
  }

  app.getCatalog().then(function (db) {
    var el = app.el;
    var rub = app.rub;
    var option = app.option;

    var formatOf = function (id) {
      return db.formats.find(function (item) { return item.id === id; });
    };
    var zoneOf = function (id) {
      return db.zones.find(function (item) { return item.id === id; });
    };

    var selected = null;
    var map = createMap(el('cityMap'), db.sites, setCard);

    function setCard(site) {
      selected = site;
      var card = el('siteCard');
      card.hidden = !site;
      if (!site) return;

      var f = formatOf(site.format);
      var z = zoneOf(site.zone);
      el('place').textContent = site.name;
      el('status').textContent = 'Доступность уточняется';
      el('address').textContent = [z ? z.name : '', site.address].filter(Boolean).join(' · ');
      el('details').textContent = [
        site.lat.toFixed(6) + '°, ' + site.lng.toFixed(6) + '°',
        site.size,
        site.lit === 'yes' ? 'С подсветкой' : site.lit === 'no' ? 'Без подсветки' : ''
      ].filter(Boolean).join(' · ');
      el('osmSource').href = site.source;
      el('rate').textContent = 'Расчётный тариф: ' + rub(Math.round(f.price * z.coefficient)) + ' / мес.';
      el('choose').disabled = false;
      map.select(site.id);
    }

    function filterMap() {
      var zone = el('mapDistrict').value;
      var visible = db.sites.filter(function (site) {
        return !zone || site.zone === zone;
      });
      map.show(visible);
      var matched = selected ? visible.find(function (s) { return s.id === selected.id; }) : null;
      setCard(matched || visible[0]);
      el('found').textContent = 'Щитов на карте: ' + visible.length;
    }

    db.zones.forEach(function (z) {
      if (db.sites.some(function (s) { return s.zone === z.id; })) {
        option(el('mapDistrict'), z.id, z.name);
      }
    });

    el('mapDistrict').onchange = function () {
      filterMap();
      map.fit();
    };

    el('choose').onclick = function () {
      if (selected && selected.free !== false && typeof app.pickSite === 'function') {
        app.pickSite(selected.format, selected.zone, selected.id);
      }
    };

    filterMap();
  }).catch(function () {
    var found = app.el('found');
    if (found) {
      found.textContent = 'Не удалось загрузить данные карты.';
    }
  });
})();
