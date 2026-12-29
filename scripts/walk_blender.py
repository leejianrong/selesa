"""R2 spike: renders the frames written by `node scripts/walk_spike.ts export DIR` in Blender.

  blender -b -P scripts/walk_blender.py -- DIR OUT ENGINE SAMPLES [FIRST LAST]

ENGINE is cycles or eevee. Clothed frames only; the body's painted-garment mask is
used so no skin shows where the app paints the garment colour. Lights follow the
app's soft studio look (src/viewer.ts, STUDIO), plus a floor to catch a shadow.
"""
import json
import math
import sys
import time

import bpy
import numpy as np

src, out, engine, samples, *rest = sys.argv[sys.argv.index("--") + 1:]
samples = int(samples)
meta = json.load(open(f"{src}/walk.json"))
first, last = (int(rest[0]), int(rest[1])) if rest else (0, meta["frames"] - 1)

def linear(hex_):
    c = [int(hex_[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c] + [1]

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.resolution_x, scene.render.resolution_y = meta["width"], meta["height"]
scene.render.image_settings.file_format = "PNG"
scene.view_settings.view_transform = "Standard"
if engine == "cycles":
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.threads_mode = "AUTO"
else:
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = samples

# World: the stage colour as a soft fill, like the app's hemisphere light.
world = bpy.data.worlds.new("w")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = linear("#e6e4ee")
bg.inputs["Strength"].default_value = 0.9

def material(name, colour, roughness, **extra):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = linear(colour)
    b.inputs["Roughness"].default_value = roughness
    for k, v in extra.items():
        b.inputs[k].default_value = v
    return m

TONE = "#d29f7c"
skin = material("skin", TONE, 0.45, **{"Subsurface Weight": 0.3, "Subsurface Radius": (1.0, 0.35, 0.2), "Subsurface Scale": 0.01})
cloth = material("cloth", "#5d4a86", 0.7, **{"Sheen Weight": 0.4})
cord = material("cord", "#3f3359", 0.8)
cloth.use_backface_culling = False

# Lights, with the app's directions (three.js y up becomes Blender z up: x, y, z -> x, -z, y).
def area(name, at, colour, energy, size):
    d = bpy.data.lights.new(name, "AREA")
    d.color, d.energy, d.size = colour, energy, size
    o = bpy.data.objects.new(name, d)
    scene.collection.objects.link(o)
    o.location = (at[0], -at[2], at[1])
    direction = -o.location
    o.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
area("key", (1.4 * 1.6, 2.2 * 1.6, 1.8 * 1.6), (1.0, 0.9, 0.81), 130, 1.6)
area("rim", (-1.5 * 1.6, 1.4 * 1.6, -1.8 * 1.6), (0.87, 0.91, 1.0), 60, 1.2)

L = meta["look"]
cam = bpy.data.cameras.new("c")
cam.sensor_fit = "VERTICAL"
cam.angle_y = math.radians(30)
cam.clip_start, cam.clip_end = 0.05, 20
co = bpy.data.objects.new("c", cam)
scene.collection.objects.link(co)
co.location = (math.sin(L["angle"]) * L["distance"], -math.cos(L["angle"]) * L["distance"], L["height"])
target = bpy.data.objects.new("t", None)
target.location = (0, 0, L["height"])
scene.collection.objects.link(target)
tr = co.constraints.new("TRACK_TO")
tr.target, tr.track_axis, tr.up_axis = target, "TRACK_NEGATIVE_Z", "UP_Y"
scene.camera = co

def swap(p):  # three.js (x, y up, z) to Blender (x, -z, y up)
    return np.stack([p[:, 0], -p[:, 2], p[:, 1]], axis=1)

made = []
times = []
for i in range(first, last + 1):
    j = json.load(open(f"{src}/f{i:02d}.json"))
    blob = np.fromfile(f"{src}/f{i:02d}.bin", dtype=np.uint8)
    f32 = lambda r: blob[r[0]:r[0] + r[1]].view(np.float32)
    u32 = lambda r: blob[r[0]:r[0] + r[1]].view(np.uint32)
    for o in made:
        bpy.data.objects.remove(o, do_unlink=True)
    made.clear()
    for p in j["parts"]:
        v = swap(f32(p["position"]).reshape(-1, 3).astype(np.float64))
        tri = u32(p["index"]).reshape(-1, 3)
        mesh = bpy.data.meshes.new(p["name"])
        mesh.from_pydata(v.tolist(), [], tri.tolist())
        mesh.shade_smooth()
        if p["name"] == "body":
            mesh.materials.append(skin)
            mesh.materials.append(cloth)
            cover = f32(j["cover"])
            mesh.polygons.foreach_set("material_index", (cover[tri].max(axis=1) > 0).astype(np.int32))
            floor_z = v[:, 2].min()
        else:
            mesh.materials.append(cloth if p["name"] == "cloth" else cord)
        o = bpy.data.objects.new(p["name"], mesh)
        scene.collection.objects.link(o)
        made.append(o)
    if i == first:
        bpy.ops.mesh.primitive_plane_add(size=300, location=(0, 0, floor_z - 0.002))
        floor = bpy.context.active_object
        floor.data.materials.append(material("floor", "#b9b7c6", 1.0))
    scene.render.filepath = f"{out}/r{i:02d}.png"
    t = time.time()
    bpy.ops.render.render(write_still=True)
    times.append(time.time() - t)
    print(f"FRAME {i} {times[-1]:.2f}s", flush=True)
print(f"MEAN {sum(times) / len(times):.2f}s over {len(times)} frames")
