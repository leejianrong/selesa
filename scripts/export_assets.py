"""Export the adult female body from MakeHuman CC0 data (as packaged by Anny).

Usage: python3 scripts/export_assets.py <anny checkout> [out dir]
Only the files named below are read, so child and baby data cannot leak in
(ADR-0003).
"""
import gzip
import json
import struct
import subprocess
import sys
from itertools import product
from pathlib import Path

ANNY_COMMIT = "8f35dc2df1c4062fd2fae86734f9705de50c0c2b"
AGES = ("young", "old")
MUSCLE = ("minmuscle", "averagemuscle", "maxmuscle")
WEIGHT = ("minweight", "averageweight", "maxweight")
HEIGHT = ("minheight", "maxheight")
PROPORTIONS = ("idealproportions", "uncommonproportions")
CUP = ("mincup", "averagecup", "maxcup")
FIRMNESS = ("minfirmness", "averagefirmness", "maxfirmness")
RACES = ("african", "asian", "caucasian")
LOCALS = [f"torso/measure-underbust-circ-{d}" for d in ("incr", "decr")]
LOCALS += [f"torso/torso-scale-{m}-{d}" for m in ("horiz", "depth") for d in ("incr", "decr")]
LOCALS += [f"torso/measure-shoulder-dist-{d}" for d in ("incr", "decr")]
LOCALS += [f"breast/nipple-{m}-decr" for m in ("point", "size")]
# This source target is broken: it moves the whole body, by up to 12 cm, not just the
# breasts. Its young counterpart stands in for it.
REPLACED = {
    "breast/female-old-minmuscle-minweight-maxcup-averagefirmness":
        "breast/female-young-minmuscle-minweight-maxcup-averagefirmness",
}
# MakeHuman stores decimetres with three decimals, so int16 thousandths are lossless.
UNIT = 0.001


def macro_targets():
    """Yield (path, factors). A target's weight is the product of its factors."""
    for a, m, w in product(AGES, MUSCLE, WEIGHT):
        yield f"macrodetails/universal-female-{a}-{m}-{w}", ["female", a, m, w]
        for h in HEIGHT:
            yield f"macrodetails/height/female-{a}-{m}-{w}-{h}", ["female", a, m, w, h]
        for p in PROPORTIONS:
            yield f"macrodetails/proportions/female-{a}-{m}-{w}-{p}", ["female", a, m, w, p]
        for c, f in product(CUP, FIRMNESS):
            if (c, f) != ("averagecup", "averagefirmness"):  # the base shape itself
                yield f"breast/female-{a}-{m}-{w}-{c}-{f}", ["female", a, m, w, c, f]
    for r, a in product(RACES, AGES):
        yield f"macrodetails/{r}-female-{a}", [r, "female", a]


def read_target(path):
    with gzip.open(path, "rt") as handle:
        for line in handle:
            parts = line.split()
            if len(parts) == 4:
                yield int(parts[0]), [float(v) for v in parts[1:]]


def read_obj(path):
    vertices, groups, group = [], {}, None
    for line in path.read_text().splitlines():
        parts = line.split()
        if not parts:
            continue
        if parts[0] == "v":
            vertices.append([float(v) for v in parts[1:4]])
        elif parts[0] == "g":
            group = parts[1]
        elif parts[0] == "f":
            groups.setdefault(group, []).append([int(p.split("/")[0]) - 1 for p in parts[1:]])
    return vertices, groups


def main(anny_dir, out_dir):
    head = subprocess.run(["git", "-C", anny_dir, "rev-parse", "HEAD"], capture_output=True, text=True, check=True)
    if head.stdout.strip() != ANNY_COMMIT:
        sys.exit(f"expected Anny at {ANNY_COMMIT}, found {head.stdout.strip()}")
    data = Path(anny_dir) / "src/anny/data/mpfb2"
    vertices, groups = read_obj(data / "3dobjs/base.obj")
    faces = [f for name in ("body", "helper-l-eye", "helper-r-eye") for f in groups[name]]
    used = sorted({i for face in faces for i in face})
    remap = {old: new for new, old in enumerate(used)}
    body_vertices = sum(1 for i in used if i < 13380)

    triangles = []
    for face in faces:
        for k in range(1, len(face) - 1):
            triangles += [remap[face[0]], remap[face[k]], remap[face[k + 1]]]

    blob = bytearray()
    positions = [c * 0.1 for i in used for c in vertices[i]]  # decimetres to metres
    blob += struct.pack(f"<{len(positions)}f", *positions)
    blob += struct.pack(f"<{len(triangles)}I", *triangles)

    entries = [(p, f) for p, f in macro_targets()] + [(p, None) for p in LOCALS]
    targets, raw = [], {}
    for name, factors in entries:
        offsets = [(remap[i], d) for i, d in read_target(data / "targets" / f"{REPLACED.get(name, name)}.target.gz") if i in remap]
        raw[name.split("/")[-1]] = dict(offsets)
        offset = len(blob)
        blob += struct.pack(f"<{len(offsets)}H", *[i for i, _ in offsets])
        deltas = [round(c / UNIT) for _, d in offsets for c in d]
        blob += struct.pack(f"<{len(deltas)}h", *deltas)
        targets.append({"name": name.split("/")[-1], "factors": factors, "offset": offset, "count": len(offsets)})

    arms = arm_vertices(data / "rigs/standard/weights.default.json", remap)
    arm_offset = len(blob)
    blob += struct.pack(f"<{len(arms)}H", *arms)

    skeleton = rig(data, vertices, groups, used, remap, entries, blob)

    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    manifest = {
        "source": {"repo": "https://github.com/naver/anny", "commit": ANNY_COMMIT, "license": "CC0-1.0"},
        "vertexCount": len(used),
        "bodyVertexCount": body_vertices,
        "triangleCount": len(triangles) // 3,
        "deltaScale": UNIT * 0.1,
        "baseVertexIds": [used[0], used[body_vertices - 1]],
        "landmarks": landmarks(vertices, used, raw),
        "armVertices": {"offset": arm_offset, "count": len(arms)},
        "targets": targets,
        "rig": skeleton,
    }
    (out / "body.bin").write_bytes(blob)
    (out / "manifest.json").write_text(json.dumps(manifest, separators=(",", ":")) + "\n")
    print(f"{len(used)} vertices, {len(targets)} targets, {len(blob) / 1e6:.1f} MB")


RIG = "rigs/standard/rig.game_engine.json"
WEIGHTS = "rigs/standard/weights.game_engine.json"
INFLUENCES = 4  # bones a vertex follows, the usual limit


def rig(data, vertices, groups, used, remap, entries, blob):
    """
    Appends the skeleton to `blob`, after everything else so that no earlier offset
    moves: each vertex's bones and their weights, where each joint is on the base
    mesh, and how far each shape target moves each joint.
    """
    bones = json.loads((data / RIG).read_text())
    names = []

    def walk(parent):
        for name, bone in bones.items():
            if bone["parent"] == parent:
                names.append(name)
                walk(name)

    walk("")
    assert len(names) == len(bones)

    def points(end):
        if end["strategy"] == "CUBE":  # a little helper cube in the source mesh, at the joint
            return sorted({i for face in groups[end["cube_name"]] for i in face})
        return end["vertex_indices"]

    heads = [points(bones[name]["head"]) for name in names]
    head = names.index("head")
    total = {}
    weights = json.loads((data / WEIGHTS).read_text())["weights"]
    for bone, name in enumerate(names):
        for index, weight in weights.get(name, []):
            if index in remap:
                total.setdefault(remap[index], []).append((weight, bone))

    indices, scaled = [], []
    for v in range(len(used)):
        # The eyes have no weights of their own: they go with the head.
        strongest = sorted(total.get(v, [(1, head)]), reverse=True)[:INFLUENCES]
        whole = sum(w for w, _ in strongest)
        parts = [round(65535 * w / whole) for w, _ in strongest]
        parts[0] += 65535 - sum(parts)
        pad = INFLUENCES - len(strongest)
        indices += [b for _, b in strongest] + [0] * pad
        scaled += parts + [0] * pad

    def mean(rows):
        return [sum(c) / len(rows) for c in zip(*rows)]

    blob += bytes(-len(blob) % 4)
    offsets = {"skinIndex": len(blob)}
    blob += struct.pack(f"<{len(indices)}B", *indices)
    offsets["skinWeight"] = len(blob)
    blob += struct.pack(f"<{len(scaled)}H", *scaled)
    offsets["joints"] = len(blob)
    rest = [c * 0.1 for joint in heads for c in mean([vertices[i] for i in joint])]
    blob += struct.pack(f"<{len(rest)}f", *rest)
    # One row for every target, in the manifest's order.
    offsets["jointTargets"] = len(blob)
    for name, _ in entries:
        moved = dict(read_target(data / "targets" / f"{REPLACED.get(name, name)}.target.gz"))
        deltas = [round(c / UNIT) for joint in heads for c in mean([moved.get(i, [0, 0, 0]) for i in joint])]
        blob += struct.pack(f"<{len(deltas)}h", *deltas)
    parents = [names.index(bones[n]["parent"]) if bones[n]["parent"] else -1 for n in names]
    return {"bones": names, "parents": parents, "influences": INFLUENCES, **offsets}


def arm_vertices(weights_path, remap):
    """Vertices mostly driven by arm bones, which a torso measurement must skip."""
    total = {}
    for bone, weights in json.loads(weights_path.read_text())["weights"].items():
        if bone.startswith(("upperarm", "lowerarm", "wrist", "finger", "metacarpal")):
            for index, weight in weights:
                total[index] = total.get(index, 0) + weight
    return sorted(remap[i] for i, w in total.items() if w > 0.5 and i in remap)


def landmarks(vertices, used, raw):
    """Vertices that mark where a tape measure would go."""
    pos = {new: vertices[old] for new, old in enumerate(used)}
    size = lambda d: sum(c * c for c in d) ** 0.5
    nipple_target = raw["nipple-point-decr"]
    nipple = max((i for i in nipple_target if pos[i][0] > 0), key=lambda i: size(nipple_target[i]))
    # Underbust: front midline, a tape's width under an average breast's fold.
    fold_y = pos[nipple][1] - 0.7  # decimetres
    front = [i for i in pos if abs(pos[i][0]) < 1e-3 and pos[i][2] > 0]
    underbust = min(front, key=lambda i: abs(pos[i][1] - fold_y))
    return {"nipple": nipple, "underbust": underbust}


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "public/model")
