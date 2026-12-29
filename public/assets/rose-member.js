// Coordinates and hinge points are in the original 1360 × 1520 artwork.
const { sin, cos, PI } = Math;
const imageUrl = "/frames/v2/rose_member.webp?v=2";
function createScene(a, width) {
  const scene = document.createElement("canvas");
  scene.width = width;
  scene.height = Math.round((width * 1520) / 1360);
  const g = scene.getContext("2d");
  g.scale(width / 1360, scene.height / 1520);
  const base = document.createElement("canvas");
  base.width = 1360;
  base.height = 1520;
  const b = base.getContext("2d"),
    layers = [];
  function cut(name, x, y, w, h, path, px, py) {
    let tile = document.createElement("canvas");
    tile.width = w;
    tile.height = h;
    let q = tile.getContext("2d"),
      p = new Path2D("M" + path + "Z");
    q.translate(-x, -y);
    q.clip(p);
    q.drawImage(a, 0, 0);
    b.save();
    b.globalCompositeOperation = "destination-out";
    b.fill(p);
    b.globalCompositeOperation = "source-over";
    b.clip(p);
    b.lineWidth = name === "silk" ? 19 : 12;
    b.strokeStyle = "#301322";
    b.stroke(p);
    b.restore();
    layers.push({ name, x, y, w, h, px, py, tile });
  }
  function setup() {
    b.drawImage(a, 0, 0);
    cut(
      "silk",
      375,
      87,
      325,
      180,
      "380 245 Q422 260 473 159 Q517 77 563 96 C594 108 615 71 691 135 L615 135 Q581 92 526 182 Q465 278 380 254",
      0,
      0,
    );
    cut(
      "silk",
      76,
      380,
      182,
      320,
      "239 385 Q279 454 171 523 Q61 594 135 689 L135 622 Q114 598 117 587 Q65 575 94 527 Q101 511 188 462 Q241 439 223 398",
      0,
      0,
    );
    cut(
      "silk",
      1100,
      830,
      184,
      322,
      "1225 839 C1268 903 1261 936 1172 1009 Q1091 1051 1112 1138 Q1110 1084 1238 1037 Q1297 1004 1267 953 Q1274 887 1225 839",
      0,
      0,
    );
    cut(
      "silk",
      719,
      1268,
      275,
      187,
      "729 1405 Q807 1482 876 1341 Q920 1264 978 1279 L979 1288 Q932 1279 897 1370 Q862 1465 804 1441 Q759 1446 729 1405",
      0,
      0,
    );
    cut(
      "silk",
      53,
      890,
      102,
      290,
      "134 898 Q71 962 78 1013 C45 1090 55 1120 127 1177 L155 1133 Q47 1036 134 984",
      0,
      0,
    );
    cut(
      "silk",
      328,
      1385,
      264,
      85,
      "337 1401 Q401 1465 492 1398 L578 1398 Q524 1454 457 1451 Q394 1488 337 1401",
      0,
      0,
    );
    for (let j = 0; j < 2; j++) {
      let path =
        "490 1238 Q517 1262 552 1278 L551 1270 Q574 1289 604 1298 L612 1311 Q602 1339 638 1336 L642 1374 Q588 1363 544 1326 L552 1326 Q505 1309 492 1277 L518 1286 Q494 1271 490 1238";
      cut(
        "wing",
        j ? 715 : 485,
        1234,
        163,
        145,
        j
          ? path.replace(/(\d+) (\d+)/g, (_, x, y) => 1360 - x + " " + y)
          : path,
        j ? 725 : 635,
        1344,
      );
    }
    for (let [x, y] of [
      [316, 199],
      [185, 319],
      [187, 1216],
      [313, 1334],
      [1048, 1334],
      [1174, 1216],
    ]) {
      let p = Array.from({ length: 36 }, (_, i) => {
        let u = (i * PI) / 18,
          r = 55 + 3 * sin(7 * u);
        return x + r * cos(u) + " " + (y + r * sin(u));
      }).join(" L");
      cut("rose", x - 60, y - 60, 120, 120, p, x, y);
    }
    cut(
      "gem",
      645,
      1290,
      72,
      117,
      "647 1326 L679 1296 L712 1324 L712 1375 L679 1402 L647 1375",
      680,
      1349,
    );
  }
  // A narrow reflection on the metal, underneath the flowers and silk.
  const rim = new Path2D();
  rim.roundRect(153, 153, 1054, 1226, 90);
  function reflect(t) {
    const phase = t / 5;
    const progress =
      (phase + 0.34 * sin(phase) - 0.07 * sin(2 * phase)) / (2 * PI);
    const [x, y] = rail(progress);
    const sheen = g.createRadialGradient(x, y, 0, x, y, 155);
    sheen.addColorStop(0, "#ffefd5");
    sheen.addColorStop(0.35, "#ffcf9e99");
    sheen.addColorStop(1, "#ffb99500");
    g.save();
    g.beginPath();
    g.rect(x - 156, y - 156, 312, 312);
    g.clip();
    g.globalCompositeOperation = "source-atop";
    g.strokeStyle = sheen;
    g.globalAlpha = 0.15;
    g.lineWidth = 14;
    g.stroke(rim);
    g.globalAlpha = 0.64;
    g.lineWidth = 3;
    g.stroke(rim);
    g.restore();
  }
  // Gem glints stay anchored to the stones, independently of the rim.
  function glowSprite(star) {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 160;
    const ctx = sprite.getContext("2d");
    ctx.translate(80, 80);
    ctx.globalCompositeOperation = "lighter";
    for (const [w, h] of star
      ? [
          [1, 1],
          [0.055, 1.2],
          [0.85, 0.055],
        ]
      : [[1, 1]]) {
      ctx.save();
      ctx.scale(w, h);
      const m = ctx.createRadialGradient(0, 0, 0, 0, 0, 64);
      m.addColorStop(0, star ? "#ffe8c9" : "#ff387b");
      m.addColorStop(0.23, "#ff497d8a");
      m.addColorStop(1, "#c1268400");
      ctx.fillStyle = m;
      ctx.fillRect(-64, -64, 128, 128);
      ctx.restore();
    }
    return sprite;
  }
  const halo = glowSprite(false),
    spark = glowSprite(true);
  const stones = [
    [224, 232],
    [294, 307],
    [382, 119],
    [110, 399],
    [225, 1300],
    [293, 1222],
    [1062, 1222],
    [1134, 1300],
    [1246, 1145],
    [975, 1416],
    [680, 1348],
    [680, 181],
    [178, 761],
    [1181, 761],
  ];
  function render(t) {
    g.clearRect(0, 0, 1360, 1520);
    g.drawImage(base, 0, 0);
    reflect(t);
    layers.forEach(({ name, x, y, w, h, tile, px, py }, i) => {
      g.save();
      if (name === "silk") {
        let across = w > h,
          n = across ? w : h;
        for (let j = 0; j < n; j += 6) {
          let v = j / n,
            d = sin(PI * v) ** 2 * 8 * sin(7 * v - 2 * t + i);
          if (across) g.drawImage(tile, j, 0, 6, h, x + j, y + d, 6, h);
          else g.drawImage(tile, 0, j, w, 6, x + d, y + j, w, 6);
        }
      } else {
        g.translate(px, py);
        if (name === "wing")
          g.rotate((i === 6 ? 1 : -1) * (0.046 + 0.064 * sin(2 * t)));
        if (name === "rose") {
          let f = sin(t * 2 + i * 1.7);
          g.rotate(0.055 * f);
          g.scale(1.035 + 0.038 * f, 1.035 + 0.035 * f);
        }
        if (name === "gem") g.scale(0.98 + 0.04 * cos(3 * t), 1);
        g.drawImage(tile, x - px, y - py);
      }
      g.restore();
    });

    g.save();
    g.globalCompositeOperation = "lighter";
    stones.forEach(([x, y], i) => {
      const f = (0.5 + 0.5 * cos(2 * t + i * 2.37)) ** 5;
      const r = (i === 10 ? 104 : 65) * 1.25;
      g.globalAlpha = 0.14 + 0.54 * f;
      g.drawImage(halo, x - r, y - r, 2 * r, 2 * r);
      if (f < 0.01) return;
      const size = (18 + 30 * f) * 1.25;
      g.globalAlpha = f;
      g.drawImage(spark, x - 9 - size, y - 10 - size, 2 * size, 2 * size);
    });
    g.restore();
  }
  setup();
  return { scene, render };
}

// Straight rails alternate with quarter circles around the corner settings.
const turns = [
  [1117, 243],
  [1117, 1289],
  [243, 1289],
  [243, 243],
];
function rail(fraction) {
  const arc = 45 * Math.PI;
  let distance = (((fraction % 1) + 1) % 1) * (3840 + 4 * arc);
  for (let i = 0; i < 4; i++) {
    const [x, y] = turns[i],
      angle = ((i - 1) * Math.PI) / 2;
    const length = i % 2 ? 1046 : 874;
    if (distance < length)
      return [
        x + 90 * cos(angle) + (length - distance) * sin(angle),
        y + 90 * sin(angle) - (length - distance) * cos(angle),
      ];
    distance -= length;
    if (distance < arc)
      return [
        x + 90 * cos(angle + distance / 90),
        y + 90 * sin(angle + distance / 90),
      ];
    distance -= arc;
  }
  return [243, 153];
}

const mounted = new WeakSet();
export function mount(layer) {
  if (mounted.has(layer) || layer.dataset.frame !== "rose_member") return;
  mounted.add(layer);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const image = new Image();
  let visible = false,
    frame,
    ready = false,
    art,
    last = 0;
  function tick(now) {
    const interval = art.scene.width <= 680 ? 1000 / 20 : 1000 / 24;
    if (now - last >= interval - 1) {
      last = now;
      art.render((now * Math.PI) / 4000);
    }
    frame = requestAnimationFrame(tick);
  }
  function update() {
    cancelAnimationFrame(frame);
    if (
      !visible ||
      document.hidden ||
      reduced.matches ||
      layer.dataset.frame !== "rose_member"
    ) {
      art?.scene.remove();
      art = null;
      return;
    }
    if (!ready) return;
    if (!art) {
      const width = Math.min(
        920,
        Math.max(480, Math.round(layer.getBoundingClientRect().width * 1.15)),
      );
      art = createScene(image, width);
      art.render((performance.now() * Math.PI) / 4000);
      layer.append(art.scene);
    }
    frame = requestAnimationFrame(tick);
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  });
  observer.observe(layer);
  new MutationObserver(update).observe(layer, {
    attributes: true,
    attributeFilter: ["data-frame"],
  });
  reduced.addEventListener("change", update);
  document.addEventListener("visibilitychange", update);
  image.onload = () => {
    ready = true;
    update();
  };
  image.src = imageUrl;
}
