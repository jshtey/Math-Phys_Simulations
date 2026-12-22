/* The 2D wave equation u_tt = c^2 (u_xx + u_yy) on a grid, as in wave_sim_2d.py:
   same grid, five-point Laplacian, wall presets and brush. Two things differ:
   - Damping acts on the velocity. The Python version multiplies the whole
     update by the damping factor, which also pulls the surface back to zero and
     bends the speed of long waves. The amplitude still fades at the same rate.
   - The wrap-around edge also works when there are walls. */
(function (root) {
  'use strict';
  const PRESETS = ['Open', 'Circle', 'Single slit', 'Double slit', 'Ring', 'Baffles', 'Curved mirror'];

  function WaveSim(nx = 240, ny = 160) {
    const N = nx * ny, w = {
      nx, ny, c: 0.55, damping: 0.996, wrap: false, preset: 0,
      u: new Float32Array(N), prev: new Float32Array(N),
      presetWall: new Uint8Array(N), userWall: new Uint8Array(N), wall: new Uint8Array(N)
    };
    let next = new Float32Array(N);

    w.reset = () => { w.u.fill(0); w.prev.fill(0); next.fill(0); };
    w.rebuild = () => { for (let i = 0; i < N; i++) if ((w.wall[i] = w.presetWall[i] | w.userWall[i])) w.u[i] = w.prev[i] = 0; };
    w.clearWalls = () => { w.userWall.fill(0); w.rebuild(); };

    w.setPreset = p => {
      w.preset = p;
      const cx = nx >> 1, cy = ny >> 1, small = Math.min(nx, ny), W = w.presetWall;
      const slit = y => (p === 2 ? y >= cy - 16 && y < cy + 16 : (y >= cy - 36 && y < cy - 20) || (y >= cy + 20 && y < cy + 36));
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const r2 = (x - cx) ** 2 + (y - cy) ** 2;
        let on = false;
        if (p === 1) on = r2 > (small * 0.43) ** 2;
        else if (p === 2 || p === 3) on = (x === cx || x === cx + 1) && !slit(y);
        else if (p === 4) on = r2 > (small * 0.45) ** 2 || r2 < (small * 0.18) ** 2;
        else if (p === 5) [ny >> 2, ny >> 1, (3 * ny) >> 2].forEach((b, k) => { if (y >= b && y < b + 3) on = k % 2 ? x >= 45 : x < nx - 45; });
        W[y * nx + x] = on;
      }
      if (p === 6) for (let y = 0; y < ny; y++) {
        const x = Math.floor(nx * 0.72 + 0.01 * (y - cy) ** 2);
        for (let b = Math.max(0, y - 1); b < Math.min(ny, y + 2); b++) for (let a = x; a < Math.min(nx, x + 3); a++) W[b * nx + a] = 1;
      }
      w.rebuild(); w.reset();
    };

    w.step = () => {
      const { u, prev, wall } = w, r2 = w.c * w.c, g = (1 - w.damping) / (1 + w.damping), A = 1 / (1 + g), B = 1 - g;
      for (let y = 0; y < ny; y++) {
        const edgeY = y === 0 || y === ny - 1, up = (y ? y - 1 : ny - 1) * nx, dn = (y < ny - 1 ? y + 1 : 0) * nx, row = y * nx;
        for (let x = 0; x < nx; x++) {
          const i = row + x;
          if (wall[i] || (!w.wrap && (edgeY || x === 0 || x === nx - 1))) { next[i] = 0; continue; }
          const lap = u[up + x] + u[dn + x] + u[row + (x ? x - 1 : nx - 1)] + u[row + (x < nx - 1 ? x + 1 : 0)] - 4 * u[i];
          next[i] = (2 * u[i] - B * prev[i] + r2 * lap) * A;
        }
      }
      const old = w.prev; w.prev = u; w.u = next; next = old;
    };

    // A Gaussian bump of radius r. The page raises the surface and lets it go from rest;
    // with kick it sets the surface moving instead, like the Python velocity brush.
    w.push = (gx, gy, r, strength, kick) => {
      for (let y = Math.max(0, gy - 3 * r); y <= Math.min(ny - 1, gy + 3 * r); y++)
        for (let x = Math.max(0, gx - 3 * r); x <= Math.min(nx - 1, gx + 3 * r); x++) {
          const i = y * nx + x;
          if (w.wall[i]) continue;
          const h = strength * Math.exp(-((x - gx) ** 2 + (y - gy) ** 2) / (2 * r * r));
          if (kick) w.prev[i] -= h; else { w.prev[i] += h; w.u[i] += h; }
        }
    };
    w.paintWall = (gx, gy, r, on) => {
      for (let y = Math.max(0, gy - r); y <= Math.min(ny - 1, gy + r); y++)
        for (let x = Math.max(0, gx - r); x <= Math.min(nx - 1, gx + r); x++)
          if ((x - gx) ** 2 + (y - gy) ** 2 <= r * r) w.userWall[y * nx + x] = on ? 1 : 0;
      w.rebuild();
    };

    // The energy that the undamped scheme conserves exactly.
    w.energy = () => {
      const { u, prev } = w, r2 = w.c * w.c; let e = 0;
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const i = y * nx + x, a = y * nx + (x + 1) % nx, b = ((y + 1) % ny) * nx + x;
        e += (u[i] - prev[i]) ** 2 + r2 * ((u[a] - u[i]) * (prev[a] - prev[i]) + (u[b] - u[i]) * (prev[b] - prev[i]));
      }
      return e / 2;
    };
    return w;
  }
  root.Wave = { WaveSim, PRESETS };
  if (typeof module !== 'undefined') module.exports = root.Wave;
})(typeof window === 'undefined' ? globalThis : window);
