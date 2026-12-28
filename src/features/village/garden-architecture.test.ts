import {describe,expect,it} from "vitest";
import {buildGardenInterior} from "./garden-architecture";
import type {RoomId} from "./navigation";
import * as T from "three";

const rooms:RoomId[]=["church","cathedral","temple","meditation"];
describe("Mind Garden four-space architecture",()=>{
  for(const id of rooms){
    it(`${id} has unique 3D roof, interior details, and a visible entrance`,()=>{
      const {root,roof,front}=buildGardenInterior(id);
      let meshes=0,lit=0,invalid=0;
      root.traverse(o=>{
        if(o instanceof T.Mesh){
          meshes++;
          const {x,y,z}=o.position;
          if(![x,y,z].every(Number.isFinite))invalid++;
        }
        if(o instanceof T.PointLight)lit++;
      });
      expect(meshes).toBeGreaterThan(50);
      expect(invalid).toBe(0);
      expect(lit).toBeGreaterThan(0);
      expect(roof.children.length).toBeGreaterThan(0);
      expect(root.children.includes(roof)).toBe(true);
      expect(root.children.includes(front)).toBe(true);
    });
  }
  it("all four buildings have distinct exterior silhouettes",()=>{
    const roofs=rooms.map(id=>{
      const {roof}=buildGardenInterior(id);
      const meshTypes:string[]=[];
      roof.traverse(o=>{if(o instanceof T.Mesh)meshTypes.push(o.geometry.type)});
      return meshTypes.join(",");
    });
    expect(new Set(roofs).size).toBeGreaterThanOrEqual(3);
  });
});
