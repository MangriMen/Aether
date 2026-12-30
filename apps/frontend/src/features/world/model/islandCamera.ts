import {
  ISLAND_DEPTH,
  ISLAND_HEIGHT,
  ISLAND_WIDTH,
  type Point3,
} from './islandGrid';

// Seen a little from the side and from low above.
const YAW = 0.36;
const PITCH = 0.34;
const SUN: Point3 = [-0.62, -0.38, 0.82];

/** Points of the sun the shadows of the island are cast from: soft edges. */
export const SHADOW_RAYS = 7;
/** Points of the sun for the shadow under the island: twice as wide, so many more. */
export const FLOOR_RAYS = 51;
/** Room around the island in the picture of its shadow, in blocks. */
export const FLOOR_PAD = 14;
export const FLOOR_WIDTH = ISLAND_WIDTH + FLOOR_PAD * 2;
export const FLOOR_DEPTH = ISLAND_DEPTH + FLOOR_PAD * 2;

const SHADOW_SPREAD = 0.055;
const FLOOR_SPREAD = 0.11;
const GOLDEN_ANGLE = 2.39996;

export const dot = (a: Point3, b: Point3): number =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const cross = (a: Point3, b: Point3): Point3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

const unit = (a: Point3): Point3 => {
  const length = Math.hypot(...a);

  return [a[0] / length, a[1] / length, a[2] / length];
};

/** Column by column, as WebGL reads a matrix: three rows of four, and the last one. */
const toMatrix = (rows: readonly (readonly number[])[]): Float32Array =>
  Float32Array.from(
    [0, 1, 2, 3].flatMap((column) => [
      ...rows.map((row) => row[column] as number),
      column === 3 ? 1 : 0,
    ]),
  );

export const SUN_DIRECTION = unit(SUN);

/** `count` points of a disc of the sun, spread evenly. */
const getSunRays = (count: number, spread: number): Point3[] => {
  const across = unit(cross(SUN_DIRECTION, [0, 0, 1]));
  const up = cross(across, SUN_DIRECTION);

  return Array.from({ length: count }, (_, ray) => {
    const angle = ray * GOLDEN_ANGLE;
    const radius = Math.sqrt((ray + 0.5) / count) * spread;
    const move = (i: 0 | 1 | 2) =>
      SUN_DIRECTION[i] +
      across[i] * Math.cos(angle) * radius +
      up[i] * Math.sin(angle) * radius;

    return unit([move(0), move(1), move(2)]);
  });
};

/** How the shadow map of one ray is drawn and read. */
const getShadowView = (ray: Point3) => {
  const right = unit(cross(ray, [0, 0, 1]));
  const axes = [right, cross(right, ray), ray] as const;
  const corners = [0, ISLAND_WIDTH].flatMap((x) =>
    [0, ISLAND_DEPTH].flatMap((y) =>
      [-4, ISLAND_HEIGHT + 1].map((z): Point3 => [x, y, z]),
    ),
  );
  const rows = axes.map((axis, i) => {
    const reach = corners.map((corner) => dot(axis, corner));
    // Room along the ray for what has sunk or stands above the grid.
    const low = Math.min(...reach) - (i === 2 ? 30 : 0);
    const high = Math.max(...reach) + (i === 2 ? 10 : 0);
    const scale = (i < 2 ? 0.98 : -1) / (high - low);

    return [
      ...axis.map((part) => part * scale),
      i < 2 ? 0.01 - low * scale : -high * scale,
    ];
  });

  return {
    ray,
    /** To the texture: from 0 to 1. */
    read: toMatrix(rows),
    /** To the screen of the map: from -1 to 1. */
    write: toMatrix(
      rows.map((row) => row.map((part, c) => part * 2 - (c === 3 ? 1 : 0))),
    ),
  };
};

/** Flattens the island onto the floor along one ray; each ray a little nearer. */
const getFloorView = (ray: Point3, index: number) => {
  const x = 2 / FLOOR_WIDTH;
  const y = 2 / FLOOR_DEPTH;

  return {
    ray,
    write: Float32Array.of(
      x,
      0,
      0,
      0,
      0,
      y,
      0,
      0,
      (-ray[0] / ray[2]) * x,
      (-ray[1] / ray[2]) * y,
      0,
      0,
      FLOOR_PAD * x - 1,
      FLOOR_PAD * y - 1,
      1 - (2 * (index + 1)) / (FLOOR_RAYS + 2),
      1,
    ),
  };
};

export const SHADOW_VIEWS = getSunRays(SHADOW_RAYS, SHADOW_SPREAD).map(
  getShadowView,
);
export const FLOOR_VIEWS = getSunRays(FLOOR_RAYS, FLOOR_SPREAD).map(
  getFloorView,
);

/** `yaw` is how far the island is turned from the way it stands. */
const getAxes = (yaw = 0) => {
  const turn = -Math.PI / 2 + YAW + yaw;
  const toViewer: Point3 = [
    Math.cos(turn) * Math.cos(PITCH),
    Math.sin(turn) * Math.cos(PITCH),
    Math.sin(PITCH),
  ];
  const right: Point3 = [-Math.sin(turn), Math.cos(turn), 0];
  const up: Point3 = [
    -Math.sin(PITCH) * Math.cos(turn),
    -Math.sin(PITCH) * Math.sin(turn),
    Math.cos(PITCH),
  ];

  return { right, up, toViewer };
};

// Points the picture must take in, whatever is built: x, y and height.
const BOUNDS: readonly Point3[] = [
  [0, 5, 0],
  [0, 17, 7],
  [ISLAND_WIDTH, 5, 0],
  [ISLAND_WIDTH, 17, 7],
  [5, 0, 0],
  [ISLAND_WIDTH - 5, 0, 0],
  [5, ISLAND_DEPTH, 20],
  [ISLAND_WIDTH - 5, ISLAND_DEPTH - 2, 20],
];

/** Kept clear around the island, in pixels of the picture. */
export interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** The middle of the island's ground: what the camera looks at and turns about. */
export const ISLAND_CENTER: Point3 = [ISLAND_WIDTH / 2, ISLAND_DEPTH / 2, 0];

/** How a picture of this size is looked at. */
export const getCamera = (
  width: number,
  height: number,
  pad: Padding,
  yaw = 0,
) => {
  const center = ISLAND_CENTER;
  // The island is fitted as it stands: turning it changes neither its size nor its place.
  const standing = getAxes();
  const seen = BOUNDS.map(([x, y, z]) => {
    const point: Point3 = [x - center[0], y - center[1], z];

    return [dot(point, standing.right), dot(point, standing.up)] as const;
  });
  const { right, up, toViewer } = getAxes(yaw);
  const [minX, maxX] = [
    Math.min(...seen.map(([x]) => x)),
    Math.max(...seen.map(([x]) => x)),
  ];
  const [minY, maxY] = [
    Math.min(...seen.map(([, y]) => y)),
    Math.max(...seen.map(([, y]) => y)),
  ];
  const roomX = width - pad.right - pad.left;
  const roomY = height - pad.top - pad.bottom;
  // Pixels in a block.
  const scale = Math.min(roomX / (maxX - minX), roomY / (maxY - minY));
  // Where the middle of the island's ground falls, from the bottom left.
  const middle = [
    pad.left + (roomX - scale * (maxX - minX)) / 2 - minX * scale,
    pad.bottom + (roomY - scale * (maxY - minY)) / 2 - minY * scale,
  ] as const;

  const toRow = (axis: Point3, mid: number, half: number) => [
    ...axis.map((part) => (part * scale) / half),
    (mid - dot(axis, center) * scale) / half - 1,
  ];
  const matrix = toMatrix([
    toRow(right, middle[0], width / 2),
    toRow(up, middle[1], height / 2),
    [...toViewer.map((part) => -part / 60), dot(toViewer, center) / 60],
  ]);

  return { right, up, toViewer, scale, middle, matrix };
};
