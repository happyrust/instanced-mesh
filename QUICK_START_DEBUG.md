# 🚀 快速调试指南 - instanced-5107 无法显示

## ✅ 数据验证结果

我已经验证了所有数据文件：

- ✅ manifest.json - 格式正确，包含 119 个几何体，16537 个实例
- ✅ geometry_manifest.json - 包含 119 个几何体定义
- ✅ instances_21491.json - 包含 4285 个元件，484 个管道
- ✅ geometry.glb - 文件完整 (303 KB)
- ✅ geo_hash 匹配 - 实例和几何体的哈希值对应正确

**数据本身没有问题！** 如果模型不显示，很可能是以下原因之一。

## 🔍 立即执行的 3 个步骤

### 步骤 1: 启动开发服务器

```bash
cd /Volumes/DPC/work/plant-code/instanced-mesh
npm start
```

### 步骤 2: 打开诊断工具

在浏览器打开：
```
http://localhost:5173/examples/debug-loader.html
```

这个工具会自动测试所有文件的加载状态。**截图保存结果。**

### 步骤 3: 打开主页面并查看控制台

在浏览器打开：
```
http://localhost:5173/examples/aios-prepack-loader.html?bundle=instanced-5107
```

按 `F12` 或 `Cmd+Option+I` 打开开发者工具，查看 Console 标签页。

## 📋 预期看到的内容

### Console 应该显示：

```
开始加载 AIOS Instanced Prepack Bundle: instanced-5107...
🚀 加载 Instanced Prepack Bundle...
📦 Manifest 加载完成:
   - 格式: 多数据库
   - 唯一几何体: 119
   - 总实例数: 16537
📦 加载几何库 GLB: /bundles/instanced-5107/geometry.glb
   ✅ 从 GLB 中提取了 119 个几何体
📦 几何清单加载完成: 119 个几何体
📦 实例清单加载完成 (DB 21491):
   - 元件组: 4285
   - 管道组: 484
📊 按 geo_hash 分组:
   - 唯一 geo_hash: 119
(... 创建 119 个 InstancedMesh2 ...)
✅ 加载完成！
   - 成功加载 119/119 个几何体
   - 成功加载 16537/16537 个实例
```

### Network 标签应该显示：

- ✅ manifest.json - 200 OK (495 B)
- ✅ geometry_manifest.json - 200 OK (89 KB)
- ✅ geometry.glb - 200 OK (303 KB)
- ✅ instances_21491.json - 200 OK (~11 MB)

## 🐛 常见问题排查

### 问题 A: 日志显示加载完成，但看不到模型

**原因**: 相机位置或场景尺度问题

**解决方案**:

1. 点击右侧 GUI 面板的 **"Fit View"** 按钮
2. 使用鼠标滚轮大幅缩放（尝试放大和缩小）
3. 右键拖动平移视角
4. 在 Console 中执行：

```javascript
// 强制移动相机到能看到模型的位置
camera.position.set(200000, 200000, 200000);
camera.lookAt(0, 0, 0);
controls.update();
```

### 问题 B: 加载卡住或很慢

**原因**: instances_21491.json 文件 11MB，需要时间加载

**解决**:
- 等待 20-30 秒
- 查看 Network 标签，确认文件正在下载
- 检查浏览器是否显示 "Loading..." 状态

### 问题 C: Network 显示 404 错误

**原因**: 文件路径错误

**解决**:
```bash
# 检查文件是否存在
ls -lh /Volumes/DPC/work/plant-code/instanced-mesh/public/bundles/instanced-5107/

# 如果缺少文件，重新复制
cp /Volumes/DPC/work/plant-code/gen-model-fork/output/instanced-5107/* \
   /Volumes/DPC/work/plant-code/instanced-mesh/public/bundles/instanced-5107/
```

### 问题 D: Console 显示 JavaScript 错误

**常见错误及解决**:

1. **"Cannot read property 'length' of undefined"**
   - 某个数据字段缺失
   - 在 Console 运行诊断命令（见下方）

2. **"GLTFLoader: ..."** 错误
   - GLB 文件损坏
   - 重新复制 geometry.glb

3. **"Unexpected token"** 或 JSON 错误
   - JSON 文件损坏
   - 重新复制所有文件

## 🔬 Console 诊断命令

在浏览器 Console 中执行以下命令来诊断问题：

```javascript
// 1. 检查场景中有多少对象
console.log('Scene children:', scene.children.length);
console.log('Scene children types:', scene.children.map(c => c.type));

// 2. 检查 InstancedMesh2 数量
const instMeshes = scene.children.filter(c => c.type === 'InstancedMesh2');
console.log('InstancedMesh2 count:', instMeshes.length);

// 3. 检查第一个 mesh 的详细信息
if (instMeshes.length > 0) {
  const mesh = instMeshes[0];
  console.log('First mesh info:', {
    count: mesh.count,
    visible: mesh.visible,
    position: mesh.position,
    scale: mesh.scale,
    material: mesh.material.type,
    geometry: {
      type: mesh.geometry.type,
      vertexCount: mesh.geometry.attributes.position?.count
    }
  });
  
  // 检查第一个实例的矩阵
  const m = new THREE.Matrix4();
  mesh.getMatrixAt(0, m);
  console.log('First instance matrix:', m.elements);
}

// 4. 计算场景包围盒
const bbox = new THREE.Box3();
scene.traverse(obj => {
  if (obj.isMesh || obj.type === 'InstancedMesh2') {
    bbox.expandByObject(obj);
  }
});
console.log('Scene bounding box:', {
  min: bbox.min,
  max: bbox.max,
  size: bbox.getSize(new THREE.Vector3()),
  center: bbox.getCenter(new THREE.Vector3())
});

// 5. 检查相机状态
console.log('Camera info:', {
  position: camera.position,
  target: controls.target,
  near: camera.near,
  far: camera.far,
  fov: camera.fov
});
```

## 🎯 如果所有测试都通过但仍看不见

可能是场景尺度问题。尝试以下操作：

1. **调整相机远裁剪面**:
```javascript
camera.far = 10000000; // 10,000 km
camera.updateProjectionMatrix();
```

2. **移动到极远位置观察**:
```javascript
camera.position.set(500000, 500000, 500000);
controls.target.set(0, 0, 0);
controls.update();
```

3. **检查模型是否太小或太大**:
```javascript
// 在 Console 中查看上面计算的 bbox.size
// 如果 size 是几百万，说明模型很大（单位是 mm）
// 如果 size 是几十，说明模型很小
```

## 📊 对比测试

测试旧数据集确认加载器工作正常：

```
http://localhost:5173/examples/aios-prepack-loader.html?bundle=21491_18946_mm
```

如果旧数据集能显示，说明：
- ✅ 加载器代码正常
- ✅ Three.js 环境正常
- ❓ 可能是新数据集的尺度或单位问题

## 📸 需要提供的信息

如果以上所有步骤都无法解决，请提供：

1. **浏览器 Console 的完整截图**（从 "开始加载" 到最后）
2. **Network 标签的截图**（显示所有请求的状态和大小）
3. **诊断工具页面的截图**
4. **上述诊断命令的输出**（复制粘贴所有输出）

## 🎬 推荐调试顺序

1. ✅ 数据验证 - **已完成，数据完整**
2. → 启动服务器并打开诊断工具
3. → 检查 Network 标签确认文件加载
4. → 查看 Console 是否有错误
5. → 尝试 "Fit View" 和相机操作
6. → 运行 Console 诊断命令
7. → 对比测试旧数据集

---

**提示**: 最有可能的原因是相机位置不对或场景尺度问题。instanced-5107 数据集使用 mm 单位，模型可能非常大，需要调整相机距离。











