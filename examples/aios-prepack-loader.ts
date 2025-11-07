/**
 * AIOS Instanced Prepack Bundle Loader
 * 
 * 加载 AIOS gen-model 导出的 instanced-prepack 格式
 * 格式: manifest.json + geometry_manifest.json + instances.json + geometry.glb
 */

import { Main, PerspectiveCameraAuto } from '@three.ez/main';
import {
  AmbientLight,
  Box3,
  BufferGeometry,
  Color,
  DirectionalLight,
  Fog,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Raycaster,
  Scene,
  Vector2,
  Vector3
} from 'three';
import { GUI } from 'three/examples/jsm/libs/lil-gui.module.min.js';
import { GLTFLoader, OrbitControls } from 'three/examples/jsm/Addons.js';
import { InstancedMesh2 } from '../src/index.js';

// ========== 类型定义 ==========

interface InstancedBundleManifest {
  version: string;
  generated_at: string;
  geometry_manifest: string;
  instance_manifest: string;
  geometry_asset: string | null;
  unit_conversion: string;
  stats: {
    refno_count: number;
    descendant_count: number;
    unique_geometries: number;
    component_instances: number;
    tubing_instances: number;
    total_instances: number;
    export_duration_ms: number;
  };
}

interface GeometryManifest {
  version: number;
  generated_at: string;
  geometries: GeometryEntry[];
}

interface GeometryEntry {
  geo_hash: string;
  asset: {
    file: string;
    mesh_index: number;
    node_index: number;
    node_name: string;
  };
  vertex_count: number;
  triangle_count: number;
  bounding_box: {
    min: [number, number, number];
    max: [number, number, number];
  } | null;
  bounding_sphere: {
    center: [number, number, number];
    radius: number;
  } | null;
  nouns: string[];
  lods: Array<{
    level: number;
    detail: string;
    triangle_count: number;
  }>;
}

interface InstanceManifest {
  version: number;
  generated_at: string;
  colors: number[][];  // 颜色调色板
  names: string[];     // 名称表
  components: ComponentInstances[];
  tubings: TubingInstance[];
}

interface ComponentInstances {
  refno: string;
  noun: string;
  name: string | null;
  instances: InstanceEntry[];
}

interface TubingInstance {
  refno: string;
  name: string;
  instances: InstanceEntry[];
}

interface InstanceEntry {
  geo_hash: string;
  matrix: number[]; // 16 elements
  geo_index: number;
  color_index: number;      // 颜色索引
  name_index: number;       // 名称索引
  site_name_index: number;  // SITE 名称索引
  uniforms: Record<string, any> | null;
}

// ========== 颜色方案 ==========

function getColorForNoun(noun: string): Color {
  const upperNoun = noun.toUpperCase();
  const colorMap: Record<string, number> = {
    'PIPE': 0x4080ff,
    'TUBI': 0x4080ff,
    'BRAN': 0xc261f0,
    'BRANCH': 0xc261f0,
    'EQUI': 0xf2c04d,
    'VALV': 0xffffff,
    'FLAN': 0xa6a6a6,
    'GASK': 0xa6a6a6,
    'TEE': 0xa6a6a6,
    'REDU': 0xa6a6a6,
    'STRU': 0xa6a6a6,
    'FRAME': 0xa6a6a6,
  };
  
  const hexColor = colorMap[upperNoun] || 0xd9d9d9;
  return new Color(hexColor);
}

// ========== 类型守卫 ==========

function isMultiDbManifest(manifest: InstancedBundleManifest): manifest is MultiDbManifest {
  return 'databases' in manifest;
}

function isSingleDbManifest(manifest: InstancedBundleManifest): manifest is SingleDbManifest {
  return 'instance_manifest' in manifest;
}

// ========== 加载器 ==========

class AiosInstancedPrepackLoader {
  private scene: Scene;
  private gltfLoader: GLTFLoader;
  public verbose: boolean;
  private instancedMeshes: Map<string, InstancedMesh2> = new Map();
  private instanceToDataMap: Map<InstancedMesh2, { geoHash: string, instances: InstanceEntry[] }> = new Map();
  // 映射：refno -> 该 refno 下的所有实例
  private componentInstancesMap: Map<string, { mesh: InstancedMesh2, instanceId: number, colorIndex: number }[]> = new Map();
  private unitConversionFactor: number = 1.0; // 从 manifest 中解析
  
  public stats = {
    uniqueGeometries: 0,
    totalInstances: 0,
    loadedGeometries: 0,
    loadedInstances: 0,
    totalTriangles: 0,
  };

  constructor(scene: Scene, verbose: boolean = false) {
    this.scene = scene;
    this.gltfLoader = new GLTFLoader();
    this.verbose = verbose;
  }

  /**
   * 加载 instanced prepack bundle
   * @param manifestUrl manifest.json 的 URL
   * @param baseUrl 基础路径（用于解析相对路径）
   */
  async load(manifestUrl: string, baseUrl: string = ''): Promise<void> {
    if (this.verbose) {
      console.log('🚀 加载 Instanced Prepack Bundle...');
      console.log(`   Manifest URL: ${manifestUrl}`);
      console.log(`   Base URL: ${baseUrl}`);
    }

    // 1. 加载 manifest
    const manifest = await this.loadManifest(manifestUrl);
    
    // 根据 manifest 类型提取统计信息
    if (isMultiDbManifest(manifest)) {
      this.stats.uniqueGeometries = manifest.total_unique_geometries;
      this.stats.totalInstances = manifest.total_instances;
    } else {
      this.stats.uniqueGeometries = manifest.stats.unique_geometries;
      this.stats.totalInstances = manifest.stats.total_instances;
    }

    // 解析单位转换因子
    // 格式: "mm -> dm (因子: 0.010000)" 或 "无转换 (mm)"
    const factorMatch = manifest.unit_conversion.match(/因子[:\s]+([0-9.]+)/);
    if (factorMatch) {
      this.unitConversionFactor = parseFloat(factorMatch[1]);
    } else if (manifest.unit_conversion.includes('无转换')) {
      // mm -> mm 的情况，因子为 1.0
      this.unitConversionFactor = 1.0;
    }

    if (this.verbose) {
      console.log(`\n📦 Manifest 加载完成:`);
      console.log(`   - 版本: ${manifest.version}`);
      console.log(`   - 格式: ${isMultiDbManifest(manifest) ? '多数据库' : '单数据库'}`);
      console.log(`   - 唯一几何体: ${this.stats.uniqueGeometries}`);
      console.log(`   - 总实例数: ${this.stats.totalInstances}`);
      if (isMultiDbManifest(manifest)) {
        console.log(`   - 数据库数: ${manifest.total_dbs}`);
        manifest.databases.forEach(db => {
          console.log(`     DB ${db.dbno}: ${db.component_count} 元件, ${db.tubing_count} 管道`);
        });
      } else {
        console.log(`   - 元件实例: ${manifest.stats.component_instances}`);
        console.log(`   - 管道实例: ${manifest.stats.tubing_instances}`);
      }
      console.log(`   - 单位转换: ${manifest.unit_conversion} (因子=${this.unitConversionFactor})`);
    }

    // 2. 加载几何库 GLB
    if (!manifest.geometry_asset) {
      throw new Error('manifest 中未指定 geometry_asset');
    }

    const geometryGlbUrl = baseUrl + manifest.geometry_asset;
    if (this.verbose) {
      console.log(`\n📦 加载几何库 GLB: ${geometryGlbUrl}`);
    }

    const geometryGltf = await this.gltfLoader.loadAsync(geometryGlbUrl);
    const geometryMap = this.extractGeometriesFromGLTF(geometryGltf.scene);

    if (this.verbose) {
      console.log(`   ✅ 从 GLB 中提取了 ${geometryMap.size} 个几何体`);
    }

    // 3. 加载几何清单
    const geometryManifestUrl = baseUrl + manifest.geometry_manifest;
    const geometryManifest = await this.loadGeometryManifest(geometryManifestUrl);
    this.geometryManifest = geometryManifest;

    if (this.verbose) {
      console.log(`\n📦 几何清单加载完成: ${geometryManifest.geometries.length} 个几何体`);
    }

    // 4. 加载实例清单（支持多数据库和单数据库格式）
    let instanceManifest: InstanceManifest;
    
    if (isMultiDbManifest(manifest)) {
      // 多数据库格式：加载第一个数据库（或合并所有数据库）
      // 目前简化处理，只加载第一个数据库
      if (manifest.databases.length === 0) {
        throw new Error('多数据库 manifest 中没有数据库定义');
      }
      const firstDb = manifest.databases[0];
      const instanceManifestUrl = baseUrl + firstDb.instance_file;
      instanceManifest = await this.loadInstanceManifest(instanceManifestUrl);
      
      if (this.verbose) {
        console.log(`\n📦 实例清单加载完成 (DB ${firstDb.dbno}):`);
      }
    } else {
      // 单数据库格式
      const instanceManifestUrl = baseUrl + manifest.instance_manifest;
      instanceManifest = await this.loadInstanceManifest(instanceManifestUrl);
      
      if (this.verbose) {
        console.log(`\n📦 实例清单加载完成:`);
      }
    }
    
    this.instanceManifest = instanceManifest;

    if (this.verbose) {
      console.log(`   - 元件组: ${instanceManifest.components.length}`);
      console.log(`   - 管道组: ${instanceManifest.tubings.length}`);
    }

    // 5. 按 geo_hash 分组实例
    const instancesByGeoHash = this.groupInstancesByGeoHash(instanceManifest);

    if (this.verbose) {
      console.log(`\n📊 按 geo_hash 分组:`);
      console.log(`   - 唯一 geo_hash: ${instancesByGeoHash.size}`);
    }

    // 6. 为每个 geo_hash 创建 InstancedMesh2
    for (const [geoHash, instances] of instancesByGeoHash) {
      const geometryEntry = geometryManifest.geometries.find(g => g.geo_hash === geoHash);
      if (!geometryEntry) {
        console.warn(`⚠️  未找到 geo_hash ${geoHash} 的几何体定义，跳过`);
        continue;
      }

      const geometry = geometryMap.get(geometryEntry.asset.mesh_index);
      if (!geometry) {
        console.warn(`⚠️  未找到 mesh_index ${geometryEntry.asset.mesh_index} 的几何体，跳过`);
        continue;
      }

      const mesh = await this.createInstancedMesh(geoHash, geometry, geometryEntry, instances);
      this.stats.loadedGeometries++;
      
      // 建立 refno 到实例的映射
      for (let i = 0; i < instances.length; i++) {
        const inst = instances[i];
        const refno = inst.uniforms?.refno;
        if (refno) {
          if (!this.componentInstancesMap.has(refno)) {
            this.componentInstancesMap.set(refno, []);
          }
          this.componentInstancesMap.get(refno)!.push({
            mesh,
            instanceId: i,
            colorIndex: inst.color_index
          });
        }
      }
    }

    if (this.verbose) {
      console.log(`\n✅ 加载完成！`);
      console.log(`   - 成功加载 ${this.stats.loadedGeometries}/${this.stats.uniqueGeometries} 个几何体`);
      console.log(`   - 成功加载 ${this.stats.loadedInstances}/${this.stats.totalInstances} 个实例`);
      console.log(`   - 总三角形数: ${this.stats.totalTriangles.toLocaleString()}`);
    }
  }

  private async loadManifest(url: string): Promise<InstancedBundleManifest> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`加载 manifest 失败: ${response.statusText}`);
    }
    return await response.json();
  }

  private async loadGeometryManifest(url: string): Promise<GeometryManifest> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`加载几何清单失败: ${response.statusText}`);
    }
    return await response.json();
  }

  private async loadInstanceManifest(url: string): Promise<InstanceManifest> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`加载实例清单失败: ${response.statusText}`);
    }
    return await response.json();
  }

  private extractGeometriesFromGLTF(scene: any): Map<number, BufferGeometry> {
    const geometryMap = new Map<number, BufferGeometry>();
    
    // GLB 中的 meshes 数组顺序对应 mesh_index
    // 我们需要按照 scene 中的节点顺序来提取
    const meshes: BufferGeometry[] = [];
    
    scene.traverse((child: any) => {
      if (child instanceof Mesh && child.geometry) {
        meshes.push(child.geometry);
      }
    });

    // 按照遍历顺序建立索引映射
    for (let i = 0; i < meshes.length; i++) {
      geometryMap.set(i, meshes[i]);
    }

    return geometryMap;
  }

  private groupInstancesByGeoHash(instanceManifest: InstanceManifest): Map<string, InstanceEntry[]> {
    const map = new Map<string, InstanceEntry[]>();

    // 处理元件实例
    for (const component of instanceManifest.components) {
      for (const instance of component.instances) {
        const list = map.get(instance.geo_hash) || [];
        list.push(instance);
        map.set(instance.geo_hash, list);
      }
    }

    // 处理管道实例
    for (const tubing of instanceManifest.tubings) {
      for (const instance of tubing.instances) {
        const list = map.get(instance.geo_hash) || [];
        list.push(instance);
        map.set(instance.geo_hash, list);
      }
    }

    return map;
  }

  private async createInstancedMesh(
    geoHash: string,
    geometry: BufferGeometry,
    geometryEntry: GeometryEntry,
    instances: InstanceEntry[]
  ): Promise<InstancedMesh2> {
    if (this.verbose) {
      console.log(`\n📦 创建 InstancedMesh2: geo_hash=${geoHash}`);
      console.log(`   - 几何体: ${geometryEntry.vertex_count} 顶点, ${geometryEntry.triangle_count} 三角形`);
      console.log(`   - 实例数: ${instances.length}`);
      console.log(`   - Nouns: ${geometryEntry.nouns.join(', ')}`);
    }

    // 选择主要 noun 来确定颜色
    const primaryNoun = geometryEntry.nouns[0] || 'UNKNOWN';
    // const color = getColorForNoun(primaryNoun);  // 不再使用，改用实例颜色

    // 创建材质 - 使用白色基础色，完全依赖实例颜色
    const material = new MeshStandardMaterial({
      color: 0xffffff,  // 白色基础，让实例颜色完全控制显示
      metalness: 0.3,
      roughness: 0.7,
    });

    // 创建 InstancedMesh2
    const instancedMesh = new InstancedMesh2(
      geometry,
      material,
      {
        capacity: instances.length,
        createEntities: false,
      }
    );

    // 添加实例（不使用回调，避免 updateMatrix 覆盖）
    instancedMesh.addInstances(instances.length);
    
    // 手动设置每个实例的矩阵和颜色
    const manifest = this.getInstanceManifest();
    const colorTable = manifest?.colors || [];
    
    for (let index = 0; index < instances.length; index++) {
      const instance = instances[index];
      const matrix = new Matrix4();
      matrix.fromArray(instance.matrix);
      
      // ⚠️ 修正矩阵编码问题：
      // 后端的 encode_matrix 函数错误地将旋转/缩放部分乘以了 scale_factor
      // 但几何体顶点已经转换过了，所以矩阵的旋转/缩放部分被错误地缩小了
      // 我们需要将前3列（旋转/缩放）除以 scale_factor 来修正，但保持第4列（平移）不变
      const correctionFactor = 1.0 / this.unitConversionFactor;
      const elements = matrix.elements;
      
      // 修正前3列（旋转/缩放部分）
      elements[0] *= correctionFactor;  // m11
      elements[1] *= correctionFactor;  // m21
      elements[2] *= correctionFactor;  // m31
      elements[4] *= correctionFactor;  // m12
      elements[5] *= correctionFactor;  // m22
      elements[6] *= correctionFactor;  // m32
      elements[8] *= correctionFactor;  // m13
      elements[9] *= correctionFactor;  // m23
      elements[10] *= correctionFactor; // m33
      // 第4列（平移）elements[12], [13], [14] 保持不变
      
      // 直接使用 setMatrixAt 设置矩阵（避免被 updateMatrix 覆盖）
      instancedMesh.setMatrixAt(index, matrix);

      // 应用颜色（从调色板获取）
      const colorIndex = instance.color_index;
      if (colorIndex !== undefined && colorIndex < colorTable.length) {
        const instanceColor = new Color().fromArray(colorTable[colorIndex]);
        instancedMesh.setColorAt?.(index, instanceColor);
      }
    }

    // 计算 BVH
    instancedMesh.computeBVH();

    // 添加到场景
    this.scene.add(instancedMesh);
    this.instancedMeshes.set(geoHash, instancedMesh);
    
    // 保存实例数据映射
    this.instanceToDataMap.set(instancedMesh, { geoHash, instances });

    // 更新统计
    this.stats.loadedInstances += instances.length;
    if (geometry.index) {
      this.stats.totalTriangles += Math.floor((geometry.index.count / 3) * instances.length);
    }

    if (this.verbose) {
      console.log(`   ✅ 创建完成: ${instances.length} 个实例`);
    }
    
    return instancedMesh;
  }
  
  // 获取实例所属的 refno
  getInstanceRefno(mesh: InstancedMesh2, instanceId: number): string | null {
    const data = this.instanceToDataMap.get(mesh);
    if (!data || instanceId >= data.instances.length) return null;
    return data.instances[instanceId].uniforms?.refno || null;
  }
  
  // 获取实例名称
  getInstanceName(mesh: InstancedMesh2, instanceId: number): string | null {
    const data = this.instanceToDataMap.get(mesh);
    if (!data || instanceId >= data.instances.length) return null;
    
    const manifest = this.getInstanceManifest();
    const nameIndex = data.instances[instanceId].name_index;
    if (manifest?.names && nameIndex !== undefined && nameIndex < manifest.names.length) {
      return manifest.names[nameIndex];
    }
    return null;
  }
  
  // 获取整个 component 的所有实例
  getComponentInstances(refno: string) {
    return this.componentInstancesMap.get(refno) || [];
  }

  getInstancedMeshes(): InstancedMesh2[] {
    return Array.from(this.instancedMeshes.values());
  }

  // 获取加载的数据（用于计算包围盒等）
  private geometryManifest: GeometryManifest | null = null;
  private instanceManifest: InstanceManifest | null = null;

  getGeometryManifest(): GeometryManifest | null {
    return this.geometryManifest;
  }

  getInstanceManifest(): InstanceManifest | null {
    return this.instanceManifest;
  }
}

// ========== 示例应用 ==========

async function main() {
  // 获取 DOM 元素
  const loadingEl = document.getElementById('loading');
  const loadingStatus = document.getElementById('loading-status');
  const infoEl = document.getElementById('info');

  // 初始化渲染器
  const main = new Main();
  main.renderer.shadowMap.enabled = true;

  const camera = new PerspectiveCameraAuto(50, 0.1, 100000);
  const scene = new Scene();
  // scene.fog = new Fog(0x87ceeb, 500, 3000);  // 已禁用雾效果

  // 创建视图
  main.createView({ scene, camera, enabled: false, backgroundColor: 0x87ceeb });

  // 添加控制器
  const controls = new OrbitControls(camera, main.renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.minDistance = 1;       // 允许靠近观察
  controls.maxDistance = 100000;  // 允许远距离观察（适应大场景）

  // 添加灯光
  const ambientLight = new AmbientLight(0xffffff, 0.6);
  const directionalLight = new DirectionalLight(0xffffff, 0.8);
  directionalLight.position.set(10000, 20000, 10000);
  directionalLight.castShadow = true;
  directionalLight.shadow.mapSize.set(2048, 2048);
  directionalLight.shadow.camera.left = -10000;
  directionalLight.shadow.camera.right = 10000;
  directionalLight.shadow.camera.top = 10000;
  directionalLight.shadow.camera.bottom = -10000;
  directionalLight.shadow.camera.near = 100;
  directionalLight.shadow.camera.far = 50000;
  directionalLight.shadow.camera.updateProjectionMatrix();
  scene.add(ambientLight, directionalLight, directionalLight.target);

  // 创建加载器
  const loader = new AiosInstancedPrepackLoader(scene, true);

  // 从 URL 参数读取 bundle 路径（默认为 instanced-5107）
  const urlParams = new URLSearchParams(window.location.search);
  const bundleName = urlParams.get('bundle') || 'instanced-5107';
  
  // 加载 bundle
  // 注意：路径需要根据实际部署调整
  const manifestUrl = `/bundles/${bundleName}/manifest.json`;
  const baseUrl = `/bundles/${bundleName}/`;

  console.log(`开始加载 AIOS Instanced Prepack Bundle: ${bundleName}...`);
  
  // 定义 fitToBox 函数（可在多个地方使用）
  const fitToBox = (box: Box3, camera: any, controls: any) => {
    const size = new Vector3();
    const center = new Vector3();
    box.getSize(size);
    box.getCenter(center);

    // 计算场景对角线长度
    const diagonal = Math.sqrt(size.x * size.x + size.y * size.y + size.z * size.z);
    const maxDim = Math.max(size.x, size.y, size.z);
    
    // 计算相机距离（考虑 FOV 和宽高比）
    const fov = camera.fov * (Math.PI / 180); // 转换为弧度
    const aspect = main.renderer.domElement.width / main.renderer.domElement.height;
    
    // 使用对角线计算距离，确保整个模型都在视野内
    let distance: number;
    if (aspect >= 1) {
      // 横向视图
      distance = (diagonal / 2) / Math.tan(fov / 2);
    } else {
      // 纵向视图
      distance = (diagonal / 2) / (Math.tan(fov / 2) * aspect);
    }
    
    // 添加边距（50%）
    distance *= 1.5;
    
    // 动态调整控制器范围
    controls.minDistance = diagonal * 0.01;  // 最小距离为对角线的 1%
    controls.maxDistance = diagonal * 10;    // 最大距离为对角线的 10 倍
    
    // 设置相机位置（从斜上方观察）
    const direction = new Vector3(1, 0.8, 1).normalize();
    camera.position.copy(center).add(direction.multiplyScalar(distance));
    
    // 设置控制目标
    controls.target.copy(center);
    controls.update();
    
    console.log(`📐 Fit to View:`);
    console.log(`   场景对角线: ${diagonal.toFixed(1)}`);
    console.log(`   相机距离: ${distance.toFixed(1)}`);
    console.log(`   控制器范围: ${controls.minDistance.toFixed(1)} - ${controls.maxDistance.toFixed(1)}`);
    
    return { center, size, distance };
  };
  
  let sceneBbox: Box3 | null = null;
  
  try {
    if (loadingStatus) {
      loadingStatus.textContent = 'Loading manifest...';
    }
    await loader.load(manifestUrl, baseUrl);
    
    if (loadingStatus) {
      loadingStatus.textContent = 'Computing bounding box...';
    }

    // 计算场景包围盒并设置相机
    // 直接从已加载的 InstancedMesh2 对象获取包围盒（更准确，因为已经应用了修正因子）
    const bbox = new Box3();
    sceneBbox = bbox;
    
    // 从已加载的 mesh 对象计算包围盒
    const meshes = loader.getInstancedMeshes();
    if (meshes.length === 0) {
      console.warn('⚠️  没有加载任何 InstancedMesh2 对象');
    } else {
      meshes.forEach((mesh, index) => {
        // 确保几何体的包围盒已计算
        if (!mesh.geometry.boundingBox) {
          mesh.geometry.computeBoundingBox();
        }
        
        const geoBoundingBox = mesh.geometry.boundingBox;
        if (!geoBoundingBox || geoBoundingBox.isEmpty()) {
          console.warn(`⚠️  Mesh ${index} 的几何体包围盒为空`);
          return;
        }
        
        // 手动计算每个 mesh 的包围盒
        const tempBox = new Box3();
        const tempMatrix = new Matrix4();
        const count = mesh.count || (mesh as any)._instancesArrayCount || 0;
        
        if (count === 0) {
          console.warn(`⚠️  Mesh ${index} 没有实例`);
          return;
        }
        
        for (let i = 0; i < count; i++) {
          if (!mesh.getActiveAt(i)) continue;
          mesh.getMatrixAt(i, tempMatrix);
          tempBox.copy(geoBoundingBox).applyMatrix4(tempMatrix);
          bbox.union(tempBox);
        }
        
        if (loader.verbose && !tempBox.isEmpty()) {
          const size = new Vector3();
          tempBox.getSize(size);
          console.log(`   Mesh ${index}: 最后一个实例 bbox = ${size.x.toFixed(1)} x ${size.y.toFixed(1)} x ${size.z.toFixed(1)}`);
      }
      });
    }

    if (!bbox.isEmpty()) {
      const fitResult = fitToBox(bbox, camera, controls);

      console.log(`场景大小: ${fitResult.size.x.toFixed(1)} x ${fitResult.size.y.toFixed(1)} x ${fitResult.size.z.toFixed(1)}`);
      console.log(`场景中心: ${fitResult.center.x.toFixed(1)}, ${fitResult.center.y.toFixed(1)}, ${fitResult.center.z.toFixed(1)}`);
      console.log(`相机距离: ${fitResult.distance.toFixed(1)}`);

      // 添加地面
      const groundSize = Math.max(fitResult.size.x, fitResult.size.z) * 2;
      const ground = new Mesh(
        new PlaneGeometry(groundSize, groundSize),
        new MeshStandardMaterial({ color: 0x7a8a7a, roughness: 0.9 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = bbox.min.y - 1;
      ground.receiveShadow = true;
      scene.add(ground);
    } else {
      console.warn('⚠️  场景包围盒为空，使用默认相机位置');
      camera.position.set(50, 50, 50);
      camera.lookAt(0, 0, 0);
      controls.target.set(0, 0, 0);
      controls.update();
    }

    // GUI 控制面板
    const gui = new GUI();
    
    // 统计信息
    const statsFolder = gui.addFolder('Statistics');
    statsFolder.add(loader.stats, 'loadedGeometries').name('Geometries').listen().disable();
    statsFolder.add(loader.stats, 'loadedInstances').name('Instances').listen().disable();
    statsFolder.add(loader.stats, 'totalTriangles').name('Triangles').listen().disable();

    // 相机控制
    const cameraFolder = gui.addFolder('Camera');
    cameraFolder.add(camera.position, 'x', -2000, 2000).name('Position X');
    cameraFolder.add(camera.position, 'y', 0, 2000).name('Position Y');
    cameraFolder.add(camera.position, 'z', -2000, 2000).name('Position Z');
    
    // 添加 Fit View 按钮
    const fitViewBtn = { fitView: () => {
      if (sceneBbox && !sceneBbox.isEmpty()) {
        fitToBox(sceneBbox, camera, controls);
      }
    }};
    cameraFolder.add(fitViewBtn, 'fitView').name('Fit View');

    // 灯光控制
    const lightFolder = gui.addFolder('Lighting');
    lightFolder.add(ambientLight, 'intensity', 0, 2, 0.1).name('Ambient');
    lightFolder.add(directionalLight, 'intensity', 0, 2, 0.1).name('Directional');

    // 构建层级树UI
    buildHierarchyTree(loader);
    
    // 更新 UI - 隐藏加载界面，显示信息和层级面板
    if (loadingEl) {
      loadingEl.style.display = 'none';
    }
    if (infoEl) {
      infoEl.style.display = 'block';
      // 更新统计信息
      const geometriesEl = document.getElementById('geometries');
      const instancesEl = document.getElementById('instances');
      const trianglesEl = document.getElementById('triangles');
      if (geometriesEl) geometriesEl.textContent = loader.stats.loadedGeometries.toString();
      if (instancesEl) instancesEl.textContent = loader.stats.loadedInstances.toString();
      if (trianglesEl) trianglesEl.textContent = loader.stats.totalTriangles.toLocaleString();
    }
    
    // 显示层级树
    const hierarchyEl = document.getElementById('hierarchy');
    if (hierarchyEl) {
      hierarchyEl.style.display = 'block';
    }

  } catch (error) {
    console.error('❌ 加载失败:', error);
    if (loadingStatus) {
      loadingStatus.textContent = 'Error: ' + (error instanceof Error ? error.message : String(error));
    }
  }

  // 添加射线检测和选中功能
  const raycaster = new Raycaster();
  const mouse = new Vector2();
  let selectedRefno: string | null = null;
  let selectedInstances: { mesh: InstancedMesh2, instanceId: number, colorIndex: number }[] = [];
  
  const onMouseClick = (event: MouseEvent) => {
    const rect = main.renderer.domElement.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    
    raycaster.setFromCamera(mouse, camera);
    const meshes = loader.getInstancedMeshes();
    const intersects = raycaster.intersectObjects(meshes, false);
    
    if (intersects.length > 0) {
      const intersect = intersects[0];
      const mesh = intersect.object as InstancedMesh2;
      const instanceId = intersect.instanceId;
      
      if (instanceId !== undefined) {
        const refno = loader.getInstanceRefno(mesh, instanceId);
        if (!refno) return;
        
        selectComponentByRefno(refno, loader);
      }
    }
  };
  
  main.renderer.domElement.addEventListener('click', onMouseClick);
  
  // 选中整个元件组
  function selectComponentByRefno(refno: string, loader: AiosInstancedPrepackLoader) {
    // 如果已选中，取消选中
    if (selectedRefno === refno) {
      restoreSelection();
      console.log(`❌ 取消选中: ${refno}`);
      return;
    }
    
    // 清除之前的选中
    if (selectedRefno) {
      restoreSelection();
    }
    
    // 选中新的 component
    const instances = loader.getComponentInstances(refno);
    const manifest = loader.getInstanceManifest();
    const highlightColor = new Color(0xffff00);
    
    selectedRefno = refno;
    selectedInstances = instances;
    
    // 高亮所有实例
    for (const inst of instances) {
      inst.mesh.setColorAt?.(inst.instanceId, highlightColor);
    }
    
    // 获取名称
    if (instances.length > 0) {
      const name = loader.getInstanceName(instances[0].mesh, instances[0].instanceId);
      console.log(`\n🎯 选中元件组:`);
      console.log(`   Refno: ${refno}`);
      console.log(`   名称: ${name || refno}`);
      console.log(`   包含实例数: ${instances.length}`);
      console.log(`   跨越几何体数: ${new Set(instances.map(i => (loader as any).instanceToDataMap.get(i.mesh)?.geoHash)).size}`);
      
      // 更新 UI
      const selectedEl = document.getElementById('selected-name');
      if (selectedEl) selectedEl.textContent = name || refno;
      
      // 更新层级树选中状态
      updateHierarchySelection(refno);
    }
  }
  
  // 恢复选中实例的原始颜色
  function restoreSelection() {
    const manifest = loader.getInstanceManifest();
    for (const inst of selectedInstances) {
      if (manifest?.colors && inst.colorIndex < manifest.colors.length) {
        const originalColor = new Color().fromArray(manifest.colors[inst.colorIndex]);
        inst.mesh.setColorAt?.(inst.instanceId, originalColor);
      }
    }
    selectedRefno = null;
    selectedInstances = [];
    
    const selectedEl = document.getElementById('selected-name');
    if (selectedEl) selectedEl.textContent = '-';
    
    updateHierarchySelection('');
  }
  
  // 更新层级树选中状态
  function updateHierarchySelection(refno: string) {
    document.querySelectorAll('.hierarchy-component').forEach(el => {
      if ((el as HTMLElement).dataset.refno === refno) {
        el.classList.add('selected');
      } else {
        el.classList.remove('selected');
      }
    });
  }
  
  // 构建层级树UI
  function buildHierarchyTree(loader: AiosInstancedPrepackLoader) {
    const manifest = loader.getInstanceManifest();
    if (!manifest) {
      console.warn('⚠️  无法获取 instance manifest');
      return;
    }
    
    const hierarchyContent = document.getElementById('hierarchy-content');
    if (!hierarchyContent) return;
    
    const nameTable = manifest.names || [];
    const colorTable = manifest.colors || [];
    
    // 按 SITE 分组元件
    interface ComponentInfo {
      refno: string;
      noun: string;
      name: string;
      instanceCount: number;
    }
    
    const siteGroups = new Map<string, ComponentInfo[]>();
    
    // 处理 components
    for (const comp of manifest.components) {
      const siteIdx = comp.instances[0]?.site_name_index;
      const siteName = siteIdx !== undefined && nameTable[siteIdx] ? nameTable[siteIdx] : 'Unknown_SITE';
      
      if (!siteGroups.has(siteName)) {
        siteGroups.set(siteName, []);
      }
      
      const nameIdx = comp.instances[0]?.name_index;
      const compName = nameIdx !== undefined && nameTable[nameIdx] ? nameTable[nameIdx] : comp.refno;
      
      siteGroups.get(siteName)!.push({
        refno: comp.refno,
        noun: comp.noun,
        name: compName,
        instanceCount: comp.instances.length
      });
    }
    
    // 处理 tubings
    for (const tub of manifest.tubings) {
      const siteIdx = tub.instances[0]?.site_name_index;
      const siteName = siteIdx !== undefined && nameTable[siteIdx] ? nameTable[siteIdx] : 'Unknown_SITE';
      
      if (!siteGroups.has(siteName)) {
        siteGroups.set(siteName, []);
      }
      
      const nameIdx = tub.instances[0]?.name_index;
      const tubName = nameIdx !== undefined && nameTable[nameIdx] ? nameTable[nameIdx] : tub.refno;
      
      siteGroups.get(siteName)!.push({
        refno: tub.refno,
        noun: 'TUBI',
        name: tubName,
        instanceCount: tub.instances.length
      });
    }
    
    // 渲染层级树
    hierarchyContent.innerHTML = '';
    for (const [siteName, components] of siteGroups) {
      const siteDiv = document.createElement('div');
      siteDiv.className = 'hierarchy-site';
      
      const siteHeader = document.createElement('div');
      siteHeader.className = 'hierarchy-site-name';
      siteHeader.textContent = `📍 ${siteName} (${components.length})`;
      siteDiv.appendChild(siteHeader);
      
      for (const comp of components) {
        const compDiv = document.createElement('div');
        compDiv.className = 'hierarchy-component';
        compDiv.dataset.refno = comp.refno;
        
        const compInfo = document.createElement('div');
        compInfo.className = 'hierarchy-component-info';
        
        const compNameEl = document.createElement('span');
        compNameEl.className = 'hierarchy-component-name';
        compNameEl.textContent = `${comp.noun}: ${comp.name}`;
        
        const compBadge = document.createElement('span');
        compBadge.className = 'hierarchy-component-badge';
        compBadge.textContent = `${comp.instanceCount}`;
        
        compInfo.appendChild(compNameEl);
        compInfo.appendChild(compBadge);
        compDiv.appendChild(compInfo);
        
        // 点击层级树元件，选中 3D 模型
        compDiv.addEventListener('click', (e) => {
          e.stopPropagation();
          selectComponentByRefno(comp.refno, loader);
        });
        
        siteDiv.appendChild(compDiv);
      }
      
      hierarchyContent.appendChild(siteDiv);
    }
    
    console.log(`✅ 层级树构建完成: ${siteGroups.size} 个 SITE, 总计 ${manifest.components.length + manifest.tubings.length} 个元件`);
  }

  // 动画循环
  scene.on('animate', () => {
    controls.update();
  });
}

// 启动应用
main().catch(console.error);
