/**
 * AIOS Instanced Bundle Loader
 * 
 * 加载 AIOS gen-model 导出的 instanced-bundle 格式
 * 自动创建 InstancedMesh2 并应用 LOD
 */

import { Main, PerspectiveCameraAuto } from '@three.ez/main';
import {
  AmbientLight,
  Box3,
  BufferGeometry,
  Color,
  DirectionalLight,
  Fog,
  Material,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Scene,
  Vector3
} from 'three';
import { GUI } from 'three/examples/jsm/libs/lil-gui.module.min.js';
import { GLTFLoader, OrbitControls } from 'three/examples/jsm/Addons.js';
import { InstancedMesh2 } from '../src/index.js';

// ========== 类型定义 ==========

interface InstancedManifest {
  version: string;
  export_time: string;
  total_archetypes: number;
  total_instances: number;
  archetypes: ArchetypeInfo[];
}

interface ArchetypeInfo {
  id: string;
  noun: string;
  material: string;
  lod_levels: LodLevelInfo[];
  instances_url: string;
  instance_count: number;
}

interface LodLevelInfo {
  level: string;
  geometry_url: string;
  distance: number;
}

interface InstancesData {
  geo_hash: string;
  instances: InstanceInfo[];
}

interface InstanceInfo {
  refno: string;
  matrix: number[];
  color?: number[];
  name?: string;
}

// ========== 颜色方案 ==========

class ColorScheme {
  private colorMap: Map<string, Color> = new Map();

  // 预定义颜色（与 gen-model 的 ColorScheme 保持一致）
  private readonly PREDEFINED_COLORS: Record<string, number> = {
    PIPE: 0x808080,    // 灰色
    ELBO: 0x808080,
    TEE: 0x808080,
    REDU: 0x808080,
    FLANGE: 0xA0A0A0,
    VALVE: 0xFF6B6B,   // 红色系
    PUMP: 0x4ECDC4,    // 青色
    EQUIP: 0x95E1D3,
    TANK: 0xF38181,
    COLUMN: 0xAA96DA,
    TUBI: 0x808080,
  };

  getColorForType(noun: string): Color {
    const upperNoun = noun.toUpperCase();
    
    // 检查预定义颜色
    if (this.PREDEFINED_COLORS[upperNoun]) {
      return new Color(this.PREDEFINED_COLORS[upperNoun]);
    }

    // 生成哈希颜色
    if (!this.colorMap.has(upperNoun)) {
      this.colorMap.set(upperNoun, this.generateHashColor(upperNoun));
    }
    
    return this.colorMap.get(upperNoun)!;
  }

  private generateHashColor(str: string): Color {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    
    const h = (hash % 360 + 360) % 360;
    const s = 0.6;
    const l = 0.6;
    
    return new Color().setHSL(h / 360, s, l);
  }
}

// ========== 加载器 ==========

class AiosInstancedBundleLoader {
  private scene: Scene;
  private colorScheme: ColorScheme;
  private gltfLoader: GLTFLoader;
  private verbose: boolean;
  private instancedMeshes: Map<string, InstancedMesh2> = new Map();
  
  // 统计信息
  public stats = {
    totalArchetypes: 0,
    totalInstances: 0,
    loadedArchetypes: 0,
    loadedInstances: 0,
    totalTriangles: 0,
  };

  constructor(scene: Scene, verbose: boolean = false) {
    this.scene = scene;
    this.colorScheme = new ColorScheme();
    this.gltfLoader = new GLTFLoader();
    this.verbose = verbose;
  }

  /**
   * 加载 instanced bundle
   * @param manifestUrl manifest.json 的 URL（相对路径）
   * @param baseUrl 基础路径（用于解析相对路径）
   */
  async load(manifestUrl: string, baseUrl: string = ''): Promise<void> {
    if (this.verbose) {
      console.log('🚀 加载 Instanced Bundle...');
      console.log(`   Manifest URL: ${manifestUrl}`);
      console.log(`   Base URL: ${baseUrl}`);
    }

    // 加载 manifest
    const manifest = await this.loadManifest(manifestUrl);
    this.stats.totalArchetypes = manifest.total_archetypes;
    this.stats.totalInstances = manifest.total_instances;

    if (this.verbose) {
      console.log(`\n📦 Manifest 加载完成:`);
      console.log(`   - 版本: ${manifest.version}`);
      console.log(`   - 总 archetypes: ${manifest.total_archetypes}`);
      console.log(`   - 总实例: ${manifest.total_instances}`);
      console.log(`   - 导出时间: ${manifest.export_time}`);
    }

    // 加载每个 archetype
    for (const archetype of manifest.archetypes) {
      try {
        await this.loadArchetype(archetype, baseUrl);
        this.stats.loadedArchetypes++;
      } catch (error) {
        console.error(`❌ 加载 archetype ${archetype.id} 失败:`, error);
      }
    }

    if (this.verbose) {
      console.log(`\n✅ 加载完成！`);
      console.log(`   - 成功加载 ${this.stats.loadedArchetypes}/${this.stats.totalArchetypes} 个 archetypes`);
      console.log(`   - 成功加载 ${this.stats.loadedInstances}/${this.stats.totalInstances} 个实例`);
      console.log(`   - 总三角形数: ${this.stats.totalTriangles}`);
    }
  }

  private async loadManifest(url: string): Promise<InstancedManifest> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`加载 manifest 失败: ${response.statusText}`);
    }
    return await response.json();
  }

  private async loadArchetype(archetype: ArchetypeInfo, baseUrl: string): Promise<void> {
    if (this.verbose) {
      console.log(`\n📦 加载 archetype: ${archetype.id}`);
      console.log(`   - NOUN: ${archetype.noun}`);
      console.log(`   - 实例数: ${archetype.instance_count}`);
      console.log(`   - LOD 级别数: ${archetype.lod_levels.length}`);
    }

    // 加载 LOD0 几何体（基础几何）
    const lod0 = archetype.lod_levels[0];
    const lod0Url = baseUrl + lod0.geometry_url;
    
    if (this.verbose) {
      console.log(`   加载 LOD0: ${lod0Url}`);
    }

    const baseGltf = await this.gltfLoader.loadAsync(lod0Url);
    const baseGeometry = this.extractGeometry(baseGltf.scene);
    
    if (!baseGeometry) {
      console.warn(`   ⚠️  未找到几何体，跳过 archetype ${archetype.id}`);
      return;
    }

    // 创建材质
    const color = this.colorScheme.getColorForType(archetype.noun);
    const baseMaterial = new MeshStandardMaterial({
      color,
      metalness: 0.3,
      roughness: 0.7,
    });

    // 创建 InstancedMesh2
    const instancedMesh = new InstancedMesh2(
      baseGeometry,
      baseMaterial,
      {
        capacity: archetype.instance_count,
        createEntities: false,
      }
    );

    // 添加其他 LOD 级别
    for (let i = 1; i < archetype.lod_levels.length; i++) {
      const lodLevel = archetype.lod_levels[i];
      const lodUrl = baseUrl + lodLevel.geometry_url;

      if (this.verbose) {
        console.log(`   加载 LOD${i}: ${lodUrl} (距离: ${lodLevel.distance})`);
      }

      const lodGltf = await this.gltfLoader.loadAsync(lodUrl);
      const lodGeometry = this.extractGeometry(lodGltf.scene);

      if (lodGeometry) {
        instancedMesh.addLOD(lodGeometry, baseMaterial, lodLevel.distance);
      }
    }

    // 加载实例数据
    const instancesUrl = baseUrl + archetype.instances_url;
    if (this.verbose) {
      console.log(`   加载实例数据: ${instancesUrl}`);
    }

    const instancesData = await this.loadInstancesData(instancesUrl);

    // 添加实例
    instancedMesh.addInstances(instancesData.instances.length, (obj, index) => {
      const inst = instancesData.instances[index];
      const matrix = new Matrix4();
      matrix.fromArray(inst.matrix);
      obj.matrix.copy(matrix);

      // 应用颜色（如果有）
      if (inst.color) {
        obj.color = new Color().fromArray(inst.color);
      }
    });

    // 计算 BVH
    instancedMesh.computeBVH();

    // 添加到场景
    this.scene.add(instancedMesh);
    this.instancedMeshes.set(archetype.id, instancedMesh);

    // 更新统计
    this.stats.loadedInstances += instancesData.instances.length;
    
    // 计算三角形数
    if (baseGeometry.index) {
      this.stats.totalTriangles += (baseGeometry.index.count / 3) * instancesData.instances.length;
    }

    if (this.verbose) {
      console.log(`   ✅ 加载完成: ${instancesData.instances.length} 个实例`);
    }
  }

  private async loadInstancesData(url: string): Promise<InstancesData> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`加载实例数据失败: ${response.statusText}`);
    }
    return await response.json();
  }

  private extractGeometry(scene: any): BufferGeometry | null {
    let geometry: BufferGeometry | null = null;

    scene.traverse((child: any) => {
      if (child instanceof Mesh && child.geometry) {
        geometry = child.geometry;
      }
    });

    return geometry;
  }

  /**
   * 获取所有 InstancedMesh2 对象
   */
  getInstancedMeshes(): InstancedMesh2[] {
    return Array.from(this.instancedMeshes.values());
  }

  /**
   * 根据 refno 查找实例
   */
  findInstanceByRefno(refno: string): { mesh: InstancedMesh2; instanceId: number } | null {
    // TODO: 实现 refno -> instanceId 的映射
    return null;
  }
}

// ========== 示例应用 ==========

async function main() {
  // 初始化渲染器
  const main = new Main();
  main.renderer.shadowMap.enabled = true;

  const camera = new PerspectiveCameraAuto(50, 0.1, 5000);
  const scene = new Scene();
  scene.fog = new Fog(0x87ceeb, 500, 3000);

  // 创建视图
  main.createView({ scene, camera, enabled: false, backgroundColor: 0x87ceeb });

  // 添加控制器
  const controls = new OrbitControls(camera, main.renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.minDistance = 10;
  controls.maxDistance = 2000;

  // 添加灯光
  const ambientLight = new AmbientLight(0xffffff, 0.6);
  const directionalLight = new DirectionalLight(0xffffff, 0.8);
  directionalLight.position.set(100, 200, 100);
  directionalLight.castShadow = true;
  scene.add(ambientLight, directionalLight);

  // 创建加载器
  const loader = new AiosInstancedBundleLoader(scene, true);

  // 加载 bundle（根据实际路径调整）
  const manifestUrl = 'output/instanced-bundle/manifest.json';
  const baseUrl = 'output/instanced-bundle/';

  console.log('开始加载 AIOS Instanced Bundle...');
  
  try {
    await loader.load(manifestUrl, baseUrl);

    // 计算场景包围盒并设置相机
    const bbox = new Box3();
    loader.getInstancedMeshes().forEach(mesh => {
      if (mesh.boundingBox) {
        bbox.union(mesh.boundingBox);
      } else {
        mesh.computeBoundingBox();
        if (mesh.boundingBox) {
          bbox.union(mesh.boundingBox);
        }
      }
    });

    if (!bbox.isEmpty()) {
      const size = new Vector3();
      const center = new Vector3();
      bbox.getSize(size);
      bbox.getCenter(center);

      const maxDim = Math.max(size.x, size.y, size.z);
      const distance = maxDim * 2;

      camera.position.set(center.x + distance, center.y + distance * 0.7, center.z + distance);
      camera.lookAt(center);
      controls.target.copy(center);
      controls.update();

      console.log(`场景大小: ${size.x.toFixed(1)} x ${size.y.toFixed(1)} x ${size.z.toFixed(1)}`);
      console.log(`场景中心: ${center.x.toFixed(1)}, ${center.y.toFixed(1)}, ${center.z.toFixed(1)}`);
    }

    // 添加地面
    if (!bbox.isEmpty()) {
      const size = new Vector3();
      bbox.getSize(size);
      const groundSize = Math.max(size.x, size.z) * 2;
      const ground = new Mesh(
        new PlaneGeometry(groundSize, groundSize),
        new MeshStandardMaterial({ color: 0x7a8a7a, roughness: 0.9 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = bbox.min.y - 1;
      ground.receiveShadow = true;
      scene.add(ground);
    }

    // GUI 控制面板
    const gui = new GUI();
    
    // 统计信息
    const statsFolder = gui.addFolder('Statistics');
    statsFolder.add(loader.stats, 'loadedArchetypes').name('Archetypes').listen().disable();
    statsFolder.add(loader.stats, 'loadedInstances').name('Instances').listen().disable();
    statsFolder.add(loader.stats, 'totalTriangles').name('Triangles').listen().disable();

    // 相机控制
    const cameraFolder = gui.addFolder('Camera');
    cameraFolder.add(camera.position, 'x', -2000, 2000).name('Position X');
    cameraFolder.add(camera.position, 'y', 0, 2000).name('Position Y');
    cameraFolder.add(camera.position, 'z', -2000, 2000).name('Position Z');

  } catch (error) {
    console.error('❌ 加载失败:', error);
  }

  // 动画循环
  scene.on('animate', () => {
    controls.update();
  });
}

// 启动应用
main().catch(console.error);


