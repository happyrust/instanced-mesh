# FBX 文件加载支持分析

## 📋 结论

**✅ 可以加载 FBX 格式文件**

虽然项目中没有直接提供 FBX 加载器，但可以通过 Three.js 的 `FBXLoader` 加载 FBX 文件，然后将其转换为 `InstancedMesh2`。

## 🔍 技术分析

### 1. **项目现状**

- **没有内置 FBXLoader**：项目中只使用了 `GLTFLoader`
- **支持通用 Mesh**：`InstancedMesh2` 接受 `BufferGeometry` 和 `Material` 作为参数
- **转换工具**：提供了 `createInstancedMesh2From` 函数从现有 Mesh 创建 InstancedMesh2

### 2. **FBX 加载原理**

`InstancedMesh2` 的核心构造函数：

```typescript
constructor(
  geometry: BufferGeometry, 
  material: Material | Material[], 
  params?: InstancedMesh2Params
)
```

这意味着只要能够：
1. 加载 FBX 文件获取 `Mesh` 对象
2. 提取 `Mesh` 的 `geometry` 和 `material`
3. 就可以创建 `InstancedMesh2`

### 3. **代码证据**

从 `examples/trees.ts` 可以看到 GLTF 的加载方式：

```typescript
// 1. 加载 GLTF 文件
const treeGLTF = (await Asset.load<GLTF>(GLTFLoader, 'tree.glb'))
  .scene.children[0] as Mesh<BufferGeometry, MeshStandardMaterial>;

// 2. 从 GLTF 中提取 Mesh，创建 InstancedMesh2
const trees = new InstancedMesh2(
  treeGLTF.geometry,  // BufferGeometry
  treeGLTF.material,  // Material
  { capacity: count }
);
```

同样的模式可以应用于 FBX 文件。

## 📝 实现方法

### 方法一：直接使用 Geometry 和 Material

```typescript
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { InstancedMesh2 } from '@three.ez/instanced-mesh';
import { Mesh, BufferGeometry, Material } from 'three';

// 加载 FBX 文件
const loader = new FBXLoader();
loader.load('path/to/model.fbx', (fbxObject) => {
  // FBX 文件可能包含多个对象，需要遍历找到 Mesh
  fbxObject.traverse((child) => {
    if (child instanceof Mesh) {
      const mesh = child as Mesh<BufferGeometry, Material>;
      
      // 创建 InstancedMesh2
      const instancedMesh = new InstancedMesh2(
        mesh.geometry,
        mesh.material,
        { capacity: 1000 }
      );
      
      // 添加实例
      instancedMesh.addInstances(100, (obj, index) => {
        obj.position.set(
          Math.random() * 10 - 5,
          Math.random() * 10 - 5,
          Math.random() * 10 - 5
        );
      });
      
      scene.add(instancedMesh);
    }
  });
});
```

### 方法二：使用 createInstancedMesh2From（推荐）

```typescript
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { createInstancedMesh2From } from '@three.ez/instanced-mesh';
import { Mesh } from 'three';

const loader = new FBXLoader();
loader.load('path/to/model.fbx', (fbxObject) => {
  fbxObject.traverse((child) => {
    if (child instanceof Mesh) {
      // 直接转换 Mesh 为 InstancedMesh2
      const instancedMesh = createInstancedMesh2From(
        child,
        { capacity: 1000, createEntities: true }
      );
      
      // 添加实例
      instancedMesh.addInstances(100, (obj, index) => {
        obj.position.set(
          Math.random() * 10 - 5,
          Math.random() * 10 - 5,
          Math.random() * 10 - 5
        );
        obj.updateMatrix();
      });
      
      scene.add(instancedMesh);
    }
  });
});
```

### 方法三：处理包含骨骼动画的 FBX

如果 FBX 文件包含骨骼动画（SkinnedMesh），`createInstancedMesh2From` 会自动处理：

```typescript
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { createInstancedMesh2From } from '@three.ez/instanced-mesh';
import { SkinnedMesh, AnimationMixer } from 'three';

const loader = new FBXLoader();
loader.load('path/to/animated-model.fbx', (fbxObject) => {
  fbxObject.traverse((child) => {
    if (child instanceof SkinnedMesh) {
      // 自动处理骨骼动画
      const instancedMesh = createInstancedMesh2From(
        child,
        { capacity: 1000, createEntities: true }
      );
      
      // 如果 FBX 包含动画
      if (fbxObject.animations && fbxObject.animations.length > 0) {
        const mixer = new AnimationMixer(fbxObject);
        const action = mixer.clipAction(fbxObject.animations[0]);
        action.play();
        
        // 更新实例的骨骼
        instancedMesh.addInstances(100, (obj, index) => {
          obj.position.set(
            Math.random() * 10 - 5,
            0,
            Math.random() * 10 - 5
          );
          mixer.setTime(Math.random() * 5);
          obj.updateBones();
          obj.updateMatrix();
        });
      }
      
      scene.add(instancedMesh);
    }
  });
});
```

## 🔧 完整示例代码

### 示例：加载 FBX 并创建多个实例

```typescript
import { Scene, WebGLRenderer, PerspectiveCamera, DirectionalLight, AmbientLight } from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { InstancedMesh2 } from '@three.ez/instanced-mesh';

// 初始化场景
const scene = new Scene();
const camera = new PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

// 添加灯光
const ambientLight = new AmbientLight(0xffffff, 0.5);
const directionalLight = new DirectionalLight(0xffffff, 0.8);
directionalLight.position.set(5, 10, 5);
scene.add(ambientLight, directionalLight);

// 加载 FBX 文件
const loader = new FBXLoader();
loader.load(
  'path/to/your/model.fbx',
  (fbxObject) => {
    // 查找第一个 Mesh
    let mesh: Mesh | null = null;
    fbxObject.traverse((child) => {
      if (child instanceof Mesh && !mesh) {
        mesh = child;
      }
    });
    
    if (mesh) {
      // 创建 InstancedMesh2
      const instancedMesh = new InstancedMesh2(
        mesh.geometry,
        mesh.material,
        { 
          capacity: 1000,
          createEntities: true  // 启用 Object3D 风格的 API
        }
      );
      
      // 添加 100 个实例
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
    }
  },
  (progress) => {
    console.log('Loading progress:', (progress.loaded / progress.total) * 100 + '%');
  },
  (error) => {
    console.error('Error loading FBX:', error);
  }
);

// 添加控制器
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

// 渲染循环
function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();
```

## ⚠️ 注意事项

### 1. **FBX 文件结构**

FBX 文件可能包含：
- **多个 Mesh**：需要遍历 `fbxObject.traverse()` 找到所有 Mesh
- **嵌套结构**：FBX 通常是 `Group` 或 `Object3D`，包含子对象
- **材质数组**：如果 Mesh 使用多材质，需要处理 `Material[]`

### 2. **处理多 Mesh 情况**

```typescript
const meshes: Mesh[] = [];
fbxObject.traverse((child) => {
  if (child instanceof Mesh) {
    meshes.push(child);
  }
});

// 为每个 Mesh 创建 InstancedMesh2
meshes.forEach((mesh, index) => {
  const instancedMesh = new InstancedMesh2(
    mesh.geometry,
    mesh.material,
    { capacity: 1000 }
  );
  // ... 添加实例
  scene.add(instancedMesh);
});
```

### 3. **处理多材质**

```typescript
if (Array.isArray(mesh.material)) {
  // 多材质情况
  const instancedMesh = new InstancedMesh2(
    mesh.geometry,
    mesh.material,  // Material[]
    { capacity: 1000 }
  );
} else {
  // 单材质情况
  const instancedMesh = new InstancedMesh2(
    mesh.geometry,
    mesh.material,  // Material
    { capacity: 1000 }
  );
}
```

### 4. **性能考虑**

- FBX 文件通常比 GLTF 大，加载时间可能更长
- 考虑使用 GLTF/GLB 格式以获得更好的性能
- 对于大量实例，建议使用 LOD 优化

## 📊 对比：FBX vs GLTF

| 特性 | FBX | GLTF/GLB |
|------|-----|----------|
| **文件大小** | 较大 | 较小（GLB 是二进制） |
| **加载速度** | 较慢 | 较快 |
| **动画支持** | ✅ 是 | ✅ 是 |
| **骨骼动画** | ✅ 是 | ✅ 是 |
| **材质** | ✅ 支持 | ✅ 支持 |
| **推荐用途** | 开发阶段 | 生产环境 |

## ✅ 总结

1. **✅ 完全支持**：可以通过 Three.js 的 `FBXLoader` 加载 FBX 文件
2. **✅ 简单转换**：使用 `createInstancedMesh2From` 或直接使用 `geometry` 和 `material`
3. **✅ 功能完整**：支持所有 InstancedMesh2 的特性（LOD、BVH、骨骼动画等）
4. **⚠️ 注意事项**：需要处理 FBX 的嵌套结构和多 Mesh 情况

**推荐工作流程**：
1. 开发阶段使用 FBX（便于编辑）
2. 转换为 GLTF/GLB 用于生产环境（更好的性能）
3. 使用 `InstancedMesh2` 创建大量实例











