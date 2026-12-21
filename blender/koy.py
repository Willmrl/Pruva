"""Fener Koyu • editable village and game mesh export, derived from generate_fener_koyu.py."""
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
    name+=str(hex_color)
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name=name)
    mat["rgb"]=hex_color
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    r = ((hex_color >> 16) & 255) / 255.0
    g = ((hex_color >> 8) & 255) / 255.0
    b = (hex_color & 255) / 255.0
    # sRGB to linear approximation for accurate glTF color export
    def lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    bsdf.inputs["Base Color"].default_value = (lin(r), lin(g), lin(b), alpha)
    mat.diffuse_color=(lin(r),lin(g),lin(b),1)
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

    b.box(m_render,0,0,(top+3.2)/2,W,D,top-3.2)
    b.box(m_stone,0,0,-1.45,W,D,2.9)
    b.box(m_render,0,3.06,1.6,W,.28,3.2)
    for side in [-1,1]:
        b.box(m_render,side*4.06,0,1.6,.28,D,3.2)
        b.box(m_render,side*2.64,-3.06,1.6,3.12,.28,3.2)
        b.box(m_stone,side*2.64,-3.21,.23,3.12,.14,.46)
        b.box(m_trim,side*1.09,-3.13,1.39,.16,.43,2.78)
        b.box(m_trim,side*1.12,-2.45,1.31,.1,1.12,2.62)
        for v in [.22,1.33,2.4]: b.box(m_cedar,side*1.06,-2.45,v,.06,1.12,.11)
        b.sphere(m_brass,side*.996,-2,1.08,.08,.08,.08)
    b.box(m_render,0,-3.06,2.945,2.16,.28,.51)
    b.box(m_trim,0,-3.17,2.74,2.37,.42,.16)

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
                if not f and sy==-1 and not ux: continue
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
                b.box(m_glass, sx * (W / 2 + 0.133), uy, fz + 1.80, 0.08, 1.24, 1.76)
                b.box(m_trim, sx * (W / 2 + 0.18), uy, fz + 1.80, 0.06, 0.09, 1.80)
                b.box(m_trim, sx * (W / 2 + 0.18), uy, fz + 2.08, 0.06, 1.28, 0.09)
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
        for sx in (-3.6, 3.6):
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



import base64,json,array
clear_scene()
bpy.context.preferences.filepaths.save_version=0
def mat(c): return make_mat('Pigment',c)
wood,oak,honey,ivory,blue,red,sea,green,ink,gold=[mat(c) for c in [0x633923,0xb46735,0xe8a951,0xffebbd,0x216698,0xdc4435,0x137f81,0x459152,0x192d40,0xffc454]]
def letters(b,label,y,z,size):
    curve=bpy.data.curves.new(label,'FONT')
    curve.body=label
    curve.align_x='CENTER'
    curve.align_y='CENTER'
    curve.size=size
    curve.extrude=.016
    curve.resolution_u=4
    ob=bpy.data.objects.new(label,curve)
    bpy.context.collection.objects.link(ob)
    ob.select_set(True)
    bpy.context.view_layer.objects.active=ob
    bpy.ops.object.convert(target='MESH')
    mesh=ob.data
    mesh.transform(Matrix.Translation((0,y,z))@Matrix.Rotation(math.pi/2,4,'X'))
    b._bm(ivory).from_mesh(mesh)
    bpy.data.objects.remove(ob,do_unlink=True)

def decorate(b,i,trim):
    shop=i>=5
    X=b.box; C=b.cyl; S=b.sphere
    accent=mat(trim)
    for j in range(20):
        X([oak,mat(0xc48955),mat(0xc08048)][j%3],0,-3.12+j*.32,.034,8.05,.315,.068)
    for j in range(-3,4):
        X(wood,j,0,3.06,.16,6.08,.14)
    for s in [-1,1]:
        X(wood,s*3.89,0,.52,.1,6,.92)
        X(oak,s*3.82,0,1,.17,6,.09)
        X(wood,s*3.86,0,1.99,.18,2.04,1.64)
        X(mat(0x9ad6eb),s*3.75,0,2,.065,1.85,1.46)
        X(ivory,s*3.7,0,2,.055,1.86,.07)
        X(ivory,s*3.7,0,2,.055,.07,1.5)
        C(wood,s*1.78,0,2.84,.025,.025,.52)
        C(accent,s*1.78,0,2.51,.42,.14,.26)
        S(gold,s*1.78,0,2.37,.165,.165,.14)
        C(mat(0xbc4d2b),s*3.3,-2.34,.42,.24,.4,.7)
        for j in range(9):
            a=j*.698
            b.beam(green,(s*3.3,-2.34,.6),(s*3.3+math.sin(a)*.43,-2.34+.4*math.cos(a),1.33+.27*math.cos(j*3)),.097)
    for r,c in enumerate([accent,ivory,accent,mat(0xc34931),honey]):
        X(c,0,-.85,.074+r*.004,3.6-.17*r,2.18-.17*r,.006)
    for j in range(-4,5):
        X(ink,j*.3,-.85,.097,.164,.164,.012,rot_z=.785)
    if shop:
        bakery=i==5
        label='ADA FIRINI' if bakery else 'PUSULA  /  OLTA'
        for y,z in [(-5.86,2.66),(2.14,2.58)]:
            X(wood,0,y,z,4.53,.15,.76)
            X(accent,0,y-.085,z,4.38,.04,.61)
            letters(b,label,y-.12,z,.433)
        X(wood,0,1.03,.58,5.54,.88,1.05)
        for j in range(-10,11):X(accent,j*.252,.577,.58,.229,.06,.94)
        X(oak,0,1.03,1.115,5.75,1.12,.12)
        for z in [.57,1.25,1.93]:X(wood,0,2.6,z,7,.64,.11)
        for j in [-3.49,-1.22,1.22,3.49]:X(oak,j,2.62,1.09,.092,.61,2.01)
        if bakery:
            for row in range(4):
                for j in range(-6,7):
                    x=j*(.409 if row==3 else .495)
                    y=1 if row==3 else 2.58
                    z=1.31 if row==3 else .74+row*.68
                    if row%2:
                        S(honey,x,y,z,.196,.29,.146)
                        for v in [-.13,0,.13]:X(ivory,x,y+v,z+.122,.19,.039,.024,rot_z=.34)
                    else:
                        b.torus_ring(mat(0xd87827),x,y,z,.145,.063,12,5)
                        b.torus_ring(honey,x,y,z+.09,.145,.066,12,5)
            for s in [-1,1]:
                X(wood,s*3,-.36,.49,1.09,1.16,.83)
                for k in range(8):
                    u=s*3+.32*math.cos(k*2.4)
                    S(honey,u,-.36+.31*math.sin(k*2.4),1.16,.105,.11,.55)
        else:
            for j in range(-7,8):
                x=j*.434
                for r in range(3):
                    z=.79+r*.68
                    C([blue,sea,gold,red][(j+r)%4],x,2.46,z,.157,.157,.22)
                    for s in [-1,1]:C(ink,x,2.46,z+s*.122,.178,.178,.037)
            for s in [-1,1]:
                X(wood,s*3.22,0,.24,.71,2.15,.32)
                for k in range(6):
                    u=s*3.22;v=-.86+k*.33
                    b.beam(ink,(u,v,.27),(u+s*.38,v,2.93),.026)
                    C(honey,u,v,.57,.063,.056,.53)
                    C(gold,u-s*.056,v,.83,.115,.115,.14,rot_x=1.57)
                b.torus_ring(ivory,s*1.93,.96,1.23,.41,.09)
                for k in range(4):
                    a=k*1.57
                    X(red,s*1.93+.41*math.cos(a),.96+.41*math.sin(a),1.23,.205,.18,.18,rot_z=a)
            for k in range(6):
                C(ink,k*.18-.45,1,1.34,.012,.012,.3)
                S(red,k*.18-.45,1,1.31,.068,.068,.084)
    else:
        X(wood,0,2.29,.41,3.7,1.1,.65)
        X(accent,0,2.67,.99,3.75,.31,1.14)
        for j in range(-1,2):
            X(accent,j*1.17,2.13,.78,1.15,.8,.22)
            X([ivory,red,gold][(i+j)%3],j*1.12,2.36,1.12,.62,.33,.59,rot_y=.21*j)
        X(wood,0,2.83,2.34,2.49,.13,1.21)
        X(blue,0,2.75,2.34,2.3,.04,1.07)
        S(gold,.65,2.7,2.5,.24,.039,.24)
        X(sea,0,2.69,2,2.28,.04,.35)
        for s in [-1,1]:
            u=s*3.13
            X(wood,u,1.94,1.23,1.24,.64,2.34)
            for r in range(4):
                for j in range(6):
                    h=.26+.17*abs(math.cos(j*r+i))
                    X([blue,ivory,red,sea,gold][(i+j+r)%5],u-.48+j*.188,1.56,.19+.55*r+h/2,.17,.29,h)
        C(wood,-2.62,-.38,.5,.23,.115,.82)
        C(oak,-2.62,-.38,.94,.8,.8,.11)
        C(blue,-2.62,-.38,1.16,.14,.23,.37)
        for j in range(6):S([red,gold][j%2],-2.62+.186*math.sin(j),-.38+.186*math.cos(j),1.43,.105,.105,.16)
groups=[]
def bake(b,x,y,z):
    objs=b.build_objects()
    group=bpy.data.collections.new(b.name)
    bpy.context.scene.collection.children.link(group)
    parts=[]
    for ob in objs:
        bpy.context.collection.objects.unlink(ob)
        group.objects.link(ob)
        ob.location=(x,-z,y)
        m=ob.data
        m.calc_loop_triangles()
        pts=array.array('h',(round(w*900) for v in m.vertices for w in (v.co.x,v.co.z,-v.co.y)))
        ids=array.array('H',(i for f in m.loop_triangles for i in f.vertices))
        parts.append([ob.data.materials[0]['rgb'],base64.b64encode(pts).decode(),base64.b64encode(ids).decode()])
    groups.append([b.name,x,y,z,parts])
lots=[(-58,1.54,-66.65,2,0xbf4436),(-68,1.54,-66.65,3,0x29725a),(-42,1.54,-66.65,2,0x008487),(-32,1.54,-66.65,3,0x34577c),(-67,9,-95,2,0x297e91),(-64,9,-107,2,0xc54828),(-51.5,9,-117.5,2,0x116272)]
for i,(x,y,z,n,c) in enumerate(lots):
    b=Builder(['Nar','Zeytin','Deniz','Lacivert','Konak','Ada Firini','Pusula Olta'][i])
    add_residence_geometry(b,n,i>=5,[0xffefdb,0xffd496,0xfff9e8,0xf5d0ad][i%4],trim_hex=c)
    decorate(b,i,c)
    bake(b,x,y,z)
b=Builder('Deniz Feneri')
add_lighthouse_geometry(b)
bake(b,-43.5,9,-100.4)
b=Builder('Meydan')
X=b.box;C=b.cyl
for i in range(-8,9):
    for j in range(-6,7):
        if i<-5 and abs(j)<4:continue
        X(mat([0xe0ba8b,0xefd3ad,0xe9c59c,0xe7c8a4][(i*i+3*j+i*j)%4]),i*1.06,j*.92,-.07,1.05,.912,.19)
for r,z,h,c in [(2.41,.12,.19,oak),(2.26,.34,.32,ivory),(2.36,.53,.12,honey),(2.17,.61,.045,sea),(.38,1.13,1,ivory),(1.14,1.58,.19,honey),(1.08,1.71,.09,sea),(.17,2.08,.72,ivory)]:
    C(c,0,0,z,r,r,h,32)
for k in range(24):
    a=math.pi*k/12
    X([sea,blue][k%2],2.27*math.cos(a),2.27*math.sin(a),.36,.13,.36,.214,rot_z=a)
    if k%2:continue
    for n in range(7):
        def jet(t):
            r=1+t*.69
            return(r*math.cos(a),r*math.sin(a),1.74+.58*t-1.75*t*t)
        b.beam(mat(0x83e9ec),jet(n/7),jet((n+1)/7),.028)
b.sphere(gold,0,0,2.46,.32,.32,.32)
bake(b,-55,9,-107)
b=Builder('Rihtim')
for s in [-1,1]:
    for i in range(12):
        x=s*(1+i*2)
        for j in range(3):
            b.box([mat(0xc69e82),mat(0xd4ae90)][(i+j)%2],x,-7.04,-1.25+j*.46,1.978,.2,.44)
        b.box(ivory,x,-7.05,-.068,1.995,.37,.145)
    for i in range(4):
        x=s*(5+i*5)
        b.cyl(ink,x,-6.6,.23,.13,.12,.46)
        b.cyl(ink,x,-6.6,.45,.21,.21,.085)
        for n in range(3):b.torus_ring(honey,x,-6.6,.08+n*.076,.144,.041,14,5)
    for i in range(7):
        x=s*2.94;y=5+i*2.8;z=.19+(y-3.35)*.374
        b.box(mat(0xc08860),x,y,z-.5,1.02,1.95,1.46)
        b.box(ivory,x,y,z+.26,1.14,2,.145)
        for j in range(8):
            v=y-.73+j*.21
            b.sphere(green,x,v,z+.37,.42,.25,.34)
            b.sphere([gold,red,mat(0xec4589)][(j+i)%3],x-.27*s,v,z+.56,.17,.14,.15)
bake(b,-50,1.54,-65.65)
# Camp on the cedar plateau
b=Builder("Kamp")
for x,y,fabric in [(-7,2,sea),(0,8,mat(0xe29526)),(7,4,red)]:
    b.box(wood,x,y,.05,4.35,4.48,.12)
    for side in [-1,1]:
        b.box(fabric,x+side*1.04,y,1.31,3.32,4.7,.085,rot_y=side*.87)
        b.beam(ivory,(x,y-2.4,2.59),(x+side*2.15,y-2.4,.02),.048)
        b.beam(ivory,(x,y-2.31,2.5),(x+side*2.86,y-2.85,.04),.018)
        b.cyl(wood,x+side*2.86,y-2.85,.15,.07,.06,.42)
        b.box([blue,honey][side>0],x+side*.74,y,.2,1.15,3.2,.23)
        b.box(ivory,x+side*.74,y+1.1,.39,.94,.52,.21)
    b.beam(wood,(x,y-2.43,2.54),(x,y+2.4,2.54),.067)
    b.beam(wood,(x,y-2.26,.06),(x,y-2.26,2.54),.052)
for j in range(15):
    a=j*math.tau/15
    b.sphere(mat(0x746459),math.cos(a)*1.26,math.sin(a)*1.26-6,.19,.32,.32,.26)
for j in range(7):
    a=j*math.tau/7
    b.beam(wood,(.98*math.sin(a),-6+.98*math.cos(a),.11),(0,-6,.69),.139)
    b.cyl([gold,red,mat(0xff7920)][j%3],.32*math.sin(a),-6+.32*math.cos(a),.77,.39,.03,1+.62*math.sin(j)**2,7)
for s in [-1,1]:
    b.beam(wood,(s*3,-7.6,.34),(s*3,-4.36,.34),.35,12)
    b.beam(oak,(s*5,-3,0),(s*5,-3,4.62),.083)
    for j in range(3):
        b.box(oak,s*(5.6+j*.22),-4,.49+j*.7,.89,.87,.78)
        for h in [-.28,.28]:b.box(wood,s*(5.6+j*.22),-4,.49+j*.7+h,.94,.92,.08)
for j in range(20):
    def cord(t):return (-5+t*.5,-3,4.52-math.sin(math.pi*t/20)*1.12)
    b.beam(ink,cord(j),cord(j+1),.021)
    x,y,z=cord(j)
    b.sphere([gold,ivory][j%2],x,y,z-.12,.114,.114,.159)
bake(b,-190,21,-190)
# Portable radar tucked against the western side of the short pillar
b=Builder("Radar")
b.box(ink,0,0,.16,.76,1.18,.32)
b.box(sea,0,0,.68,.58,1.1,.84)
b.box(ink,-.31,0,.73,.13,1.04,.74)
glow=mat(0x41f8aa)
for r in [.12,.23,.31]:
    for j in range(24):
        def dot(k):return (-.39,r*math.sin(k*math.pi/12),.74+r*math.cos(k*math.pi/12))
        b.beam(glow,dot(j),dot(j+1),.009)
b.beam(glow,(-.4,0,.74),(-.4,.22,.95),.019)
for j in range(3):b.sphere([red,gold,glow][j],-.398,-.43,.53+.17*j,.043,.043,.043)
bake(b,-102.57,9.9,-109.52)
b=Builder("Balikci")
b.box(wood,0,0,.54,3.9,1.16,1.06)
for j in range(13):
    b.box(blue if j%2 else ivory,(j-6)*.31,0,2.74,.31,1.85,.12,rot_x=.16)
    b.box(blue if j%2 else ivory,(j-6)*.31,-.91,2.46,.31,.1,.32)
for s in [-1,1]:b.cyl(oak,s*1.86,0,1.37,.075,.075,2.74)
for j in range(9):
    x=(j-4)*.39
    b.sphere([sea,mat(0x7496b3),mat(0xf07157)][j%3],x,-.04,1.13,.152,.37,.116)
    b.cyl(blue,x,.34,1.15,.15,.03,.24,5,rot_x=1.57)
    b.sphere(ink,x,-.27,1.216,.031,.031,.031)
b.box(blue,0,-.6,.64,3.5,.09,.63)
letters(b,'KIYI  /  BALIK',-.66,.64,.36)
bake(b,-63,1.54,-60.44)

exec(compile(open(os.path.join(SCRIPT_DIR,'ada.py'),encoding='utf8').read(),'ada.py','exec'))
# Same local terrain and pier as the live simulation, kept separate from the game export.
import numpy as np
with open(os.path.join(SCRIPT_DIR,'coast.json')) as f: coast=json.load(f)
for name,(verts,cols) in zip(['Yamac ve selviler','Kir cicekleri','Iskele ve merdivenler'],coast):
    v=np.frombuffer(base64.b64decode(verts),dtype='<f4').reshape(-1,3)[:,[0,2,1]].copy()
    v[:,1]*=-1
    c=np.frombuffer(base64.b64decode(cols),dtype='<f4').reshape(-1,3)
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(v.tolist(),[],np.arange(len(v)).reshape(-1,3).tolist())
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    colors,indices=np.unique(c[::3],axis=0,return_inverse=True)
    for rgb in colors:
        m=bpy.data.materials.new("Koy")
        m.diffuse_color=(*rgb,1)
        mesh.materials.append(m)
    mesh.polygons.foreach_set("material_index",indices.astype('i').ravel())
    mesh.update()
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            view=area.spaces.active
            view.shading.color_type='MATERIAL'
            view.shading.show_cavity=True
            view.clip_end=3000
            view.overlay.show_floor=False
            view.region_3d.view_location=(-53,89,9)
            view.region_3d.view_distance=96
            view.region_3d.view_rotation=Euler((1.05,0,.39)).to_quaternion()
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SCRIPT_DIR,'Fener-Koyu.blend'),compress=True)
with open(os.path.join(MODELS_DIR,'fener.json'),'w') as out:json.dump(groups,out,separators=(',',':'))





