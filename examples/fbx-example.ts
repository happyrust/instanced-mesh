/**
 * 示例：如何使用 FBXLoader 加载 FBX 文件并创建 InstancedMesh2
 * 
 * 使用说明：
 * 1. 确保已安装 three.js
 * 2. 将 FBX 文件放在 public 目录下
 * 3. 运行此示例
 */

import { Asset, Main, PerspectiveCameraAuto } from '@three.ez/main';
import { 
  AmbientLight, 
  DirectionalLight, 
  Mesh, 
  BufferGeometry, 
  Material,
  Scene 
} from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { InstancedMesh2, createInstancedMesh2From } from '../src/index.js';

// 初始化主应用
const main = new Main();
const camera = new PerspectiveCameraAuto(50, 0.1, 1000);
const scene = new Scene();

// 添加灯光
const ambientLight = new AmbientLight(0xffffff, 0.5);
const directionalLight = new DirectionalLight(0xffffff, 0.8);
directionalLight.position.set(5, 10, 5);
directionalLight.castShadow = true;
scene.add(ambientLight, directionalLight);

// 方法一：使用 createInstancedMesh2From（推荐）
async function loadFBXMethod1() {
  try {
    // 加载 FBX 文件
    const fbxObject = await Asset.load(FBXLoader, 'path/to/your/model.fbx');
    
    // 查找第一个 Mesh
    let mesh: Mesh | null = null;
    fbxObject.traverse((child) => {
      if (child instanceof Mesh && !mesh) {
        mesh = child;
      }
    });
    
    if (!mesh) {
      console.error('No Mesh found in FBX file');
      return;
    }
    
    // 使用 createInstancedMesh2From 转换
    const instancedMesh = createInstancedMesh2From(
      mesh,
      { 
        capacity: 1000,
        createEntities: true  // 启用 Object3D 风格的 API
      }
    );
    
    // 添加实例
    instancedMesh.addInstances(100, (obj, index) => {
      obj.position.set(
        (index % 10 - 5) * 2,
        0,
        Math.floor(index / 10 - 5) * 2
      );
      obj.rotation.y = Math.random() * Math.PI * 2;
      obj.scale.setScalar(0.5 + Math.random() * 0.5);
      obj.updateMatrix();
    });
    
    scene.add(instancedMesh);
    
    // 设置相机位置
    camera.position.set(0, 10, 20);
    camera.lookAt(0, 0, 0);
    
    console.log('FBX loaded successfully using Method 1');
  } catch (error) {
    console.error('Error loading FBX:', error);
  }
}

// 方法二：直接使用 geometry 和 material
async function loadFBXMethod2() {
  try {
    const fbxObject = await Asset.load(FBXLoader, 'path/to/your/model.fbx');
    
    const meshes: Mesh[] = [];
    fbxObject.traverse((child) => {
      if (child instanceof Mesh) {
        meshes.push(child);
      }
    });
    
    if (meshes.length === 0) {
      console.error('No Mesh found in FBX file');
      return;
    }
    
    // 为每个 Mesh 创建 InstancedMesh2
    meshes.forEach((mesh, meshIndex) => {
      const instancedMesh = new InstancedMesh2(
        mesh.geometry as BufferGeometry,
        mesh.material as Material | Material[],
        { capacity: 1000 }
      );
      
      // 添加实例
      instancedMesh.addInstances(50, (obj, index) => {
        obj.position.set(
          (index % 10 - 5) * 2 + meshIndex * 20,
          0,
          Math.floor(index / 10 - 5) * 2
        );
        obj.updateMatrix();
      });
      
      scene.add(instancedMesh);
    });
    
    console.log('FBX loaded successfully using Method 2');
  } catch (error) {
    console.error('Error loading FBX:', error);
  }
}

// 方法三：处理包含骨骼动画的 FBX
async function loadAnimatedFBX() {
  try {
    const fbxObject = await Asset.load(FBXLoader, 'path/to/animated-model.fbx');
    
    fbxObject.traverse((child) => {
      if (child instanceof Mesh && (child as any).isSkinnedMesh) {
        // 处理骨骼动画
        const skinnedMesh = child as any;
        
        const instancedMesh = createInstancedMesh2From(
          skinnedMesh,
          { 
            capacity: 1000,
            createEntities: true
          }
        );
        
        // 如果 FBX 包含动画
        if (fbxObject.animations && fbxObject.animations.length > 0) {
          // 注意：InstancedMesh2 的骨骼动画需要手动管理
          // 参考 examples/skeleton.ts 中的实现
        }
        
        // 添加实例
        instancedMesh.addInstances(100, (obj, index) => {
          obj.position.set(
            (index % 10 - 5) * 2,
            0,
            Math.floor(index / 10 - 5) * 2
          );
          obj.updateMatrix();
        });
        
        scene.add(instancedMesh);
      }
    });
    
    console.log('Animated FBX loaded successfully');
  } catch (error) {
    console.error('Error loading animated FBX:', error);
  }
}

// 创建视图
main.createView({ scene, camera });

// 添加控制器
const controls = new OrbitControls(camera, main.renderer.domElement);
controls.enableDamping = true;

// 选择要使用的方法（取消注释其中一个）
// loadFBXMethod1();
// loadFBXMethod2();
// loadAnimatedFBX();

export { loadFBXMethod1, loadFBXMethod2, loadAnimatedFBX };











