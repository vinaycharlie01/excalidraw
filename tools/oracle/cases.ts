// The inputs the port is compared on. Each package yields a list of
// { fn, in, out }; internal/paritytest reads them.
import * as fracindex from "../../packages/fractional-indexing/src";
import * as laser from "../../packages/laser-pointer/src";
import * as math from "../../packages/math/src";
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

(globalThis as any).oracle = () => {
  const lines = (cases: Case[]) =>
    `[\n${cases.map((c) => JSON.stringify(c)).join(",\n")}\n]\n`;
  return Object.fromEntries(
    Object.entries({
      jsnum,
      geom,
      fracindex: fractional,
      laser: lasers,
      rough,
    }).map(([name, run]) => {
      rng = new math.Random(20240);
      return [name, lines(run())];
    }),
  );
};
