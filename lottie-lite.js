/* Frameboard Lottie Lite — tiny local player for Frameboard's own Lottie
   JSON animations (shape layers, rect/ellipse/path, fill/stroke, trim
   paths, transform keyframes). ~4 KB, zero network, MV3 CSP compliant.
   Not a general Lottie renderer; it plays the bundled animations. */
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  function bez(p1, p2, t) { /* cubic-bezier y at x=t, Newton iterations */
    var x = t, i, cx;
    for (i = 0; i < 5; i++) {
      var u = 1 - x;
      cx = 3 * u * u * x * p1[0] + 3 * u * x * x * p2[0] + x * x * x - t;
      var d = 3 * u * u * p1[0] + 6 * u * x * (p2[0] - p1[0]) + 3 * x * x * (1 - p2[0]);
      if (Math.abs(d) < 1e-6) break;
      x -= cx / d;
    }
    var v = 1 - x;
    return 3 * v * v * x * p1[1] + 3 * v * x * x * p2[1] + x * x * x;
  }
  function value(prop, frame) {
    if (!prop) return null;
    if (!prop.a) return prop.k;
    var k = prop.k;
    if (frame <= k[0].t) return k[0].s;
    for (var i = 0; i < k.length - 1; i++) {
      if (frame < k[i + 1].t) {
        var span = k[i + 1].t - k[i].t || 1;
        var t = (frame - k[i].t) / span;
        if (k[i].o && k[i + 1].i) t = bez([k[i].o.x[0], k[i].o.y[0]], [k[i + 1].i.x[0], k[i + 1].i.y[0]], t);
        return k[i].s.map(function (v, j) { return v + ((k[i + 1].s[j] != null ? k[i + 1].s[j] : v) - v) * t; });
      }
    }
    return k[k.length - 1].s;
  }
  function num(prop, frame, dflt) {
    var v = value(prop, frame);
    if (v == null) return dflt;
    return Array.isArray(v) ? v[0] : v;
  }
  function color(prop, frame) {
    var c = value(prop.c, frame) || [1, 1, 1, 1];
    return "rgba(" + Math.round(c[0] * 255) + "," + Math.round(c[1] * 255) + "," +
      Math.round(c[2] * 255) + "," + (c[3] == null ? 1 : c[3]) + ")";
  }
  function pathD(ks) {
    var v = ks.v, d = "M" + v[0][0] + " " + v[0][1];
    var n = ks.c ? v.length : v.length - 1;
    for (var i = 0; i < n; i++) {
      var a = v[i], b = v[(i + 1) % v.length];
      var o = ks.o[i] || [0, 0], inn = ks.i[(i + 1) % v.length] || [0, 0];
      if (!o[0] && !o[1] && !inn[0] && !inn[1]) d += "L" + b[0] + " " + b[1];
      else d += "C" + (a[0] + o[0]) + " " + (a[1] + o[1]) + " " + (b[0] + inn[0]) + " " + (b[1] + inn[1]) + " " + b[0] + " " + b[1];
    }
    return d + (ks.c ? "Z" : "");
  }
  function buildLayer(layer) {
    var g = document.createElementNS(NS, "g");
    var items = [], cur = null;
    (layer.shapes || []).forEach(function (sh) {
      if (sh.ty === "rc" || sh.ty === "el" || sh.ty === "sh") {
        cur = { geo: sh, el: document.createElementNS(NS, sh.ty === "rc" ? "rect" : sh.ty === "el" ? "ellipse" : "path") };
        if (sh.ty === "sh") cur.el.setAttribute("d", pathD(sh.ks.k));
        items.push(cur); g.appendChild(cur.el);
      } else if (cur && (sh.ty === "fl" || sh.ty === "st" || sh.ty === "tm")) {
        cur[sh.ty] = sh;
      }
    });
    return { layer: layer, g: g, items: items };
  }
  function render(state, frame) {
    state.built.forEach(function (b) {
      var ks = b.layer.ks;
      var p = value(ks.p, frame) || [0, 0];
      var a = value(ks.a, frame) || [0, 0];
      var s = value(ks.s, frame) || [100, 100];
      var r = num(ks.r, frame, 0), o = num(ks.o, frame, 100);
      b.g.setAttribute("transform",
        "translate(" + p[0] + " " + p[1] + ") rotate(" + r + ") scale(" + s[0] / 100 + " " + s[1] / 100 + ") translate(" + -a[0] + " " + -a[1] + ")");
      b.g.setAttribute("opacity", o / 100);
      b.items.forEach(function (it) {
        var geo = it.geo;
        if (geo.ty === "rc" || geo.ty === "el") {
          var size = value(geo.s, frame), pos = value(geo.p, frame) || [0, 0];
          if (geo.ty === "rc") {
            it.el.setAttribute("x", pos[0] - size[0] / 2); it.el.setAttribute("y", pos[1] - size[1] / 2);
            it.el.setAttribute("width", size[0]); it.el.setAttribute("height", size[1]);
            it.el.setAttribute("rx", num(geo.r, frame, 0));
          } else {
            it.el.setAttribute("cx", pos[0]); it.el.setAttribute("cy", pos[1]);
            it.el.setAttribute("rx", size[0] / 2); it.el.setAttribute("ry", size[1] / 2);
          }
        }
        it.el.setAttribute("fill", it.fl ? color(it.fl, frame) : "none");
        if (it.fl) it.el.setAttribute("fill-opacity", num(it.fl.o, frame, 100) / 100);
        if (it.st) {
          it.el.setAttribute("stroke", color(it.st, frame));
          it.el.setAttribute("stroke-width", num(it.st.w, frame, 1));
          it.el.setAttribute("stroke-opacity", num(it.st.o, frame, 100) / 100);
          it.el.setAttribute("stroke-linecap", "round");
          it.el.setAttribute("stroke-linejoin", "round");
        }
        if (it.tm) {
          var end = num(it.tm.e, frame, 100), start = num(it.tm.s, frame, 0);
          it.el.setAttribute("pathLength", "100");
          it.el.setAttribute("stroke-dasharray", Math.max(0, end - start) + " 100");
          it.el.setAttribute("stroke-dashoffset", -start);
        }
      });
    });
  }

  /* play(el, animationData, {loop}) -> {destroy} */
  function play(el, data, opts) {
    opts = opts || {};
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 " + data.w + " " + data.h);
    svg.setAttribute("aria-hidden", "true");
    svg.style.width = "100%"; svg.style.height = "100%"; svg.style.display = "block";
    var state = { built: data.layers.map(buildLayer) };
    state.built.forEach(function (b) { svg.appendChild(b.g); });
    el.textContent = ""; el.appendChild(svg);
    var total = data.op - data.ip, raf = 0, start = null, dead = false;
    if (reduced.matches) { render(state, data.ip + total * 0.7); return { destroy: function () {} }; }
    function tick(now) {
      if (dead) return;
      if (start == null) start = now;
      var frame = data.ip + ((now - start) / 1000) * data.fr;
      if (frame >= data.op) {
        if (opts.loop) { start = now; frame = data.ip; }
        else { render(state, data.op - 0.01); return; }
      }
      render(state, frame);
      raf = requestAnimationFrame(tick);
    }
    function onVis() {
      if (document.hidden) { cancelAnimationFrame(raf); start = null; }
      else if (!dead) raf = requestAnimationFrame(tick);
    }
    document.addEventListener("visibilitychange", onVis);
    raf = requestAnimationFrame(tick);
    return { destroy: function () { dead = true; cancelAnimationFrame(raf); document.removeEventListener("visibilitychange", onVis); } };
  }
  window.FBLottie = { play: play };
})();
