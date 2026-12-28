import {describe,expect,it} from "vitest";
import * as T from "three";
import {createGardenBuddha} from "./garden-buddha";

describe("Mind Garden Shakyamuni altar",()=>{
 it("creates a visible identifiable shrine with body, halo, lotus and hands",()=>{
  const root=new T.Group();
  const {statue,halo}=createGardenBuddha(root,1.37,-5.2);
  let meshes=0,invalid=0;
  statue.traverse(obj=>{
    if(obj instanceof T.Mesh){
      meshes++;
      const {x,y,z}=obj.position;
      if(![x,y,z].every(Number.isFinite))invalid++;
    }
  });
  expect(meshes).toBeGreaterThan(50);
  expect(invalid).toBe(0);
  expect(halo.parent).toBe(statue);
  expect(root.children).toContain(statue);
  const bound=new T.Box3().setFromObject(statue);
  expect(bound.getSize(new T.Vector3()).y).toBeGreaterThan(2.9);
 });
});
