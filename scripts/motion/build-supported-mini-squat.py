"""Blender generator for the original Motion Lab development candidate.

blender -b --python scripts/motion/build-supported-mini-squat.py
"""
from math import cos, pi, sqrt
from pathlib import Path

import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
scene.frame_start, scene.frame_end = 1, 73
vec = Vector


def material(name, color, metallic=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = .48
    return mat


graphite = material("Neutral graphite", (.29, .32, .34), .16)
emerald = material("Milele Fit emerald", (.012, .19, .11))
shorts = material("Graphite coverage", (.04, .055, .058))
gold = material("Gold • quadriceps reference", (.82, .49, .07), .2)
glutes = material("Emerald • glute reference", (.025, .43, .22), .12)
steel = material("Fixed rail", (.27, .32, .35), .42)


def joint(a, b, length_a, length_b, direction):
    """Intersection of two circles in the sagittal plane."""
    delta = b - a
    distance = delta.length
    axis = delta.normalized()
    travel = (length_a ** 2 - length_b ** 2 + distance ** 2) / (2 * distance)
    depth = sqrt(max(0, length_a ** 2 - travel ** 2))
    orthogonal = vec((0, axis.z, -axis.y))
    return a + axis * travel + direction * orthogonal * depth


def pose(depth):
    pelvis = vec((0, .115 * depth, .953 - .071 * depth))
    thorax = pelvis + vec((0, -.035 - .08 * depth, .395))
    neck = thorax + vec((0, -.012, .065))
    points = {
        "Torso": (pelvis, thorax),
        "Head": (neck, neck + vec((0, -.015, .22))),
    }
    for name, side in (("Left", -1), ("Right", 1)):
        hip = pelvis + vec((side * .105, 0, 0))
        ankle = vec((side * .105, 0, .095))
        knee = joint(hip, ankle, .43, .43, 1)
        shoulder = thorax + vec((side * .176, 0, -.025))
        wrist = vec((side * .176, -.44, 1.095))
        elbow = joint(shoulder, wrist, .30, .285, -1)
        points.update({
            name + "Thigh": (hip, knee),
            name + "Shin": (knee, ankle),
            name + "Foot": (ankle, ankle + vec((0, -.16, -.05))),
            name + "UpperArm": (shoulder, elbow),
            name + "Forearm": (elbow, wrist),
            name + "Hand": (wrist, wrist + vec((0, -.046, -.018))),
        })
    return points


rest = pose(0)
rig = bpy.data.objects.new("Milele Fit anatomy candidate", bpy.data.armatures.new("Mini squat rig"))
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
for name, (head, tail) in rest.items():
    bone = rig.data.edit_bones.new(name)
    bone.head, bone.tail = head, tail
bpy.ops.object.mode_set(mode="OBJECT")
figure_meshes = []


def finish(obj, name, mat, bone=None):
    obj.name = name
    obj.data.materials.append(mat)
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    if bone:
        group = obj.vertex_groups.new(name=bone)
        group.add(list(range(len(obj.data.vertices))), 1, "REPLACE")
        figure_meshes.append(obj)
    return obj


def oval(name, center, scale, mat, bone=None, direction=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, location=center)
    obj = bpy.context.object
    obj.scale = scale
    if direction is not None:
        obj.rotation_mode = "QUATERNION"
        obj.rotation_quaternion = direction.to_track_quat("Z", "Y")
    return finish(obj, name, mat, bone)


def limb(bone, width, length, mat=graphite, fraction=.5, name=None, forward=0):
    a, b = rest[bone]
    center = a.lerp(b, fraction) + vec((0, forward, 0))
    return oval(name or bone, center, (width[0], width[1], length), mat, bone, b - a)


pelvis = rest["Torso"][0]
limb("Torso", (.171, .099), .265, emerald, .53, "Fitted emerald top")
oval("Opaque graphite shorts", pelvis + vec((0, 0, -.045)), (.186, .103, .124), shorts, "Torso")
limb("Head", (.084, .088), .126)
for side, sign in (("Left", -1), ("Right", 1)):
    limb(side + "UpperArm", (.052, .051), .156)
    limb(side + "UpperArm", (.059, .056), .085, emerald, .25, side + " sleeve")
    limb(side + "Forearm", (.046, .043), .147)
    limb(side + "Hand", (.045, .041), .065)
    limb(side + "Thigh", (.078, .079), .223)
    limb(side + "Thigh", (.082, .084), .123, shorts, .2, side + " shorts leg")
    limb(side + "Thigh", (.048, .028), .117, gold, .64, side + " quadriceps", -.062)
    limb(side + "Thigh", (.056, .034), .073, glutes, .13, side + " glute overlay", .102)
    limb(side + "Shin", (.048, .055), .206)
    foot = rest[side + "Foot"][0] + vec((0, -.056, -.047))
    oval(side + " shoe", foot, (.055, .128, .048), shorts, side + "Foot")
    oval(side + " sole", foot + vec((0, 0, -.038)), (.057, .126, .010), graphite, side + "Foot")


bpy.ops.object.text_add(location=(-.113, -.142, 1.24), rotation=(pi / 2, 0, 0))
wordmark = bpy.context.object
wordmark.data.body = "MILELE FIT"
wordmark.data.size = .038
wordmark.data.space_character = 1.04
bpy.ops.object.convert(target="MESH")
finish(bpy.context.object, "Milele Fit wordmark", gold, "Torso")
bpy.ops.object.select_all(action="DESELECT")
for mesh in figure_meshes:
    mesh.select_set(True)
bpy.context.view_layer.objects.active = figure_meshes[0]
bpy.ops.object.join()
skin = bpy.context.object
skin.name = "Neutral anatomy with branded kit and target highlights"
skin.parent = rig
deform = skin.modifiers.new("Muscle rig", "ARMATURE")
deform.object = rig


def rail_piece(name, a, b, radius):
    a, b = vec(a), vec(b)
    delta = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=radius, depth=delta.length, location=(a + b) / 2)
    obj = bpy.context.object
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = delta.to_track_quat("Z", "Y")
    return finish(obj, name, steel)


rail = [rail_piece("Fixed hand rail", (-.42, -.465, 1.07), (.42, -.465, 1.07), .027)]
for x in (-.36, .36):
    rail.append(rail_piece("Bolted upright", (x, -.465, .025), (x, -.465, 1.07), .026))
    rail.append(rail_piece("Floor plate", (x, -.465, 0), (x, -.465, .025), .066))

for frame in range(scene.frame_start, scene.frame_end + 1):
    depth = (1 - cos(2 * pi * (frame - 1) / 72)) / 2
    for name, (head, tail) in pose(depth).items():
        pb = rig.pose.bones[name]
        rest_head, rest_tail = rest[name]
        rotation = (rest_tail - rest_head).rotation_difference(tail - head)
        transform = (rotation.to_matrix() @ pb.bone.matrix_local.to_3x3()).to_4x4()
        transform.translation = head
        pb.rotation_mode = "QUATERNION"
        pb.matrix = transform
        pb.keyframe_insert("location", frame=frame, group=name)
        pb.keyframe_insert("rotation_quaternion", frame=frame, group=name)
rig.animation_data.action.name = "Supported_Mini_Squat_v1"
scene.frame_set(1)

# Turn the complete fixture together so the Lab's default camera shows a three-quarter angle.
orientation = bpy.data.objects.new("Review orientation", None)
scene.collection.objects.link(orientation)
for obj in [rig, *rail]:
    obj.parent = orientation
orientation.rotation_euler.z = pi * .30

output = Path(__file__).resolve().parents[2] / "motion-lab/assets/supported-mini-squat-v1.glb"
bpy.ops.export_scene.gltf(filepath=str(output), export_format="GLB", export_animations=True)
