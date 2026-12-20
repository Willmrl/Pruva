"""Generate Fener Koyu architectural models (houses & lighthouse) for Pruva (Three.js).

Run with:
  "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python generate_fener_koyu.py

Coordinate convention:
  Blender uses Z-up, Y-forward; glTF exporter maps Blender +Y -> glTF -Z and Blender -Y -> glTF +Z.
  So we model the front facade facing Blender -Y, which exports facing Three.js +Z (matching bay.js & town.js).
  Floor heights match bay.js (3.45 m per story), footprints 8.4 x 6.4 m, lighthouse balcony at 22.9 m.
"""
import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(SCRIPT_DIR)
MODELS_DIR = os.path.join(PROJECT_DIR, "models")
PREVIEW_DIR = os.path.join(SCRIPT_DIR, "previews")
os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, hex_color, roughness=0.78, metallic=0.0, emission=None, emission_strength=0.0, alpha=1.0):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    r = ((hex_color >> 16) & 255) / 255.0
    g = ((hex_color >> 8) & 255) / 255.0
    b = (hex_color & 255) / 255.0
    # sRGB to linear approximation for accurate glTF color export
    def lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    bsdf.inputs["Base Color"].default_value = (lin(r), lin(g), lin(b), alpha)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and emission_strength > 0:
        er = ((emission >> 16) & 255) / 255.0
        eg = ((emission >> 8) & 255) / 255.0
        eb = (emission & 255) / 255.0
        bsdf.inputs["Emission Color"].default_value = (lin(er), lin(eg), lin(eb), 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    return mat


class Builder:
    """Lightweight bmesh builder grouping geometry by material for minimal draw calls."""

    def __init__(self, name):
        self.name = name
        self.parts = {}  # mat -> list of (verts, faces)

    def _bm(self, mat):
        if mat not in self.parts:
            self.parts[mat] = bmesh.new()
        return self.parts[mat]

    def box(self, mat, cx, cy, cz, w, d, h, rot_x=0.0, rot_y=0.0, rot_z=0.0):
        bm = self._bm(mat)
        mat_xform = (
            Matrix.Translation((cx, cy, cz))
            @ Euler((rot_x, rot_y, rot_z), "XYZ").to_matrix().to_4x4()
            @ Matrix.Diagonal((w, d, h, 1.0))
        )
        bmesh.ops.create_cube(bm, size=1.0, matrix=mat_xform)

    def cyl(self, mat, cx, cy, cz, r_bottom, r_top, h, segs=16, rot_x=0.0, rot_y=0.0, rot_z=0.0):
        bm = self._bm(mat)
        mat_xform = (
            Matrix.Translation((cx, cy, cz))
            @ Euler((rot_x, rot_y, rot_z), "XYZ").to_matrix().to_4x4()
        )
        bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            cap_tris=False,
            segments=segs,
            radius1=r_bottom,
            radius2=r_top,
            depth=h,
            matrix=mat_xform,
        )

    def sphere(self, mat, cx, cy, cz, rx, ry, rz, u_segs=8, v_segs=6):
        bm = self._bm(mat)
        mat_xform = Matrix.Translation((cx, cy, cz)) @ Matrix.Diagonal((rx, ry, rz, 1.0))
        bmesh.ops.create_uvsphere(bm, u_segments=u_segs, v_segments=v_segs, radius=1.0, matrix=mat_xform)

    def tri_prism_gable(self, mat, x_pos, half_depth, z_base, z_peak, thickness=0.14):
        bm = self._bm(mat)
        x0 = x_pos - thickness / 2
        x1 = x_pos + thickness / 2
        v0 = bm.verts.new((x0, -half_depth, z_base))
        v1 = bm.verts.new((x0, half_depth, z_base))
        v2 = bm.verts.new((x0, 0.0, z_peak))
        v3 = bm.verts.new((x1, -half_depth, z_base))
        v4 = bm.verts.new((x1, half_depth, z_base))
        v5 = bm.verts.new((x1, 0.0, z_peak))
        bm.faces.new((v0, v2, v1))
        bm.faces.new((v3, v4, v5))
        bm.faces.new((v0, v1, v4, v3))
        bm.faces.new((v1, v2, v5, v4))
        bm.faces.new((v2, v0, v3, v5))

    def beam(self, mat, p0, p1, radius, segs=6):
        v0 = Vector(p0)
        v1 = Vector(p1)
        diff = v1 - v0
        length = diff.length
        if length < 1e-5:
            return
        mid = (v0 + v1) * 0.5
        quat = Vector((0, 0, 1)).rotation_difference(diff.normalized())
        mat_xform = Matrix.Translation(mid) @ quat.to_matrix().to_4x4()
        bm = self._bm(mat)
        bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            segments=segs,
            radius1=radius,
            radius2=radius,
            depth=length,
            matrix=mat_xform,
        )

    def torus_ring(self, mat, cx, cy, cz, major_r, minor_r, major_segs=28, minor_segs=8):
        bm = self._bm(mat)
        rings = []
        for i in range(major_segs):
            a = 2.0 * math.pi * i / major_segs
            ca, sa = math.cos(a), math.sin(a)
            ring = []
            for j in range(minor_segs):
                b = 2.0 * math.pi * j / minor_segs
                cb, sb = math.cos(b), math.sin(b)
                r = major_r + minor_r * cb
                ring.append(bm.verts.new((cx + r * ca, cy + r * sa, cz + minor_r * sb)))
            rings.append(ring)
        for i in range(major_segs):
            r0 = rings[i]
            r1 = rings[(i + 1) % major_segs]
            for j in range(minor_segs):
                jn = (j + 1) % minor_segs
                bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))

    def build_objects(self):
        objs = []
        for mat, bm in self.parts.items():
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            mesh = bpy.data.meshes.new(f"{self.name}_{mat.name}")
            bm.to_mesh(mesh)
            bm.free()
            obj = bpy.data.objects.new(f"{self.name}_{mat.name}", mesh)
            obj.data.materials.append(mat)
            bpy.context.collection.objects.link(obj)
            objs.append(obj)
        return objs


def add_residence_geometry(b, levels, shop=False, render_hex=0xFFF3DB, roof_hex=0xBF4D2B, stone_hex=0xBFA488, trim_hex=0x167B82):
    m_render = make_mat("Render", render_hex, roughness=0.86)
    m_limestone = make_mat("Limestone", 0xFFF3DA, roughness=0.80)
    m_stone = make_mat("Stone", stone_hex, roughness=0.90)
    m_roof = make_mat("Roof", roof_hex, roughness=0.76)
    m_roof_dark = make_mat("RoofRidge", 0x9B371C, roughness=0.78)
    m_cedar = make_mat("Cedar", 0x6F3C26, roughness=0.72)
    m_glass = make_mat("Glass", 0x1E455C, roughness=0.14, metallic=0.15)
    m_brass = make_mat("Brass", 0xE6AD48, roughness=0.30, metallic=0.85)
    m_iron = make_mat("Iron", 0x1F3542, roughness=0.45, metallic=0.75)
    m_terracotta = make_mat("Terracotta", 0xB85637, roughness=0.82)
    m_foliage = make_mat("Foliage", 0x2F6E42, roughness=0.80)
    m_flower_a = make_mat("FlowerPink", 0xE83D72, roughness=0.70)
    m_flower_b = make_mat("FlowerGold", 0xFFBC3B, roughness=0.70)
    m_awning_light = make_mat("AwningLight", 0xFFF6E6, roughness=0.88)
    # Named 'Trim' so Three.js can tint shutters/doors/balcony railings per house!
    m_trim = make_mat("Trim", trim_hex, roughness=0.58)

    W = 8.4
    D = 6.4
    FH = 3.45
    top = levels * FH

    # Core building volume extending slightly below Z=0 for grounded contact on sloped terraces
    b.box(m_render, 0, 0, top / 2 - 0.8, W, D, top + 1.6)
    # Stone plinth around base
    b.box(m_stone, 0, 0, -0.55, W + 0.22, D + 0.22, 1.9)
    b.box(m_limestone, 0, 0, 0.43, W + 0.28, D + 0.28, 0.14)

    # Corner stone quoins for crisp Mediterranean masonry character
    for sx in (-1, 1):
        for sy in (-1, 1):
            for q in range(int(top / 0.55)):
                qz = 0.72 + q * 0.55
                if qz > top - 0.2:
                    break
                qw = 0.48 if q % 2 == 0 else 0.34
                qd = 0.34 if q % 2 == 0 else 0.48
                b.box(m_limestone, sx * (W / 2 - qw / 2 + 0.05), sy * (D / 2 - qd / 2 + 0.05), qz, qw, qd, 0.44)

    # Floors: windows, doors, shutters, cornices, balconies
    for f in range(levels):
        fz = f * FH
        # Floor cornice band
        b.box(m_limestone, 0, 0, fz + 3.33, W + 0.30, D + 0.30, 0.22)
        b.box(m_limestone, 0, 0, fz + 3.19, W + 0.18, D + 0.18, 0.10)

        for sy in (-1, 1):  # -1 is FRONT (exports to Three.js +Z), +1 is BACK
            def fbox(mat, ux, vz, wy, a, d, h, rx=0.0):
                b.box(mat, ux, sy * wy, fz + vz, a, d, h, rot_x=sy * rx)

            for ux in (-2.72, 0.0, 2.72):
                is_door = (ux == 0.0) and (f == 0 or sy == -1)
                win_h = 2.48 if is_door else 1.82
                cy = (2.68 - win_h / 2) if not is_door else win_h / 2 + 0.14

                # Recessed stone surround
                fbox(m_limestone, ux, cy, D / 2 + 0.05, 1.72, 0.18, win_h + 0.24)
                # Subtle crown moulding / lintel hood
                fbox(m_limestone, ux, cy + win_h / 2 + 0.14, D / 2 + 0.10, 1.88, 0.26, 0.14)

                if is_door:
                    # Timber/painted recessed door with upper glazing
                    fbox(m_trim, ux, cy, D / 2 + 0.11, 1.38, 0.10, win_h)
                    fbox(m_glass, ux, fz + 2.02 - fz, D / 2 + 0.16, 1.04, 0.06, 0.90)
                    fbox(m_cedar, ux, fz + 0.88 - fz, D / 2 + 0.16, 1.06, 0.07, 0.86)
                    # Door muntins
                    fbox(m_limestone, ux, 2.02, D / 2 + 0.19, 0.06, 0.05, 0.92)
                    fbox(m_limestone, ux, 2.02, D / 2 + 0.19, 1.08, 0.05, 0.06)
                    # Brass handle & stone doorstep (ground floor only)
                    fbox(m_brass, ux + 0.49, 1.12, D / 2 + 0.21, 0.09, 0.12, 0.12)
                    if f == 0:
                        fbox(m_stone, ux, 0.11, D / 2 + 0.34, 1.88, 0.62, 0.22)
                else:
                    # Window glass + cross mullions (proud of limestone surround so glass never z-fights)
                    fbox(m_glass, ux, cy, D / 2 + 0.13, 1.32, 0.08, win_h - 0.10)
                    fbox(m_limestone, ux, cy, D / 2 + 0.175, 0.065, 0.06, win_h - 0.08)
                    fbox(m_limestone, ux, cy + 0.14, D / 2 + 0.175, 1.34, 0.06, 0.065)
                    # Window sill
                    fbox(m_limestone, ux, cy - win_h / 2 - 0.04, D / 2 + 0.18, 1.80, 0.34, 0.14)
                    # Louvered shutters
                    for side_k in (-1, 1):
                        sx_pos = ux + side_k * 0.96
                        fbox(m_trim, sx_pos, cy, D / 2 + 0.15, 0.42, 0.11, win_h + 0.04)
                        # Louver slats
                        for j in range(6):
                            fbox(m_iron, sx_pos, cy - 0.62 + j * 0.25, D / 2 + 0.21, 0.32, 0.03, 0.035)
                    # Flower box on ground & upper front windows
                    if sy == -1 and f == 0:
                        fbox(m_terracotta, ux, cy - win_h / 2 + 0.04, D / 2 + 0.26, 1.18, 0.32, 0.26)
                        for j in range(-2, 3):
                            bx = ux + j * 0.21
                            b.sphere(m_foliage, bx, sy * (D / 2 + 0.28), fz + cy - win_h / 2 + 0.22, 0.17, 0.15, 0.14)
                            b.sphere(
                                m_flower_a if j % 2 else m_flower_b,
                                bx,
                                sy * (D / 2 + 0.35),
                                fz + cy - win_h / 2 + 0.32,
                                0.095,
                                0.085,
                                0.09,
                            )

        # Side wall windows
        for sx in (-1, 1):
            for uy in (-1.48, 1.48):
                b.box(m_limestone, sx * (W / 2 + 0.05), uy, fz + 1.80, 0.16, 1.46, 2.02)
                b.box(m_glass, sx * (W / 2 + 0.09), uy, fz + 1.80, 0.08, 1.24, 1.76)
                b.box(m_trim, sx * (W / 2 + 0.13), uy, fz + 1.80, 0.06, 0.09, 1.80)
                b.box(m_trim, sx * (W / 2 + 0.13), uy, fz + 2.08, 0.06, 1.28, 0.09)
                b.box(m_limestone, sx * (W / 2 + 0.14), uy, fz + 0.86, 0.34, 1.56, 0.14)

        # Front projecting balcony on upper floors (facing -Y / Three.js +Z)
        if f > 0:
            bal_w, bal_d = 5.45, 1.62
            by = -(D / 2 + bal_d / 2 - 0.12)
            # Stone balcony slab + underside corbels
            b.box(m_limestone, 0, by, fz + 0.02, bal_w, bal_d, 0.24)
            for cx in (-2.2, -0.8, 0.8, 2.2):
                b.box(m_limestone, cx, -(D / 2 + 0.35), fz - 0.22, 0.24, 0.72, 0.26)
                b.box(m_limestone, cx, -(D / 2 + 0.18), fz - 0.42, 0.22, 0.38, 0.20)
            # Iron/trim railings
            front_y = -(D / 2 + bal_d - 0.20)
            for rz in (0.22, 1.08):
                b.box(m_trim, 0, front_y, fz + rz, bal_w - 0.14, 0.09, 0.085)
                for sx in (-1, 1):
                    b.box(m_trim, sx * (bal_w / 2 - 0.09), by + 0.06, fz + rz, 0.09, bal_d - 0.16, 0.085)
            # Vertical balusters
            for j in range(-11, 12):
                b.box(m_trim, j * 0.23, front_y, fz + 0.65, 0.048, 0.048, 0.90)
            # Flower boxes on balcony corners
            for sx in (-1, 1):
                b.box(m_terracotta, sx * 1.88, front_y - 0.14, fz + 0.98, 1.38, 0.34, 0.30)
                for j in range(11):
                    px = sx * (1.28 + j * 0.12)
                    b.sphere(m_foliage, px, front_y - 0.18, fz + 1.18, 0.18, 0.18, 0.19)
                    b.sphere(
                        m_flower_a if j % 3 else m_flower_b,
                        px,
                        front_y - 0.30,
                        fz + 1.28 + 0.08 * math.sin(j * 4),
                        0.12,
                        0.11,
                        0.11,
                    )

    # Pitched terracotta tile roof with gable walls, ribs, fascia and ridge cap
    peak = top + 1.72
    half_d = D / 2
    slope_len = math.hypot(half_d + 0.55, peak - top + 0.15)
    pitch = math.atan2(peak - top, half_d)
    for sy in (-1, 1):
        b.box(m_roof, 0, sy * (half_d / 2 + 0.16), (top + peak) / 2 - 0.02, W + 0.98, slope_len, 0.24, rot_x=-sy * pitch)
        # Cedar eave beam
        b.box(m_cedar, 0, sy * (half_d + 0.44), top - 0.10, W + 0.88, 0.20, 0.18)
        # Terracotta barrel-tile ribs running down the slope
        for j in range(-14, 15):
            rx = j * 0.32
            b.beam(
                m_roof_dark,
                (rx, 0.0, peak + 0.08),
                (rx, sy * (half_d + 0.48), top + 0.02),
                0.058,
                segs=5,
            )

    # Gable triangles on left & right walls
    for sx in (-1, 1):
        b.tri_prism_gable(m_render, sx * (W / 2 - 0.02), half_d, top - 0.08, peak, thickness=0.16)
        # Subtle bargeboard trim along gable edge
        for sy in (-1, 1):
            b.beam(
                m_cedar,
                (sx * (W / 2 + 0.44), 0.0, peak + 0.08),
                (sx * (W / 2 + 0.44), sy * (half_d + 0.52), top - 0.02),
                0.08,
                segs=4,
            )

    # Ridge cap beam
    b.cyl(m_roof_dark, 0, 0, peak + 0.10, 0.16, 0.16, W + 1.04, segs=8, rot_y=math.pi / 2)

    # Chimney stack with cap & terracotta flue pot
    b.box(m_render, -2.75, 0.88, top + 1.75, 0.86, 0.86, 2.35)
    b.box(m_limestone, -2.75, 0.88, top + 2.95, 1.08, 1.08, 0.18)
    b.cyl(m_terracotta, -2.75, 0.88, top + 3.24, 0.18, 0.22, 0.44, segs=10)

    # Striped coastal shop awning on front ground floor (-Y in Blender -> +Z in Three.js)
    if shop:
        num_stripes = 17
        stripe_w = 0.48
        for i in range(num_stripes):
            sx_pos = (i - (num_stripes - 1) / 2) * stripe_w
            mat_s = m_awning_light if i % 2 else m_trim
            # Sloped awning fabric
            b.box(mat_s, sx_pos, -(D / 2 + 1.32), 2.98, stripe_w + 0.005, 2.66, 0.09, rot_x=0.23)
            # Scalloped valance flap
            b.box(mat_s, sx_pos, -(D / 2 + 2.58), 2.52, stripe_w + 0.005, 0.08, 0.34)
        # Iron support brackets
        for sx in (-3.6, 0.0, 3.6):
            b.beam(m_iron, (sx, -D / 2, 2.40), (sx, -(D / 2 + 2.50), 2.68), 0.04, segs=6)


def add_lighthouse_geometry(b):
    m_white = make_mat("LighthouseWhite", 0xFFF6DE, roughness=0.80)
    m_red = make_mat("LighthouseRed", 0xD23722, roughness=0.68)
    m_stone = make_mat("LighthouseStone", 0xBFA88E, roughness=0.90)
    m_limestone = make_mat("LighthouseLimestone", 0xFFF0D2, roughness=0.80)
    m_iron = make_mat("LighthouseIron", 0x17374A, roughness=0.40, metallic=0.80)
    m_brass = make_mat("LighthouseBrass", 0xE8B452, roughness=0.26, metallic=0.90)
    m_door = make_mat("LighthouseDoor", 0x138177, roughness=0.55)
    m_glass = make_mat(
        "LighthouseGlass",
        0xFFD25A,
        roughness=0.10,
        metallic=0.05,
        emission=0xFFC94A,
        emission_strength=1.8,
        alpha=0.88,
    )
    m_core = make_mat(
        "FresnelCore",
        0xFFF6CC,
        roughness=0.05,
        emission=0xFFE088,
        emission_strength=4.5,
    )

    # Grounded octagonal stone plinth (slightly below Z=0 for slope blending)
    b.cyl(m_stone, 0, 0, 0.15, 4.95, 4.55, 2.7, segs=16)
    b.cyl(m_limestone, 0, 0, 1.56, 4.65, 4.58, 0.24, segs=16)

    # Tapered masonry tower: 5 crisp red/white bands from Z=1.68 to Z=21.95
    # Matches world.js radii closely (bottom ~3.65, top ~2.20)
    bands = 5
    z0 = 1.68
    band_h = 4.05
    r_start = 3.62
    r_end = 2.22
    for i in range(bands):
        bz0 = z0 + i * band_h
        bz1 = bz0 + band_h
        r0 = r_start + (r_end - r_start) * (i / bands)
        r1 = r_start + (r_end - r_start) * ((i + 1) / bands)
        mat = m_red if i % 2 else m_white
        b.cyl(mat, 0, 0, (bz0 + bz1) / 2, r0, r1, band_h + 0.02, segs=24)

    # Projecting stone entry porch facing front (-Y -> Three.js +Z)
    b.box(m_limestone, 0, -4.05, 1.85, 2.20, 1.55, 3.85)
    b.box(m_limestone, 0, -4.05, 3.85, 2.48, 1.78, 0.24)
    # Recessed doorway
    b.box(m_iron, 0, -4.78, 1.58, 1.52, 0.16, 3.16)
    b.box(m_door, 0, -4.86, 1.48, 1.24, 0.10, 2.86)
    # Porthole window & brass handle on door
    b.cyl(m_brass, 0, -4.93, 2.15, 0.28, 0.28, 0.08, segs=14, rot_x=math.pi / 2)
    b.cyl(m_iron, 0, -4.96, 2.15, 0.20, 0.20, 0.06, segs=14, rot_x=math.pi / 2)
    b.sphere(m_brass, 0.42, -4.94, 1.22, 0.065, 0.065, 0.065)
    # Entry stone steps
    b.box(m_stone, 0, -5.08, 0.35, 2.15, 0.65, 0.70)
    b.box(m_stone, 0, -5.52, 0.15, 2.25, 0.55, 0.30)

    # Spiral-ascending recessed windows along the shaft
    for i in range(4):
        wz = 5.4 + i * 3.85
        t = (wz - z0) / (bands * band_h)
        wr = r_start + (r_end - r_start) * t
        ang = -math.pi / 2 + (i - 1.5) * 0.22  # front facing with subtle climb offset
        wx = math.cos(ang) * (wr - 0.05)
        wy = math.sin(ang) * (wr - 0.05)
        rz = ang + math.pi / 2
        b.box(m_limestone, wx, wy, wz, 0.96, 0.26, 1.62, rot_z=rz)
        b.box(m_iron, wx + math.cos(ang) * 0.10, wy + math.sin(ang) * 0.10, wz, 0.68, 0.14, 1.32, rot_z=rz)
        b.box(m_limestone, wx + math.cos(ang) * 0.18, wy + math.sin(ang) * 0.18, wz - 0.74, 1.06, 0.36, 0.16, rot_z=rz)

    # Corbelled stone gallery deck & wrought-iron balcony railing (matches world.js balcony height ~22.75 m)
    deck_z = 22.45
    b.cyl(m_limestone, 0, 0, deck_z - 0.52, 2.35, 3.65, 0.95, segs=24)
    # 16 decorative corbel brackets supporting the balcony
    for i in range(16):
        a = i * 2.0 * math.pi / 16
        b.box(
            m_stone,
            math.cos(a) * 2.95,
            math.sin(a) * 2.95,
            deck_z - 0.78,
            0.30,
            0.95,
            0.85,
            rot_z=a + math.pi / 2,
        )
    b.cyl(m_iron, 0, 0, deck_z, 3.78, 3.78, 0.44, segs=28)
    b.cyl(m_white, 0, 0, deck_z + 0.34, 3.40, 3.40, 0.30, segs=28)

    # Gallery iron railing (radius 3.45, posts + double torus rings)
    rail_r = 3.45
    for i in range(24):
        a = i * 2.0 * math.pi / 24
        b.cyl(m_iron, math.cos(a) * rail_r, math.sin(a) * rail_r, deck_z + 1.06, 0.045, 0.045, 1.18, segs=6)
    b.torus_ring(m_iron, 0, 0, deck_z + 1.62, rail_r, 0.055, major_segs=32, minor_segs=6)
    b.torus_ring(m_iron, 0, 0, deck_z + 1.08, rail_r, 0.038, major_segs=32, minor_segs=6)

    # Lantern room plinth, glass drum, brass diagonal mullions, Fresnel lens core
    lantern_base = deck_z + 0.48
    b.cyl(m_white, 0, 0, lantern_base + 0.48, 2.22, 2.18, 0.96, segs=20)
    b.cyl(m_glass, 0, 0, lantern_base + 2.40, 2.04, 2.04, 3.10, segs=24)
    # Glowing Fresnel lens core inside
    b.cyl(m_core, 0, 0, lantern_base + 2.38, 0.72, 0.72, 1.55, segs=16)
    for r_ring in (0.28, 0.55):
        b.torus_ring(m_brass, 0, 0, lantern_base + 2.38 + r_ring, 0.80, 0.045, major_segs=20, minor_segs=6)
        b.torus_ring(m_brass, 0, 0, lantern_base + 2.38 - r_ring, 0.80, 0.045, major_segs=20, minor_segs=6)

    # Lantern vertical iron mullions + diagonal glazing bars
    for i in range(12):
        a = i * 2.0 * math.pi / 12
        a_next = (i + 1) * 2.0 * math.pi / 12
        mx, my = math.cos(a) * 2.06, math.sin(a) * 2.06
        b.cyl(m_iron, mx, my, lantern_base + 2.40, 0.085, 0.085, 3.22, segs=6)
        b.beam(
            m_iron,
            (mx, my, lantern_base + 0.95),
            (math.cos(a_next) * 2.06, math.sin(a_next) * 2.06, lantern_base + 3.85),
            0.036,
            segs=5,
        )

    # Upper cornice ring + red cupola dome + brass finial & lightning rod
    dome_base = lantern_base + 3.96
    b.cyl(m_iron, 0, 0, dome_base, 2.55, 2.68, 0.28, segs=24)
    # Multi-stepped cupola dome
    b.cyl(m_red, 0, 0, dome_base + 0.65, 2.50, 1.98, 1.10, segs=24)
    b.cyl(m_red, 0, 0, dome_base + 1.48, 1.98, 1.12, 0.70, segs=24)
    b.cyl(m_red, 0, 0, dome_base + 2.00, 1.12, 0.36, 0.44, segs=24)
    b.sphere(m_brass, 0, 0, dome_base + 2.38, 0.32, 0.32, 0.32, u_segs=12, v_segs=8)
    b.cyl(m_iron, 0, 0, dome_base + 3.45, 0.055, 0.025, 2.15, segs=6)


def render_preview(filename, target_z, distance, elev_deg=20):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 960
    scene.render.resolution_y = 720
    scene.render.image_settings.file_format = "PNG"

    # Bright sunlit coastal sky background
    world = bpy.data.worlds.new("Sky")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.58, 0.76, 0.90, 1.0)
        bg.inputs["Strength"].default_value = 0.9

    # Sun + soft fill light
    sun_data = bpy.data.lights.new("Sun", type="SUN")
    sun_data.energy = 3.2
    sun_data.color = (1.0, 0.94, 0.84)
    sun = bpy.data.objects.new("Sun", sun_data)
    sun.rotation_euler = (math.radians(48), math.radians(15), math.radians(-35))
    bpy.context.collection.objects.link(sun)

    # Camera angled at front 3/4 view (-Y is front facade)
    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 38
    cam = bpy.data.objects.new("Cam", cam_data)
    ang = math.radians(-32)
    elev = math.radians(elev_deg)
    cam.location = (
        math.sin(ang) * math.cos(elev) * distance,
        -math.cos(ang) * math.cos(elev) * distance,
        target_z + math.sin(elev) * distance,
    )
    direction = Vector((0.0, 0.0, target_z)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    # Subtle ground plane for contact shadows
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, 0))
    ground = bpy.context.active_object
    ground.data.materials.append(make_mat("Ground", 0xD8C3A1, roughness=0.95))

    out_path = os.path.join(PREVIEW_DIR, filename)
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    # Remove preview-only helpers so they aren't exported
    bpy.data.objects.remove(ground, do_unlink=True)
    bpy.data.objects.remove(cam, do_unlink=True)
    bpy.data.objects.remove(sun, do_unlink=True)
    return out_path


def export_glb(filename):
    out_path = os.path.join(MODELS_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=False,
        export_apply=True,
        export_materials="EXPORT",
        export_yup=True,
    )
    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"[OK] Exported {out_path} ({size_kb:.1f} KB)")


def generate_all():
    specs = [
        ("residence_2f_shop", dict(levels=2, shop=True, render_hex=0xFFF1D4, roof_hex=0xC24C2B, trim_hex=0x06878A), 3.6, 17.0, True),
        ("residence_3f_shop", dict(levels=3, shop=True, render_hex=0xFFEBD0, roof_hex=0xB84424, trim_hex=0x335887), 5.2, 20.5, True),
        ("residence_2f", dict(levels=2, shop=False, render_hex=0xFFF6E6, roof_hex=0xC95836, trim_hex=0x167B82), 3.6, 17.0, False),
        ("residence_3f", dict(levels=3, shop=False, render_hex=0xFFE4BE, roof_hex=0xB44030, trim_hex=0x376195), 5.2, 20.5, False),
    ]
    for name, kwargs, tz, dist, do_preview in specs:
        clear_scene()
        b = Builder(name)
        add_residence_geometry(b, **kwargs)
        b.build_objects()
        export_glb(f"{name}.glb")
        if do_preview:
            render_preview(f"{name}.png", target_z=tz, distance=dist, elev_deg=18)

    # Fener Koyu Lighthouse
    clear_scene()
    b = Builder("lighthouse_fener_koyu")
    add_lighthouse_geometry(b)
    b.build_objects()
    export_glb("lighthouse_fener_koyu.glb")
    render_preview("lighthouse_fener_koyu.png", target_z=14.0, distance=46.0, elev_deg=14)


if __name__ == "__main__":
    generate_all()
