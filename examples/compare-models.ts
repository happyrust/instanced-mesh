/**
 * 对比 Instanced Prepack 和原始 GLB 的模型效果
 * 
 * 使用方法:
 * 1. 确保已导出 instanced prepack 到 public/bundles/
 * 2. 确保原始 GLB 文件可访问
 * 3. 在浏览器控制台查看对比结果
 */

import { Main, PerspectiveCameraAuto } from '@three.ez/main';
import {
  AmbientLight,
  Box3,
  Color,
  DirectionalLight,
  Fog,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Scene,
  Vector3
} from 'three';
import { GLTFLoader, OrbitControls } from 'three/examples/jsm/Addons.js';
import { InstancedMesh2 } from '../src/index.js';

// ========== 对比分析 ==========

interface ModelStats {
  meshCount: number;
  triangleCount: number;
  vertexCount: number;
  boundingBox: {
    min: Vector3;
    max: Vector3;
    size: Vector3;
    center: Vector3;
  };
  materials: string[];
  instanceCount?: number;
}

async function analyzeGLB(url: string): Promise<ModelStats> {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);
  
  const stats: ModelStats = {
    meshCount: 0,
    triangleCount: 0,
    vertexCount: 0,
    boundingBox: {
      min: new Vector3(),
      max: new Vector3(),
      size: new Vector3(),
      center: new Vector3()
    },
    materials: []
  };

  const bbox = new Box3();
  const materialSet = new Set<string>();

  gltf.scene.traverse((child) => {
    if (child instanceof Mesh) {
      stats.meshCount++;
      
      if (child.geometry) {
        if (child.geometry.index) {
          stats.triangleCount += child.geometry.index.count / 3;
        }
        
        const positions = child.geometry.attributes.position;
        if (positions) {
          stats.vertexCount += positions.count;
        }
        
        // 更新包围盒
        child.geometry.computeBoundingBox();
        if (child.geometry.boundingBox) {
          const worldBbox = child.geometry.boundingBox.clone();
          worldBbox.applyMatrix4(child.matrixWorld);
          bbox.union(worldBbox);
        }
      }
      
      // 收集材质信息
      if (child.material) {
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach(mat => {
          materialSet.add(mat.name || mat.type);
        });
      }
    }
  });

  bbox.getMin(stats.boundingBox.min);
  bbox.getMax(stats.boundingBox.max);
  bbox.getSize(stats.boundingBox.size);
  bbox.getCenter(stats.boundingBox.center);
  stats.materials = Array.from(materialSet);

  return stats;
}

async function analyzeInstancedPrepack(manifestUrl: string, baseUrl: string): Promise<ModelStats> {
  // 加载 manifest
  const manifestResp = await fetch(manifestUrl);
  const manifest = await manifestResp.json();
  
  // 加载 geometry manifest
  const geoManifestResp = await fetch(baseUrl + manifest.geometry_manifest);
  const geoManifest = await geoManifestResp.json();
  
  // 加载 instance manifest
  const instManifestResp = await fetch(baseUrl + manifest.instance_manifest);
  const instManifest = await instManifestResp.json();
  
  // 加载 geometry GLB
  const loader = new GLTFLoader();
  const geometryGltf = await loader.loadAsync(baseUrl + manifest.geometry_asset);
  
  const stats: ModelStats = {
    meshCount: geoManifest.geometries.length,
    triangleCount: 0,
    vertexCount: 0,
    boundingBox: {
      min: new Vector3(),
      max: new Vector3(),
      size: new Vector3(),
      center: new Vector3()
    },
    materials: [],
    instanceCount: manifest.stats.total_instances
  };

  // 统计几何体信息
  for (const geo of geoManifest.geometries) {
    stats.triangleCount += geo.triangle_count * (instManifest.components.reduce((acc, comp) => {
      return acc + comp.instances.filter(inst => inst.geo_hash === geo.geo_hash).length;
    }, 0) + instManifest.tubings.reduce((acc, tub) => {
      return acc + tub.instances.filter(inst => inst.geo_hash === geo.geo_hash).length;
    }, 0));
    
    stats.vertexCount += geo.vertex_count;
  }

  // 计算包围盒（使用 geometry manifest 中的信息）
  const bbox = new Box3();
  
  // 遍历所有实例计算包围盒
  for (const component of instManifest.components) {
    for (const instance of component.instances) {
      const geo = geoManifest.geometries.find(g => g.geo_hash === instance.geo_hash);
      if (geo && geo.bounding_box) {
        const localMin = new Vector3(...geo.bounding_box.min);
        const localMax = new Vector3(...geo.bounding_box.max);
        const matrix = new Matrix4().fromArray(instance.matrix);
        
        // 变换包围盒的8个顶点
        const corners = [
          new Vector3(localMin.x, localMin.y, localMin.z),
          new Vector3(localMax.x, localMin.y, localMin.z),
          new Vector3(localMin.x, localMax.y, localMin.z),
          new Vector3(localMax.x, localMax.y, localMin.z),
          new Vector3(localMin.x, localMin.y, localMax.z),
          new Vector3(localMax.x, localMin.y, localMax.z),
          new Vector3(localMin.x, localMax.y, localMax.z),
          new Vector3(localMax.x, localMax.y, localMax.z),
        ];
        
        corners.forEach(corner => {
          corner.applyMatrix4(matrix);
          bbox.expandByPoint(corner);
        });
      }
    }
  }
  
  for (const tubing of instManifest.tubings) {
    for (const instance of tubing.instances) {
      const geo = geoManifest.geometries.find(g => g.geo_hash === instance.geo_hash);
      if (geo && geo.bounding_box) {
        const localMin = new Vector3(...geo.bounding_box.min);
        const localMax = new Vector3(...geo.bounding_box.max);
        const matrix = new Matrix4().fromArray(instance.matrix);
        
        const corners = [
          new Vector3(localMin.x, localMin.y, localMin.z),
          new Vector3(localMax.x, localMin.y, localMin.z),
          new Vector3(localMin.x, localMax.y, localMin.z),
          new Vector3(localMax.x, localMax.y, localMin.z),
          new Vector3(localMin.x, localMin.y, localMax.z),
          new Vector3(localMax.x, localMin.y, localMax.z),
          new Vector3(localMin.x, localMax.y, localMax.z),
          new Vector3(localMax.x, localMax.y, localMax.z),
        ];
        
        corners.forEach(corner => {
          corner.applyMatrix4(matrix);
          bbox.expandByPoint(corner);
        });
      }
    }
  }

  bbox.getMin(stats.boundingBox.min);
  bbox.getMax(stats.boundingBox.max);
  bbox.getSize(stats.boundingBox.size);
  bbox.getCenter(stats.boundingBox.center);
  
  // 收集 noun 作为材质类型
  const nounSet = new Set<string>();
  for (const geo of geoManifest.geometries) {
    geo.nouns.forEach(noun => nounSet.add(noun));
  }
  stats.materials = Array.from(nounSet);

  return stats;
}

function compareStats(prepackStats: ModelStats, glbStats: ModelStats) {
  console.group('📊 模型对比结果');
  
  console.group('🔢 基本统计');
  console.table({
    'Instanced Prepack': {
      'Mesh 数量': prepackStats.meshCount,
      '实例数量': prepackStats.instanceCount || 'N/A',
      '三角形数': Math.floor(prepackStats.triangleCount).toLocaleString(),
      '顶点数': prepackStats.vertexCount.toLocaleString(),
      '材质类型': prepackStats.materials.length
    },
    'Original GLB': {
      'Mesh 数量': glbStats.meshCount,
      '实例数量': 'N/A',
      '三角形数': Math.floor(glbStats.triangleCount).toLocaleString(),
      '顶点数': glbStats.vertexCount.toLocaleString(),
      '材质类型': glbStats.materials.length
    }
  });
  console.groupEnd();

  console.group('📦 包围盒对比');
  console.log('Instanced Prepack:');
  console.log(`  大小: ${prepackStats.boundingBox.size.x.toFixed(2)} x ${prepackStats.boundingBox.size.y.toFixed(2)} x ${prepackStats.boundingBox.size.z.toFixed(2)}`);
  console.log(`  中心: (${prepackStats.boundingBox.center.x.toFixed(2)}, ${prepackStats.boundingBox.center.y.toFixed(2)}, ${prepackStats.boundingBox.center.z.toFixed(2)})`);
  console.log(`  范围: [${prepackStats.boundingBox.min.x.toFixed(2)}, ${prepackStats.boundingBox.max.x.toFixed(2)}], [${prepackStats.boundingBox.min.y.toFixed(2)}, ${prepackStats.boundingBox.max.y.toFixed(2)}], [${prepackStats.boundingBox.min.z.toFixed(2)}, ${prepackStats.boundingBox.max.z.toFixed(2)}]`);
  
  console.log('\nOriginal GLB:');
  console.log(`  大小: ${glbStats.boundingBox.size.x.toFixed(2)} x ${glbStats.boundingBox.size.y.toFixed(2)} x ${glbStats.boundingBox.size.z.toFixed(2)}`);
  console.log(`  中心: (${glbStats.boundingBox.center.x.toFixed(2)}, ${glbStats.boundingBox.center.y.toFixed(2)}, ${glbStats.boundingBox.center.z.toFixed(2)})`);
  console.log(`  范围: [${glbStats.boundingBox.min.x.toFixed(2)}, ${glbStats.boundingBox.max.x.toFixed(2)}], [${glbStats.boundingBox.min.y.toFixed(2)}, ${glbStats.boundingBox.max.y.toFixed(2)}], [${glbStats.boundingBox.min.z.toFixed(2)}, ${glbStats.boundingBox.max.z.toFixed(2)}]`);
  
  // 计算差异
  const sizeDiff = new Vector3().subVectors(prepackStats.boundingBox.size, glbStats.boundingBox.size);
  const centerDiff = new Vector3().subVectors(prepackStats.boundingBox.center, glbStats.boundingBox.center);
  
  console.log('\n差异:');
  console.log(`  大小差异: ${sizeDiff.x.toFixed(2)} x ${sizeDiff.y.toFixed(2)} x ${sizeDiff.z.toFixed(2)}`);
  console.log(`  中心差异: (${centerDiff.x.toFixed(2)}, ${centerDiff.y.toFixed(2)}, ${centerDiff.z.toFixed(2)})`);
  console.log(`  中心距离: ${centerDiff.length().toFixed(2)}`);
  
  console.groupEnd();

  console.group('🎨 材质/类型');
  console.log('Instanced Prepack:', prepackStats.materials);
  console.log('Original GLB:', glbStats.materials);
  console.groupEnd();

  console.groupEnd();

  // 判断是否一致
  const sizeMatch = sizeDiff.length() < 1.0; // 1 单位的误差
  const centerMatch = centerDiff.length() < 1.0;
  
  if (sizeMatch && centerMatch) {
    console.log('✅ 两个模型的包围盒基本一致！');
  } else {
    console.warn('⚠️  两个模型的包围盒存在差异，可能需要检查单位转换或变换矩阵');
  }
}

// ========== 主函数 ==========

async function main() {
  console.log('🔍 开始对比分析...\n');

  try {
    // 分析 Instanced Prepack
    console.log('📦 分析 Instanced Prepack...');
    const prepackStats = await analyzeInstancedPrepack(
      '/bundles/21491_18946/manifest.json',
      '/bundles/21491_18946/'
    );
    console.log('✅ Instanced Prepack 分析完成\n');

    // 分析原始 GLB
    console.log('📦 分析原始 GLB...');
    // 注意：这里需要将 GLB 文件复制到 public 目录才能通过 web 服务器访问
    // 或者使用相对路径
    const glbStats = await analyzeGLB('/bundles/火车卸车鹤管_B1.glb');
    console.log('✅ 原始 GLB 分析完成\n');

    // 对比结果
    compareStats(prepackStats, glbStats);

  } catch (error) {
    console.error('❌ 分析失败:', error);
  }
}

main();

