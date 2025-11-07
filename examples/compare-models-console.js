/**
 * 对比 mm 单位的 Instanced Prepack 和原始 GLB
 * 在浏览器控制台运行此脚本
 */

import { Box3, Matrix4, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/Addons.js';

async function compareModels() {
  console.log('🔍 开始对比分析...\n');
  
  const loader = new GLTFLoader();
  
  try {
    // ========== 分析 Instanced Prepack (mm) ==========
    console.log('📦 分析 Instanced Prepack (mm)...');
    
    const manifestResp = await fetch('/bundles/21491_18946_mm/manifest.json');
    if (!manifestResp.ok) throw new Error('无法加载 manifest.json');
    const manifest = await manifestResp.json();
    
    console.log(`   单位转换: ${manifest.unit_conversion}`);
    
    const geoManifestResp = await fetch('/bundles/21491_18946_mm/' + manifest.geometry_manifest);
    const geoManifest = await geoManifestResp.json();
    
    const instManifestResp = await fetch('/bundles/21491_18946_mm/' + manifest.instance_manifest);
    const instManifest = await instManifestResp.json();
    
    const geometryGltf = await loader.loadAsync('/bundles/21491_18946_mm/' + manifest.geometry_asset);
    
    // 计算统计信息
    let prepackTriangleCount = 0;
    let prepackVertexCount = 0;
    
    for (const geo of geoManifest.geometries) {
      const instanceCount = instManifest.components.reduce((acc, comp) => {
        return acc + comp.instances.filter(inst => inst.geo_hash === geo.geo_hash).length;
      }, 0) + instManifest.tubings.reduce((acc, tub) => {
        return acc + tub.instances.filter(inst => inst.geo_hash === geo.geo_hash).length;
      }, 0);
      
      prepackTriangleCount += geo.triangle_count * instanceCount;
      prepackVertexCount += geo.vertex_count;
    }
    
    // 计算包围盒
    const prepackBbox = new Box3();
    for (const component of instManifest.components) {
      for (const instance of component.instances) {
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
            prepackBbox.expandByPoint(corner);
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
            prepackBbox.expandByPoint(corner);
          });
        }
      }
    }
    
    const prepackSize = new Vector3();
    const prepackCenter = new Vector3();
    prepackBbox.getSize(prepackSize);
    prepackBbox.getCenter(prepackCenter);
    
    console.log('✅ Instanced Prepack 分析完成\n');
    
    // ========== 分析原始 GLB ==========
    console.log('📦 分析原始 GLB...');
    
    const glbGltf = await loader.loadAsync('/bundles/火车卸车鹤管_B1.glb');
    
    let glbMeshCount = 0;
    let glbTriangleCount = 0;
    let glbVertexCount = 0;
    const glbBbox = new Box3();
    
    glbGltf.scene.traverse((child) => {
      if (child instanceof Mesh) {
        glbMeshCount++;
        
        if (child.geometry) {
          if (child.geometry.index) {
            glbTriangleCount += child.geometry.index.count / 3;
          }
          
          const positions = child.geometry.attributes.position;
          if (positions) {
            glbVertexCount += positions.count;
          }
          
          child.geometry.computeBoundingBox();
          if (child.geometry.boundingBox) {
            const worldBbox = child.geometry.boundingBox.clone();
            worldBbox.applyMatrix4(child.matrixWorld);
            glbBbox.union(worldBbox);
          }
        }
      }
    });
    
    const glbSize = new Vector3();
    const glbCenter = new Vector3();
    glbBbox.getSize(glbSize);
    glbBbox.getCenter(glbCenter);
    
    console.log('✅ 原始 GLB 分析完成\n');
    
    // ========== 对比结果 ==========
    console.log('📊 ========== 对比结果 ==========\n');
    
    console.group('🔢 基本统计');
    console.table({
      'Instanced Prepack (mm)': {
        '唯一几何体': geoManifest.geometries.length,
        '实例数量': manifest.stats.total_instances,
        '三角形数': Math.floor(prepackTriangleCount).toLocaleString(),
        '顶点数': prepackVertexCount.toLocaleString(),
      },
      'Original GLB': {
        'Mesh 数量': glbMeshCount,
        '实例数量': 'N/A',
        '三角形数': Math.floor(glbTriangleCount).toLocaleString(),
        '顶点数': glbVertexCount.toLocaleString(),
      }
    });
    console.groupEnd();
    
    console.group('📦 包围盒对比');
    console.log('Instanced Prepack (mm):');
    console.log(`  大小: ${prepackSize.x.toFixed(2)} x ${prepackSize.y.toFixed(2)} x ${prepackSize.z.toFixed(2)}`);
    console.log(`  中心: (${prepackCenter.x.toFixed(2)}, ${prepackCenter.y.toFixed(2)}, ${prepackCenter.z.toFixed(2)})`);
    console.log(`  最小值: (${prepackBbox.min.x.toFixed(2)}, ${prepackBbox.min.y.toFixed(2)}, ${prepackBbox.min.z.toFixed(2)})`);
    console.log(`  最大值: (${prepackBbox.max.x.toFixed(2)}, ${prepackBbox.max.y.toFixed(2)}, ${prepackBbox.max.z.toFixed(2)})`);
    
    console.log('\nOriginal GLB:');
    console.log(`  大小: ${glbSize.x.toFixed(2)} x ${glbSize.y.toFixed(2)} x ${glbSize.z.toFixed(2)}`);
    console.log(`  中心: (${glbCenter.x.toFixed(2)}, ${glbCenter.y.toFixed(2)}, ${glbCenter.z.toFixed(2)})`);
    console.log(`  最小值: (${glbBbox.min.x.toFixed(2)}, ${glbBbox.min.y.toFixed(2)}, ${glbBbox.min.z.toFixed(2)})`);
    console.log(`  最大值: (${glbBbox.max.x.toFixed(2)}, ${glbBbox.max.y.toFixed(2)}, ${glbBbox.max.z.toFixed(2)})`);
    
    // 计算差异
    const sizeDiff = new Vector3().subVectors(prepackSize, glbSize);
    const centerDiff = new Vector3().subVectors(prepackCenter, glbCenter);
    const sizeDiffLength = sizeDiff.length();
    const centerDiffLength = centerDiff.length();
    
    console.log('\n差异分析:');
    console.log(`  大小差异: ${sizeDiff.x.toFixed(2)} x ${sizeDiff.y.toFixed(2)} x ${sizeDiff.z.toFixed(2)}`);
    console.log(`  大小差异距离: ${sizeDiffLength.toFixed(2)}`);
    console.log(`  中心差异: (${centerDiff.x.toFixed(2)}, ${centerDiff.y.toFixed(2)}, ${centerDiff.z.toFixed(2)})`);
    console.log(`  中心距离: ${centerDiffLength.toFixed(2)}`);
    
    // 判断是否一致
    const sizeMatch = sizeDiffLength < 1.0;
    const centerMatch = centerDiffLength < 1.0;
    const triangleMatch = Math.abs(prepackTriangleCount - glbTriangleCount) < 1;
    
    console.log('\n✅ 一致性检查:');
    console.log(`  包围盒大小: ${sizeMatch ? '✅ 一致' : '❌ 不一致'} (差异: ${sizeDiffLength.toFixed(2)})`);
    console.log(`  包围盒中心: ${centerMatch ? '✅ 一致' : '❌ 不一致'} (差异: ${centerDiffLength.toFixed(2)})`);
    console.log(`  三角形数: ${triangleMatch ? '✅ 一致' : '❌ 不一致'} (差异: ${Math.abs(prepackTriangleCount - glbTriangleCount)})`);
    
    console.groupEnd();
    
    // ========== 问题分析 ==========
    if (!sizeMatch || !centerMatch) {
      console.group('⚠️  问题分析');
      
      if (sizeDiffLength > 100) {
        console.warn('❌ 包围盒大小差异过大！可能的原因：');
        console.warn('   1. 单位转换问题 - 检查是否真的使用了 mm -> mm');
        console.warn('   2. 矩阵编码问题 - 检查 encode_matrix 函数');
        console.warn('   3. 包围盒计算问题 - 检查几何体的 bounding_box 是否正确');
      } else if (sizeDiffLength > 1.0) {
        console.warn('⚠️  包围盒大小存在小差异，可能是：');
        console.warn('   1. 浮点数精度问题');
        console.warn('   2. 包围盒计算方法不同');
      }
      
      if (centerDiffLength > 100) {
        console.warn('❌ 包围盒中心差异过大！可能的原因：');
        console.warn('   1. 平移矩阵处理不正确');
        console.warn('   2. 坐标系统差异');
        console.warn('   3. 实例矩阵应用错误');
      } else if (centerDiffLength > 1.0) {
        console.warn('⚠️  包围盒中心存在小差异，可能是：');
        console.warn('   1. 浮点数精度问题');
        console.warn('   2. 矩阵计算顺序不同');
      }
      
      console.groupEnd();
    } else {
      console.log('\n✅ 两个模型完全一致！');
    }
    
    // ========== 详细数据 ==========
    console.group('📋 详细数据');
    console.log('Instanced Prepack 统计:', manifest.stats);
    console.log('几何体数量:', geoManifest.geometries.length);
    console.log('实例数量:', instManifest.components.length + instManifest.tubings.length);
    console.groupEnd();
    
  } catch (error) {
    console.error('❌ 对比失败:', error);
    console.error('错误详情:', error.stack);
  }
}

// 运行对比
compareModels();



