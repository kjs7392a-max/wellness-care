"""Minimal dependency-free binary GLB quality gate for Mind Garden V3.
Checks that Blender really exported reusable meshes and skeletal animation,
not a placeholder PNG or a static scripted pose.
Run: python3 tools/garden_v3/validate_glb.py
"""
import json,struct,sys
from pathlib import Path

ASSETS=Path("public/wellness/v3")
rooms=("temple","church","cathedral","meditation")
def metadata(name):
    file=ASSETS/(name+".glb")
    data=file.read_bytes()
    assert data[:4]==b'glTF',f"{name}: missing genuine GLB header"
    version,declared=struct.unpack_from("<II",data,4)
    assert version==2 and declared==len(data),(name,version,declared,len(data))
    json_size,chunk_type=struct.unpack_from("<II",data,12)
    assert chunk_type==0x4E4F534A,f"{name}: no glTF JSON chunk"
    document=json.loads(data[20:20+json_size])
    assert document.get("asset",{}).get("version")=="2.0"
    print(name,"bytes",len(data),"meshes",len(document.get("meshes",[])),
          "nodes",len(document.get("nodes",[])),
          "skins",len(document.get("skins",[])),
          "animations",len(document.get("animations",[])))
    return document

for room in rooms:
    data=metadata(room)
    assert len(data.get("meshes",[]))>40,f"{room}: architecture missing"
    names=" ".join(item.get("name","") for item in data.get("nodes",[]))
    assert "Ground" in names or "floor" in names.lower(),f"{room}: floor missing"
buddha=metadata("temple")
assert any("Buddha" in x.get("name","") for x in buddha.get("nodes",[])),"No visible named Buddha model"
character=metadata("devotee")
assert character.get("skins"),"Avatar is not rigged"
clips=character.get("animations",[])
assert any("FullProstration" in a.get("name","") for a in clips),"No professional full-body bowing clip"
assert max(len(x.get("channels",[])) for x in clips)>=30,"Too few animated body joints"
print("PASS: all four genuine GLBs, Buddha, skinning, and FullProstration clip verified")
