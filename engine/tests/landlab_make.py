# python3 engine/tests/landlab_make.py   Makes landlab.json: the same small range in Landlab (landlab.csdms.io), for tests/land.js.
# FlowAccumulator (D8, lakes routed) with ErosionDeposition (Davy and Lague 2009), or FastscapeEroder for G = 0.
import json, os, numpy as np, landlab
from landlab import RasterModelGrid
from landlab.components import FlowAccumulator, ErosionDeposition, FastscapeEroder
n, cell, K, U, T = 41, 500.0, 2e-6, 5e-4, 6e6
rng = np.random.default_rng(3); x, y = np.meshgrid(np.arange(n), np.arange(n))
start = 0.0 + 0.02 * cell * np.minimum(np.minimum(x, n - 1 - x), np.minimum(y, n - 1 - y)) ** 0.7 + rng.random((n, n)) * 20
start[[0, -1], :] = 0; start[:, [0, -1]] = 0; start = np.round(start, 3)
out = dict(landlab=landlab.__version__, n=n, cell=cell, K=K, U=U, T=T, start=start.ravel().tolist(), runs={})
for G in (0.0, 0.5, 1.0):
    g = RasterModelGrid((n, n), xy_spacing=cell); z = g.add_field('topographic__elevation', start.ravel().copy(), at='node')
    fa = FlowAccumulator(g, flow_director='FlowDirectorD8', depression_finder='DepressionFinderAndRouter')
    e = FastscapeEroder(g, K_sp=K, m_sp=0.5, n_sp=1.0) if G == 0 else ErosionDeposition(g, K=K, v_s=G, m_sp=0.5, n_sp=1.0, solver='basic')
    dt, t, keep = 1000.0, 0.0, {}
    while t < T:
        z[g.core_nodes] += U * dt; fa.run_one_step(); e.run_one_step(dt); t += dt
        if t in (5e5, T): keep[str(int(t))] = np.round(z, 2).tolist()
    out['runs'][str(G)] = keep; print(G, z.mean(), z.max())
json.dump(out, open(os.path.join(os.path.dirname(__file__), 'landlab.json'), 'w'), separators=(',', ':'))
