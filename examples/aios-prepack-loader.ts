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
  Vector3,
  WebGLRenderer
} from 'three';
import { GUI } from 'three/examples/jsm/libs/lil-gui.module.min.js';
import { GLTFLoader, OrbitControls } from 'three/examples/jsm/Addons.js';
import type { GLTF } from 'three/examples/jsm/Addons.js';
import { InstancedMesh2 } from '../src/index.js';
import { SmartLODConfigurator, LOD_TEMPLATES } from './LODConfigTemplate.js';

// ========== 类型定义 ==========

interface FileRef {
  path: string;
  bytes: number;
  sha256?: string;
  mesh_files_found?: number;
  mesh_files_missing?: number;
}

interface UnitConversion {
  source_unit: string;
  target_unit: string;
  factor: number;
  precision?: number;
}

interface LodProfile {
  level: number;
  target_triangles: number;
  max_position_error: number;
  default_material: string;
  asset_key: string;
  priority: number;
}

interface NameEntry {
  kind: string;
  value: string;
}

interface InstancedBundleManifest {
  version: string;
  generated_at: string;
  files: {
    geometry_manifest: FileRef;
    instance_manifest: FileRef;
    geometry_assets: Record<string, FileRef>;
  };
  unit_conversion: UnitConversion;
  lod_profiles: LodProfile[];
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

interface GeometryLodEntry {
  level: number;
  asset_key: string;
  mesh_index: number;
  node_index: number;
  triangle_count: number;
  error_metric: number;
}

interface GeometryEntry {
  geo_hash: string;
  geo_index: number;
  nouns: string[];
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
  lods: GeometryLodEntry[];
}

interface InstanceManifest {
  version: number;
  generated_at: string;
  colors: number[][]; // 颜色调色板
  names: NameEntry[]; // 名称表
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
  color_index: number; // 颜色索引
  name_index: number; // 名称索引
  site_name_index: number; // SITE 名称索引
  zone_name_index: number | null;
  lod_mask: number;
  uniforms: Record<string, any> | null;
}

// ========== 颜色方案 ==========

// LOD 级别颜色方案
const LOD_COLORS = {
  L1: new Color(0x4ECDC4), // 青色 - 最高质量
  L2: new Color(0x95E1D3), // 浅绿色 - 中等质量
  L3: new Color(0xF38181), // 浅红色 - 最低质量
  default: new Color(0xffffff) // 白色 - 默认
};

function getColorForNoun(noun: string): Color {
  const colors: Record<string, Color> = {
    VALV: new Color(0x4ECDC4), // 青色 - 阀门
    FLAN: new Color(0xF38181), // 红色 - 法兰
    TEE: new Color(0xFFD93D), // 黄色 - 三通
    REDU: new Color(0x6BCF7F), // 绿色 - 异径管
    ELBW: new Color(0xA8E6CF), // 薄荷绿 - 弯头
    PIPE: new Color(0xC7B3E5), // 紫色 - 管道
    GASK: new Color(0xFFB6B9), // 粉色 - 垫片
    BOLT: new Color(0x88D8B0), // 薄荷蓝 - 螺栓
    NUT: new Color(0xFFCCB3), // 橙色 - 螺母
    default: new Color(0xCCCCCC) // 灰色 - 默认
  };
  return colors[noun] || colors.default;
}

// 根据 LOD 级别获取颜色
function getColorForLod(lodLevel: string): Color {
  return LOD_COLORS[lodLevel as keyof typeof LOD_COLORS] || LOD_COLORS.default;
}

// ========== 类型守卫 ==========

type MultiDbManifest = InstancedBundleManifest & {
  databases: Array<{
    dbno: number;
    component_count: number;
    tubing_count: number;
    instance_file: string;
  }>;
  total_unique_geometries: number;
  total_instances: number;
  total_dbs: number;
};

type SingleDbManifest = InstancedBundleManifest;

function isMultiDbManifest(manifest: InstancedBundleManifest): manifest is MultiDbManifest {
  return 'databases' in manifest;
}

function isSingleDbManifest(manifest: InstancedBundleManifest): manifest is SingleDbManifest {
  return (
    typeof (manifest as any).files?.instance_manifest?.path === 'string'
    && typeof (manifest as any).files?.geometry_manifest?.path === 'string'
  );
}

function getNameValue(entry: NameEntry | undefined, fallback: string = 'UNKNOWN'): string {
  return entry?.value && entry.value.length > 0 ? entry.value : fallback;
}

// ========== 加载器 ==========

class AiosInstancedPrepackLoader {
  private scene: Scene;
  private gltfLoader: GLTFLoader;
  public verbose: boolean;
  private instancedMeshes: Map<string, InstancedMesh2> = new Map();
  private instanceToDataMap: Map<InstancedMesh2, { geoHash: string; instances: InstanceEntry[] }> = new Map();
  // 映射：refno -> 该 refno 下的所有实例
  private componentInstancesMap: Map<string, { mesh: InstancedMesh2; instanceId: number; colorIndex: number }[]> = new Map();
  private unitConversionFactor: number = 1.0; // 从 manifest 中解析
  private geometryLibraries: Map<string, Map<number, BufferGeometry>> = new Map();
  private lodProfiles: LodProfile[] = [];
  private geometryManifest: GeometryManifest | null = null;
  private instanceManifest: InstanceManifest | null = null;
  private renderer?: WebGLRenderer;

  // 可见性状态管理
  private componentVisibility: Map<string, boolean> = new Map(); // refno -> visible
  private siteVisibility: Map<string, boolean> = new Map(); // site name -> visible
  // LOD 调试：是否使用分级颜色显示
  private lodColorDebug: boolean = false;

  // 智能 LOD 配置器
  private lodConfigurator: SmartLODConfigurator;
  private sceneBounds?: Box3;

  public stats = {
    uniqueGeometries: 0,
    totalInstances: 0,
    loadedGeometries: 0,
    loadedInstances: 0,
    totalTriangles: 0,
    totalVertices: 0,
    // LOD 统计
    lodStats: {
      L1: { instances: 0, geometries: 0, triangles: 0 },
      L2: { instances: 0, geometries: 0, triangles: 0 },
      L3: { instances: 0, geometries: 0, triangles: 0 }
    }
  };

  constructor(scene: Scene, verbose: boolean = false, renderer?: WebGLRenderer, lodTemplate: keyof typeof LOD_TEMPLATES = 'balanced') {
    this.scene = scene;
    this.gltfLoader = new GLTFLoader();
    this.verbose = verbose;
    this.renderer = renderer;
    this.lodConfigurator = new SmartLODConfigurator(lodTemplate);
  }

  /**
   * 加载 instanced prepack bundle
   * @param manifestUrl manifest.json 的 URL
   * @param baseUrl 基础路径（用于解析相对路径）
   */
  async load(manifestUrl: string, baseUrl: string = '', renderer?: WebGLRenderer): Promise<void> {
    if (renderer) {
      this.renderer = renderer;
    }
    if (this.verbose) {
      console.log('🚀 加载 Instanced Prepack Bundle...');
      console.log(`   Manifest URL: ${manifestUrl}`);
      console.log(`   Base URL: ${baseUrl}`);
    }

    // 1. 加载 manifest
    const manifest = await this.loadManifest(manifestUrl);

    if (manifest.lod_profiles && manifest.lod_profiles.length > 0) {
      this.lodProfiles = [...manifest.lod_profiles].sort((a, b) => b.priority - a.priority);
    } else {
      const assetKeys = Object.keys(manifest.files.geometry_assets || {});
      this.lodProfiles = assetKeys.map((assetKey, index) => ({
        level: index + 1,
        target_triangles: 0,
        max_position_error: 0,
        default_material: 'pbrStandard',
        asset_key: assetKey,
        priority: index
      }));
    }

    // 根据 manifest 类型提取统计信息
    if (isMultiDbManifest(manifest)) {
      this.stats.uniqueGeometries = manifest.total_unique_geometries;
      this.stats.totalInstances = manifest.total_instances;
    } else {
      this.stats.uniqueGeometries = manifest.stats.unique_geometries;
      this.stats.totalInstances = manifest.stats.total_instances;
    }

    // 解析单位转换因子
    const unitConversionField: any = (manifest as any).unit_conversion;
    let unitConversionDescription = '无转换';
    if (typeof unitConversionField === 'string') {
      const factorMatch = unitConversionField.match(/因子[:\s]+([0-9.]+)/);
      if (factorMatch) {
        this.unitConversionFactor = parseFloat(factorMatch[1]);
      } else if (unitConversionField.includes('无转换')) {
        this.unitConversionFactor = 1.0;
      } else {
        this.unitConversionFactor = 1.0;
      }
      unitConversionDescription = unitConversionField;
    } else if (unitConversionField && typeof unitConversionField === 'object') {
      this.unitConversionFactor = unitConversionField.factor ?? 1.0;
      unitConversionDescription = `${unitConversionField.source_unit} -> ${unitConversionField.target_unit}`;
    } else {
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
        manifest.databases.forEach((db) => {
          console.log(`     DB ${db.dbno}: ${db.component_count} 元件, ${db.tubing_count} 管道`);
        });
      } else {
        console.log(`   - 元件实例: ${manifest.stats.component_instances}`);
        console.log(`   - 管道实例: ${manifest.stats.tubing_instances}`);
      }
      console.log(`   - 单位转换: ${unitConversionDescription} (因子=${this.unitConversionFactor})`);
    }

    if (this.verbose) {
      const lodOrder = this.lodProfiles.map((profile) => profile.asset_key).join(' → ') || '无 LOD 配置';
      console.log(`   - LOD 顺序: ${lodOrder}`);
    }

    await this.loadGeometryAssets(manifest, baseUrl);

    // 3. 加载几何清单
    const geometryManifestUrl = baseUrl + manifest.files.geometry_manifest.path;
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
      const instanceManifestUrl = baseUrl + manifest.files.instance_manifest.path;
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
      const geometryEntry = geometryManifest.geometries.find((g) => g.geo_hash === geoHash);
      if (!geometryEntry) {
        console.warn(`⚠️  未找到 geo_hash ${geoHash} 的几何体定义，跳过`);
        continue;
      }
      const lodEntry = this.selectLodEntry(geometryEntry);
      if (!lodEntry) {
        console.warn(`⚠️  几何体 ${geoHash} 缺少 LOD 定义，跳过`);
        continue;
      }
      const library = this.geometryLibraries.get(lodEntry.asset_key);
      if (!library) {
        console.warn(`⚠️  未加载 LOD 资产 ${lodEntry.asset_key}，跳过 geo_hash=${geoHash}`);
        continue;
      }
      const geometry = library.get(lodEntry.mesh_index);
      if (!geometry) {
        console.warn(`⚠️  未找到 LOD ${lodEntry.asset_key} 的 mesh_index ${lodEntry.mesh_index}，跳过`);
        continue;
      }

      const mesh = await this.createInstancedMesh(
        geoHash,
        geometry,
        geometryEntry,
        instances,
        lodEntry
      );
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

  private getLodAssetOrder(): string[] {
    if (this.lodProfiles.length > 0) {
      return this.lodProfiles.map((profile) => profile.asset_key);
    }
    return Array.from(this.geometryLibraries.keys());
  }

  private async loadGeometryAssets(manifest: InstancedBundleManifest, baseUrl: string): Promise<void> {
    this.geometryLibraries.clear();
    const preferredOrder = this.getLodAssetOrder();
    const preferredSet = new Set(preferredOrder);
    const additionalKeys = Object.keys(manifest.files.geometry_assets || {}).filter(
      (key) => !preferredSet.has(key)
    );
    const assetOrder = [...preferredOrder, ...additionalKeys];
    for (const assetKey of assetOrder) {
      const assetRef = manifest.files.geometry_assets[assetKey];
      if (!assetRef) {
        continue;
      }
      const assetUrl = baseUrl + assetRef.path;
      if (this.verbose) {
        console.log(`\n📦 加载 LOD ${assetKey}: ${assetUrl}`);
      }
      const gltf = await this.gltfLoader.loadAsync(assetUrl);
      const library = this.extractGeometriesFromGLTF(gltf);
      this.geometryLibraries.set(assetKey, library);
      if (this.verbose) {
        console.log(`   ✅ ${assetKey} 包含 ${library.size} 个几何模板`);
      }
    }
  }

  private selectLodEntry(geometryEntry: GeometryEntry): GeometryLodEntry | null {
    const order = this.getLodAssetOrder();
    for (const assetKey of order) {
      const lod = geometryEntry.lods.find((l) => l.asset_key === assetKey);
      if (lod) {
        return lod;
      }
    }
    return geometryEntry.lods[0] || null;
  }

  private extractGeometriesFromGLTF(gltf: GLTF): Map<number, BufferGeometry> {
    const geometryMap = new Map<number, BufferGeometry>();
    const parser: any = (gltf as any).parser;
    const associations: Map<any, any> | undefined = parser?.associations;

    gltf.scene.traverse((child: any) => {
      if (!(child instanceof Mesh) || !child.geometry) {
        return;
      }

      let meshIndex: number | undefined;
      if (associations && associations.has(child)) {
        const assoc = associations.get(child);
        if (typeof assoc?.mesh === 'number') {
          meshIndex = assoc.mesh;
        } else if (typeof assoc?.primitive === 'number') {
          meshIndex = assoc.primitive;
        }
      }

      if (meshIndex === undefined && child.userData?.gltfMeshIndex !== undefined) {
        meshIndex = child.userData.gltfMeshIndex;
      }

      if (meshIndex === undefined) {
        meshIndex = geometryMap.size;
      }

      if (!geometryMap.has(meshIndex)) {
        geometryMap.set(meshIndex, child.geometry as BufferGeometry);
      }
    });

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
    instances: InstanceEntry[],
    lodEntry: GeometryLodEntry
  ): Promise<InstancedMesh2> {
    const lodEntries = this.getSortedLodEntries(geometryEntry, lodEntry);
    const activeLodEntry = lodEntries[0];

    if (this.verbose) {
      console.log(`\n📦 创建 InstancedMesh2: geo_hash=${geoHash}`);
      console.log(`   - 几何体: ${geometryEntry.vertex_count} 顶点, ${geometryEntry.triangle_count} 三角形`);
      console.log(`   - 实例数: ${instances.length}`);
      console.log(`   - Nouns: ${geometryEntry.nouns.join(', ')}`);
      console.log(`   - 默认 LOD: ${activeLodEntry.asset_key} (level=${activeLodEntry.level})`);
    }

    // 使用 LOD 级别对应的颜色
    const lodColor = getColorForLod(activeLodEntry.asset_key);
    const material = new MeshStandardMaterial({
      color: lodColor,
      metalness: 0.3,
      roughness: 0.7
    });

    const baseGeometry = this.getGeometryForLod(activeLodEntry) ?? geometry;

    const instancedMesh = new InstancedMesh2(
      baseGeometry,
      material,
      {
        capacity: instances.length,
        createEntities: false,
        renderer: this.renderer
      }
    );

    if (lodEntries.length > 1) {
      this.setupLods(instancedMesh, lodEntries, material, geometryEntry);
    }

    // 应用当前的 LOD 调试颜色开关
    if (this.lodColorDebug) {
      instancedMesh.setLODColorDebug(true);
    }

    instancedMesh.addInstances(instances.length);

    const manifest = this.getInstanceManifest();
    const colorTable = manifest?.colors || [];

    for (let index = 0; index < instances.length; index++) {
      const instance = instances[index];
      const matrix = new Matrix4();
      matrix.fromArray(instance.matrix);

      this.applyUnitConversionToMatrix(matrix);
      instancedMesh.setMatrixAt(index, matrix);

      const colorIndex = instance.color_index;
      if (colorIndex !== undefined && colorIndex < colorTable.length) {
        const instanceColor = new Color().fromArray(colorTable[colorIndex]);
        instancedMesh.setColorAt?.(index, instanceColor);
      }
    }

    instancedMesh.computeBVH();

    // 更新 LOD 统计信息
    const lodKey = activeLodEntry.asset_key as keyof typeof this.stats.lodStats;
    if (this.stats.lodStats[lodKey]) {
      this.stats.lodStats[lodKey].instances += instances.length;
      this.stats.lodStats[lodKey].geometries += 1;
      this.stats.lodStats[lodKey].triangles += activeLodEntry.triangle_count * instances.length;
    }

    // 更新总顶点数
    this.stats.totalVertices += geometryEntry.vertex_count;

    this.scene.add(instancedMesh);
    this.instancedMeshes.set(geoHash, instancedMesh);
    this.instanceToDataMap.set(instancedMesh, { geoHash, instances });

    this.stats.loadedInstances += instances.length;
    if (baseGeometry.index) {
      this.stats.totalTriangles += Math.floor((baseGeometry.index.count / 3) * instances.length);
    }

    if (this.verbose) {
      console.log(`   ✅ 创建完成: ${instances.length} 个实例`);
    }

    return instancedMesh;
  }

  private applyUnitConversionToMatrix(matrix: Matrix4): void {
    if (this.unitConversionFactor === 1) {
      return;
    }

    const inv = 1 / this.unitConversionFactor;
    const elements = matrix.elements;
    // 仅缩放旋转 / 缩放列（前三列），平移列保持不变
    elements[0] *= inv;
    elements[1] *= inv;
    elements[2] *= inv;
    elements[4] *= inv;
    elements[5] *= inv;
    elements[6] *= inv;
    elements[8] *= inv;
    elements[9] *= inv;
    elements[10] *= inv;
  }

  private getSortedLodEntries(
    geometryEntry: GeometryEntry,
    fallback: GeometryLodEntry
  ): GeometryLodEntry[] {
    const entries = geometryEntry.lods && geometryEntry.lods.length > 0
      ? [...geometryEntry.lods]
      : [fallback];
    return entries.sort((a, b) => a.level - b.level);
  }

  private getGeometryForLod(lod: GeometryLodEntry | undefined): BufferGeometry | null {
    if (!lod) {
      return null;
    }
    const library = this.geometryLibraries.get(lod.asset_key);
    return library?.get(lod.mesh_index) ?? null;
  }

  private setupLods(
    instancedMesh: InstancedMesh2,
    lodEntries: GeometryLodEntry[],
    material: MeshStandardMaterial,
    geometryEntry: GeometryEntry
  ): void {
    // 使用智能 LOD 配置器计算距离（基于包围盒大小）
    const distances = this.lodConfigurator.computeLODDistances(geometryEntry, this.unitConversionFactor);
    const hysteresisArray = this.lodConfigurator.getHysteresisArray(geometryEntry);

    // 设置第一个 LOD 级别
    instancedMesh.setFirstLODDistance(distances[0]);

    // 添加其他 LOD 级别
    for (let i = 1; i < lodEntries.length && i < distances.length; i++) {
      const geometry = this.getGeometryForLod(lodEntries[i]);
      if (!geometry) {
        continue;
      }
      instancedMesh.addLOD(geometry, material, distances[i], hysteresisArray[i]);
    }

    if (this.verbose) {
      const config = this.lodConfigurator.getConfig();
      const boundingBoxInfo = this.lodConfigurator.getGeometryBoundingBoxInfo(geometryEntry, this.unitConversionFactor);
      const adaptiveConfig = this.lodConfigurator.computeAdaptiveConfig(boundingBoxInfo);

      console.log(`   🎯 智能 LOD 配置（基于包围盒）:`);
      console.log(`      - 几何体类别: ${adaptiveConfig.geometryCategory}`);
      console.log(`      - 特征尺寸: ${boundingBoxInfo.characteristicSize.toFixed(2)}`);
      console.log(`      - 包围盒体积: ${boundingBoxInfo.volume.toFixed(2)}`);
      console.log(`      - 表面积: ${boundingBoxInfo.surfaceArea.toFixed(2)}`);
      console.log(`      - 模式: ${config.performanceMode}`);
      console.log(`      - 级别数: ${config.levels}`);
      console.log(`      - 切换距离: ${distances.map((d) => d.toFixed(1)).join(' → ')}`);
      console.log(`      - 滞后值: ${hysteresisArray.map((h) => h.toFixed(3)).join(', ')}`);
    }
  }

  private computeLodSwitchDistances(count: number, geometryEntry: GeometryEntry): number[] {
    const distances = new Array(count).fill(0);
    if (count === 0) {
      return distances;
    }

    const radius = this.getGeometryRadius(geometryEntry) * this.unitConversionFactor;
    const base = Math.max(radius * 6, 50);

    for (let i = 1; i < count; i++) {
      distances[i] = base * Math.pow(1.8, i - 1);
    }

    return distances;
  }

  private getGeometryRadius(entry: GeometryEntry): number {
    if (entry.bounding_sphere) {
      return entry.bounding_sphere.radius;
    }
    if (entry.bounding_box) {
      const dx = entry.bounding_box.max[0] - entry.bounding_box.min[0];
      const dy = entry.bounding_box.max[1] - entry.bounding_box.min[1];
      const dz = entry.bounding_box.max[2] - entry.bounding_box.min[2];
      return Math.sqrt(dx * dx + dy * dy + dz * dz) * 0.5;
    }
    return 50;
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
    if (
      manifest?.names
      && nameIndex !== undefined
      && nameIndex !== null
      && nameIndex < manifest.names.length
    ) {
      const resolved = getNameValue(manifest.names[nameIndex], '');
      return resolved || null;
    }
    return null;
  }

  // 获取整个 component 的所有实例
  getComponentInstances(refno: string): { mesh: InstancedMesh2; instanceId: number; colorIndex: number }[] {
    return this.componentInstancesMap.get(refno) || [];
  }

  // 获取组件的包围盒
  getComponentBoundingBox(refno: string): Box3 | null {
    const instances = this.getComponentInstances(refno);
    if (instances.length === 0) return null;

    const bbox = new Box3();
    const tempBox = new Box3();
    const tempMatrix = new Matrix4();

    for (const inst of instances) {
      // 确保几何体的包围盒已计算
      if (!inst.mesh.geometry.boundingBox) {
        inst.mesh.geometry.computeBoundingBox();
      }

      const geoBoundingBox = inst.mesh.geometry.boundingBox;
      if (!geoBoundingBox || geoBoundingBox.isEmpty()) continue;

      // 获取实例矩阵并应用包围盒变换
      inst.mesh.getMatrixAt(inst.instanceId, tempMatrix);
      tempBox.copy(geoBoundingBox).applyMatrix4(tempMatrix);
      bbox.union(tempBox);
    }

    return bbox.isEmpty() ? null : bbox;
  }

  getInstancedMeshes(): InstancedMesh2[] {
    return Array.from(this.instancedMeshes.values());
  }

  // 获取加载的数据（用于计算包围盒等）
  getGeometryManifest(): GeometryManifest | null {
    return this.geometryManifest;
  }

  getInstanceManifest(): InstanceManifest | null {
    return this.instanceManifest;
  }

  // 设置组件可见性
  setComponentVisibility(refno: string, visible: boolean): void {
    this.componentVisibility.set(refno, visible);
    const instances = this.componentInstancesMap.get(refno) || [];

    if (this.verbose) {
      console.log(`👁️ 设置组件 ${refno} 可见性: ${visible ? '显示' : '隐藏'} (${instances.length} 个实例)`);
    }

    for (const inst of instances) {
      if (visible) {
        inst.mesh.setActiveAt(inst.instanceId, true);
      } else {
        inst.mesh.setActiveAt(inst.instanceId, false);
      }
    }

    // 强制更新所有相关的mesh
    const uniqueMeshes = new Set(instances.map((inst) => inst.mesh));
    for (const mesh of uniqueMeshes) {
      mesh.computeBVH();
      if (mesh.instanceIndex) {
        mesh.instanceIndex._needsUpdate = true;
        mesh.instanceIndex.needsUpdate = true;
      }
    }
  }

  // 设置SITE可见性
  setSiteVisibility(siteName: string, visible: boolean): void {
    this.siteVisibility.set(siteName, visible);

    if (this.verbose) {
      console.log(`👁️ 设置SITE ${siteName} 可见性: ${visible ? '显示' : '隐藏'}`);
    }

    // 获取该SITE下的所有组件
    const manifest = this.getInstanceManifest();
    if (!manifest) return;

    const nameTable = manifest.names || [];
    const resolveNameByIndex = (idx: number | undefined | null, fallback: string): string => {
      if (
        idx !== undefined
        && idx !== null
        && idx >= 0
        && idx < nameTable.length
      ) {
        return getNameValue(nameTable[idx], fallback);
      }
      return fallback;
    };

    // 处理components
    for (const comp of manifest.components) {
      const siteIdx = comp.instances[0]?.site_name_index;
      const compSiteName = resolveNameByIndex(siteIdx, 'Unknown_SITE');

      if (compSiteName === siteName) {
        this.setComponentVisibility(comp.refno, visible);
      }
    }

    // 处理tubings
    for (const tub of manifest.tubings) {
      const siteIdx = tub.instances[0]?.site_name_index;
      const tubSiteName = resolveNameByIndex(siteIdx, 'Unknown_SITE');

      if (tubSiteName === siteName) {
        this.setComponentVisibility(tub.refno, visible);
      }
    }
  }

  // 获取组件可见性
  getComponentVisibility(refno: string): boolean {
    return this.componentVisibility.get(refno) ?? true;
  }

  // 获取SITE可见性
  getSiteVisibility(siteName: string): boolean {
    return this.siteVisibility.get(siteName) ?? true;
  }

  // 设置 LOD 颜色调试开关
  setLodColorDebug(enabled: boolean): void {
    this.lodColorDebug = enabled;
    for (const mesh of this.getInstancedMeshes()) {
      mesh.setLODColorDebug(enabled);
    }
  }

  // 设置场景边界（用于智能 LOD 配置）
  setSceneBounds(bounds: Box3): void {
    this.sceneBounds = bounds;
    // this.lodConfigurator.setSceneBounds(bounds); // removed – method not defined

    if (this.verbose) {
      const size = new Vector3();
      bounds.getSize(size);
      console.log(`🎯 设置场景边界: ${size.x.toFixed(1)} x ${size.y.toFixed(1)} x ${size.z.toFixed(1)}`);
    }
  }

  // 更新相机距离（用于动态 LOD 调整）
  updateCameraDistance(distance: number): void {
    // this.lodConfigurator.setCameraDistance(distance); // removed – method not defined
  }

  // 获取 LOD 配置
  getLODConfig(): any {
    return this.lodConfigurator.getConfig();
  }

  // 更新 LOD 配置
  updateLODConfig(config: any): void {
    this.lodConfigurator.updateConfig(config);
  }

  // 自动配置 LOD（基于场景和几何体信息）
  autoConfigureLOD(): void {
    if (!this.geometryManifest || !this.sceneBounds) {
      console.warn('⚠️ 缺少几何体清单或场景边界信息，无法自动配置 LOD');
      return;
    }

    const { config, distances, hysteresis } = autoConfigureLOD(
      this.geometryManifest.geometries,
      this.sceneBounds,
      this.stats.totalInstances,
      this.unitConversionFactor
    );

    this.lodConfigurator.updateConfig(config);

    if (this.verbose) {
      console.log(`🎯 自动 LOD 配置完成:`);
      console.log(`   - 推荐模式: ${config.performanceMode}`);
      console.log(`   - LOD 级别: ${config.levels}`);
      console.log(`   - 距离范围: ${config.minDistance.toFixed(1)} - ${config.maxDistance.toFixed(1)}`);
    }
  }

  // 初始化所有组件和SITE为可见状态
  initializeVisibility(): void {
    const manifest = this.getInstanceManifest();
    if (!manifest) return;

    const nameTable = manifest.names || [];
    const resolveNameByIndex = (idx: number | undefined | null, fallback: string): string => {
      if (
        idx !== undefined
        && idx !== null
        && idx >= 0
        && idx < nameTable.length
      ) {
        return getNameValue(nameTable[idx], fallback);
      }
      return fallback;
    };

    // 初始化所有组件为可见
    for (const comp of manifest.components) {
      this.componentVisibility.set(comp.refno, true);
    }

    for (const tub of manifest.tubings) {
      this.componentVisibility.set(tub.refno, true);
    }

    // 初始化所有SITE为可见
    const sites = new Set<string>();
    for (const comp of manifest.components) {
      const siteIdx = comp.instances[0]?.site_name_index;
      const siteName = resolveNameByIndex(siteIdx, 'Unknown_SITE');
      sites.add(siteName);
    }

    for (const tub of manifest.tubings) {
      const siteIdx = tub.instances[0]?.site_name_index;
      const siteName = resolveNameByIndex(siteIdx, 'Unknown_SITE');
      sites.add(siteName);
    }

    for (const site of sites) {
      this.siteVisibility.set(site, true);
    }
  }
}

// ========== 示例应用 ==========

async function main(): Promise<void> {
  // 获取 DOM 元素
  const loadingEl = document.getElementById('loading');
  const loadingStatus = document.getElementById('loading-status');
  const infoEl = document.getElementById('info');

  // 初始化渲染器（使用 Main 类自动创建）
  const main = new Main({
    rendererParameters: {
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: false
    },
    showStats: false
  });

  const renderer = main.renderer;
  renderer.shadowMap.enabled = true;

  // 打印当前 WebGL 版本信息
  const gl = renderer.getContext();
  const version = gl.getParameter(gl.VERSION);
  const isWebGL2 = gl instanceof WebGL2RenderingContext;

  console.log(
    '🌐 WebGL context version =',
    version,
    '| type =',
    isWebGL2 ? 'WebGL2' : 'WebGL1'
  );

  const camera = new PerspectiveCameraAuto(50, 0.1, 1000000);
  const scene = new Scene();
  // scene.fog = new Fog(0x87ceeb, 500, 3000);  // 已禁用雾效果

  // 创建视图
  main.createView({ scene, camera, enabled: false, backgroundColor: 0x87ceeb });

  // 添加控制器
  const controls = new OrbitControls(camera, main.renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.minDistance = 1; // 允许靠近观察
  controls.maxDistance = 1000000; // 允许极远距离观察（适应超大场景）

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

  // 创建加载器（使用平衡模式的 LOD 配置）
  const loader = new AiosInstancedPrepackLoader(scene, true, renderer, 'balanced');

  // 从 URL 参数读取 bundle 路径（默认为 all_relates_all）
  const urlParams = new URLSearchParams(window.location.search);
  const bundleName = urlParams.get('bundle') || 'all_relates_all';

  // 加载 bundle
  // 注意：路径需要根据实际部署调整
  const manifestUrl = `/bundles/${bundleName}/manifest.json`;
  const baseUrl = `/bundles/${bundleName}/`;

  console.log(`开始加载 AIOS Instanced Prepack Bundle: ${bundleName}...`);

  // 定义 fitToBox 函数（可在多个地方使用）
  const fitToBox = (box: Box3, camera: any, controls: any): { center: Vector3; size: Vector3; distance: number } => {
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
    controls.minDistance = diagonal * 0.01; // 最小距离为对角线的 1%
    controls.maxDistance = diagonal * 50; // 最大距离为对角线的 50 倍（支持超大场景）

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

  // 定位到指定组件
  const locateToComponent = (refno: string, loader: AiosInstancedPrepackLoader): void => {
    const bbox = loader.getComponentBoundingBox(refno);
    if (!bbox) {
      console.warn(`⚠️ 无法获取组件 ${refno} 的包围盒`);
      return;
    }

    console.log(`🎯 定位到组件: ${refno}`);
    fitToBox(bbox, camera, controls);

    // 同时选中该组件
    selectComponentByRefno(refno, loader);
  };

  let sceneBbox: Box3 | null = null;

  try {
    if (loadingStatus) {
      loadingStatus.textContent = 'Loading manifest...';
    }
    await loader.load(manifestUrl, baseUrl, renderer);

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

      // 设置场景边界用于智能 LOD 配置
      loader.setSceneBounds(bbox);

      // 自动配置 LOD
      loader.autoConfigureLOD();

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

    const gui = new GUI();
    gui.domElement.style.display = 'none';
    gui.hide();

    // 统计信息
    const statsFolder = gui.addFolder('Statistics');
    statsFolder.add(loader.stats, 'loadedGeometries').name('Geometries').listen().disable();
    statsFolder.add(loader.stats, 'loadedInstances').name('Instances').listen().disable();
    statsFolder.add(loader.stats, 'totalTriangles').name('Triangles').listen().disable();

    // 相机控制
    const cameraFolder = gui.addFolder('Camera');
    cameraFolder.add(camera.position, 'x', -20000, 20000).name('Position X');
    cameraFolder.add(camera.position, 'y', 0, 20000).name('Position Y');
    cameraFolder.add(camera.position, 'z', -20000, 20000).name('Position Z');

    // 添加 Fit View 按钮
    const fitViewBtn = { fitView: () => {
      if (sceneBbox && !sceneBbox.isEmpty()) {
        fitToBox(sceneBbox, camera, controls);
      }
    } };
    cameraFolder.add(fitViewBtn, 'fitView').name('Fit View');

    // 灯光控制
    const lightFolder = gui.addFolder('Lighting');
    lightFolder.add(ambientLight, 'intensity', 0, 2, 0.1).name('Ambient');
    lightFolder.add(directionalLight, 'intensity', 0, 2, 0.1).name('Directional');

    // 调试
    const debugFolder = gui.addFolder('Debugging');
    const uiState = { lodColorDebug: false };
    debugFolder.add(uiState, 'lodColorDebug').name('LOD Color Debug').onChange((v: boolean) => {
      loader.setLodColorDebug(!!v);
    });

    // LOD 配置控制面板
    const lodFolder = gui.addFolder('LOD Configuration');
    const lodConfig = loader.getLODConfig();

    const lodControls = {
      template: 'balanced',
      levels: lodConfig.levels,
      minDistance: lodConfig.minDistance,
      maxDistance: lodConfig.maxDistance,
      distanceFactor: lodConfig.distanceFactor,
      geometryScale: lodConfig.geometryScale,
      hysteresis: lodConfig.hysteresis,
      enableDynamic: lodConfig.enableDynamic,
      performanceMode: lodConfig.performanceMode,
      autoConfigure: () => {
        loader.autoConfigureLOD();
        updateLODControls();
      },
      updateConfig: () => {
        loader.updateLODConfig(lodControls);
        console.log('LOD 配置已更新:', lodControls);
      }
    };

    function updateLODControls(): void {
      const config = loader.getLODConfig();
      lodControls.levels = config.levels;
      lodControls.minDistance = config.minDistance;
      lodControls.maxDistance = config.maxDistance;
      lodControls.distanceFactor = config.distanceFactor;
      lodControls.geometryScale = config.geometryScale;
      lodControls.hysteresis = config.hysteresis;
      lodControls.enableDynamic = config.enableDynamic;
      lodControls.performanceMode = config.performanceMode;

      // 更新 GUI 显示
      lodFolder.controllers.forEach((controller) => controller.updateDisplay());
    }

    lodFolder.add(lodControls, 'template', ['high_quality', 'balanced', 'performance', 'large_scene', 'detailed_view'])
      .name('Template')
      .onChange((template: string) => {
        const newConfig = LOD_TEMPLATES[template as keyof typeof LOD_TEMPLATES];
        Object.assign(lodControls, newConfig);
        lodControls.updateConfig();
        updateLODControls();
      });

    lodFolder.add(lodControls, 'levels', 2, 6, 1).name('LOD Levels').onChange(lodControls.updateConfig);
    lodFolder.add(lodControls, 'minDistance', 5, 200, 5).name('Min Distance').onChange(lodControls.updateConfig);
    lodFolder.add(lodControls, 'maxDistance', 200, 10000, 100).name('Max Distance').onChange(lodControls.updateConfig);
    lodFolder.add(lodControls, 'distanceFactor', 1.2, 3.0, 0.1).name('Distance Factor').onChange(lodControls.updateConfig);
    lodFolder.add(lodControls, 'geometryScale', 2, 20, 1).name('Geometry Scale').onChange(lodControls.updateConfig);
    lodFolder.add(lodControls, 'hysteresis', 0.01, 0.3, 0.01).name('Hysteresis').onChange(lodControls.updateConfig);
    lodFolder.add(lodControls, 'enableDynamic').name('Dynamic LOD').onChange(lodControls.updateConfig);
    lodFolder.add(lodControls, 'performanceMode', ['quality', 'balanced', 'performance']).name('Performance Mode').onChange(lodControls.updateConfig);

    lodFolder.add(lodControls, 'autoConfigure').name('Auto Configure');
    lodFolder.open();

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
      const verticesEl = document.getElementById('vertices');

      if (geometriesEl) geometriesEl.textContent = loader.stats.loadedGeometries.toString();
      if (instancesEl) instancesEl.textContent = loader.stats.loadedInstances.toString();
      if (trianglesEl) trianglesEl.textContent = loader.stats.totalTriangles.toLocaleString();
      if (verticesEl) verticesEl.textContent = loader.stats.totalVertices.toLocaleString();

      // 更新 LOD 统计
      const lodL1El = document.getElementById('lod-L1');
      const lodL2El = document.getElementById('lod-L2');
      const lodL3El = document.getElementById('lod-L3');

      if (lodL1El) lodL1El.textContent = `${loader.stats.lodStats.L1.instances} 实体 (${loader.stats.lodStats.L1.geometries} 几何体)`;
      if (lodL2El) lodL2El.textContent = `${loader.stats.lodStats.L2.instances} 实体 (${loader.stats.lodStats.L2.geometries} 几何体)`;
      if (lodL3El) lodL3El.textContent = `${loader.stats.lodStats.L3.instances} 实体 (${loader.stats.lodStats.L3.geometries} 几何体)`;
    }

    // 显示层级树
    const hierarchyEl = document.getElementById('hierarchy');
    if (hierarchyEl) {
      hierarchyEl.style.display = 'block';
    }

    // 添加展开/收起按钮事件
    const expandAllBtn = document.getElementById('expand-all');
    const collapseAllBtn = document.getElementById('collapse-all');
    const propertiesEl = document.getElementById('properties');
    if (propertiesEl) {
      propertiesEl.style.display = 'block';
    }

    if (expandAllBtn) {
      expandAllBtn.addEventListener('click', () => {
        document.querySelectorAll('.hierarchy-site').forEach((site) => {
          const siteDiv = site as HTMLElement;
          siteDiv.classList.remove('collapsed');
        });
      });
    }

    if (collapseAllBtn) {
      collapseAllBtn.addEventListener('click', () => {
        document.querySelectorAll('.hierarchy-site').forEach((site) => {
          const siteDiv = site as HTMLElement;
          siteDiv.classList.add('collapsed');
        });
      });
    }

    function toggleControlPanel(): void {
      const el = gui.domElement as HTMLElement;
      if (el.style.display === 'none') {
        el.style.display = 'block';
        gui.show();
      } else {
        el.style.display = 'none';
        gui.hide();
      }
    }

    window.addEventListener('keydown', (event: KeyboardEvent) => {
      if (event.key === 'h' || event.key === 'H') {
        toggleControlPanel();
      }
    });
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
  let selectedInstances: { mesh: InstancedMesh2; instanceId: number; colorIndex: number }[] = [];

  const onMouseClick = (event: MouseEvent): void => {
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

  function toggleControlPanel(): void {
    const el = gui.domElement as HTMLElement;
    if (el.style.display === 'none') {
      el.style.display = 'block';
      gui.show();
    } else {
      el.style.display = 'none';
      gui.hide();
    }
  }

  window.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'h' || event.key === 'H') {
      toggleControlPanel();
    }
  });

  // 选中整个元件组
  function selectComponentByRefno(refno: string, loader: AiosInstancedPrepackLoader): void {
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
      console.log(`   跨越几何体数: ${new Set(instances.map((i) => (loader as any).instanceToDataMap.get(i.mesh)?.geoHash)).size}`);

      // 更新 UI
      const selectedEl = document.getElementById('selected-name');
      if (selectedEl) selectedEl.textContent = name || refno;

      // 更新层级树选中状态
      updateHierarchySelection(refno);
      // 更新属性面板
      updatePropertiesPanel(refno);
    }
  }

  // 恢复选中实例的原始颜色
  function restoreSelection(): void {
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
    clearPropertiesPanel();
  }

  // 更新层级树选中状态并自动滚动到选中项
  function updateHierarchySelection(refno: string): void {
    let selectedElement: HTMLElement | null = null;

    document.querySelectorAll('.hierarchy-component').forEach((el) => {
      if ((el as HTMLElement).dataset.refno === refno) {
        el.classList.add('selected');
        selectedElement = el as HTMLElement;
      } else {
        el.classList.remove('selected');
      }
    });

    // 自动滚动到选中的组件
    if (selectedElement) {
      // 确保父级SITE节点是展开的
      const siteDiv = selectedElement.closest('.hierarchy-site') as HTMLElement;
      if (siteDiv && siteDiv.classList.contains('collapsed')) {
        siteDiv.classList.remove('collapsed');
      }

      // 滚动到选中元素
      setTimeout(() => {
        selectedElement.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
          inline: 'nearest'
        });
      }, 100);
    }
  }

  // 更新属性面板
  function updatePropertiesPanel(refno: string): void {
    const propsContainer = document.getElementById('properties-content');
    if (!propsContainer) return;
    const manifest = loader.getInstanceManifest();
    if (!manifest) return;
    const nameTable = manifest.names || [];
    const resolveNameByIndex = (idx: number | undefined | null, fallback: string): string => {
      if (idx !== undefined && idx !== null && idx >= 0 && idx < nameTable.length) {
        return getNameValue(nameTable[idx], fallback);
      }
      return fallback;
    };
    const comp = manifest.components.find((c) => c.refno === refno);
    const tub = manifest.tubings.find((t) => t.refno === refno);
    const instances = comp ? comp.instances : tub ? tub.instances : [];
    const noun = comp ? comp.noun : 'TUBI';
    let name = comp?.name || tub?.name || '';
    if (!name && instances.length > 0) {
      name = resolveNameByIndex(instances[0]?.name_index, refno);
    }
    const siteName = instances.length > 0 ? resolveNameByIndex(instances[0]?.site_name_index, 'Unknown_SITE') : '-';
    const zoneName = instances.length > 0 ? resolveNameByIndex(instances[0]?.zone_name_index, '-') : '-';
    const bbox = loader.getComponentBoundingBox(refno);
    let centerStr = '-';
    let sizeStr = '-';
    if (bbox) {
      const size = new Vector3();
      const center = new Vector3();
      bbox.getSize(size);
      bbox.getCenter(center);
      centerStr = `${center.x.toFixed(2)}, ${center.y.toFixed(2)}, ${center.z.toFixed(2)}`;
      sizeStr = `${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)}`;
    }
    propsContainer.innerHTML = `
      <div class="property-section">
        <div class="property-section-title">基本信息</div>
        <div class="property-item"><span class="property-label">Refno</span><span class="property-value">${refno}</span></div>
        <div class="property-item"><span class="property-label">名称</span><span class="property-value">${name || '-'}</span></div>
        <div class="property-item"><span class="property-label">类型</span><span class="property-value">${noun}</span></div>
        <div class="property-item"><span class="property-label">实例数</span><span class="property-value">${instances.length}</span></div>
      </div>
      <div class="property-section">
        <div class="property-section-title">上下文</div>
        <div class="property-item"><span class="property-label">SITE</span><span class="property-value">${siteName}</span></div>
        <div class="property-item"><span class="property-label">ZONE</span><span class="property-value">${zoneName}</span></div>
      </div>
      <div class="property-section">
        <div class="property-section-title">空间范围</div>
        <div class="property-item"><span class="property-label">中心</span><span class="property-value">${centerStr}</span></div>
        <div class="property-item"><span class="property-label">尺寸</span><span class="property-value">${sizeStr}</span></div>
      </div>
    `;
  }

  function clearPropertiesPanel(): void {
    const propsContainer = document.getElementById('properties-content');
    if (!propsContainer) return;
    propsContainer.innerHTML = '<p style="color: #95E1D3; text-align: center; padding: 20px;">请选择一个组件查看属性</p>';
  }

  // 构建层级树UI
  function buildHierarchyTree(loader: AiosInstancedPrepackLoader): void {
    const manifest = loader.getInstanceManifest();
    if (!manifest) {
      console.warn('⚠️  无法获取 instance manifest');
      return;
    }

    const hierarchyContent = document.getElementById('hierarchy-content');
    if (!hierarchyContent) return;

    const nameTable = manifest.names || [];
    const colorTable = manifest.colors || [];
    const resolveNameByIndex = (idx: number | undefined | null, fallback: string): string => {
      if (
        idx !== undefined
        && idx !== null
        && idx >= 0
        && idx < nameTable.length
      ) {
        return getNameValue(nameTable[idx], fallback);
      }
      return fallback;
    };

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
      const siteName = resolveNameByIndex(siteIdx, 'Unknown_SITE');

      if (!siteGroups.has(siteName)) {
        siteGroups.set(siteName, []);
      }

      const nameIdx = comp.instances[0]?.name_index;
      const compName = resolveNameByIndex(nameIdx, comp.refno);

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
      const siteName = resolveNameByIndex(siteIdx, 'Unknown_SITE');

      if (!siteGroups.has(siteName)) {
        siteGroups.set(siteName, []);
      }

      const nameIdx = tub.instances[0]?.name_index;
      const tubName = resolveNameByIndex(nameIdx, tub.refno);

      siteGroups.get(siteName)!.push({
        refno: tub.refno,
        noun: 'TUBI',
        name: tubName,
        instanceCount: tub.instances.length
      });
    }

    // 渲染层级树
    hierarchyContent.innerHTML = '';

    // 初始化可见性状态
    loader.initializeVisibility();

    for (const [siteName, components] of siteGroups) {
      const siteDiv = document.createElement('div');
      siteDiv.className = 'hierarchy-site';
      siteDiv.dataset.site = siteName;

      const siteHeader = document.createElement('div');
      siteHeader.className = 'hierarchy-site-name';

      // 添加展开/收起图标
      const expandCollapseIcon = document.createElement('span');
      expandCollapseIcon.className = 'expand-collapse-icon';
      expandCollapseIcon.textContent = '▼';
      expandCollapseIcon.style.marginRight = '5px';
      expandCollapseIcon.style.transition = 'transform 0.2s';

      // 添加SITE级别的眼睛图标
      const siteVisibilityIcon = document.createElement('span');
      siteVisibilityIcon.className = 'visibility-toggle visible';
      siteVisibilityIcon.textContent = '👁️';
      siteVisibilityIcon.title = `切换 ${siteName} 可见性`;

      const siteNameSpan = document.createElement('span');
      siteNameSpan.textContent = `📍 ${siteName} (${components.length})`;

      siteHeader.appendChild(expandCollapseIcon);
      siteHeader.appendChild(siteVisibilityIcon);
      siteHeader.appendChild(siteNameSpan);
      siteDiv.appendChild(siteHeader);

      // SITE头部点击展开/收起功能
      siteHeader.addEventListener('click', (e) => {
        e.stopPropagation();
        const isCollapsed = siteDiv.classList.contains('collapsed');
        if (isCollapsed) {
          // 展开
          siteDiv.classList.remove('collapsed');
          expandCollapseIcon.textContent = '▼';
          expandCollapseIcon.style.transform = 'rotate(0deg)';
        } else {
          // 收起
          siteDiv.classList.add('collapsed');
          expandCollapseIcon.textContent = '▶';
          expandCollapseIcon.style.transform = 'rotate(0deg)';
        }
      });

      // SITE眼睛图标点击事件
      siteVisibilityIcon.addEventListener('click', (e) => {
        e.stopPropagation();
        const isVisible = loader.getSiteVisibility(siteName);
        const newVisibility = !isVisible;

        loader.setSiteVisibility(siteName, newVisibility);

        // 更新图标状态
        if (newVisibility) {
          siteVisibilityIcon.classList.remove('hidden');
          siteVisibilityIcon.classList.add('visible');
          siteDiv.classList.remove('hidden');
        } else {
          siteVisibilityIcon.classList.remove('visible');
          siteVisibilityIcon.classList.add('hidden');
          siteDiv.classList.add('hidden');
        }

        // 更新所有子组件的图标状态
        const componentIcons = siteDiv.querySelectorAll('.hierarchy-component .visibility-toggle');
        componentIcons.forEach((icon) => {
          if (newVisibility) {
            icon.classList.remove('hidden');
            icon.classList.add('visible');
          } else {
            icon.classList.remove('visible');
            icon.classList.add('hidden');
          }
        });
      });

      for (const comp of components) {
        const compDiv = document.createElement('div');
        compDiv.className = 'hierarchy-component';
        compDiv.dataset.refno = comp.refno;

        const compInfo = document.createElement('div');
        compInfo.className = 'hierarchy-component-info';

        // 添加组件级别的眼睛图标
        const compVisibilityIcon = document.createElement('span');
        compVisibilityIcon.className = 'visibility-toggle visible';
        compVisibilityIcon.textContent = '👁️';
        compVisibilityIcon.title = `切换 ${comp.name} 可见性`;

        // 添加定位图标
        const compLocateIcon = document.createElement('span');
        compLocateIcon.className = 'locate-toggle';
        compLocateIcon.textContent = '📍';
        compLocateIcon.title = `定位到 ${comp.name}`;

        const compNameEl = document.createElement('span');
        compNameEl.className = 'hierarchy-component-name';
        compNameEl.textContent = `${comp.noun}: ${comp.name}`;

        const compBadge = document.createElement('span');
        compBadge.className = 'hierarchy-component-badge';
        compBadge.textContent = `${comp.instanceCount}`;

        compInfo.appendChild(compVisibilityIcon);
        compInfo.appendChild(compLocateIcon);
        compInfo.appendChild(compNameEl);
        compInfo.appendChild(compBadge);
        compDiv.appendChild(compInfo);

        // 组件眼睛图标点击事件
        compVisibilityIcon.addEventListener('click', (e) => {
          e.stopPropagation();
          const isVisible = loader.getComponentVisibility(comp.refno);
          const newVisibility = !isVisible;

          loader.setComponentVisibility(comp.refno, newVisibility);

          // 更新图标状态
          if (newVisibility) {
            compVisibilityIcon.classList.remove('hidden');
            compVisibilityIcon.classList.add('visible');
            compDiv.classList.remove('hidden');
          } else {
            compVisibilityIcon.classList.remove('visible');
            compVisibilityIcon.classList.add('hidden');
            compDiv.classList.add('hidden');
          }
        });

        // 定位图标点击事件
        compLocateIcon.addEventListener('click', (e) => {
          e.stopPropagation();
          locateToComponent(comp.refno, loader);
        });

        // 点击层级树元件，选中 3D 模型
        compDiv.addEventListener('click', (e) => {
          // 如果点击的是眼睛图标或定位图标，不触发选中
          if (e.target === compVisibilityIcon || e.target === compLocateIcon) return;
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
