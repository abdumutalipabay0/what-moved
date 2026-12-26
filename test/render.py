"""Renders the small LeRobot recordings that the tests and the example on the page use. Everything in them is made here: the arm, the desk, the motion.
Needs mujoco, numpy, pyarrow and ffmpeg. The results are in the repository, so nobody has to run this to run the tests.

    python render.py look  OUT.png          one sheet with every camera, to look at the scene
    python render.py all   test/recordings  all recordings
    python render.py page  src/example      the example inside the page: the same desk, one camera, few pictures

Truth is written next to every recording (truth.json): the moves are made by turning the camera of the renderer, so they are known exactly.
"""
import json, os, subprocess, sys
import mujoco, numpy as np

W, H, FPS = 640, 480, 2
NOISE = 1.0                                                  # grey levels, as a small webcam makes it
rng = np.random.default_rng(4)

# ---------------------------------------------------------------- pictures for the surfaces
def png(a):
    import io, struct, zlib
    a = np.clip(a, 0, 255).astype(np.uint8); h, w = a.shape[:2]
    raw = b''.join(b'\0' + a[y].tobytes() for y in range(h)); chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b'')

def smooth(n, m, k):
    a = rng.normal(size=(n, m)); f = np.fft.rfft2(a); y = np.fft.fftfreq(n)[:, None]; x = np.fft.rfftfreq(m)[None]
    a = np.fft.irfft2(f * np.exp(-((y * k[0]) ** 2 + (x * k[1]) ** 2) * 20), s=(n, m)); return a / a.std()

def wood():
    n = 1024; g = smooth(n, n, (1.2, 60)) * 5 + smooth(n, n, (14, 220)) * 7
    for _ in range(9):                                        # knots
        y, x = rng.integers(0, n, 2); Y, X = np.mgrid[0:n, 0:n]; d = np.hypot((Y - y) * 1.6, (X - x) * .5); g -= 46 * np.exp(-(d / 9) ** 2) + 9 * np.cos(d / 4) * np.exp(-(d / 34) ** 2)
    return png(np.array([205, 172, 128.]) + g[..., None] * np.array([1, 1.02, 1.05]))

def mat():
    n = 1024; a = np.full((n, n, 3), [38, 88, 84.]); a += smooth(n, n, (2, 2))[..., None] * 1.6
    for i in range(0, n + 1, 64):
        w = 3 if i % 256 == 0 else 1; c = 150 if i % 256 == 0 else 104
        for s in (slice(max(0, i - w), i + w),): a[s] = [c * .8, c, c * .95]; a[:, s] = [c * .8, c, c * .95]
    a[:14] = a[-14:] = [190, 205, 200]; a[:, :14] = a[:, -14:] = [190, 205, 200]; return png(a)

def pegs():
    n = 1024; a = np.full((n, n, 3), [214, 217, 214.]); Y, X = np.mgrid[0:n, 0:n]; d = np.hypot((Y % 64) - 32, (X % 64) - 32); a[d < 7] = [112, 116, 116]; return png(a)

def stains():
    """an empty white table: no edge the eye would catch, only the soft unevenness that every real table has"""
    n = 1024; a = smooth(n, n, (30, 30)) * 11 + smooth(n, n, (110, 70)) * 10; return png(np.array([176, 176, 173.]) + a[..., None])

def label():
    n = 256; a = np.full((n, n, 3), [196, 150, 98.]); a[:, 118:138] = [222, 205, 170]; a[150:220, 24:100] = [246, 244, 238]
    for y in range(160, 212, 10): a[y:y + 4, 32:32 + int(rng.integers(30, 60))] = 60
    return png(a)

# ---------------------------------------------------------------- the arm (own drawing, sizes of a small desk arm) and the desk
YELLOW, BLACK, STEEL = '.93 .72 .13 1', '.09 .09 .10 1', '.62 .64 .66 1'
def box(p, s, c, more=''): return f'<geom type="box" pos="{p}" size="{s}" rgba="{c}" {more}/>'
def bar(a, b, r, c): return f'<geom type="capsule" fromto="{a} {b}" size="{r}" rgba="{c}"/>'
ARM = f'''<body name="base" pos="0 0 0">{box('-.01 0 .012', '.055 .05 .012', YELLOW)}{box('0 0 .04', '.024 .03 .018', BLACK)}
 <body name="pan" pos="0 0 .058"><joint name="shoulder_pan" axis="0 0 1"/>{box('0 0 .008', '.03 .032 .008', YELLOW)}{box('0 .034 .035', '.02 .005 .035', YELLOW)}{box('0 -.034 .035', '.02 .005 .035', YELLOW)}{box('0 0 .045', '.018 .028 .02', BLACK)}
  <body name="upper" pos="0 0 .06"><joint name="shoulder_lift" axis="0 -1 0"/>{box('0 .024 .06', '.014 .0045 .068', YELLOW)}{box('0 -.024 .06', '.014 .0045 .068', YELLOW)}{box('0 0 .06', '.008 .02 .03', YELLOW)}{box('0 0 .115', '.018 .019 .018', BLACK)}
   <body name="fore" pos="0 0 .116"><joint name="elbow_flex" axis="0 -1 0"/>{box('.064 .017 0', '.07 .0045 .013', YELLOW)}{box('.064 -.017 0', '.07 .0045 .013', YELLOW)}{box('.06 0 0', '.028 .013 .007', YELLOW)}{box('.13 0 0', '.017 .013 .017', BLACK)}{bar('.0 .024 .012', '.12 .024 .014', '.0022', '.75 .12 .1 1')}
    <body name="wrist" pos="0.135 0 0"><joint name="wrist_flex" axis="0 -1 0"/>{box('.024 0 0', '.02 .021 .015', YELLOW)}{box('.05 0 0', '.012 .016 .016', BLACK)}
     <body name="gripper" pos=".062 0 0"><joint name="wrist_roll" axis="1 0 0"/>{box('.012 0 0', '.012 .026 .018', YELLOW)}{box('.05 -.016 0', '.045 .004 .011', YELLOW)}{box('.092 -.0125 0', '.012 .0045 .009', STEEL)}{box('.02 0 .026', '.012 .014 .009', '.2 .2 .22 1')}
      <body name="jaw" pos=".018 .014 0"><joint name="gripper" axis="0 0 1"/>{box('.034 .002 0', '.036 .004 .011', YELLOW)}{box('.074 -.0015 0', '.012 .0045 .009', STEEL)}</body>
 </body></body></body></body></body></body>'''

def scene(kind='desk'):
    c = 'contype="0" conaffinity="0"'
    if kind == 'desk':
        world = f'''<geom type="box" size=".62 .85 .02" pos=".2 0 -.02" material="wood"/><geom type="box" size=".012 .85 .03" pos=".832 0 -.03" rgba=".55 .42 .28 1"/>
         <geom type="plane" size="3 3 .1" pos="0 0 -.75" rgba=".36 .37 .38 1"/><geom type="box" size=".01 6 3" pos="-.44 0 .9" rgba=".93 .94 .92 1"/><geom type="box" size=".008 .42 .27" pos="-.425 .1 .46" material="pegs"/>
         <geom type="box" size=".2 .27 .0015" pos=".25 .02 .0015" material="mat"/>
         <geom type="box" size=".05 .07 .045" pos="-.2 .42 .045" euler="0 0 .3" material="label"/><geom type="box" size=".035 .05 .03" pos="-.2 .40 .12" euler="0 0 -.2" material="label"/>
         <geom type="box" size=".09 .065 .011" pos="-.22 -.35 .011" euler="0 0 .15" rgba=".16 .27 .43 1"/><geom type="box" size=".08 .06 .013" pos="-.22 -.35 .035" euler="0 0 -.1" rgba=".72 .24 .2 1"/><geom type="box" size=".075 .055 .009" pos="-.215 -.352 .057" euler="0 0 .28" rgba=".9 .88 .82 1"/>
         <geom type="cylinder" size=".036 .046" pos=".02 -.44 .046" rgba=".93 .93 .9 1"/><geom type="cylinder" size=".031 .002" pos=".02 -.44 .0915" rgba=".25 .14 .09 1"/><geom type="capsule" fromto=".02 -.476 .07 .02 -.5 .06" size=".006" rgba=".93 .93 .9 1"/><geom type="capsule" fromto=".02 -.5 .06 .02 -.5 .035" size=".006" rgba=".93 .93 .9 1"/><geom type="capsule" fromto=".02 -.5 .035 .02 -.476 .022" size=".006" rgba=".93 .93 .9 1"/>
         <geom type="box" size=".05 .004 .014" pos=".22 -.163 .014" rgba=".87 .88 .88 1"/><geom type="box" size=".05 .004 .014" pos=".22 -.257 .014" rgba=".87 .88 .88 1"/><geom type="box" size=".004 .05 .014" pos=".17 -.21 .014" rgba=".87 .88 .88 1"/><geom type="box" size=".004 .05 .014" pos=".27 -.21 .014" rgba=".87 .88 .88 1"/>
         <geom type="cylinder" size=".016 .06" pos=".05 .4 .06" rgba=".2 .45 .3 1"/><geom type="cylinder" size=".007 .012" pos=".05 .4 .132" rgba=".9 .9 .9 1"/>
         <geom type="capsule" fromto="-.43 .45 .62 -.43 .45 .5" size=".006" rgba=".75 .2 .15 1"/><geom type="box" size=".006 .03 .035" pos="-.41 .33 .6" rgba=".85 .84 .78 1"/><geom type="box" size=".006 .012 .07" pos="-.41 -.05 .55" rgba=".24 .3 .36 1"/>'''
    else:                                                     # a white table with nothing on it but the arm and a cube
        world = f'''<geom type="box" size=".9 1.2 .02" pos=".3 0 -.02" material="stains"/><geom type="plane" size="3 3 .1" pos="0 0 -.75" rgba=".36 .37 .38 1"/><geom type="box" size=".01 6 3" pos="-.62 0 .9" rgba=".80 .83 .84 1"/><geom type="box" size=".02 .3 .2" pos="-.6 .5 .5" rgba=".3 .36 .42 1"/><geom type="box" size=".05 .07 .05" pos="-.45 -.5 .05" rgba=".5 .3 .2 1"/>'''
    return f'''<mujoco><compiler angle="radian"/><visual><global offwidth="1520" offheight="1140"/><quality shadowsize="8192" offsamples="8"/><headlight ambient=".38 .38 .39" diffuse=".2 .2 .2" specular="0 0 0"/><map znear=".01"/></visual>
     <asset><texture name="wood" type="2d" file="wood.png"/><material name="wood" texture="wood" texrepeat="1 1" specular=".1" shininess=".2"/><texture name="mat" type="2d" file="mat.png"/><material name="mat" texture="mat" specular=".05"/>
      <texture name="stains" type="2d" file="stains.png"/><material name="stains" texture="stains" specular=".05"/>
      <texture name="pegs" type="cube" file="pegs.png"/><material name="pegs" texture="pegs" specular="0"/><texture name="label" type="cube" file="label.png"/><material name="label" texture="label" specular="0"/></asset>
     <worldbody><light pos=".9 -.9 1.7" dir="-.55 .6 -1.1" castshadow="true" diffuse=".62 .60 .56" specular=".2 .2 .2"/><light pos="-.2 1.2 1.5" dir=".2 -.7 -1" castshadow="false" diffuse=".2 .22 .25" specular="0 0 0"/><light directional="true" dir="-1 .15 -.25" castshadow="false" diffuse=".24 .24 .23" specular="0 0 0"/>
      {world}{ARM}<body name="cube" mocap="true" pos=".3 .1 .0145"><geom type="box" size=".0135 .0135 .0135" rgba=".78 .16 .12 1" {c}/></body></worldbody></mujoco>'''

JOINTS = ['shoulder_pan', 'shoulder_lift', 'elbow_flex', 'wrist_flex', 'wrist_roll', 'gripper']
def reach(x, y, z, pitch=-90., roll=0., grip=30.):
    """tip of the fingers at x, y, z -> joint angles in degrees"""
    pan = np.degrees(np.arctan2(y, x)); r = np.hypot(x, y); p = np.radians(pitch); r -= .165 * np.cos(p); h = z - .118 - .165 * np.sin(p); L1, L2 = .116, .135
    d = min(np.hypot(r, h), L1 + L2 - 1e-4); e = np.degrees(np.arccos((L1 ** 2 + L2 ** 2 - d * d) / (2 * L1 * L2))); a1 = np.degrees(np.arctan2(h, r) + np.arccos((L1 ** 2 + d * d - L2 ** 2) / (2 * L1 * d))); a2 = a1 - (180 - e)
    return np.array([pan, a1 - 90, a2 - a1 + 90, pitch - a2, roll, grip])

class Desk:
    def __init__(s, kind='desk'):
        global rng; rng = np.random.default_rng(4)                # the same table every time
        s.m = mujoco.MjModel.from_xml_string(scene(kind), {'wood.png': wood(), 'mat.png': mat(), 'stains.png': stains(), 'pegs.png': pegs(), 'label.png': label()}); s.d = mujoco.MjData(s.m); s.r = mujoco.Renderer(s.m, 2 * H, 2 * W); s.w, s.h = W, H; s.ad = [s.m.joint(j).qposadr[0] for j in JOINTS]
    def put(s, q, cube):
        a = np.radians(np.asarray(q, float)); a[5] = np.radians(q[5] * .55); s.d.qpos[s.ad] = a; s.d.mocap_pos[0] = cube; mujoco.mj_kinematics(s.m, s.d); mujoco.mj_camlight(s.m, s.d)
        g = s.d.body('gripper'); return g.xpos + g.xmat.reshape(3, 3) @ np.array([.1, 0, 0]), g.xpos.copy(), g.xmat.reshape(3, 3).copy()
    def shot(s, R, eye, f, w=W, h=H):
        """R: right, up, back as columns; f: focal length in picture heights"""
        if (w, h) != (s.w, s.h): s.r = mujoco.Renderer(s.m, 2 * h, 2 * w); s.w, s.h = w, h
        s.r.update_scene(s.d, camera=mujoco.MjvCamera()); n = .01; t = n * .5 / f
        for c in s.r.scene.camera:
            c.pos[:] = eye; c.forward[:] = -R[:, 2]; c.up[:] = R[:, 1]; c.frustum_near, c.frustum_far, c.frustum_top, c.frustum_bottom, c.frustum_center = n, 8, t, -t, 0
            try: c.frustum_width = t * w / h
            except AttributeError: pass
        a = s.r.render().astype(np.float32); return a.reshape(h, 2, w, 2, 3).mean((1, 3))

def look(eye, to):
    z = np.subtract(eye, to).astype(float); z /= np.linalg.norm(z); x = np.cross([0, 0, 1.], z); x /= np.linalg.norm(x); return np.c_[x, np.cross(z, x), z]
def turn(w):
    w = np.radians(np.asarray(w, float)); t = np.linalg.norm(w) + 1e-12; k = w / t; K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]]); return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K
SPOTS = np.array([[-.35, -.35], [.35, -.35], [0, 0], [-.35, .35], [.35, .35]]) * [W, H]
def shift(R0, R1, f):
    """how far a turn of the camera moves the picture, in pixels: the mean over five spots (the same measure as the page), and the middle"""
    F = f * H; v = np.c_[SPOTS[:, 0] / F, -SPOTS[:, 1] / F, -np.ones(5)] @ R0.T @ R1; s = np.c_[v[:, 0] / -v[:, 2] * F, -v[:, 1] / -v[:, 2] * F] - SPOTS
    return dict(px=round(float(np.linalg.norm(s, axis=1).mean()), 2), middle=[round(float(x), 2) for x in s[2]])

# ---------------------------------------------------------------- what the arm does
HOME = reach(.17, 0, .13, -70, 0, 8)
def episode(rng, seconds, blank=False):
    """pick a cube, put it into the tray. -> joint readings (frames x 6), cube places"""
    n = int(seconds * FPS); a = np.array([rng.uniform(.2, .33), rng.uniform(0, .2)]); b = np.array([.22, -.21]) + rng.uniform(-.012, .012, 2); up, low = .1, .02
    if blank: b = np.array([rng.uniform(.2, .32), rng.uniform(-.22, -.08)])
    P = [(0, HOME), (.08, HOME), (.24, reach(*a, up, -84, 10, 62)), (.33, reach(*a, low, -88, 10, 62)), (.40, reach(*a, low, -88, 10, 20)), (.50, reach(*a, up + .02, -84, 6, 20)), (.68, reach(*b, up + .02, -84, 0, 20)), (.75, reach(*b, low + .02, -88, 0, 20)), (.80, reach(*b, low + .02, -88, 0, 60)), (.88, reach(*b, up, -80, 0, 60)), (1, HOME)]
    T = np.linspace(0, 1, n); Q = []; hold = []
    for t in T:
        i = max(k for k in range(len(P)) if P[k][0] <= t + 1e-9); i = min(i, len(P) - 2); u = (t - P[i][0]) / (P[i + 1][0] - P[i][0]); u = u * u * u * (10 - 15 * u + 6 * u * u); Q.append(P[i][1] * (1 - u) + P[i + 1][1] * u); hold.append(.38 < t < .79)
    Q = np.array(Q) + rng.normal(0, .15, (n, 6)); return Q, a, b, hold

# ---------------------------------------------------------------- LeRobot folders
def film(path, frames, g=2, crf=33, more=()):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'veryslow', '-g', str(g), '-bf', '0', '-crf', str(crf), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', *more, '-y', path], stdin=subprocess.PIPE)
    for f in frames: p.stdin.write(np.clip(f + rng.normal(0, NOISE, (H, W, 1)), 0, 255).astype(np.uint8).tobytes())
    p.stdin.close(); assert p.wait() == 0

def feature(cam): return {'dtype': 'video', 'shape': [H, W, 3], 'names': ['height', 'width', 'channels'], 'info': {'video.codec': 'h264', 'video.is_depth_map': False}}
def info(cams, eps, frames, v):
    st = {'dtype': 'float32', 'shape': [6], 'names': [j + '.pos' for j in JOINTS]}
    return {'codebase_version': v, 'robot_type': 'rendered desk arm', 'total_episodes': eps, 'total_frames': frames, 'fps': FPS, 'chunks_size': 1000, 'features': {'action': st, 'observation.state': st, **{f'observation.images.{c}': feature(c) for c in cams}},
            **({'data_path': 'data/chunk-{chunk_index:03d}/file-{file_index:03d}.parquet', 'video_path': 'videos/{video_key}/chunk-{chunk_index:03d}/file-{file_index:03d}.mp4'} if v == 'v3.0' else {'data_path': 'data/chunk-{episode_chunk:03d}/episode_{episode_index:06d}.parquet', 'video_path': 'videos/chunk-{episode_chunk:03d}/{video_key}/episode_{episode_index:06d}.mp4'})}

def table(Q, e, first):
    import pyarrow as pa
    n = len(Q); L = pa.FixedSizeListArray.from_arrays(pa.array(Q.astype(np.float32).ravel()), 6)
    return pa.table({'action': L, 'observation.state': L, 'timestamp': pa.array(np.arange(n, dtype=np.float32) / FPS), 'frame_index': pa.array(np.arange(n)), 'episode_index': pa.array(np.full(n, e)), 'index': pa.array(np.arange(first, first + n)), 'task_index': pa.array(np.zeros(n, int))})

def recording(out, desk, cams, runs, v='v3.0', truth=None, **how):
    """cams: name -> function(episode, frame, gripper place, gripper turn) -> R, eye, f ; runs: list of episode()"""
    import pyarrow as pa, pyarrow.parquet as pq
    F = {c: [] for c in cams}; T = []; at = 0; E = []
    for e, (Q, a, b, hold) in enumerate(runs):
        cube = np.array([*a, .0145])
        for k, q in enumerate(Q):
            tip, gp, gR = desk.put(q, cube)
            if hold[k]: cube = tip; desk.put(q, cube)
            elif k and hold[k - 1]: cube = np.array([*b, .0145]); desk.put(q, cube)
            for c, eye in cams.items(): F[c].append(desk.shot(*eye(e, k, gp, gR)))
        T.append(table(Q, e, at)); E.append((at, at + len(Q))); at += len(Q)
    os.makedirs(out + '/meta', exist_ok=True); json.dump(info(cams, len(runs), at, v), open(out + '/meta/info.json', 'w'), indent=1)
    if v == 'v3.0':
        for c in cams: film(f'{out}/videos/observation.images.{c}/chunk-000/file-000.mp4', F[c], **how)
        os.makedirs(out + '/data/chunk-000', exist_ok=True); pq.write_table(pa.concat_tables(T), out + '/data/chunk-000/file-000.parquet', compression='snappy')
        n = len(runs); z = [0] * n; M = {'episode_index': list(range(n)), 'length': [b - a for a, b in E], 'data/chunk_index': z, 'data/file_index': z, 'dataset_from_index': [a for a, _ in E], 'dataset_to_index': [b for _, b in E]}
        for c in cams: p = f'videos/observation.images.{c}/'; M |= {p + 'chunk_index': z, p + 'file_index': z, p + 'from_timestamp': [a / FPS for a, _ in E], p + 'to_timestamp': [b / FPS for _, b in E]}
        os.makedirs(out + '/meta/episodes/chunk-000', exist_ok=True); pq.write_table(pa.table(M), out + '/meta/episodes/chunk-000/file-000.parquet', compression='snappy')
    else:
        for e, (a, b) in enumerate(E):
            for c in cams: film(f'{out}/videos/chunk-000/observation.images.{c}/episode_{e:06d}.mp4', F[c][a:b], **how)
            os.makedirs(out + '/data/chunk-000', exist_ok=True); pq.write_table(T[e], f'{out}/data/chunk-000/episode_{e:06d}.parquet', compression='snappy')
        open(out + '/meta/episodes.jsonl', 'w').write(''.join(json.dumps({'episode_index': e, 'tasks': ['put the cube into the tray'], 'length': b - a}) + '\n' for e, (a, b) in enumerate(E)))
    if truth: json.dump(truth, open(out + '/truth.json', 'w'), indent=1)
    return F

# ---------------------------------------------------------------- the cameras
FRONT, SIDE = (np.array([.72, -.20, .37]), np.array([.02, .125, .085]), 1.0), (np.array([.55, .52, .44]), np.array([.08, -.02, .06]), 1.0)
def stand(place, moves=()):
    """moves: [(first episode, first frame, turn in degrees about right, up, back)]"""
    eye, to, f = place; R = look(eye, to)
    def cam(e, k, gp, gR):
        r = R
        for ep, fr, w in moves:
            if (e, k) >= (ep, fr): r = R @ turn(w)
        return r, eye, f
    cam.R, cam.f = R, f; return cam
def ride(e, k, gp, gR):
    """a camera on the gripper that looks along the fingers"""
    fwd, up = gR @ np.array([.94, 0, -.34]), gR @ np.array([.34, 0, .94]); fwd /= np.linalg.norm(fwd); right = np.cross(fwd, up); return np.c_[right, np.cross(right, fwd), -fwd], gp + gR @ np.array([-.005, 0, .06]), .75

if __name__ == '__main__':
    what, out = sys.argv[1], sys.argv[2]
    SLIP, LATER = [1.2, -.5, .75], [-1.55, .9, -1.3]           # degrees about right, up, back: the slip inside the recording, and today's place seen from the first one
    def desk_runs(n, seed): r = np.random.default_rng(seed); return [episode(r, 8) for _ in range(n)]
    def slipped():
        c = stand(FRONT, [(8, 0, SLIP)]); return c, dict(after_episode=7, **shift(c.R, c.R @ turn(SLIP), c.f))
    def today():
        c = stand(FRONT, [(0, 0, LATER)]); return c, dict(from_first_place=shift(c.R, c.R @ turn(LATER), c.f), from_second_place=shift(c.R @ turn(SLIP), c.R @ turn(LATER), c.f))
    if what == 'all':
        d = Desk(); c, t = slipped(); recording(out + '/desk', d, {'front': c, 'side': stand(SIDE)}, desk_runs(12, 1), 'v3.0', {'front': t, 'side': 'stands still'})
        c, t = today(); recording(out + '/desk_today', d, {'front': c, 'side': stand(SIDE)}, desk_runs(3, 2), 'v2.1', {'front': t, 'side': 'stands where it stood'})
        w = [.9, 2.0, .6]; c = stand(FRONT, [(0, 60 * FPS, w)]); r = np.random.default_rng(3); E = [episode(r, 8) for _ in range(15)]; Q = np.concatenate([e[0] for e in E])
        # one long run without a pause: the cube goes to and fro
        def long(d, c):
            F = []; k = 0
            for Qe, a, b, hold in E:
                cube = np.array([*a, .0145])
                for i, q in enumerate(Qe):
                    tip, gp, gR = d.put(q, cube)
                    if hold[i]: cube = tip; d.put(q, cube)
                    elif i and hold[i - 1]: cube = np.array([*b, .0145]); d.put(q, cube)
                    F.append(d.shot(*c(0, k, gp, gR))); k += 1
            return F
        o = out + '/long_run'; F = long(d, c); film(o + '/videos/chunk-000/observation.images.front/episode_000000.mp4', F, g=10, crf=33); os.makedirs(o + '/meta', exist_ok=True); os.makedirs(o + '/data/chunk-000', exist_ok=True)
        import pyarrow.parquet as pq; pq.write_table(table(Q, 0, 0), o + '/data/chunk-000/episode_000000.parquet', compression='snappy')
        json.dump(info(['front'], 1, len(F), 'v2.1'), open(o + '/meta/info.json', 'w'), indent=1); open(o + '/meta/episodes.jsonl', 'w').write(json.dumps({'episode_index': 0, 'tasks': ['put the cube into the tray'], 'length': len(F)}) + '\n'); json.dump({'front': dict(slip_at_s=60, **shift(c.R, c.R @ turn(w), c.f))}, open(o + '/truth.json', 'w'), indent=1)
        d = Desk('blank'); r = np.random.default_rng(5)
        recording(out + '/blank_table', d, {'top': ride, 'front': stand(FRONT), 'over': stand((np.array([.33, .01, .62]), np.array([.24, 0, 0]), .9))}, [episode(r, 8, True) for _ in range(10)], 'v3.0', {'top': 'rides on the gripper, although its name does not say so', 'front': 'stands still', 'over': 'stands still, looks down at an empty table'})
    if what == 'page':
        d = Desk(); thin = lambda runs: [(Q[::2], a, b, hold[::2]) for Q, a, b, hold in runs]
        NOISE = .4                                             # small files: they travel inside the page
        for name, (c, t), n, seed in (('desk', slipped(), 12, 1), ('desk_today', today(), 3, 2)):
            FPS = 2; runs = thin(desk_runs(n, seed)); FPS = 1; F = recording(f'{out}/{name}', d, {'front': c}, runs, 'v3.0', {'front': t}, g=8, crf=35)
            def jpg(a, to): subprocess.run(['ffmpeg', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{a.shape[1]}x{a.shape[0]}', '-i', '-', '-frames:v', '1', '-q:v', '5', '-y', to], input=np.clip(a, 0, 255).astype(np.uint8).tobytes(), check=True)
            if name == 'desk': jpg(F['front'][0], out + '/then.jpg')
            else:                                                  # today's first picture with 60 pixels more on every side, so that the visitor can turn this camera
                Q, a, _, _ = runs[0]; d.put(Q[0], [*a, .0145]); R, eye, f = c(0, 0, None, None); jpg(d.shot(R, eye, f * 480 / 570, 760, 570), out + '/now.jpg')
    if what == 'look':
        rows = []
        for kind in ('desk', 'blank'):
            d = Desk(kind); Q, a, b, hold = episode(np.random.default_rng(1), 8, kind == 'blank'); row = []
            for k in (0, 5, 10):
                tip, gp, gR = d.put(Q[k], [*a, .0145]);
                if hold[k]: d.put(Q[k], tip)
                row.append(np.concatenate([d.shot(*c(0, 0, gp, gR)) for c in (stand(FRONT), stand(SIDE), ride)], 1))
            rows += row
        open(out, 'wb').write(png(np.concatenate(rows, 0)))
