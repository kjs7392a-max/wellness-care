/**
 * 마음정원 마을 V2: 이용자가 아닌 데모 주민 NPC.
 * 서버 연결/프로필/개인정보 없이 정해진 산책길에서만 움직인다.
 * 실시간 접속자와 혼동되지 않도록 정식 사용 전 NPC 표식이 필요하다.
 */
import * as THREE from "three";
import { Chibi } from "../wellness/walk/walk-chibi";
import { avatarOf, type AvatarId } from "../wellness/space-avatars";
import { NODES, floorHeight, type Point } from "./navigation";
import { koreanSeason } from "./garden-seasons";
import { wearGardenWinterClothes } from "./garden-winter-clothes";

type Resident = {
  model: Chibi;
  root: THREE.Group;
  waypoints: Point[];
  segment: number;
  fraction: number;
  pause: number;
  speed: number;
  resting: boolean;
};

const routes: readonly (readonly string[])[] = [
  ["entry", "plaza", "temple-turn", "temple-turn", "plaza"],
  ["church-turn", "plaza", "entry", "plaza", "church-turn"],
  ["cathedral-turn", "plaza", "meditation-turn", "plaza"],
  ["meditation-turn", "plaza", "entry", "plaza", "meditation-turn"],
  ["plaza", "temple-turn", "plaza", "cathedral-turn", "plaza"],
  ["church-turn", "plaza", "meditation-turn", "plaza", "church-turn"],
  ["entry", "plaza", "cathedral-turn", "plaza", "entry"],
  ["temple-turn", "plaza", "church-turn", "plaza", "temple-turn"],
];
const people: AvatarId[] = ["haneul", "bada", "saebyeok", "sol", "noeul", "baram", "sol", "bada"];

export function createGardenResidents(scene: THREE.Scene, villageScale = 1, villageHeightScale = 1) {
  const residents: Resident[] = [];
  const shared = new THREE.Group();
  scene.add(shared);
  const winter = koreanSeason() === "winter";
  const outerwearDisposers: (()=>void)[] = [];

  for (let index = 0; index < routes.length; index++) {
    const def = avatarOf(people[index]);
    if (!def) continue;
    const model = new Chibi(def.id, def);
    if(winter)outerwearDisposers.push(wearGardenWinterClothes(model,index));
    const root = new THREE.Group();
    root.scale.setScalar((0.72 + (index % 3) * 0.045) * 1.3 * 1.3);
    root.add(model.root);
    shared.add(root);
    const waypoints = routes[index].map(key => NODES[key]).filter((p): p is Point => !!p);
    residents.push({
      model, root, waypoints,
      segment: index % (waypoints.length - 1),
      fraction: (index * 0.137) % 0.8,
      pause: index * 0.23,
      speed: 0.8 + (index % 4) * 0.13,
      resting: false,
    });
  }

  // 마을이 텅 빈 것처럼 보이지 않도록 몇몇 주민은 벤치 주변에 머문다.
  const restingSpots: {x:number;z:number;yaw:number;person:AvatarId}[] = [
    { x:-5.9,z:7.0,yaw:0.5,person:"sol" },
    { x:10.1,z:-5.0,yaw:-0.7,person:"baram" },
    { x:-14.9,z:-8.0,yaw:0.3,person:"saebyeok" },
  ];
  const restingPeople = restingSpots.map((spot) => {
    const def = avatarOf(spot.person)!;
    const model = new Chibi(def.id, def);
    if(winter)outerwearDisposers.push(wearGardenWinterClothes(model,restingSpots.indexOf(spot)+8));
    const root = new THREE.Group();
    root.scale.setScalar(.75 * 1.3 * 1.3);
    root.position.set(spot.x * villageScale, floorHeight(spot) * villageHeightScale + .1, spot.z * villageScale);
    root.rotation.y = spot.yaw;
    root.add(model.root);
    shared.add(root);
    model.pose.seated = true;
    model.pose.floor = false;
    return model;
  });

  function update(dt: number, player: Point) {
    for (const resting of restingPeople) resting.update(dt);
    for (const resident of residents) {
      if (resident.waypoints.length < 2) continue;
      const { waypoints } = resident;
      let a = waypoints[resident.segment], b = waypoints[resident.segment + 1];
      let dx = b.x - a.x, dz = b.z - a.z;
      let distance = Math.hypot(dx, dz) || 1;
      if (resident.pause > 0) {
        resident.pause -= dt;
        resident.model.pose.walking = false;
      } else {
        resident.fraction += (dt * resident.speed) / distance;
        if (resident.fraction >= 1) {
          resident.segment = (resident.segment + 1) % (waypoints.length - 1);
          resident.fraction = 0;
          resident.pause = resident.segment === 0 ? 0.8 + (resident.speed * 0.3) : 0.16;
          a = waypoints[resident.segment]; b = waypoints[resident.segment + 1];
          dx = b.x - a.x; dz = b.z - a.z; distance = Math.hypot(dx, dz) || 1;
        }
        resident.model.pose.walking = true;
      }
      const t = Math.max(0, Math.min(1, resident.fraction));
      const x = a.x + dx * t, z = a.z + dz * t;
      // Stay slightly to one side of the path and avoid overlapping the player's position.
      const side = residents.indexOf(resident) % 2 ? 0.48 : -0.48;
      const sideX = -dz / distance * side, sideZ = dx / distance * side;
      const px = x + sideX, pz = z + sideZ;
      const separation = Math.hypot(px - player.x, pz - player.z);
      const push = separation < 0.85 && separation > 0.01 ? (0.85 - separation) / separation : 0;
      const posX = px + (px - player.x) * push, posZ = pz + (pz - player.z) * push;
      resident.root.position.set(posX * villageScale, floorHeight({ x: posX, z: posZ }) * villageHeightScale + 0.02, posZ * villageScale);
      resident.root.rotation.y = Math.atan2(dx, dz);
      resident.model.pose.seated = false;
      resident.model.pose.floor = false;
      resident.model.pose.talking = false;
      resident.model.update(dt);
    }
  }
  return {
    update,
    dispose() {
      shared.removeFromParent();
      for(const disposeOutfit of outerwearDisposers)disposeOutfit();
      for (const resident of residents) resident.model.dispose();
      for (const resting of restingPeople) resting.dispose();
    },
    count: residents.length + restingPeople.length,
  };
}
