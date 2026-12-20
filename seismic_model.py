"""Independent NumPy implementation of the browser's 2D variable-density acoustic model.

Run: python seismic_model.py --depth-a 5 --depth-b 25 --dx .25 --f0 .8 --duration 18
Dependencies: numpy. Outputs CSV + JSON metadata in the chosen output directory.
"""
import argparse, csv, json, math
from pathlib import Path
import numpy as np

OFFSETS = np.array([0, 10, 20, 30, 40])
LAYERS = [(0, 20, 5.8, 2.72), (20, 35, 6.5, 2.92), (35, 65, 8.04, 3.32)]


def run(depth, dx=.25, f0=.8, duration=18., model="ak135"):
    if dx not in (.125, .25, .5) or not (3 <= depth <= 50):
        raise ValueError("Use dx .125/.25/.5 km and depth 3–50 km")
    if not np.isclose(depth / dx, round(depth / dx)):
        raise ValueError("Choose a depth on a grid node")
    if not (.4 <= f0 <= 1.2) or duration <= 0:
        raise ValueError("Invalid dominant frequency or duration")
    x = np.linspace(0, 120, round(120 / dx) + 1)
    z = np.linspace(0, 65, round(65 / dx) + 1)
    v = np.where(z < 20, 5.8, np.where(z < 35, 6.5, 8.04))
    rho = np.where(z < 20, 2.72, np.where(z < 35, 2.92, 3.32))
    if model == "homogeneous":
        v[:] = 5.8
        rho[:] = 2.72
    nt = math.ceil(duration / (.55 * dx / (v.max() * math.sqrt(2))))
    dt = duration / nt
    K = rho[1:-1] * v[1:-1] ** 2
    fac = (dt / dx) ** 2
    side = (fac * K / rho[1:-1])[:, None]
    up = (fac * K * 2 / (rho[1:-1] + rho[:-2]))[:, None]
    down = (fac * K * 2 / (rho[1:-1] + rho[2:]))[:, None]
    d = np.maximum(np.maximum(0, np.maximum((10-x)/10, (x-110)/10))[None,:],
                   np.maximum(0, (z-55)/10)[:,None])[1:-1,1:-1]
    g = 5 * d**2 * dt
    inv = 1 / (1 + g)
    back = 1-g
    prev = np.zeros((len(z),len(x))); p = prev.copy(); nxt = prev.copy()
    source = (round(depth/dx), round(60/dx))
    r_z = round(1/dx)
    r_x = np.rint((60+OFFSETS)/dx).astype(int)
    times = np.linspace(0,duration,nt+1)
    traces = np.zeros((nt+1,len(OFFSETS)))
    for it,t in enumerate(times[:-1]):
        mid=p[1:-1,1:-1]
        nxt[1:-1,1:-1]=inv*(2*mid-back*prev[1:-1,1:-1]
            +side*(p[1:-1,:-2]-mid)+side*(p[1:-1,2:]-mid)
            +up*(p[:-2,1:-1]-mid)+down*(p[2:,1:-1]-mid))
        a=np.pi*f0*(t-1.5/f0)
        nxt[source]+=dt**2/dx**2*(1-2*a*a)*np.exp(-a*a)
        prev,p,nxt=p,nxt,prev
        traces[it+1]=p[r_z,r_x]
    assert np.isfinite(traces).all()
    return times,traces,dict(nx=len(x),nz=len(z),nt=nt,dt=dt,dx=dx,cfl=float(v.max()*dt*np.sqrt(2)/dx),depth=depth,source_delay=1.5/f0,offsets=OFFSETS.tolist())


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--depth-a",type=float,default=5)
    parser.add_argument("--depth-b",type=float,default=25)
    parser.add_argument("--dx",type=float,default=.25)
    parser.add_argument("--f0",type=float,default=.8)
    parser.add_argument("--duration",type=float,default=18.)
    parser.add_argument("--model",choices=["ak135","homogeneous"],default="ak135")
    parser.add_argument("--output",type=Path,default=Path("results"))
    args=parser.parse_args()
    ta,a,ma=run(args.depth_a,args.dx,args.f0,args.duration,args.model)
    tb,b,mb=run(args.depth_b,args.dx,args.f0,args.duration,args.model)
    assert np.array_equal(ta,tb)
    args.output.mkdir(parents=True,exist_ok=True)
    header=["time_s"]+[f"{s}_offset_{o}km_relative_pressure" for s in ["A","B"] for o in OFFSETS]
    np.savetxt(args.output/"seismic_waveforms_python.csv",np.column_stack((ta,a,b)),delimiter=",",header=",".join(header),comments="")
    result=dict(options={k:v for k,v in vars(args).items() if k!="output"},metadata=[ma,mb],peak_abs=[np.max(np.abs(a),axis=0).tolist(),np.max(np.abs(b),axis=0).tolist()])
    (args.output/"seismic_run_metadata_python.json").write_text(json.dumps(result,indent=2))
    print(json.dumps(result,indent=2))
