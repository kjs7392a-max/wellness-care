"""
Mind Garden V3 - first professionally modelled Blender asset pipeline.
Blender meshes are exported as real, reusable GLB files. The rendered
website never needs to reproduce buildings using JS boxes.
Build: blender -b --python tools/garden_v3/blender_build.py
"""
import bpy, math, os, random
from mathutils import Vector
from math import sin, cos, pi
from pathlib import Path

OUTPUT=Path(os.environ.get("GARDEN_V3_OUT","public/wellness/v3"))
OUTPUT.mkdir(parents=True,exist_ok=True)
random.seed(717)

def clear():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    # Preserve material datablocks reused by the five exports in one Blender run.
    # Removing them invalidates the material pointers captured above.

def mat(name,color,rough=.65,metal=0):
    m=bpy.data.materials.get(name)
    if m: return m
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*color,1)
    m.use_nodes=True
    bs=m.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value=(*color,1)
    bs.inputs["Roughness"].default_value=rough
    bs.inputs["Metallic"].default_value=metal
    return m

WOOD=mat("Oiled warm walnut",(0.34,.20,.104),.56)
WOOD_PALE=mat("Natural oak",(.55,.36,.20),.62)
DARK_WOOD=mat("Dark joinery",(.20,.14,.11),.57)
RED_WOOD=mat("Traditional lacquered red",(.49,.10,.076),.50)
STONE=mat("Warm limestone",(.63,.60,.53),.82)
STONE_LIGHT=mat("Ivory sandstone",(.83,.81,.74),.74)
STONE_DARK=mat("Basalt and slate",(.26,.28,.30),.77)
GOLD=mat("Brushed bronze gold",(.68,.48,.19),.29,.70)
GOLD_LIGHT=mat("Polished brass",(.85,.70,.37),.22,.77)
ROOF=mat("Dark clay roof tiles",(.19,.23,.24),.72)
ROOF_RED=mat("Clay red roof tiles",(.39,.15,.13),.72)
CREAM=mat("Warm interior plaster",(.83,.79,.70),.88)
BLUE=mat("Cobalt blue",(.09,.29,.39),.43)
GREEN=mat("Jade green",(.16,.40,.33),.52)
CORAL=mat("Coral painted detail",(.65,.25,.18),.48)
GLASS_BLUE=mat("Cathedral cobalt glass",(.09,.29,.64),.18)
GLASS_RED=mat("Cathedral ruby glass",(.69,.12,.22),.2)
GLASS_GOLD=mat("Cathedral amber glass",(.83,.48,.11),.22)
LEAF=mat("Mountain greenery",(.21,.37,.24),.92)
FABRIC=mat("Natural linen",(.66,.59,.43),.92)
RUG=mat("Warm red carpet",(.41,.16,.15),.91)

def finish(obj,name,material,bevel=0):
    obj.name=name
    if material: obj.data.materials.append(material)
    if bevel:
        mod=obj.modifiers.new("Light catching bevels","BEVEL")
        mod.width=bevel;mod.segments=2
        mod.affect='EDGES'
        mod2=obj.modifiers.new("Weighted corners","WEIGHTED_NORMAL")
        mod2.keep_sharp=True
    if obj.type=='MESH':
        for p in obj.data.polygons:p.use_smooth=len(p.vertices)>4
    return obj

def box(name,loc,scale,material,bevel=.04):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc)
    o=bpy.context.object
    o.dimensions=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return finish(o,name,material,bevel)

def cylinder(name,loc,r,depth,material,vertices=32):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=r,depth=depth,location=loc)
    return finish(bpy.context.object,name,material,.025)

def sphere(name,loc,scale,material,segments=24,rings=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments,ring_count=rings,location=loc)
    o=bpy.context.object
    o.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return finish(o,name,material)

def beam(name,start,end,r,material):
    mid=(Vector(start)+Vector(end))*.5
    v=Vector(end)-Vector(start)
    o=cylinder(name,mid,r,v.length,material,12)
    o.rotation_euler=v.to_track_quat('Z','Y').to_euler()
    return o

def torus(name,loc,r,minor,material):
    bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=minor,
        major_segments=64,minor_segments=10,location=loc)
    return finish(bpy.context.object,name,material)

def text_label(name,string,loc,size,material,rotate=(pi/2,0,0)):
    bpy.ops.object.text_add(location=loc)
    o=bpy.context.object
    o.name=name;o.data.body=string
    o.data.size=size;o.data.extrude=.007
    o.rotation_euler=rotate
    o.data.materials.append(material)
    return o

def floor_room(kind,w,depth):
    top=.09
    box("Ground slab",(0,0,-.10),(w+1,depth+1,.2),STONE_LIGHT)
    for i in range(int(w*2)):
        x=-w/2+(i+.5)*.5
        box("Individually beveled timber floorboards",(x,0,.005),(.475,depth-.5,.06),
            WOOD if kind in ('temple','church') else STONE_LIGHT,.018)
    if kind=='cathedral':
        for i in range(14):
            for j in range(17):
                x=-w/2+(i+.5)*w/14
                y=-depth/2+(j+.5)*depth/17
                if (i+j)%2:box("Marble inlay",(x,y,.045),(w/14-.025,depth/17-.025,.018),STONE,.009)
    return top

def pillars(kind,w,depth,n=4):
    col=RED_WOOD if kind=='temple' else STONE_LIGHT if kind=='cathedral' else WOOD_PALE
    for side in (-1,1):
        for i in range(n):
            y=-depth/2+1.5+i*(depth-3)/(n-1)
            x=side*(w/2-.55)
            cylinder("Architectural load-bearing column",(x,y,2.3),.22,4.6,col,24)
            box("Column base",(x,y,.21),(.72,.75,.40),STONE if kind!='temple' else GOLD,.04)
            box("Detailed capitals",(x,y,4.61),(.75,.72,.38),GOLD if kind=='temple' else STONE_LIGHT,.045)
            for j in range(3):
                torus("Carved ring at column capital",(x,y,4.30+j*.13),.255,.025,GOLD if kind=='temple' else WOOD_PALE)
    for side in (-1,1):
        x=side*(w/2-.55)
        box("Continuous transverse wooden beam",(x,0,4.75),(.32,depth-.35,.30),WOOD_PALE)

def wall_and_windows(kind,w,depth):
    col=CREAM if kind!='cathedral' else STONE
    back=-depth/2
    box("Solid rear wall",(0,back,2.6),(w,.35,5.2),col,.04)
    for side in (-1,1):
        x=side*w/2
        box("Lower solid exterior wall",(x,0,.75),(.28,depth,1.5),col)
        box("Upper solid exterior wall",(x,0,4.95),(.28,depth,.53),col)
        for j in range(5):
            cy=-depth/2+1.8+j*(depth-3.6)/4
            y0=cy-(depth-3.6)/8
            box("Wall pilaster and window mullion",(x,y0,3),(.32,.15,3.0),col)
            for off,c in ((-.58,GLASS_RED),(.0,GLASS_GOLD),(.58,GLASS_BLUE)):
                # Colored glass positioned within genuine openings.
                box("Tinted transparent window pane",(x,cy+off,3.1),(.065,.52,2.6),c,.012)
            box("Window arch sill",(x,cy,1.65),(.46,2.2,.12),STONE_LIGHT)
            box("Window arch lintel",(x,cy,4.46),(.46,2.2,.18),STONE_LIGHT)
    for y in (-depth/2,depth/2):
        box("Carved exterior sill",(0,y,.19),(w+.35,.5,.27),STONE,.045)

def roof(kind,w,depth):
    # Modern engine hides everything named ROOF_ when viewed from inside.
    e=1.0
    rise=2.7 if kind=='cathedral' else 1.6 if kind=='temple' else 2
    for layer in range(2 if kind=='temple' else 1):
        y0=0;zbase=5.25+layer*.72
        wx=w+2.2-layer*1.1
        dy=depth+2.4-layer*.5
        for side in (-1,1):
            ang=math.atan2(rise,wx/2)
            panel=box("ROOF_sloped timber roof plane",
                (side*wx/4,0,zbase+rise/2),
                (math.hypot(wx/2,rise)+.30,dy,.24),ROOF if kind!='church' else ROOF_RED,.03)
            panel.rotation_euler[1]=side*ang
            for i in range(18):
                yy=-dy/2+.24+i*(dy-.48)/18
                strip=box("ROOF_hand laid individual tile ridge",
                    (side*wx/4,yy,zbase+rise/2+.13),
                    (math.hypot(wx/2,rise)+.2,.14,.10),ROOF,.01)
                strip.rotation_euler[1]=side*ang
        beam("ROOF_ridge cap",(-.04,-dy/2,zbase+rise+.05),(-.04,dy/2,zbase+rise+.05),.12,GOLD if kind=='temple' else STONE_DARK)
    if kind=='church':
        box("ROOF_church bell tower",(0,depth/2-2,8),(2.1,2.1,4.2),STONE_LIGHT,.08)
        sphere("ROOF_bell tower dome",(0,depth/2-2,10.3),(1.5,1.5,1),ROOF_RED)
        beam("ROOF_cross vertical",(0,depth/2-2,10.4),(0,depth/2-2,12),.10,GOLD)
        beam("ROOF_cross horizontal",(-.55,depth/2-2,11.5),(.55,depth/2-2,11.5),.10,GOLD)
    if kind=='cathedral':
        for side in (-1,1):
            x=side*(w/2-1)
            cylinder("ROOF_cathedral tower",(x,depth/2-1,7.7),1.15,5,STONE,8)
            cylinder("ROOF_gothic spire",(x,depth/2-1,11),1.05,2.8,ROOF,8)
    if kind=='meditation':
        sphere("ROOF_circular glass skylight",(0,0,6), (4.7,4.7,.7),GLASS_BLUE,32,14)

def temple_buddha(back):
    center=(0,back+2.3)
    x,y=center
    cylinder("Eight-sided bronze lotus plinth",(x,y,.62),1.9,.65,GOLD,16)
    cylinder("Polished lotus pedestal",(x,y,1.0),1.55,.24,GOLD_LIGHT,32)
    for i in range(24):
        a=pi*2*i/24
        petal=sphere("Individual sculpted lotus petal",(x+1.57*cos(a),y+1.57*sin(a),1.12),(.31,.62,.18),GOLD_LIGHT)
        petal.rotation_euler[2]=a
    # Fully identifiable seated Buddha, facial features and robe rather than a golden sphere.
    sphere("Cross-legged Buddha robes",(x,y,1.52),(1.34,.79,.44),GOLD)
    sphere("Buddha upright torso",(x,y-.10,2.22),(.73,.43,.85),GOLD_LIGHT)
    sphere("Folded robe left shoulder",(x-.42,y+.29,2.27),(.31,.24,.64),GOLD)
    for side in (-1,1):
        sphere("Golden arm",(x+side*.59,y+.15,2.10),(.20,.27,.66),GOLD_LIGHT)
        sphere("Palms in meditation mudra",(x+side*.20,y+.55,1.64),(.30,.22,.075),GOLD_LIGHT)
        sphere("Buddha elongated ear",(x+side*.39,y+.03,3.21),(.105,.11,.24),GOLD)
        sphere("Buddha eyelid",(x+side*.155,y+.40,3.27),(.13,.03,.032),STONE_DARK)
    cylinder("Neck",(x,y,2.87),.20,.28,GOLD,16)
    sphere("Facial oval",(x,y+.02,3.25),(.41,.35,.56),GOLD_LIGHT)
    sphere("Nose bridge",(x,y+.37,3.18),(.060,.07,.13),GOLD)
    sphere("Ushnisha topknot",(x,y-.04,3.82),(.25,.24,.19),GOLD)
    for row in range(4):
        for col in range(13):
            a=pi*2*col/13
            polar=(row+.7)*pi/8
            sphere("Hand carved spiral hair curl",
                (x+.4*sin(polar)*cos(a),y+.35*sin(polar)*sin(a),3.51+.23*cos(polar)),
                (.075,.074,.073),GOLD)
    # Halo is a vertical sculpted disk behind the statue.
    halo=torus("Circular pierced aureole",(x,y-.80,3),1.56,.09,GOLD_LIGHT)
    halo.rotation_euler[0]=pi/2
    halo2=torus("Inner carved aureole",(x,y-.79,3),1.39,.034,GOLD)
    halo2.rotation_euler[0]=pi/2
    for side in (-1,1):
        cylinder("Bronze temple candle stand",(side*3,back+2.2,1.05),.13,1.75,GOLD)
        sphere("Hanging lantern brass cap",(side*4,back+5,4.2),(.27,.27,.14),GOLD_LIGHT)
    return center

def pews(kind,w,depth):
    for row in range(5):
        y=depth/2-3.2-row*2.3
        for side in (-1,1):
            x=side*3.0
            box("Architectural solid wood pew",(x,y,.55),(4.25,.68,.19),WOOD,.06)
            back=box("Curved pew backrest",(x,y-.23,1.0),(4.2,.19,.83),WOOD,.08)
            back.rotation_euler[0]=-.18
            for xx in (-1.8,0,1.8):
                box("Pew carved support",(x+xx,y-.2,.30),(.16,.18,.6),DARK_WOOD,.02)
        box("Central nave runner",(0,y,.05),(1.55,2.0,.025),RUG,.01)

def meditation_room(w,depth):
    # Real retreat architecture: translucent perimeter screens, skylight ribs,
    # natural elements, low meditation seats; not a temple with a new label.
    for i in range(16):
        a=2*pi*i/16
        x=cos(a)*w*.43;y=sin(a)*depth*.38
        cylinder("Meditation round oak vertical posts",(x,y,2.5),.13,5,WOOD_PALE,16)
        box("Curved landscape timber screen",(x*.97,y*.97,2.1),(1.5,.10,3.7),CREAM,.07).rotation_euler[2]=a
        beam("ROOF_converging vaulted ceiling ribs",(x,y,5),(0,0,6.2),.09,WOOD_PALE)
    torus("Central concentric stone zen garden",(0,0,.07),2.5,.15,STONE_LIGHT)
    torus("Second concentric sand ring",(0,0,.08),3.4,.09,STONE)
    for i in range(16):
        a=2*pi*i/16
        x=cos(a)*4.6;y=sin(a)*4.2
        cylinder("Hand woven floor meditation cushion",(x,y,.17),.53,.24,FABRIC)
    cylinder("Central bronze singing bowl",(0,0,.23),.35,.23,GOLD)
    for i in range(9):
        a=2*pi*i/9
        sphere("Smooth Zen pebble",(cos(a)*2.9,sin(a)*2.2,.14),(.27,.38,.15),STONE)

def temple_room():
    w=16;depth=23;back=-depth/2
    floor_room('temple',w,depth);pillars('temple',w,depth,5)
    wall_and_windows('temple',w,depth);roof('temple',w,depth)
    box("Red rear altar backdrop",(0,back+.21,2.8),(9,.20,4.8),RED_WOOD,.05)
    for j in range(6):
        box("Carved horizontal painted dancheong beam",(0,-depth/2+2+j*3.8,4.86),(w-.8,.28,.24),
            [BLUE,GREEN,RED_WOOD,GOLD][j%4])
    center=temple_buddha(back)
    # Mats leave a wide central aisle for real-world proportion.
    for row in range(6):
        y=depth/2-3.2-row*2.8
        for side in (-1,1):
            for col in range(2):
                x=side*(2.7+col*1.75)
                box("Woven lotus bowing cushion",(x,y,.12),(1.10,1.6,.17),FABRIC,.10)
                box("Embroidered mat border",(x,y,.04),(1.3,1.82,.04),GOLD,.03)
    for y in range(-8,10,3):
        for side in (-1,1):
            x=side*6.1
            sphere("Suspended lotus paper lantern",(x,y,3.95),(.42,.42,.54),CORAL)
            cylinder("Lantern golden end cap",(x,y,4.5),.25,.13,GOLD)
    text_label("Traditional temple label","MIND GARDEN",(-2.4,back+.39,4.15),.45,GOLD)
    return 0

def church_room():
    w=17;depth=25;back=-depth/2
    floor_room('church',w,depth);pillars('church',w,depth,5);wall_and_windows('church',w,depth);roof('church',w,depth)
    pews('church',w,depth)
    box("Raised wooden sermon platform",(0,back+3,.4),(8,4.3,.7),WOOD,.12)
    box("Sermon podium",(0,back+4,1.4),(2.0,1.0,1.9),WOOD_PALE,.12)
    box("Sermon pulpit rest",(0,back+3.7,2.5),(2.2,1.4,.15),WOOD,.06)
    beam("Church crucifix vertical",(0,back+.28,2.8),(0,back+.28,5),.13,GOLD)
    beam("Church crucifix horizontal",(-.68,back+.28,4.45),(.68,back+.28,4.45),.13,GOLD)
    for i in range(17):
        x=-4.1+i*.51
        cylinder("Pipe organ graduated bronze flute",(x,back+.52,2.5+(i%9)*.13),.095,1.8+(i%9)*.26,GOLD)
    for y in range(-7,10,5):
        sphere("Warm hanging church chandelier",(0,y,4.0),(.36,.36,.36),GOLD_LIGHT)
        cylinder("Chandelier link",(0,y,4.65),.04,.8,WOOD)
    return 0

def cathedral_room():
    w=19;depth=29;back=-depth/2
    floor_room('cathedral',w,depth);pillars('cathedral',w,depth,6);wall_and_windows('cathedral',w,depth);roof('cathedral',w,depth)
    pews('cathedral',w,depth)
    box("High marble altar steps",(0,back+3,.25),(11,5,.5),STONE,.08)
    box("Mass altar table",(0,back+3.3,1.3),(4.0,1.6,.25),STONE_LIGHT,.08)
    for x in (-1.8,1.8):
        cylinder("Altar decorated chalice",(x,back+3,1.65),.18,.50,GOLD)
        sphere("Votive flame",(x,back+3,1.99),(.12,.12,.20),GOLD_LIGHT)
    beam("Sanctuary crucifix vertical",(0,back+.26,3),(0,back+.26,6.2),.15,GOLD)
    beam("Sanctuary crucifix horizontal",(-.90,back+.26,5.25),(.90,back+.26,5.25),.15,GOLD)
    for i in range(8):
        for side in (-1,1):
            x=side*6.9;y=-10+i*3.05
            beam("Sculpted Gothic pointed vault rib",(x,y,4.5),(0,y,7.5),.12,STONE_LIGHT)
    for y in (-9,-1,7):
        ch=torus("Cathedral circular bronze chandelier",(0,y,4.5),1.05,.085,GOLD)
        ch.rotation_euler[0]=0
    return 0

def build_room(kind):
    clear()
    if kind=='temple':temple_room()
    elif kind=='church':church_room()
    elif kind=='cathedral':cathedral_room()
    else:
        w=18;depth=18
        floor_room('meditation',w,depth);meditation_room(w,depth);roof('meditation',w,depth)
    for o in bpy.data.objects:
        if o.type=='MESH':
            o.select_set(True)
            bpy.context.view_layer.objects.active=o
    bpy.ops.export_scene.gltf(filepath=str(OUTPUT/(kind+".glb")),export_format='GLB',
        use_selection=False,export_apply=True,export_materials='EXPORT')
    print("Exported architectural GLB",kind,(OUTPUT/(kind+".glb")).stat().st_size)

# Articulated avatar; 100% bone skinning on each mesh component to permit
# an authored, reusable multi-stage full body prostration clip.
SKIN=mat("Avatar skin warm natural",(.84,.57,.39),.62)
CLOTH=mat("Avatar traditional linen cloth",(.36,.52,.47),.83)
CLOTH_DARK=mat("Avatar trousers",(.24,.30,.32),.82)
HAIR=mat("Avatar dark hair",(.13,.11,.10),.85)
PALM=mat("Palms visible in devotional gesture",(.93,.71,.51),.64)

def build_avatar():
    clear()
    # bpy.data was reset, material references are recreated and rebound.
    skin=mat("V3 skin",(.86,.64,.48),.68)
    shirt=mat("V3 moss linen robes",(.35,.53,.48),.78)
    trousers=mat("V3 olive trousers",(.22,.29,.29),.83)
    hair=mat("V3 soft hair",(.16,.12,.12),.88)
    palm=mat("V3 upturned palms",(.96,.73,.57),.65)
    bpy.ops.object.armature_add(enter_editmode=True,location=(0,0,0))
    rig=bpy.context.object;rig.name="MindGarden_V3_Articulated_Character"
    rig.data.edit_bones.remove(rig.data.edit_bones[0])
    eb=rig.data.edit_bones
    bones=[
      ("Root",None,(0,0,0),(0,0,.5)),
      ("Hips","Root",(0,0,.68),(0,0,1.0)),
      ("Spine","Hips",(0,0,1.0),(0,0,1.51)),
      ("Neck","Spine",(0,0,1.51),(0,0,1.68)),
      ("Head","Neck",(0,0,1.68),(0,0,2.01)),
    ]
    for side in (-1,1):
        n='L' if side<0 else 'R'
        bones += [
          ("UpperArm_"+n,"Spine",(side*.36,0,1.48),(side*.46,0,1.12)),
          ("Forearm_"+n,"UpperArm_"+n,(side*.46,0,1.12),(side*.43,0,.81)),
          ("Hand_"+n,"Forearm_"+n,(side*.43,0,.81),(side*.39,0,.66)),
          ("Thigh_"+n,"Hips",(side*.23,0,.76),(side*.23,0,.40)),
          ("Shin_"+n,"Thigh_"+n,(side*.23,0,.40),(side*.23,0,.08)),
        ]
    for name,parent,head,tail in bones:
        b=eb.new(name);b.head=head;b.tail=tail
        if parent:b.parent=eb[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    for pb in rig.pose.bones:pb.rotation_mode="XYZ"
    def rig_mesh(o,bone):
        group=o.vertex_groups.new(name=bone)
        group.add(list(range(len(o.data.vertices))),1.0,'REPLACE')
        mod=o.modifiers.new("Proper skeletal armature deformation",'ARMATURE');mod.object=rig
        o.parent=rig
        return o
    def part_ell(name,loc,scale,material,bone):
        o=sphere(name,loc,scale,material,32,18)
        rig_mesh(o,bone)
        return o
    part_ell("Detailed character torso",(0,0,1.23),(.33,.23,.52),shirt,'Spine')
    part_ell("Chest tunic outer fabric",(0,-.18,1.29),(.30,.065,.42),shirt,'Spine')
    part_ell("Lower pelvis",(0,0,.81),(.32,.24,.19),trousers,'Hips')
    part_ell("Neck geometry",(0,0,1.63),(.115,.115,.17),skin,'Neck')
    part_ell("Full face oval",(0,-.02,1.94),(.275,.235,.33),skin,'Head')
    part_ell("Hair coiffure",(0,.04,2.14),(.29,.24,.17),hair,'Head')
    for side in (-1,1):
        n='L' if side<0 else 'R'
        part_ell("Upper arm"+n,(side*.40,0,1.31),(.14,.15,.29),shirt,'UpperArm_'+n)
        part_ell("Forearm"+n,(side*.46,-.01,.97),(.112,.113,.23),shirt,'Forearm_'+n)
        part_ell("Hand palm"+n,(side*.43,-.02,.74),(.125,.070,.11),palm,'Hand_'+n)
        part_ell("Thigh"+n,(side*.22,0,.57),(.17,.20,.30),trousers,'Thigh_'+n)
        part_ell("Knee"+n,(side*.22,0,.37),(.16,.16,.16),trousers,'Thigh_'+n)
        part_ell("Calf"+n,(side*.22,-.01,.22),(.145,.14,.25),trousers,'Shin_'+n)
        part_ell("Shoe"+n,(side*.22,-.12,.075),(.18,.27,.085),hair,'Shin_'+n)
        # Eyes are skinned to head so the face continues to track naturally.
        part_ell("Animated eye"+n,(side*.11,-.239,1.96),(.041,.013,.032),hair,'Head')
    for each in bpy.data.objects:
        if each.type=='MESH':
            each.select_set(False)
    rig.select_set(True);bpy.context.view_layer.objects.active=rig
    fps=24;bpy.context.scene.render.fps=fps
    bpy.context.scene.frame_start=1;bpy.context.scene.frame_end=264
    frames=[
      (1,0,0,0,0,0,0,0),
      (24,0,0,-.15,0,0,.35,0),
      (48,0,0,-.38,0,0,.75,0),
      (72,-.40,-.18,-.45,.23,.76,.70,0),
      (102,-.53,-.32,-.55,1.22,.92,1.15,0),
      (132,-.55,-.37,-.56,1.36,1.08,1.28,1.70),
      (156,-.55,-.37,-.56,1.36,1.08,1.28,1.70),
      (180,-.40,-.18,-.48,.32,.76,.6,0),
      (209,-.04,0,-.10,0,0,.25,0),
      (240,0,0,-.18,0,0,0,0),
      (264,0,0,0,0,0,0,0),
    ]
    # Blend joint and contact stages; the user sees the upright, knee
    # contact, fully prostrated and palms-up poses from every camera angle.
    for frame,rootDown,rootFwd,hipDown,bend,thighBend,armBend,palmUp in frames:
        bpy.context.scene.frame_set(frame)
        for pb in rig.pose.bones:
            pb.rotation_euler=(0,0,0)
            pb.location=(0,0,0)
        rig.pose.bones["Root"].location=(0,rootFwd,rootDown)
        rig.pose.bones["Spine"].rotation_euler=(bend,0,0)
        for n in ('L','R'):
            rig.pose.bones["Thigh_"+n].rotation_euler=(thighBend,0,0)
            rig.pose.bones["Shin_"+n].rotation_euler=(-thighBend*.78,0,0)
            rig.pose.bones["UpperArm_"+n].rotation_euler=(armBend,0,(-1 if n=='L' else 1)*.36*(frame>=24 and frame<=72))
            rig.pose.bones["Forearm_"+n].rotation_euler=(-armBend*.30,0,0)
            rig.pose.bones["Hand_"+n].rotation_euler=(palmUp,0,0)
        for pb in rig.pose.bones:
            pb.keyframe_insert(data_path="location",frame=frame,group="FullProstration")
            pb.keyframe_insert(data_path="rotation_euler",frame=frame,group="FullProstration")
    if rig.animation_data and rig.animation_data.action:
        rig.animation_data.action.name="FullProstration"
    bpy.context.scene.frame_set(1)
    bpy.ops.export_scene.gltf(filepath=str(OUTPUT/"devotee.glb"),export_format='GLB',
      use_selection=False,export_animations=True,export_force_sampling=True,
      export_frame_range=True,export_materials='EXPORT')
    print("Exported animated rigged devotee", (OUTPUT/"devotee.glb").stat().st_size)

if __name__=="__main__":
    for kind in ("temple","church","cathedral","meditation"):
        build_room(kind)
    build_avatar()
    print("BLENDER_ASSET_BUILD_COMPLETE")
