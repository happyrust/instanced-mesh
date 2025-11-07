# 模型对比说明

## 概述

本文档说明如何对比 Instanced Prepack 格式和原始 GLB 文件的加载效果。

## 文件准备

### 1. Instanced Prepack 文件
位置: `public/bundles/21491_18946/`
- `manifest.json` - 主清单
- `geometry_manifest.json` - 几何清单
- `instances.json` - 实例清单
- `geometry.glb` - 几何库

### 2. 原始 GLB 文件
位置: `public/bundles/火车卸车鹤管_B1.glb`

## 对比方法

### 方法一：使用对比页面（推荐）

1. 启动开发服务器：
```bash
npm run start
```

2. 在浏览器中打开：
```
http://localhost:5173/examples/aios-prepack-loader.html
```

3. 查看控制台输出，包括：
   - 场景大小
   - 场景中心
   - 实例数量
   - 三角形数量

### 方法二：使用分析脚本

1. 在浏览器控制台运行分析脚本（需要先配置）

2. 脚本会自动对比两个模型并输出：
   - 基本统计信息
   - 包围盒对比
   - 差异分析

## 预期结果

如果两种格式导出正确，应该满足：

### 几何数据
- ✅ 三角形数量相同
- ✅ 顶点数量相同
- ✅ 包围盒大小相近（误差 < 1 单位）

### 场景位置
- ✅ 场景中心位置相同
- ✅ 模型朝向一致
- ✅ 相机视角相同

### 单位转换
当前配置：
- 导出单位：`mm -> mm` （无转换，因子 = 1.0）
- 前端加载：使用 mm 单位
- 应该效果：两个模型完全一致

## 常见问题

### Q: 场景大小不一致
**可能原因：**
- 单位转换因子设置错误
- 矩阵编码/解码问题
- 包围盒计算方法不同

**解决方法：**
检查 `aios-prepack-loader.ts` 中的单位转换逻辑

### Q: 场景中心偏移
**可能原因：**
- 平移矩阵处理不正确
- 坐标系统差异

**解决方法：**
验证 `encode_matrix` 函数中的平移部分

### Q: 模型显示但位置错误
**可能原因：**
- 旋转/缩放矩阵被错误缩放
- 修正因子应用不当

**解决方法：**
检查前端加载器中的矩阵修正逻辑

## 调试技巧

### 1. 查看控制台日志
启用 verbose 模式：
```typescript
const loader = new AiosInstancedPrepackLoader(scene, true); // verbose = true
```

### 2. 检查包围盒
在控制台运行：
```javascript
// 查看 InstancedMesh2 的包围盒
const meshes = loader.getInstancedMeshes();
meshes.forEach((mesh, i) => {
  mesh.computeBoundingBox();
  console.log(`Mesh ${i}:`, mesh.boundingBox);
});
```

### 3. 对比矩阵数据
```javascript
// 查看第一个实例的矩阵
const matrix = new Matrix4();
meshes[0].getMatrixAt(0, matrix);
console.log('Instance 0 matrix:', matrix.elements);
```

## 验证清单

- [ ] 场景大小相同
- [ ] 场景中心相同
- [ ] 三角形数量相同
- [ ] 实例数量正确
- [ ] 材质颜色一致
- [ ] 模型朝向正确
- [ ] 相机位置合适
- [ ] 没有缩放异常
- [ ] 没有位置偏移
- [ ] BVH 正常工作

## 性能对比

### Instanced Prepack 优势：
1. **内存效率** - 几何体共享，内存占用更小
2. **渲染性能** - 使用 GPU instancing，drawcall 更少
3. **加载速度** - 可以增量加载，支持 LOD
4. **可扩展性** - 支持大规模场景

### 原始 GLB：
1. **简单直接** - 标准格式，兼容性好
2. **完整数据** - 包含所有原始信息
3. **易于调试** - 可以直接在 3D 软件中打开

## 结论

Instanced Prepack 格式应该与原始 GLB 产生完全相同的视觉效果，但具有更好的性能和可扩展性。如果发现差异，请检查：

1. 单位转换配置
2. 矩阵编码/解码逻辑
3. 包围盒计算方法
4. 前端加载器实现

