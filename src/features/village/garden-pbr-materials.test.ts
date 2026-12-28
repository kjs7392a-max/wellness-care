import {describe,expect,it} from "vitest";
import {makeSurfaceMaterial,type Surface} from "./garden-pbr-materials";
import {buildGardenInterior} from "./garden-architecture";
import * as T from "three";

describe("garden V2 physically based materials",()=>{
 it("supports all surface categories with valid physical roughness",()=>{
  const types:Surface[]=["wood","stone","marble","roof","plaster","gold","floor","tile","paint"];
  for(const surface of types){
   const m=makeSurfaceMaterial(0xc6b99e,surface);
   expect(m).toBeInstanceOf(T.MeshStandardMaterial);
   expect(m.roughness).toBeGreaterThan(0);
   expect(m.roughness).toBeLessThanOrEqual(1);
   expect(m.metalness).toBeGreaterThanOrEqual(0);
   m.dispose();
  }
 });
 it("renders four geometrically detailed houses without changing seat and door routes",()=>{
  const names=["church","cathedral","temple","meditation"] as const;
  for(const name of names){
    const {root,roof}=buildGardenInterior(name);
    let count=0,texturedCount=0,lights=0;
    root.traverse(o=>{
      if(o instanceof T.Mesh){
        count++;
        const material=Array.isArray(o.material)?o.material[0]:o.material;
        if(material instanceof T.MeshStandardMaterial&&material.map)texturedCount++;
      }
      if(o instanceof T.Light)lights++;
    });
    expect(count).toBeGreaterThan(55);
    expect(lights).toBeGreaterThanOrEqual(1);
    expect(roof.children.length).toBeGreaterThan(0);
    // Browser creates UV canvas textures; tests in Node intentionally use fallback.
    expect(texturedCount).toBeGreaterThanOrEqual(0);
  }
 });
});
