// The inputs the port is compared on. Each package yields a list of
// { fn, in, out }; internal/paritytest reads them.
import * as fracindex from "../../packages/fractional-indexing/src";
import * as laser from "../../packages/laser-pointer/src";
import * as math from "../../packages/math/src";
import {
  getStroke,
  getStrokePoints,
} from "../../packages/element/node_modules/perfect-freehand";
import * as colors from "../../packages/common/src/colors";
import * as elements from "../../packages/element/src";
import * as constants from "../../packages/common/src/constants";
import * as utils from "../../packages/common/src/utils";
import { getVerticalOffset } from "../../packages/common/src/font-metadata";
import { normalizeLink } from "../../packages/common/src/url";
import {
  exportScene,
  serializeSvg,
} from "../../packages/excalidraw/scene/export";
import { CascadiaFontFaces } from "../../packages/excalidraw/fonts/Cascadia";
import { ComicShannsFontFaces } from "../../packages/excalidraw/fonts/ComicShanns";
import { ExcalifontFontFaces } from "../../packages/excalidraw/fonts/Excalifont";
import { LiberationFontFaces } from "../../packages/excalidraw/fonts/Liberation";
import { LilitaFontFaces } from "../../packages/excalidraw/fonts/Lilita";
import { NunitoFontFaces } from "../../packages/excalidraw/fonts/Nunito";
import { VirgilFontFaces } from "../../packages/excalidraw/fonts/Virgil";
import { XiaolaiFontFaces } from "../../packages/excalidraw/fonts/Xiaolai";
import { RoughGenerator } from "../../packages/sloppy/src";

type Case = { fn: string; in: unknown[]; out: unknown };

let rng = new math.Random(20240);
const num = (min: number, max: number) => min + rng.next() * (max - min);
const pt = (s = 300): any => [num(-s, s), num(-s, s)];
const pts = (n: number, s = 300): any[] =>
  Array.from({ length: n }, () => pt(s));
const times = (n: number, f: (i: number) => void) => {
  for (let i = 0; i < n; i++) {
    f(i);
  }
};

const recorder = () => {
  const cases: Case[] = [];
  const add = (fn: string, input: unknown[], out: unknown) =>
    // cloned, as some functions change their input
    cases.push(JSON.parse(JSON.stringify({ fn, in: input, out: out ?? null })));
  return { cases, add };
};

const jsnum = () => {
  const { cases, add } = recorder();
  times(400, (i) => {
    const x = num(-7, 7) * (i % 4 === 3 ? 100 : 1);
    const y = num(-300, 300);
    const unit = Math.max(-1, Math.min(1, x / 7));
    add("sin", [x], Math.sin(x));
    add("cos", [x], Math.cos(x));
    add("tan", [x], Math.tan(x));
    add("atan", [x], Math.atan(x));
    add("atan2", [y, x], Math.atan2(y, x));
    add("asin", [unit], Math.asin(unit));
    add("acos", [unit], Math.acos(unit));
    add("hypot", [x, y], Math.hypot(x, y));
    add("pow", [Math.abs(x), y / 100], Math.pow(Math.abs(x), y / 100));
    add("round", [Math.round(x * 4) / 2], Math.round(Math.round(x * 4) / 2));
  });
  const awkward = [
    0,
    1,
    -1,
    0.5,
    1.5,
    2.5,
    -0.5,
    1.005,
    0.125,
    2.675,
    1e21,
    1.5e300,
    1e-6,
    1e-7,
    -1.25e-9,
    123456789012345680000,
    0.1 + 0.2,
    5e-324,
    4294967296.5,
    -2147483649,
    1e20,
    0.000001234,
    8.345,
    1000000.5,
  ];
  for (const x of [
    ...awkward,
    ...Array.from({ length: 200 }, () => num(-1e4, 1e4)),
  ]) {
    add("string", [x], String(x));
    add("int32", [x], x | 0);
    for (const digits of [0, 1, 2, 3, 9]) {
      add("toFixed", [x, digits], x.toFixed(digits));
    }
  }
  const random = new math.Random(1);
  add(
    "random",
    [1],
    Array.from({ length: 50 }, () => random.next()),
  );
  return cases;
};

const geom = () => {
  const { cases, add } = recorder();
  const record = (fn: string, f: (...a: any[]) => unknown, ...input: any[]) => {
    const copy = JSON.parse(JSON.stringify(input));
    add(fn, input, f(...copy));
  };
  const m = math as any;
  times(60, (i) => {
    const [a, b, c, d, p] = pts(5);
    const angle: any = num(-10, 10);
    const seg = [a, b];
    const seg2 = [c, d];
    const curve = [a, b, c, d];
    // closed, and with points on a grid so that edges line up
    const grid = pts(7, 5).map(([x, y]: any) => [Math.round(x), Math.round(y)]);
    const e = { center: a, halfWidth: num(1, 200), halfHeight: num(1, 200) };
    const circle = { ...e, halfHeight: e.halfWidth };
    const near = [grid[0], [grid[0][0] + 3, grid[0][1]]];

    record("normalizeRadians", m.normalizeRadians, angle);
    record("cartesian2Polar", m.cartesian2Polar, p);
    record(
      "isRightAngleRads",
      m.isRightAngleRads,
      i % 2 ? angle : (i * Math.PI) / 4,
    );
    record(
      "radiansBetweenAngles",
      m.radiansBetweenAngles,
      angle,
      num(-7, 7),
      num(-7, 7),
    );
    record("radiansDifference", m.radiansDifference, angle, num(-7, 7));
    record("round", (x: number, n: number) => m.round(x, n), a[0], i % 5);
    record(
      "roundToStep",
      (x: number, n: number) => m.roundToStep(x, n),
      a[0],
      num(0.1, 9),
    );
    record("pointRotateRads", m.pointRotateRads, a, b, angle);
    record("pointDistance", m.pointDistance, a, b);
    record("pointScaleFromOrigin", m.pointScaleFromOrigin, a, b, num(-2, 2));
    record("isPointWithinBounds", m.isPointWithinBounds, a, b, c);
    record("triangleIncludesPoint", m.triangleIncludesPoint, [a, b, c], p);
    record("linesIntersectAt", m.linesIntersectAt, seg, seg2);
    record("segmentsIntersectAt", m.segmentsIntersectAt, seg, seg2);
    record(
      "lineSegmentIntersectionPoints",
      m.lineSegmentIntersectionPoints,
      seg,
      seg2,
    );
    record("lineSegmentsDistance", m.lineSegmentsDistance, seg, seg2);
    record("distanceToLineSegment", m.distanceToLineSegment, p, seg);
    record(
      "rectangleIntersectLineSegment",
      m.rectangleIntersectLineSegment,
      seg,
      seg2,
    );
    record(
      "rectangleIntersectRectangle",
      m.rectangleIntersectRectangle,
      seg,
      seg2,
    );
    record(
      "polygonIncludesPoint",
      m.polygonIncludesPoint,
      [grid[6][0] / 2, 1],
      grid,
    );
    record(
      "polygonIncludesPointNonZero",
      m.polygonIncludesPointNonZero,
      [grid[6][0] / 2, 1],
      grid,
    );
    record("polygonSignedArea", m.polygonSignedArea, grid);
    record("convexHull", m.convexHull, grid);
    record(
      "simplifyConvexPolygon",
      m.simplifyConvexPolygon,
      m.convexHull(pts(20)),
      num(0, 1),
    );
    record("ellipseIncludesPoint", m.ellipseIncludesPoint, p, e);
    record(
      "ellipseDistanceFromPoint",
      m.ellipseDistanceFromPoint,
      p,
      i % 5 ? e : circle,
    );
    record(
      "ellipseSegmentInterceptPoints",
      m.ellipseSegmentInterceptPoints,
      e,
      seg2,
    );
    record(
      "ellipseLineIntersectionPoints",
      m.ellipseLineIntersectionPoints,
      e,
      seg2,
    );
    record("bezierEquation", m.bezierEquation, curve, num(0, 1));
    record("curveIntersectLineSegment", m.curveIntersectLineSegment, curve, [
      p,
      pt(),
    ]);
    record("curveClosestPoint", m.curveClosestPoint, curve, p);
    record("curveTangent", m.curveTangent, curve, num(0, 1));
    record(
      "curveCatmullRomQuadraticApproxPoints",
      m.curveCatmullRomQuadraticApproxPoints,
      grid,
    );
    record(
      "curveCatmullRomCubicApproxPoints",
      m.curveCatmullRomCubicApproxPoints,
      grid,
    );
    record("curveLength", m.curveLength, curve);
    record(
      "curveLengthAtParameter",
      m.curveLengthAtParameter,
      curve,
      num(0, 1),
    );
    record("curvePointAtLength", m.curvePointAtLength, curve, num(0, 1));
    record("curveToBezier", m.curveToBezier, grid.slice(0, 3 + (i % 4)));
    record("principalAxes", m.principalAxes, grid);
    record("elongation", (g: any) => m.elongation(m.principalAxes(g)), grid);
    record(
      "orientPrincipalAxes",
      (g: any) => m.orientPrincipalAxes(g, m.principalAxes(g)),
      grid,
    );
    record(
      "kurtosis",
      m.kurtosis,
      grid.map((g: any) => g[0]),
    );
    record("segmentTouches", m.lineSegmentIntersectionPoints, near, [
      near[1],
      p,
    ]);
    if (i < 12) {
      record("curveOffsetPoints", m.curveOffsetPoints, curve, 10, 8);
      record(
        "offsetPointsForQuadraticBezier",
        m.offsetPointsForQuadraticBezier,
        a,
        b,
        c,
        10,
        8,
      );
      record(
        "pointsOnBezierCurves",
        m.pointsOnBezierCurves,
        pts(7),
        num(0.1, 10),
        i % 2 ? 1 : 0,
      );
      record("simplify", m.simplify, pts(20), num(1, 100));
    }
  });
  return cases;
};

const attempt = (f: () => unknown) => {
  try {
    return f();
  } catch {
    return "error";
  }
};

const fractional = () => {
  const { cases, add } = recorder();
  const between = (a: string | null, b: string | null) =>
    add(
      "between",
      [a ?? "", b ?? ""],
      attempt(() => fracindex.generateKeyBetween(a, b)),
    );
  const A = "A".padEnd(27, "0");
  const z = "z".padEnd(27, "z");
  const edge = [
    null,
    "a0",
    "a1",
    "a0V",
    "Zz",
    "Zy",
    "az",
    "b00",
    "Yzz",
    "Z0",
    "zzz",
    "b0",
    "a",
    "a00",
    "a0-",
    "é",
    A,
    `${A}V`,
    z,
    `${z}V`,
    "bzz",
    "c000",
    "a01",
  ];
  for (const a of edge) {
    for (const b of edge) {
      between(a, b);
    }
  }
  const keys = fracindex.generateNKeysBetween(null, null, 5);
  times(300, () => {
    const i = Math.floor(rng.next() * (keys.length + 1));
    const [a, b] = [keys[i - 1] ?? null, keys[i] ?? null];
    between(a, b);
    keys.splice(i, 0, fracindex.generateKeyBetween(a, b));
  });
  for (const n of [0, 1, 2, 7, 70]) {
    for (const [a, b] of [
      [null, null],
      ["a0", null],
      [null, "a0"],
      ["a0", "a1"],
      ["Zz", "b0A"],
    ]) {
      add(
        "nBetween",
        [a ?? "", b ?? "", n],
        fracindex.generateNKeysBetween(a, b, n),
      );
    }
  }
  return cases;
};

const lasers = () => {
  const { cases, add } = recorder();
  const trails: number[][][] = [
    [],
    [[10, 20, 1]],
    [
      [0, 0, 1],
      [30, 40, 0.5],
    ],
    [
      [0, 0, 1],
      [30, 0, 1],
      [0, 0.5, 1],
      [40, 1, 1],
      [40, 1, 1],
    ],
  ];
  times(12, (i) => {
    let [x, y] = pt();
    trails.push(
      Array.from({ length: 4 + i * 3 }, () => {
        x += num(-30, 30);
        y += num(-30, 30);
        return [x, y, num(0.1, 1)];
      }),
    );
  });
  for (const trail of trails) {
    for (const o of [
      {},
      { size: 8, keepHead: true },
      { size: 5, streamline: 0, simplify: 0 },
      { size: 4, simplifyPhase: "input", simplify: 2 },
    ] as any[]) {
      const run = (sizeMapping?: any) => {
        const l = new laser.LaserPointer({
          ...o,
          ...(sizeMapping ? { sizeMapping } : {}),
        });
        trail.forEach((p) => l.addPoint([...p] as any));
        return l.getStrokeOutline();
      };
      add("outline", [trail, o], run());
      add(
        "tapered",
        [trail, o],
        run((d: any) => (d.currentIndex < 2 ? 0 : d.pressure)),
      );
    }
  }
  return cases;
};

const digest = (s: string) => {
  // FNV-1a, 32 bit, and the length
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  }
  return `${s.length}:${(h >>> 0).toString(16)}`;
};

const rough = () => {
  const { cases, add } = recorder();
  const g = new RoughGenerator();
  const [five, seven, twelve, two, three] = [5, 7, 12, 2, 3].map((n) =>
    pts(n, 150),
  );
  const shapes: [string, any[]][] = [
    ["line", [0, 0, 120, 40]],
    ["line", [-300, 10, 400, 380]],
    ["rectangle", [10, 20, 200, 120]],
    // a scan line lands on a boundary, so float drift changes the line count
    ["rectangle", [0, 0, 10, 33.7075484089997]],
    ["rectangle", [10, 20, -80, -60]],
    ["ellipse", [100, 60, 200, 120]],
    ["ellipse", [0, 0, 900, 300]],
    ["circle", [50, 50, 80]],
    ["linearPath", [five]],
    ["linearPath", [two]],
    ["polygon", [seven]],
    ["curve", [twelve]],
    ["curve", [three]],
    ["curve", [two]],
    ["ellipseArc", [100, 100, 200, 120, 0.3, 2]],
    ["ellipseArc", [100, 100, 200, 120, 1, -4]],
    ["ellipseArc", [0, 0, 60, 60, 0, 9]],
    [
      "path",
      [
        "M 32 0 L 168 0 Q 200 0, 200 32 L 200 68 Q 200 100, 168 100 L 32 100 Q 0 100, 0 68 L 0 32 Q 0 0, 32 0",
      ],
    ],
    ["path", ["m10 10h80v50H10z M20,20 l10 0 0 10-10-3.5e0z"]],
    ["path", ["M0 0C10 60 90 60 100 0S190-60 200 0t50 20 T 260 90 q 5 5 10 0"]],
    ["path", ["M80 80A45 60 30 0 0 125 125a 30 50 -20 1 1 40 30 L 125 80 Z"]],
    ["path", ["10 10 L 50 50"]],
    ["path", ["M 0 0 L 10"]],
    ["path", ["M 0 0 X 10"]],
    ["path", [""]],
  ];
  const styles = [
    "hachure",
    "cross-hatch",
    "solid",
    "zigzag",
    "dots",
    "dashed",
    "zigzag-line",
  ];
  const looks: any[] = [
    { roughness: 1 },
    { roughness: 0 },
    { roughness: 2.5, strokeWidth: 2, preserveVertices: true },
    {
      roughness: 0.5,
      disableMultiStroke: true,
      hachureGap: 7.5,
      fillWeight: 3,
    },
    {
      roughness: 1.4,
      bowing: 3,
      hachureAngle: 60,
      curveTightness: 0.3,
      simplification: 0.4,
    },
  ];
  const mathRandom = Math.random;
  let seed = 1;
  for (const [fn, args] of shapes) {
    for (const look of looks) {
      for (const fillStyle of [undefined, ...styles]) {
        if (!fillStyle && look !== looks[0]) {
          continue;
        }
        const o = {
          ...look,
          seed: (seed = (seed * 7919 + 13) % 2 ** 31),
          ...(fillStyle ? { fill: "#abc", fillStyle } : {}),
        };
        const unseeded = new math.Random(99);
        Math.random = () => unseeded.next();
        const input = JSON.parse(JSON.stringify(args));
        const out = attempt(() =>
          ((g as any)[fn](...input, { ...o }) as any).sets.map((s: any) => {
            const d = g.opsToPath(s);
            const fixed = g.opsToPath(s, 2);
            return [
              s.type,
              s.ops.length,
              d.length < 600 ? d : digest(d),
              digest(fixed),
            ];
          }),
        );
        add(fn, [args, o], out);
      }
    }
  }
  Math.random = mathRandom;
  return cases;
};

const color = () => {
  const { cases, add } = recorder();
  const inputs = [
    ..."red|Blue| #FFF|#1e1e1e |abc|#abcd|#12345678|fff8|#ggg|#12|transparent".split(
      "|",
    ),
    ..."|none|rgb(1,2,3)|rgb 1 2 3|rgb(10%, 1.0, 100%)|rgba(255,0,10,.5)".split(
      "|",
    ),
    ..."rgba(1,2,3,50%)|rgba(1,2,3,2)|rgb(300,-5,0.5)|rgb(0.0000001%,1,1)".split(
      "|",
    ),
    ..."hsl(120,50%,50%)|hsl(720,1,0.5)|hsla(359.9, 12%, 88%, 0)|hsl(20,0,.3)".split(
      "|",
    ),
    ..."hsv(120,50%,50%)|hsva(360,1,1,0.25)|hsv(200,33,66)|hsl(-10,20,30)".split(
      "|",
    ),
    ..."xrgb(1,2,3)|rgb(1,2)|rgb(1 2 3 / 0.5)|color-mix(red)|RGB(9,8,7)|#010101|#000001".split(
      "|",
    ),
    ...Object.values(colors.COLOR_PALETTE).flat(),
  ];
  times(300, () => {
    const c = () => Math.floor(num(0, 256));
    const p = () => Math.floor(num(0, 101));
    inputs.push(
      colors.rgbToHex(c(), c(), c()),
      `rgba(${c()}, ${c()}, ${c()}, ${rng.next()})`,
      `hsl(${num(0, 360)}, ${p()}%, ${num(0, 100)}%)`,
      `hsv(${Math.floor(num(0, 360))}, ${p()}, ${p()}%)`,
    );
  });
  for (const c of inputs) {
    add("hex", [c], colors.colorToHex(c));
    add("dark", [c], colors.applyDarkModeFilter(c));
    add("undark", [c], colors.removeDarkModeFilter(c));
    add("alpha", [c, 0.4], colors.setColorAlpha(c, 0.4));
    add(
      "tests",
      [c],
      [colors.isTransparent(c), colors.isOpaqueColor(c), colors.isColorDark(c)],
    );
    add("normalize", [c], colors.normalizeInputColor(c));
    const list = [pick(inputs), pick(inputs), pick(inputs)];
    add("readable", [c, list], colors.getMostReadableColor(c, list));
  }
  return cases;
};
const pick = <T>(list: readonly T[]) =>
  list[Math.floor(rng.next() * list.length)];

/** a trail that wanders, now and then turning sharply */
const trail = (n: number, step: number): [number, number][] => {
  let angle = num(-3, 3);
  let [x, y] = [0, 0];
  return Array.from({ length: n }, (_, i) => {
    if (i) {
      angle += rng.next() < 0.1 ? num(-3, 3) : num(-0.4, 0.4);
      const d = num(0, step);
      x += Math.cos(angle) * d;
      y += Math.sin(angle) * d;
    }
    return [x, y];
  });
};

const freehand = () => {
  const { cases, add } = recorder();
  times(160, (i) => {
    const points = trail(i < 24 ? i % 6 : 8 + (i % 50), pick([0.5, 4, 15]));
    const input = i % 2 ? points : points.map((p) => [...p, rng.next()]);
    const o = {
      size: num(1, 20),
      thinning: i % 7 ? 0.6 : 0,
      smoothing: 0.5,
      streamline: pick([0.5, 0.2, 0]),
      simulatePressure: i % 2 === 1,
      last: i % 5 !== 0,
    };
    const easing = (t: number) => Math.sin((t * Math.PI) / 2);
    add("points", [input, o], getStrokePoints(input, o));
    add("outline", [input, o], getStroke(input, { ...o, easing }));
  });
  return cases;
};

const heads = [
  ..."arrow bar circle circle_outline triangle triangle_outline diamond".split(
    " ",
  ),
  ..."diamond_outline cardinality_one cardinality_many".split(" "),
  ..."cardinality_one_or_many cardinality_exactly_one".split(" "),
  ..."cardinality_zero_or_one cardinality_zero_or_many".split(" "),
];

const elementOf = (type: string, props: object = {}): any => {
  const base = {
    id: `e${Math.floor(rng.next() * 1e9)}`,
    type,
    x: num(-500, 500),
    y: num(-500, 500),
    width: num(5, 400),
    height: num(5, 300),
    angle: rng.next() < 0.5 ? 0 : num(0, 6.28),
    strokeColor: pick(["#1e1e1e", "#e03131", "transparent", "#1971c2"]),
    backgroundColor: pick(["transparent", "#ffc9c9", "#a5d8ff", "#ffffff"]),
    fillStyle: pick(["hachure", "cross-hatch", "solid", "zigzag"]),
    strokeWidth: pick([1, 2, 4]),
    strokeStyle: pick(["solid", "solid", "dashed", "dotted"]),
    roughness: pick([0, 1, 2]),
    opacity: 100,
    groupIds: [],
    frameId: null,
    index: null,
    roundness: pick([null, { type: 1 }, { type: 2 }, { type: 3 }]),
    seed: Math.floor(num(1, 2 ** 31)),
    version: 1,
    versionNonce: 1,
    isDeleted: false,
    boundElements: null,
    updated: 1,
    created: null,
    link: null,
    locked: false,
  };
  return { ...base, ...props };
};

const linearOf = (type: string, i: number) => {
  const elbowed = type === "arrow" && i % 3 === 0;
  const n = 2 + (i % 5);
  let at = [0, 0];
  const reach = pick([0.6, 25, 200]);
  let points: any[] = Array.from({ length: n }, (_, k) => {
    if (!k) {
      return at;
    }
    at = elbowed
      ? [at[0] + (k % 2 ? num(-1, 1) * reach : 0), at[1]]
      : [at[0] + num(-reach, reach), at[1] + num(-reach, reach)];
    if (elbowed && k % 2 === 0) {
      at = [at[0], at[1] + num(-1, 1) * reach];
    }
    return at;
  });
  if (type === "line" && i % 2 && n > 2) {
    points = [...points, points[0]];
  }
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const head = () =>
    type === "arrow" && rng.next() < 0.8 ? pick(heads) : null;
  return elementOf(type, {
    points,
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
    startBinding: null,
    endBinding: null,
    startArrowhead: head(),
    endArrowhead: head(),
    ...(type === "line" ? { polygon: false } : { elbowed }),
    ...(elbowed
      ? {
          angle: 0,
          fixedSegments: null,
          startIsSpecial: null,
          endIsSpecial: null,
        }
      : {}),
  });
};

const freedrawOf = (i: number) => {
  const points: any[] = trail(i < 10 ? 1 + (i % 5) : 10 + i, pick([2, 12]));
  if (i % 3 === 0 && points.length > 4) {
    points.push([1, 1]);
  }
  const { min, max } = Math;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const simulatePressure = i % 2 === 0;
  return elementOf("freedraw", {
    points,
    width: max(...xs) - min(...xs),
    height: max(...ys) - min(...ys),
    simulatePressure,
    pressures: simulatePressure ? [] : points.map(() => rng.next()),
    strokeOptions: pick([
      null,
      { variability: "constant", streamline: 0.2 },
      { variability: "variable", streamline: 0.5 },
    ]),
  });
};

const element = () => {
  const { cases, add } = recorder();
  const g = new RoughGenerator();
  const list: any[] = [];
  times(75, (i) => {
    list.push(
      elementOf("rectangle"),
      elementOf("diamond"),
      elementOf("ellipse", {
        arc: i % 3 ? null : { start: num(-3, 3), sweep: num(0.1, 6) },
      }),
      elementOf(i % 2 ? "iframe" : "embeddable"),
      linearOf("line", i),
      linearOf("arrow", i),
      linearOf("arrow", i + 75),
      linearOf("arrow", i + 150),
      freedrawOf(i),
    );
  });
  for (const el of list) {
    const isExporting = el.seed % 2 === 0;
    const drawn = (theme: string) =>
      [
        elements.ShapeCache.generateElementShape(el, {
          isExporting,
          canvasBackgroundColor: "#f5faff",
          embedsValidationStatus: null,
          theme,
        } as any) as any,
      ]
        .flat()
        .map((d: any) =>
          typeof d === "string"
            ? digest(d)
            : [
                d.options.stroke,
                d.options.fill ?? "",
                d.options.strokeWidth,
                d.options.strokeLineDash ?? [],
                ...d.sets.map((s: any) => [s.type, digest(g.opsToPath(s))]),
              ],
        );
    const map = new Map([[el.id, el]]);
    add(el.type, [el, isExporting], {
      light: drawn("light"),
      dark: drawn("dark"),
      box: elements.getElementAbsoluteCoords(el, map).slice(0, 4),
      center: elements.getElementAbsoluteCoords(el, map).slice(4),
      bounds: elements.getElementBounds(el, map),
      visible: elements.getElementVisibleBounds(el, map),
    });
    if (el.type !== "arrow" && el.type !== "line") {
      continue;
    }
    const label = elementOf("text", {
      width: num(10, 90),
      height: num(10, 50),
      containerId: el.id,
      labelPosition: rng.next() < 0.5 ? null : rng.next(),
    });
    const owner = {
      ...el,
      id: `${el.id}x`,
      boundElements: [{ type: "text", id: label.id }],
    };
    label.containerId = owner.id;
    const both = new Map([owner, label].map((e) => [e.id, e])) as any;
    const pointer = pt(200);
    add(
      "label",
      [owner, label, pointer],
      [
        elements.LinearElementEditor.getBoundTextElementPosition(
          owner,
          label,
          both,
        ),
        elements.getElementAbsoluteCoords(owner, both, true).slice(0, 4),
        elements.getElementBounds(owner, both),
        elements.getElementBounds(label, both),
        elements.LinearElementEditor.getPathLength(owner, both),
        elements.LinearElementEditor.getPathParameterAtPoint(
          owner,
          pointer,
          both,
        ),
      ],
    );
  }
  times(120, (i) => {
    const el = elementOf("stickynote", {
      baseHeight: 10,
      created: 1.7e12 + i * 86_400_000 * 7.3,
    });
    const now = 1.75e12;
    add(
      "sticky",
      [el, now],
      [
        elements.getStickyNotePathCommands(el),
        elements.getStickyNotePathCommands(el, { shadow: true }),
        elements.getStickyNoteFooter(el, now),
      ],
    );
  });
  return cases;
};

// stands in for a font, with kerning: "AV" is narrower than its letters
const lineWidth = (line: string, font: string) => {
  let units = 0;
  for (const c of line) {
    const code = c.codePointAt(0)!;
    units += code > 0x2e80 ? 1 : c === " " ? 0.25 : 0.5 + (code % 7) / 20;
  }
  units -= (line.match(/A(?=V)/g)?.length ?? 0) * 0.1;
  return units * parseFloat(font);
};

const environment: any = {
  textMetrics: { getLineWidth: lineWidth },
  loadFonts: async () => {},
};

const snippets = [
  "Hello",
  "world",
  "A",
  "V",
  "AVAV",
  " ",
  "  ",
  "\u00a0",
  "-",
  "well-known",
  "(note)",
  "[a](b)",
  "e.g.",
  "https://excalidraw.com/#room=1",
  "Straße",
  "c\u030cesky\u0301",
  "漢字",
  "ひらがな",
  "カタカナー",
  "한글",
  "한국 안녕",
  "「世界。」",
  "（注）",
  "￥100",
  "50￡",
  "、",
  "…",
  "😀",
  "👍🏽",
  "👨‍👩‍👧‍👦",
  "🏳️‍🌈",
  "🇨🇿",
  "🇨",
  "1️⃣",
  "☂️",
  "🏴\u{e0067}\u{e0062}\u{e0065}\u{e006e}\u{e0067}\u{e007f}",
  "#",
  "\u200d",
  "שלום",
  "مرحبا",
  "12",
  "&<>\"'",
];
const phrase = (max: number, glue = "") =>
  Array.from({ length: 1 + Math.floor(rng.next() * max) }, () =>
    pick(snippets),
  ).join(glue || pick(["", " "]));

const text = () => {
  const { cases, add } = recorder();
  times(1200, (i) => {
    const line = phrase(9) + (i % 9 ? "" : `\n${phrase(5)}`);
    add("tokens", [line], elements.parseTokens(line));
    const width = num(5, 260);
    const font = "20px X" as any;
    add(
      "wrap",
      [line, width],
      elements
        .getWrappedTextLines(line, font, width, environment)
        .map((l: any) => [l.text, l.start, l.end]),
    );
    add("cjk", [line], elements.containsCJK(line));
    add("rtl", [line], utils.isRTL(line));
    const loose = `${line}\t\r\n${pick(["", "x\r", "\n\n"])}`;
    const size = elements.measureText(loose, font, 1.25 as any, environment);
    add("size", [loose], [size.width, size.height]);
  });
  return cases;
};

const font = () => {
  const { cases, add } = recorder();
  const families = [
    ...Object.values(constants.FONT_FAMILY),
    4,
    77,
    "google:Press Start 2P",
    "google:ÉCOLE",
    "Comic Sans MS",
    ":x",
    "a:",
    "p:日本",
    `p:${"long name ".repeat(9)}`,
  ];
  for (const fontFamily of families as any[]) {
    add("css", [fontFamily], utils.getFontFamilyString({ fontFamily }));
    times(20, () => {
      const size = num(4, 90);
      const line = size * num(0.9, 2);
      add(
        "baseline",
        [fontFamily, size, line],
        getVerticalOffset(fontFamily, size, line),
      );
    });
  }
  return cases;
};

const link = () => {
  const { cases, add } = recorder();
  const parts = [
    "javascript",
    "JaVaScRiPt",
    "data",
    "vbscript",
    ":",
    "&colon;",
    "&COLON;",
    "https",
    "//",
    "a.b/c?d=e",
    '"',
    " ",
    "\n",
    "\u2028",
    "\u200b",
    "\u0085",
    "&#106;",
    "&#0x6a",
    "&#x6a;",
    "&#1e2;",
    "&#58;",
    "&Tab;",
    "&newline;",
    "\u0001",
    ".",
    "/",
    "é",
    "alert(1)",
  ];
  times(4000, () => {
    const address = Array.from({ length: 1 + Math.floor(rng.next() * 6) }, () =>
      pick(parts),
    ).join("");
    add("normalize", [address], normalizeLink(address));
  });
  return cases;
};

// what older versions and other programs leave out or write differently
const worn = (el: any) => {
  const copy = { ...el };
  // without a place, these make the original write NaN as the size of the image
  const kept = ["type", "points", "id"];
  if (["line", "arrow", "freedraw", "frame", "magicframe"].includes(el.type)) {
    kept.push("x", "y", "width", "height");
  }
  for (const key of Object.keys(copy)) {
    if (!kept.includes(key) && rng.next() < 0.06) {
      delete copy[key];
    }
  }
  if (rng.next() < 0.1) {
    copy.width = -copy.width;
  }
  if (rng.next() < 0.1) {
    delete copy.roundness;
    copy.strokeSharpness = "round";
  }
  if (rng.next() < 0.1 && copy.type === "line") {
    copy.type = "draw";
  }
  if (rng.next() < 0.2 && copy.points) {
    copy.points = [
      ...copy.points.map((p: any) => [p[0] + 7.3, p[1] - 2.1]),
      ...pick<any[]>([[], [[1]], [[null, 2]]]),
    ];
  }
  return copy;
};

const textOf = (props: object = {}) => {
  const content = phrase(8, pick([" ", "\n", "\r\n"]));
  return elementOf("text", {
    text: content,
    originalText: content,
    fontSize: pick([16, 20, 28, 36.5]),
    fontFamily: pick([1, 2, 3, 5, 6, 7, 8, 9, "google:Roboto"]),
    textAlign: pick(["left", "center", "right"]),
    verticalAlign: pick(["top", "middle", "bottom"]),
    containerId: null,
    lineHeight: pick([1.25, 1.15, 1.2]),
    autoResize: true,
    ...props,
  });
};

const sceneOf = (i: number) => {
  const files: any = {
    f1: { id: "f1", mimeType: "image/png", dataURL: "data:image/png;base64,A" },
    f2: {
      id: "f2",
      mimeType: "image/svg+xml",
      dataURL: "data:image/svg+xml;base64,B",
    },
  };
  const list: any[] = [];
  const frame =
    i % 3 === 0
      ? elementOf(pick(["frame", "frame", "magicframe"]), {
          angle: 0,
          name: pick([null, "Plan", phrase(12, " ")]),
          opacity: pick([100, 100, 50]),
        })
      : null;
  const makers = [
    () => elementOf("rectangle"),
    () => elementOf("diamond"),
    () =>
      elementOf("ellipse", {
        arc: pick([null, { start: num(-9, 9), sweep: num(-1, 7) }]),
      }),
    () => linearOf("line", Math.floor(rng.next() * 20)),
    () => linearOf("arrow", Math.floor(rng.next() * 20)),
    () => freedrawOf(Math.floor(rng.next() * 40)),
    () => textOf(),
    () =>
      elementOf(pick(["embeddable", "iframe"]), {
        // eslint-disable-next-line no-script-url
        link: pick([null, "https://a.b/c d", "javascript:x"]),
      }),
    () =>
      elementOf("stickynote", {
        baseHeight: pick([null, 100, 400]),
        created: pick([null, 1.6e12, 1.7499e12]),
      }),
    () => {
      const natural = { naturalWidth: num(50, 900), naturalHeight: 300 };
      return elementOf("image", {
        fileId: pick(["f1", "f2", "f2", "gone", null]),
        status: "saved",
        scale: pick([
          [1, 1],
          [-1, 1],
          [1, -1],
        ]),
        crop: pick([
          null,
          { x: 10.5, y: 20, width: 30, height: 40.25, ...natural },
        ]),
      });
    },
  ];
  times(1 + (i % 7), () => {
    const el = pick(makers)();
    el.opacity = pick([100, 100, 100, 37, 0]);
    el.link ??= pick([null, null, null, "https://x.y/?a=1&b=2", "java:1"]);
    el.frameId = frame && rng.next() < 0.7 ? frame.id : null;
    list.push(el);
    if (
      ["rectangle", "diamond", "stickynote", "arrow"].includes(el.type) &&
      rng.next() < 0.5
    ) {
      const label = textOf({
        containerId: el.id,
        frameId: el.frameId,
        angle: el.type === "arrow" ? 0 : el.angle,
        width: num(20, 90),
        labelPosition: pick([undefined, null, 0.3, 4]),
      });
      el.boundElements = [{ type: "text", id: label.id }];
      list.push(label);
    }
  });
  if (frame) {
    list.push(frame);
  }
  return {
    type: "excalidraw",
    elements: i % 2 ? list : list.map(worn),
    appState: pick<object>([
      {},
      { viewBackgroundColor: "#f5faff" },
      { viewBackgroundColor: "transparent" },
    ]),
    files,
  };
};

const configOf = (scene: any, i: number) => {
  const frame = scene.elements.find((el: any) => el.type === "frame");
  return {
    ...pick<object>([
      {},
      {},
      { scale: 2 },
      { padding: 33.3 },
      { padding: 0, maxWidthOrHeight: 200 },
      { maxWidthOrHeight: 1e5 },
      { widthOrHeight: 333 },
      { widthOrHeight: 25, scale: 3 },
      { width: 300 },
      { height: 200, position: "topLeft" },
      { width: 300, height: 100 },
      { width: 300, height: 100, fit: "none" },
      { width: 300, height: 100, fit: "none", position: "topLeft" },
      { x: 5, y: 7, width: 40 },
      { x: 5, origin: "content", height: 400 },
      { fit: "contain", padding: 400 },
    ]),
    ...(rng.next() < 0.4 ? { theme: "dark" } : {}),
    ...pick<object>([
      {},
      {},
      { canvasBackgroundColor: false },
      { canvasBackgroundColor: "#ffeedd" },
    ]),
    ...(rng.next() < 0.3 ? { reuseImages: false } : {}),
    ...(i % 6 === 0
      ? { frames: { name: false, outline: i % 4 === 0, clip: i % 3 === 0 } }
      : {}),
    ...(frame && i % 9 === 0 ? { frame: frame.id } : {}),
  };
};

const exported = async () => {
  const { cases, add } = recorder();
  const now = 1.75e12;
  Date.now = () => now;
  for (let i = 0; i < 300; i++) {
    const scene = JSON.parse(JSON.stringify(sceneOf(i)));
    const config: any = configOf(scene, i);
    const { frame, ...rest } = config;
    const input = JSON.parse(JSON.stringify(scene));
    const svg = await exportScene({
      type: "svg",
      data: scene,
      config: {
        ...rest,
        exportingFrame: frame
          ? scene.elements.find((el: any) => el.id === frame)
          : null,
        skipInliningFonts: true,
        environment,
      },
    });
    add(
      "svg",
      [input, config, now],
      // paths are long, and compared one by one in the element package
      serializeSvg(svg).replace(/ d="([^"]*)"/g, (_, d) => ` d="${digest(d)}"`),
    );
  }
  return cases;
};

// the files of each font, by the number drawings store it under
(globalThis as any).fontFaces = Object.entries({
  1: VirgilFontFaces,
  3: CascadiaFontFaces,
  5: ExcalifontFontFaces,
  6: NunitoFontFaces,
  7: LilitaFontFaces,
  8: ComicShannsFontFaces,
  9: LiberationFontFaces,
  100: XiaolaiFontFaces,
}).flatMap(([family, faces]) =>
  faces.map(({ uri, descriptors }) => ({
    family: Number(family),
    file: uri,
    unicodeRange: descriptors?.unicodeRange ?? "",
    weight: descriptors?.weight ?? "",
  })),
);

// widths in the project's own fonts, which `faces` has the addresses of
(globalThis as any).fontWidths = async (address: string) => {
  rng = new math.Random(20240);
  const names: Record<string, string> = {
    ...Object.fromEntries(
      Object.entries(constants.FONT_FAMILY).map(([name, id]) => [id, name]),
    ),
    100: "Xiaolai",
  };
  for (const face of (globalThis as any).fontFaces) {
    document.fonts.add(
      new FontFace(names[face.family], `url(${address}/${face.file})`, {
        unicodeRange: face.unicodeRange || undefined,
      }),
    );
  }
  const context = document.createElement("canvas").getContext("2d")!;
  const words = [
    "Hello, world",
    "AVAWATo Yes",
    "fi ffl",
    "Type 0123.45%",
    "naïve Straße",
    "well-known (x)",
    "Wa",
    "f",
    "-> => != ===",
  ];
  const more: Record<number, string[]> = {
    5: ["Привет", "你好，世界", "ひらがな x カタカナ", "Ελλάδα", "한국어"],
    6: ["Привет", "tiếng Việt"],
    9: ["Привет", "Ελλάδα"],
  };
  const out: unknown[] = [];
  for (const fontFamily of [1, 3, 5, 6, 7, 8, 9]) {
    for (const text of [...words, ...(more[fontFamily] ?? [])]) {
      if (fontFamily === 8 && text.includes("ß")) {
        continue; // not in the font, and system fonts differ
      }
      for (const size of [
        16,
        20,
        36.5,
        num(4, 200),
        Math.round(num(400, 9000)) / 100,
      ]) {
        const font = utils.getFontString({
          fontSize: size,
          fontFamily: fontFamily as any,
        });
        await document.fonts.load(font, text);
        context.font = font;
        context.textRendering = constants.TEXT_RENDERING;
        out.push([fontFamily, size, text, context.measureText(text).width]);
      }
    }
  }
  return out;
};

(globalThis as any).oracle = async () => {
  const lines = (cases: Case[]) =>
    `[\n${cases.map((c) => JSON.stringify(c)).join(",\n")}\n]\n`;
  const fixtures: Record<string, string> = {};
  for (const [name, run] of Object.entries({
    jsnum,
    geom,
    fracindex: fractional,
    laser: lasers,
    rough,
    color,
    freehand,
    element,
    text,
    font,
    link,
    export: exported,
  })) {
    rng = new math.Random(20240);
    fixtures[name] = lines(await run());
  }
  return fixtures;
};
