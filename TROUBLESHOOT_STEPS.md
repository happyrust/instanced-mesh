# 🔧 立即排查步骤

## 第一步：启动服务器并打开诊断工具

```bash
# 在终端执行
cd /Volumes/DPC/work/plant-code/instanced-mesh
npm start
```

然后在浏览器中打开：
1. **诊断页面**: http://localhost:5173/examples/debug-loader.html
2. **主页面**: http://localhost:5173/examples/aios-prepack-loader.html?bundle=instanced-5107

## 第二步：查看浏览器控制台

在主页面按 `F12` 或 `Cmd+Option+I`，查看 Console 标签页。

### 预期看到的日志（正常情况）：

```
开始加载 AIOS Instanced Prepack Bundle: instanced-5107...
🚀 加载 Instanced Prepack Bundle...
   Manifest URL: /bundles/instanced-5107/manifest.json
   Base URL: /bundles/instanced-5107/

📦 Manifest 加载完成:
   - 版本: 0.1.0
   - 格式: 多数据库
   - 唯一几何体: 119
   - 总实例数: 16537
   - 数据库数: 1
     DB 21491: 4285 元件, 484 管道
   - 单位转换: 无转换 (mm) (因子=1)

📦 加载几何库 GLB: /bundles/instanced-5107/geometry.glb
   ✅ 从 GLB 中提取了 119 个几何体

📦 几何清单加载完成: 119 个几何体

📦 实例清单加载完成 (DB 21491):
   - 元件组: 4285
   - 管道组: 484

📊 按 geo_hash 分组:
   - 唯一 geo_hash: 119

📦 创建 InstancedMesh2: geo_hash=xxx
   ... (重复 119 次)

✅ 加载完成！
   - 成功加载 119/119 个几何体
   - 成功加载 16537/16537 个实例
   - 总三角形数: xxxxx

📐 Fit to View:
   场景对角线: xxxx
   相机距离: xxxx
   控制器范围: xxx - xxx

场景大小: xxx x xxx x xxx
场景中心: xxx, xxx, xxx
相机距离: xxx
```

## 常见错误及解决方案

### ❌ 错误 1: "Failed to fetch"

**原因**: 文件不存在或路径错误

**解决**:
```bash
# 检查文件
ls -la /Volumes/DPC/work/plant-code/instanced-mesh/public/bundles/instanced-5107/

# 应该看到 4 个文件:
# manifest.json (495 字节)
# geometry_manifest.json (89 KB)
# geometry.glb (303 KB)
# instances_21491.json (11 MB)
```

### ❌ 错误 2: "Unexpected token" 或 JSON 解析错误

**原因**: JSON 文件损坏

**解决**:
```bash
cd /Volumes/DPC/work/plant-code/instanced-mesh/public/bundles/instanced-5107/
jq . manifest.json > /dev/null && echo "OK" || echo "损坏"
jq . geometry_manifest.json > /dev/null && echo "OK" || echo "损坏"
jq . instances_21491.json > /dev/null && echo "OK" || echo "损坏"
```

如果损坏，重新复制：
```bash
rm -rf /Volumes/DPC/work/plant-code/instanced-mesh/public/bundles/instanced-5107/*
cp /Volumes/DPC/work/plant-code/gen-model-fork/output/instanced-5107/* \
   /Volumes/DPC/work/plant-code/instanced-mesh/public/bundles/instanced-5107/
```

### ❌ 错误 3: GLTFLoader 错误

**可能原因**: GLB 文件问题

**解决**:
```bash
# 检查 GLB 文件
file /Volumes/DPC/work/plant-code/instanced-mesh/public/bundles/instanced-5107/geometry.glb

# 应该输出: glTF binary (version 2.0)
```

### ⚠️ 错误 4: 模型加载但看不见

**可能原因**:
1. 相机位置问题
2. 模型太小或太大
3. 颜色问题（全白或全黑）

**解决**:
1. 在页面右侧 GUI 面板点击 "Fit View" 按钮
2. 使用鼠标滚轮缩放
3. 检查统计面板显示的实例数是否正确

## 数据验证命令

```bash
cd /Volumes/DPC/work/plant-code/instanced-mesh/public/bundles/instanced-5107/

# 1. 验证 manifest
echo "=== Manifest ==="
cat manifest.json | jq '{version, total_dbs, total_instances, total_unique_geometries}'

# 2. 验证几何体数量
echo "=== Geometry Count ==="
cat geometry_manifest.json | jq '.geometries | length'

# 3. 验证实例数据
echo "=== Instance Data ==="
cat instances_21491.json | jq '{colors: (.colors | length), names: (.names | length), components: (.components | length), tubings: (.tubings | length)}'

# 4. 验证第一个元件
echo "=== First Component ==="
cat instances_21491.json | jq '.components[0] | {refno, noun, instance_count: (.instances | length)}'

# 5. 验证 geo_hash 匹配
echo "=== Checking geo_hash match ==="
FIRST_HASH=$(cat instances_21491.json | jq -r '.components[0].instances[0].geo_hash')
echo "First instance geo_hash: $FIRST_HASH"
grep -q "\"$FIRST_HASH\"" geometry_manifest.json && echo "✅ Found in geometry_manifest" || echo "❌ NOT found in geometry_manifest"
```

## 对比测试

测试旧的工作数据集：
```
http://localhost:5173/examples/aios-prepack-loader.html?bundle=21491_18946_mm
```

如果旧数据集能显示，说明加载器本身没问题。

## 检查清单

- [ ] 开发服务器已启动 (`npm start`)
- [ ] 诊断工具显示所有文件加载成功
- [ ] 浏览器控制台无红色错误
- [ ] Network 标签显示所有文件 200 OK
- [ ] Console 显示 "✅ 加载完成！"
- [ ] 统计面板显示正确的数字（119 几何体，16537 实例）
- [ ] 尝试点击 GUI 面板的 "Fit View" 按钮

## 如果仍然看不到模型

在浏览器 Console 中执行以下诊断命令：

```javascript
// 1. 检查场景中的对象
console.log('Scene children:', scene.children.length);

// 2. 检查加载的 mesh
const meshes = scene.children.filter(c => c.type === 'InstancedMesh2');
console.log('InstancedMesh2 count:', meshes.length);

// 3. 检查第一个 mesh
if (meshes.length > 0) {
  const mesh = meshes[0];
  console.log('First mesh:', {
    instanceCount: mesh.count,
    visible: mesh.visible,
    material: mesh.material.type,
    geometry: mesh.geometry.type
  });
}

// 4. 检查相机位置
console.log('Camera position:', camera.position);
console.log('Controls target:', controls.target);

// 5. 强制相机移动到固定位置
camera.position.set(10000, 10000, 10000);
camera.lookAt(0, 0, 0);
controls.target.set(0, 0, 0);
controls.update();
```

## 需要帮助？

如果以上所有步骤都完成但仍有问题，请提供：

1. **浏览器控制台完整日志**（从开始加载到结束）
2. **诊断工具截图**
3. **Network 标签截图**
4. **上述验证命令的输出**

可以将这些信息保存到文件：
```bash
# 在 instanced-mesh 目录执行
cd /Volumes/DPC/work/plant-code/instanced-mesh
bash -c '
cd public/bundles/instanced-5107/
echo "=== File List ==="
ls -lh
echo -e "\n=== Manifest ==="
cat manifest.json | jq .
echo -e "\n=== Geometry Count ==="
cat geometry_manifest.json | jq ".geometries | length"
echo -e "\n=== Instance Stats ==="
cat instances_21491.json | jq "{colors: (.colors | length), names: (.names | length), components: (.components | length), tubings: (.tubings | length)}"
' > /tmp/instanced-5107-debug.txt

cat /tmp/instanced-5107-debug.txt
```











