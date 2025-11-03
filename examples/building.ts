import { Main, PerspectiveCameraAuto } from '@three.ez/main';
import {
  AmbientLight,
  Box3,
  DirectionalLight,
  Fog,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Scene,
  Vector3
} from 'three';
import { GUI } from 'three/examples/jsm/libs/lil-gui.module.min.js';
import { GLTF, GLTFLoader, OrbitControls } from 'three/examples/jsm/Addons.js';

// 初始化主应用
const main = new Main();
const camera = new PerspectiveCameraAuto(50, 0.1, 2000);
const scene = new Scene();
scene.fog = new Fog(0x87ceeb, 1000, 5000); // 最小化雾效

// 创建视图
main.createView({ scene, camera, enabled: false, backgroundColor: 0x87ceeb });

// 添加控制器
const controls = new OrbitControls(camera, main.renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.minDistance = 10;
controls.maxDistance = 500;
controls.maxPolarAngle = Math.PI / 2.1; // 限制垂直旋转角度

// 添加灯光
const ambientLight = new AmbientLight(0xffffff, 0.6);
const directionalLight = new DirectionalLight(0xffffff, 0.8);
directionalLight.position.set(50, 100, 50);
directionalLight.castShadow = true;
directionalLight.shadow.mapSize.set(2048, 2048);
directionalLight.shadow.camera.left = -100;
directionalLight.shadow.camera.right = 100;
directionalLight.shadow.camera.top = 100;
directionalLight.shadow.camera.bottom = -100;
directionalLight.shadow.camera.near = 0.1;
directionalLight.shadow.camera.far = 500;
directionalLight.shadow.camera.updateProjectionMatrix();

scene.add(ambientLight, directionalLight, directionalLight.target);

// 加载建筑模型 - 使用 GLTFLoader 直接加载
console.log('Loading building.glb...');

const loader = new GLTFLoader();
// 设置纹理路径为 models 目录（在 public 目录下）
// 这样 GLTF 文件中引用的纹理文件会从 models/ 目录加载
loader.setPath('models/');

const buildingGLTF = await new Promise<GLTF>((resolve, reject) => {
  // building.glb 在 public 目录根目录，纹理在 public/models 目录
  loader.load(
    'building.glb', // 模型文件在 public 根目录
    (gltf) => {
      console.log('Building model loaded successfully');
      resolve(gltf);
    },
    (progress) => {
      // 加载进度（可选）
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

// 提取模型并准备添加到场景
const buildingRoot = buildingGLTF.scene;

// 计算整体包围盒用于对齐与定位
buildingRoot.updateMatrixWorld(true);
const buildingBox = new Box3().setFromObject(buildingRoot);

if (buildingBox.isEmpty()) {
  console.error('Building model has empty bounding box');
} else {
  const size = new Vector3();
  const center = new Vector3();
  buildingBox.getSize(size);
  buildingBox.getCenter(center);

  console.log(`Building size: ${size.x.toFixed(2)} x ${size.y.toFixed(2)} x ${size.z.toFixed(2)}`);

  // 将建筑移动到世界原点，并让底部落在 y=0 平面上
  const bottomOffset = buildingBox.min.y - center.y;
  buildingRoot.position.set(-center.x, -center.y - bottomOffset, -center.z);

  // 开启阴影
  buildingRoot.traverse((child) => {
    if (child instanceof Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });

  scene.add(buildingRoot);

  // 根据建筑大小布置相机
  const maxDimension = Math.max(size.x, size.y, size.z);
  const viewDistance = maxDimension * 1.6;
  camera.position.set(viewDistance, viewDistance * 0.7, viewDistance);
  controls.target.set(0, size.y * 0.5, 0);
  controls.update();

  // 添加地面
  const groundSize = Math.max(size.x, size.z) * 1.5;
  const ground = new Mesh(
    new PlaneGeometry(groundSize, groundSize, 1, 1),
    new MeshStandardMaterial({
      color: 0x7a8a7a,
      roughness: 0.8,
      metalness: 0.1
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  ground.receiveShadow = true;
  scene.add(ground);

  // GUI 控制面板
  const gui = new GUI();
  const cameraFolder = gui.addFolder('Camera');
  cameraFolder.add(camera.position, 'x', -1000, 1000, 10).name('Position X');
  cameraFolder.add(camera.position, 'y', 0, 1000, 10).name('Position Y');
  cameraFolder.add(camera.position, 'z', -1000, 1000, 10).name('Position Z');

  const lightFolder = gui.addFolder('Lighting');
  lightFolder.add(ambientLight, 'intensity', 0, 2, 0.1).name('Ambient Intensity');
  lightFolder.add(directionalLight, 'intensity', 0, 2, 0.1).name('Directional Intensity');

  const buildingFolder = gui.addFolder('Building');
  buildingFolder.add(buildingRoot, 'visible').name('Toggle Visible');

  // 动画循环 - 更新控制器
  scene.on('animate', () => {
    controls.update();
  });

  console.log('Building added to scene');
}
