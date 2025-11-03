import { Main, PerspectiveCameraAuto } from '@three.ez/main';
import {
  AmbientLight,
  Box3,
  BufferGeometry,
  CylinderGeometry,
  DirectionalLight,
  Fog,
  Material,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Scene,
  Vector3
} from 'three';
import { GUI } from 'three/examples/jsm/libs/lil-gui.module.min.js';
import { GLTF, GLTFLoader, OrbitControls } from 'three/examples/jsm/Addons.js';
import { InstancedMesh2 } from '../src/index.js';

// 配置参数
const config = {
  cylinderCount: 10000, // 圆柱体数量
  minCylinderCount: 100,
  maxCylinderCount: 100000,
  cylinderHeight: 2,
  cylinderRadius: 0.5,
  // LOD 距离配置
  lodDistance1: 50,
  lodDistance2: 100,
  lodDistance3: 200
};

// 初始化主应用
const main = new Main();
main.renderer.shadowMap.enabled = true;

const camera = new PerspectiveCameraAuto(50, 0.1, 3000);
const scene = new Scene();
scene.fog = new Fog(0x87ceeb, 200, 1000);

// 创建视图
main.createView({ scene, camera, enabled: false, backgroundColor: 0x87ceeb });

// 添加控制器
const controls = new OrbitControls(camera, main.renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.minDistance = 10;
controls.maxDistance = 800;
controls.maxPolarAngle = Math.PI / 2.1;

// 添加灯光
const ambientLight = new AmbientLight(0xffffff, 0.6);
const directionalLight = new DirectionalLight(0xffffff, 0.8);
directionalLight.position.set(100, 200, 100);
directionalLight.castShadow = true;
directionalLight.shadow.mapSize.set(2048, 2048);
directionalLight.shadow.camera.left = -200;
directionalLight.shadow.camera.right = 200;
directionalLight.shadow.camera.top = 200;
directionalLight.shadow.camera.bottom = -200;
directionalLight.shadow.camera.near = 0.1;
directionalLight.shadow.camera.far = 1000;
scene.add(ambientLight, directionalLight);

// 加载建筑模型
console.log('Loading building.glb...');
const loader = new GLTFLoader();
loader.setPath('models/');

const buildingGLTF = await new Promise<GLTF>((resolve, reject) => {
  loader.load(
    'building.glb',
    (gltf) => {
      console.log('Building model loaded successfully');
      resolve(gltf);
    },
    (progress) => {
      if (progress.total > 0) {
        const percent = (progress.loaded / progress.total) * 100;
        if (percent % 25 === 0 || percent === 100) {
          console.log(`Loading progress: ${percent.toFixed(0)}%`);
        }
      }
    },
    (error) => {
      console.error('Error loading building model:', error);
      reject(error);
    }
  );
});

// 提取建筑模型的包围盒
const buildingGroup = buildingGLTF.scene;
const buildingBBox = new Box3().setFromObject(buildingGroup);
const buildingSize = new Vector3();
buildingBBox.getSize(buildingSize);
const buildingCenter = new Vector3();
buildingBBox.getCenter(buildingCenter);

console.log(`Building bounding box size: ${buildingSize.x.toFixed(2)} x ${buildingSize.y.toFixed(2)} x ${buildingSize.z.toFixed(2)}`);
console.log(`Building center: ${buildingCenter.x.toFixed(2)}, ${buildingCenter.y.toFixed(2)}, ${buildingCenter.z.toFixed(2)}`);

// 将建筑添加到场景（缩放以适配场景）
const buildingScale = 1.0; // 建筑缩放
buildingGroup.scale.setScalar(buildingScale);
buildingGroup.position.copy(buildingCenter).multiplyScalar(-buildingScale); // 居中
scene.add(buildingGroup);

// 更新包围盒（应用缩放后）
buildingBBox.setFromObject(buildingGroup);
buildingBBox.getSize(buildingSize);
buildingBBox.getCenter(buildingCenter);

console.log(`Scaled building size: ${buildingSize.x.toFixed(2)} x ${buildingSize.y.toFixed(2)} x ${buildingSize.z.toFixed(2)}`);

// 创建圆柱体几何体 - 多个 LOD 级别
const cylinderGeoHigh = new CylinderGeometry(
  config.cylinderRadius,
  config.cylinderRadius,
  config.cylinderHeight,
  32, // 高细节：32 段
  1
);

const cylinderGeoMid = new CylinderGeometry(
  config.cylinderRadius,
  config.cylinderRadius,
  config.cylinderHeight,
  16, // 中细节：16 段
  1
);

const cylinderGeoLow = new CylinderGeometry(
  config.cylinderRadius,
  config.cylinderRadius,
  config.cylinderHeight,
  8, // 低细节：8 段
  1
);

const cylinderGeoVeryLow = new CylinderGeometry(
  config.cylinderRadius,
  config.cylinderRadius,
  config.cylinderHeight,
  4, // 极低细节：4 段
  1
);

// 创建不同颜色的材质用于区分 LOD 级别
const materialHigh = new MeshStandardMaterial({
  color: 0xff0000, // 红色 - LOD0 高细节
  roughness: 0.7,
  metalness: 0.3
});

const materialMid = new MeshStandardMaterial({
  color: 0xff9900, // 橙色 - LOD1 中细节
  roughness: 0.7,
  metalness: 0.3
});

const materialLow = new MeshStandardMaterial({
  color: 0xffff00, // 黄色 - LOD2 低细节
  roughness: 0.7,
  metalness: 0.3
});

const materialVeryLow = new MeshStandardMaterial({
  color: 0x00ff00, // 绿色 - LOD3 极低细节
  roughness: 0.7,
  metalness: 0.3
});

// 创建 InstancedMesh2 并添加 LOD
const cylinders = new InstancedMesh2(
  cylinderGeoHigh,
  materialHigh,
  {
    capacity: config.maxCylinderCount,
    createEntities: true,
    allowsEuler: true
  }
);

// 添加 LOD 级别，每个级别使用不同颜色
cylinders.addLOD(cylinderGeoMid, materialMid, config.lodDistance1);
cylinders.addLOD(cylinderGeoLow, materialLow, config.lodDistance2);
cylinders.addLOD(cylinderGeoVeryLow, materialVeryLow, config.lodDistance3);

cylinders.castShadow = true;
cylinders.receiveShadow = false;

// 禁用视锥剔除（调试模式）
cylinders.perObjectFrustumCulled = false;

// 添加初始实例的函数
function addCylinders(count: number): void {
  // 清除现有实例
  cylinders.clearInstances();

  console.log(`Adding ${count} cylinder instances inside building...`);

  // 在建筑包围盒内部添加圆柱体
  cylinders.addInstances(count, (obj, index) => {
    if (!obj) return;

    // 在建筑包围盒内随机分布（XYZ 都在包围盒范围内）
    const x = buildingBBox.min.x + Math.random() * buildingSize.x;
    const y = buildingBBox.min.y + Math.random() * buildingSize.y; // Y 在建筑内部
    const z = buildingBBox.min.z + Math.random() * buildingSize.z;

    obj.position.set(x, y, z);

    // 随机旋转
    obj.rotateY(Math.random() * Math.PI * 2);
    obj.rotateX(Math.random() * 0.2 - 0.1); // 轻微倾斜

    // 随机缩放
    const scale = 0.5 + Math.random() * 1.5;
    obj.scale.set(scale, scale, scale);

    // 不设置随机颜色，使用材质颜色来区分 LOD 级别
    // LOD0 = 红色, LOD1 = 橙色, LOD2 = 黄色, LOD3 = 绿色

    obj.updateMatrix();
  });

  console.log(`Added ${count} cylinders`);

  // 计算 BVH
  cylinders.computeBVH();
  console.log('BVH computed');
}

// 添加到场景
scene.add(cylinders);

// 添加初始数量的圆柱体
addCylinders(config.cylinderCount);

// 设置相机初始位置
const viewDistance = Math.max(buildingSize.x, buildingSize.y, buildingSize.z) * 2;
camera.position.set(viewDistance * 0.7, viewDistance * 0.5, viewDistance * 0.7);
camera.lookAt(buildingCenter.x, buildingCenter.y + buildingSize.y / 2, buildingCenter.z);
controls.target.copy(buildingCenter);
controls.target.y += buildingSize.y / 2;
controls.update();

console.log(`Camera position: ${camera.position.x.toFixed(1)}, ${camera.position.y.toFixed(1)}, ${camera.position.z.toFixed(1)}`);

// 添加地面
const groundSize = Math.max(buildingSize.x, buildingSize.z) * 3;
const ground = new Mesh(
  new PlaneGeometry(groundSize, groundSize, 20, 20),
  new MeshStandardMaterial({
    color: 0x7a8a7a,
    roughness: 0.9,
    metalness: 0.1
  })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = buildingBBox.min.y - 0.5;
ground.receiveShadow = true;
scene.add(ground);

// GUI 控制面板
const gui = new GUI();

// 圆柱体控制
const cylinderFolder = gui.addFolder('Cylinders');
cylinderFolder.add(cylinders, 'instancesCount').name('Total Count').listen().disable();
cylinderFolder.add(cylinders, 'count').name('Rendered').listen().disable();

cylinderFolder.add(config, 'cylinderCount', config.minCylinderCount, config.maxCylinderCount, 100)
  .name('Instance Count')
  .onChange((value: number) => {
    addCylinders(Math.floor(value));
  });

cylinderFolder.add(cylinders, 'perObjectFrustumCulled').name('Frustum Culling');
cylinderFolder.add(cylinders, 'sortObjects').name('Sort Objects');
cylinderFolder.add(cylinders, 'autoUpdateBVH').name('Auto Update BVH');

// LOD 控制
const lodFolder = gui.addFolder('LOD Settings');
lodFolder.add(config, 'lodDistance1', 10, 200, 5)
  .name('LOD1 Distance')
  .onChange((value: number) => {
    if (cylinders.LODinfo) {
      cylinders.LODinfo.render.levels[1].distance = value;
    }
  });

lodFolder.add(config, 'lodDistance2', 20, 400, 10)
  .name('LOD2 Distance')
  .onChange((value: number) => {
    if (cylinders.LODinfo) {
      cylinders.LODinfo.render.levels[2].distance = value;
    }
  });

lodFolder.add(config, 'lodDistance3', 50, 600, 10)
  .name('LOD3 Distance')
  .onChange((value: number) => {
    if (cylinders.LODinfo) {
      cylinders.LODinfo.render.levels[3].distance = value;
    }
  });

// 显示各 LOD 级别的渲染数量
if (cylinders.LODinfo) {
  const lod0Count = lodFolder.add(cylinders.LODinfo.render.levels[0].object, 'count')
    .name('LOD0 (High) Count')
    .listen()
    .disable();
  const lod1Count = lodFolder.add(cylinders.LODinfo.render.levels[1].object, 'count')
    .name('LOD1 (Mid) Count')
    .listen()
    .disable();
  const lod2Count = lodFolder.add(cylinders.LODinfo.render.levels[2].object, 'count')
    .name('LOD2 (Low) Count')
    .listen()
    .disable();
  const lod3Count = lodFolder.add(cylinders.LODinfo.render.levels[3].object, 'count')
    .name('LOD3 (VeryLow) Count')
    .listen()
    .disable();
}

// 相机控制
const cameraFolder = gui.addFolder('Camera');
cameraFolder.add(camera.position, 'x', -500, 500, 10).name('Position X');
cameraFolder.add(camera.position, 'y', 0, 500, 10).name('Position Y');
cameraFolder.add(camera.position, 'z', -500, 500, 10).name('Position Z');
cameraFolder.add(camera, 'far', 100, 3000, 100).name('Far Plane').onChange(() => {
  camera.updateProjectionMatrix();
});

// 灯光控制
const lightFolder = gui.addFolder('Lighting');
lightFolder.add(ambientLight, 'intensity', 0, 2, 0.1).name('Ambient Intensity');
lightFolder.add(directionalLight, 'intensity', 0, 2, 0.1).name('Directional Intensity');

// 性能统计
const statsFolder = gui.addFolder('Performance Stats');
const stats = {
  fps: 0,
  frameTime: 0,
  triangles: 0
};

statsFolder.add(stats, 'fps').name('FPS').listen().disable();
statsFolder.add(stats, 'frameTime').name('Frame Time (ms)').listen().disable();
statsFolder.add(stats, 'triangles').name('Triangles').listen().disable();

// 动画循环 - 更新控制器和统计
let lastTime = performance.now();
let frames = 0;
let fpsUpdateTime = 0;

scene.on('animate', (e) => {
  controls.update();

  // 更新性能统计
  const currentTime = performance.now();
  const deltaTime = currentTime - lastTime;
  lastTime = currentTime;

  frames++;
  fpsUpdateTime += deltaTime;

  if (fpsUpdateTime >= 1000) { // 每秒更新一次
    stats.fps = Math.round(frames * 1000 / fpsUpdateTime);
    stats.frameTime = (fpsUpdateTime / frames).toFixed(2) as any;
    frames = 0;
    fpsUpdateTime = 0;
  }

  // 计算三角形数（近似）
  const geo = cylinderGeoHigh;
  if (geo.index) {
    stats.triangles = Math.floor((geo.index.count / 3) * cylinders.count);
  } else if (geo.attributes.position) {
    stats.triangles = Math.floor((geo.attributes.position.count / 3) * cylinders.count);
  }
});

// 添加辅助功能
const actions = {
  regenerateCylinders: () => {
    addCylinders(config.cylinderCount);
  },
  toggleBuilding: () => {
    buildingGroup.visible = !buildingGroup.visible;
  },
  resetCamera: () => {
    camera.position.set(viewDistance * 0.7, viewDistance * 0.5, viewDistance * 0.7);
    camera.lookAt(buildingCenter.x, buildingCenter.y + buildingSize.y / 2, buildingCenter.z);
    controls.target.copy(buildingCenter);
    controls.target.y += buildingSize.y / 2;
    controls.update();
  }
};

const actionsFolder = gui.addFolder('Actions');
actionsFolder.add(actions, 'regenerateCylinders').name('🔄 Regenerate Cylinders');
actionsFolder.add(actions, 'toggleBuilding').name('👁️ Toggle Building');
actionsFolder.add(actions, 'resetCamera').name('📷 Reset Camera');

// 提示信息
console.log('');
console.log('=== Cylinder LOD Test ===');
console.log(`Building size: ${buildingSize.x.toFixed(1)} x ${buildingSize.y.toFixed(1)} x ${buildingSize.z.toFixed(1)}`);
console.log(`Initial cylinders: ${config.cylinderCount}`);
console.log('Controls:');
console.log('  - Mouse: Rotate, Zoom, Pan');
console.log('  - GUI: Adjust cylinder count, LOD distances');
console.log('  - Watch LOD counts change as you move camera');
console.log('========================');
