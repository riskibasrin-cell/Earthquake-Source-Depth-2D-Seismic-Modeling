# Earthquake Source Depth and Seismic Waveforms in a 2D Layered Earth

An interactive research-portfolio prototype for Riski Basrin, M.S. Geophysics, Colorado School of Mines. Inspired by the AGC I coursework workflow. This is a synthetic numerical experiment, **not** an observed-earthquake inversion or a validated operational seismology model.

## Research question

How does idealized source depth affect acoustic P-wave propagation, direct transmitted-wave travel times, reflected/transmitted wavefronts and relative receiver pressure waveforms in a two-dimensional layered Earth model? Change only source depth; compare two simulations with identical source time function, source location x, grid, duration, medium, and receivers.

## Start locally

- Install Node.js 20+ (no npm dependencies).
- Run `python -m http.server 8000 --directory dist` and open http://localhost:8000.
- The browser runs the finite-difference solver in a Web Worker; no external services or dependencies.
- Click **Run simulation**, select a receiver offset, play/scrub the wavefields, and export the receiver CSV and metadata JSON. The static app also works on GitHub Pages (see below).

## Literature-derived values and modeling choices

Kennett, Engdahl & Buland (1995), Table 3: 0–20 km: Vp 5.8 km/s, density 2.720 Mg/m³; 20–35 km: 6.5 km/s, density 2.920 Mg/m³; 35–65 km: 8.04 km/s, density 3.320 Mg/m³. The upper mantle is deliberately constant at the value just below 35 km; actual ak135 includes a small gradient. Global reference, flat local geometry approximation. Published values are not event-specific observations.

Chosen model parameters (not claimed to come from the source paper):
- 120 km × 65 km, x positive right, z positive downward.
- Default dx = dz = 0.25 km; node counts 481 × 261.
- 5 km and 25 km source depths, x = 60 km, each continuously configurable in 1 km steps over 3–50 km.
- Near-surface acoustic receivers at z = 1 km (not surface displacement stations) at x = 60,70,80,90,100 km.
- Ricker wavelet with f0 = 0.8 Hz, time shift 1.5/f0, source injection normalized by cell area, identical relative excitation in both runs.
- Default 18 s record; time step automatically limited by C = Vmax dt sqrt(2)/dx ≤ 0.55. The homogeneous choice is a constant upper-crust reference.
- Zero initial conditions; zero-pressure release top and outer edge nodes; 10 km side and bottom damping strip with maximum γ = 5 s⁻¹, quadratic profile. No physical attenuation model.

## Equations and discretization

Use the variable-density acoustic pressure equation:

```
p_tt + 2 gamma p_t = K div((1/rho) grad(p)) + s
K = rho Vp^2
```

Lengths in km, times in seconds, density in Mg/m³; no physical source calibration. Units of pressure are arbitrary. Define face reciprocal density as 2/(rho_left + rho_right), then take flux differences in each discrete direction. The pressure update is

```
p_next = (2 p - (1 - gamma dt) p_prev + dt^2 L(p) + dt^2 s) / (1 + gamma dt)
```

with second-order centered time differences and second-order spatial differences away from interfaces. Source time function is (1 - 2a²) exp(-a²), a = π f0 (t - 1.5/f0). All receiver samples use the computed pressure, not analytic wave templates. The damping formulation is motivated by gradual edge amplitude reduction (Cerjan et al. 1985); it is not their exact algorithm or PML.

Direct transmitted ray times solve Snell's law for horizontally layered velocities using bisection; they exclude reflected/refracted head-wave branches, and therefore must not be labeled first arrivals. Plot markers add the wavelet's delay. Pressure-trace peak times need not coincide with direct-ray marker due to wavelet bandwidth, 2D Green's function, free-surface interference, and layer reflections.

## Run verification

```bash
node tests/verify.mjs
```

The script regenerates `dist/verification.json`, using exactly the JavaScript numerical kernel used in the app, and asserts:
1. Analytical standing wave in a homogeneous square with Dirichlet boundaries: second-order convergence for grids of 1, 0.5, 0.25 km.
2. Homogeneous vertical direct-ray timing: source 10 km deep, receiver 1 km deep, compare a positive peak near the estimated direct-wave center with the theoretical ray time + Ricker time shift.
3. All default traces are finite and the default time step is stable with CFL < 1.
4. Layered waveform refinement at 25 km depth, 20 km offset: compare relative L2 trace differences on 500 m / 250 m and 250 m / 125 m grids, interpolating onto the finer time grid. The finer-pair difference must decrease.

To independently verify browser peak amplitudes with NumPy, run `pip install -r requirements.txt` and `python tests/crosscheck.py` after the Node.js tests. The maximum relative peak difference across both depths and five stations was less than 1e-6 in the tested environment. Baseline numerical receiver samples and run metadata are in `examples/`; the selected published layer values are in `data/ak135_layers.csv`. See `dist/verification.json` for computed values. These checks test numerical convergence and a timing benchmark, not fit to field observations.

## Interpretation of the baseline

At the 20 km offset, theoretical direct transmitted ray times are about 3.52 s (5 km source) and 5.26 s (25 km source). The 25 km source is below the upper-crust interface and its direct ray travels through both upper and lower crust; the 5 km source remains in the upper crust for the direct ray. This is a controlled depth-sensitivity experiment: deeper does not universally mean weaker signal, since interface effects, geometric spreading, and pressure-release interference can change peak amplitude. Plot amplitudes share one scale for both sources at the chosen station; CSV contains unnormalized relative pressure.

## GitHub Pages

Create a new GitHub repository, upload all project files from this bundle (keeping `dist/`, `tests/` and `.github/` intact). Under Settings → Pages, select GitHub Actions as the source. The included workflow deploys the static `dist/` directory on each push to main. The workflow requires the Pages feature to be enabled. You may alternatively copy the contents of dist to the repo root and enable Pages from the main branch. No builds are necessary. The accompanying Python script is optional for offline cross-checking.

## Limitations

Scalar pressure source is an idealized 2D line-source analogue, not earthquake shear faulting. No S waves, converted P–S waves, Rayleigh waves, real focal mechanism, heterogeneous regional crust, 3D spreading, or intrinsic Q. Pressure-release boundary is an acoustic approximation. Residual boundary reflections and interface discretization error remain possible. Interpret results comparatively, not as physical ground-motion predictions or unique depth estimates. No real seismic record is used here. Verify the model and citations prior to scholarly publication.

## References

- Kennett, B.L.N., Engdahl, E.R. & Buland, R. (1995). Constraints on seismic velocities in the Earth from traveltimes. *Geophysical Journal International* 122, 108–124. Table 3. https://doi.org/10.1111/j.1365-246X.1995.tb03540.x
- Alford, R.M., Kelly, K.R. & Boore, D.M. (1974). Accuracy of finite-difference modeling of the acoustic wave equation. *Geophysics* 39, 834–842. https://doi.org/10.1190/1.1440470
- Cerjan, C., Kosloff, D., Kosloff, R. & Reshef, M. (1985). A nonreflecting boundary condition for discrete acoustic and elastic wave equations. *Geophysics* 50, 705–708. https://doi.org/10.1190/1.1441945

## AI-use disclosure (draft for review)

ChatGPT/Codex assisted with research-source discovery, numerical implementation, debugging, tests, documentation, and interactive interface design. The project owner should independently review the physical assumptions, implementation, scientific interpretation and limitations before presenting or submitting the work. Do not claim personal review or validation until performed.
