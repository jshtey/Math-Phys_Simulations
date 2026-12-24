/* Solver 10 on the Solver map. Global TriplePendulum, or require() in Node.
   Lines 214 to 327 of Triple-pendulum.html (main, 9bc1cab), unchanged.
   Only this note, the wrapper around the copy and the export at the end were added. */
(function (root) {
    function cumulativeMasses(m) {
      return [m[0] + m[1] + m[2], m[1] + m[2], m[2]];
    }

    function buildMassMatrix(theta, lengths, masses) {
      const n = 3;
      const S = [
        [masses[0] + masses[1] + masses[2], masses[1] + masses[2], masses[2]],
        [masses[1] + masses[2], masses[1] + masses[2], masses[2]],
        [masses[2], masses[2], masses[2]],
      ];

      const M = Array.from({ length: n }, () => Array(n).fill(0));
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          M[i][j] = S[i][j] * lengths[i] * lengths[j] * Math.cos(theta[i] - theta[j]);
        }
      }
      return M;
    }

    function dM(theta, lengths, masses, a, b, cIdx) {
      const S = [
        [masses[0] + masses[1] + masses[2], masses[1] + masses[2], masses[2]],
        [masses[1] + masses[2], masses[1] + masses[2], masses[2]],
        [masses[2], masses[2], masses[2]],
      ];
      const scale = S[a][b] * lengths[a] * lengths[b];
      if (cIdx === a && cIdx === b) return 0;
      if (cIdx === a) return -scale * Math.sin(theta[a] - theta[b]);
      if (cIdx === b) return scale * Math.sin(theta[a] - theta[b]);
      return 0;
    }

    function coriolis(theta, omega, lengths, masses) {
      const n = 3;
      const h = Array(n).fill(0);
      for (let i = 0; i < n; i++) {
        let sum = 0;
        for (let j = 0; j < n; j++) {
          for (let k = 0; k < n; k++) {
            const gamma = 0.5 * (
              dM(theta, lengths, masses, i, j, k) +
              dM(theta, lengths, masses, i, k, j) -
              dM(theta, lengths, masses, j, k, i)
            );
            sum += gamma * omega[j] * omega[k];
          }
        }
        h[i] = sum;
      }
      return h;
    }

    function gravity(theta, lengths, masses, g) {
      const cMass = cumulativeMasses(masses);
      return theta.map((th, i) => cMass[i] * g * lengths[i] * Math.sin(th));
    }

    function solveLinear3(A, b) {
      const m = A.map((row, i) => [...row, b[i]]);
      for (let col = 0; col < 3; col++) {
        let pivot = col;
        for (let r = col + 1; r < 3; r++) {
          if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
        }
        if (Math.abs(m[pivot][col]) < 1e-12) return [0, 0, 0];
        if (pivot !== col) [m[col], m[pivot]] = [m[pivot], m[col]];

        const p = m[col][col];
        for (let c = col; c < 4; c++) m[col][c] /= p;
        for (let r = 0; r < 3; r++) {
          if (r === col) continue;
          const factor = m[r][col];
          for (let c = col; c < 4; c++) m[r][c] -= factor * m[col][c];
        }
      }
      return [m[0][3], m[1][3], m[2][3]];
    }

    function derivatives(curr, cfg) {
      const lengths = [cfg.l1, cfg.l2, cfg.l3];
      const masses = [cfg.m1, cfg.m2, cfg.m3];
      const M = buildMassMatrix(curr.theta, lengths, masses);
      const h = coriolis(curr.theta, curr.omega, lengths, masses);
      const G = gravity(curr.theta, lengths, masses, cfg.g);
      const damp = curr.omega.map((w) => cfg.damp * w);
      const rhs = h.map((val, i) => -(val + G[i] + damp[i]));
      const alpha = solveLinear3(M, rhs);
      return {
        thetaDot: [...curr.omega],
        omegaDot: alpha,
      };
    }

    function addState(a, b, scale) {
      return {
        theta: a.theta.map((x, i) => x + b.thetaDot[i] * scale),
        omega: a.omega.map((x, i) => x + b.omegaDot[i] * scale),
      };
    }

    function integrateRK4(dt, cfg) {
      const k1 = derivatives(state, cfg);
      const k2 = derivatives(addState(state, k1, dt / 2), cfg);
      const k3 = derivatives(addState(state, k2, dt / 2), cfg);
      const k4 = derivatives(addState(state, k3, dt), cfg);

      for (let i = 0; i < 3; i++) {
        state.theta[i] += (dt / 6) * (k1.thetaDot[i] + 2 * k2.thetaDot[i] + 2 * k3.thetaDot[i] + k4.thetaDot[i]);
        state.omega[i] += (dt / 6) * (k1.omegaDot[i] + 2 * k2.omegaDot[i] + 2 * k3.omegaDot[i] + k4.omegaDot[i]);
      }
    }


const solverApi = { derivatives };
if (typeof module !== 'undefined' && module.exports) module.exports = solverApi; else root.TriplePendulum = solverApi;
})(typeof self !== 'undefined' ? self : globalThis);
