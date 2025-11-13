# 🔍 模型加载问题诊断指南

## 快速诊断步骤

### 步骤 1: 使用诊断工具

1. 启动开发服务器：
```bash
cd /Volumes/DPC/work/plant-code/instanced-mesh
npm start
```

2. 打开诊断页面：
```
http://localhost:5173/examples/debug-loader.html
```

这个工具会自动检测：
- ✅ 所有文件是否能正常访问
- ✅ Manifest 格式是否正确
- ✅ 数据结构是否完整
- ✅ 文件大小和类型

### 步骤 2: 检查浏览器控制台

1. 打开主页面：
```
http://localhost:5173/examples/aios-prepack-loader.html?bundle=instanced-5107
```

2. 按 `F12` 打开开发者工具

3. 查看 `Console` 标签页，寻找：
   - ❌ 红色错误信息
   - ⚠️ 黄色警告信息
   - 🔵 蓝色日志信息（加载进度）

### 步骤 3: 检查网络请求

在开发者工具中：
1. 切换到 `Network` 标签页
2. 刷新页面
3. 查找以下文件的请求状态：
   - `manifest.json` - 应该是 200 OK
   - `geometry_manifest.json` - 应该是 200 OK
   - `geometry.glb` - 应该是 200 OK
   - `instances_21491.json` - 应该是 200 OK

如果任何文件显示 404，说明路径有问题。

## 常见问题排查

### 问题 1: 文件找不到 (404)

**症状**: Network 标签显示 404 错误

**解决方案**:
```bash
# 检查文件是否存在
ls -la /Volumes/DPC/work/plant-code/instanced-mesh/public/bundles/instanced-5107/

# 应该看到:
# - manifest.json
# - geometry_manifest.json
# - geometry.glb
# - instances_21491.json
```

如果文件缺失，重新复制：
```bash
cp /Volumes/DPC/work/plant-code/gen-model-fork/output/instanced-5107/* \
   /Volumes/DPC/work/plant-code/instanced-mesh/public/bundles/instanced-5107/
```

### 问题 2: 文件格式错误

**症状**: Console 显示 JSON 解析错误

**解决方案**:
```bash
# 验证 JSON 格式
cd /Volumes/DPC/work/plant-code/instanced-mesh/public/bundles/instanced-5107/
jq . manifest.json > /dev/null && echo "✅ manifest.json 格式正确" || echo "❌ manifest.json 格式错误"
jq . geometry_manifest.json > /dev/null && echo "✅ geometry_manifest.json 格式正确" || echo "❌ geometry_manifest.json 格式错误"
```

### 问题 3: GLB 文件加载失败

**症状**: Console 显示 GLTFLoader 错误

**检查**:
```bash
# 检查 GLB 文件大小和类型
file /Volumes/DPC/work/plant-code/instanced-mesh/public/bundles/instanced-5107/geometry.glb
# 应该显示: geometry.glb: glTF binary (version 2.0)

# 检查文件不是空的
ls -lh /Volumes/DPC/work/plant-code/instanced-mesh/public/bundles/instanced-5107/geometry.glb
# 应该大于 0 字节
```

### 问题 4: 模型加载但不显示

**可能原因**:
1. 相机位置不对（太远或太近）
2. 模型尺寸问题
3. 包围盒计算错误
4. 材质透明度问题

**解决方案**:

在浏览器 Console 中运行以下命令查看详细日志：
```javascript
// 应该看到类似的输出:
// 🚀 加载 Instanced Prepack Bundle: instanced-5107...
// 📦 Manifest 加载完成:
//    - 格式: 多数据库
//    - 唯一几何体: 119
//    - 总实例数: 16537
```

### 问题 5: TypeScript/JavaScript 错误

**症状**: Console 显示类型错误或未定义错误

**检查**:
```bash
# 检查 TypeScript 编译
cd /Volumes/DPC/work/plant-code/instanced-mesh
npm run lint
```

## 详细日志查看

加载器默认开启了 `verbose` 模式，会在控制台输出详细日志：

```javascript
// 在 aios-prepack-loader.ts 第 547 行
const loader = new AiosInstancedPrepackLoader(scene, true);  // true = verbose
```

查找以下关键日志：
1. `🚀 加载 Instanced Prepack Bundle...` - 开始加载
2. `📦 Manifest 加载完成` - Manifest 解析成功
3. `📦 加载几何库 GLB` - GLB 加载进度
4. `📦 几何清单加载完成` - Geometry manifest 解析成功
5. `📦 实例清单加载完成` - Instance manifest 解析成功
6. `📦 创建 InstancedMesh2` - 每个几何体的实例化
7. `✅ 加载完成！` - 全部完成

如果日志在某一步停止，说明该步骤有问题。

## 对比测试

测试旧数据集是否能正常工作：
```
http://localhost:5173/examples/aios-prepack-loader.html?bundle=21491_18946_mm
```

如果旧数据集能工作，但新数据集不能，可能是：
- 数据格式差异
- 文件大小问题（新数据集 11MB vs 旧数据集 1.8MB）
- 几何体数量差异

## 手动验证数据

```bash
cd /Volumes/DPC/work/plant-code/instanced-mesh/public/bundles/instanced-5107/

# 1. 检查 manifest
cat manifest.json | jq .

# 2. 检查几何体数量
cat geometry_manifest.json | jq '.geometries | length'

# 3. 检查实例数量
cat instances_21491.json | jq '.components | length'
cat instances_21491.json | jq '.tubings | length'

# 4. 验证第一个几何体的 hash
cat geometry_manifest.json | jq '.geometries[0].geo_hash'

# 5. 验证第一个实例的 geo_hash 匹配
cat instances_21491.json | jq '.components[0].instances[0].geo_hash'
```

## 性能问题

如果加载很慢：
1. 检查 instances_21491.json 文件大小（应该是 ~11MB）
2. 查看 Network 标签的加载时间
3. 可能需要等待 10-20 秒才能完全加载

## 需要报告的信息

如果以上步骤都无法解决问题，请提供：

1. **浏览器控制台的完整错误信息**
2. **Network 标签的截图** (显示所有请求状态)
3. **诊断工具的输出**
4. **浏览器版本和操作系统**

## 快速命令汇总

```bash
# 启动服务器
cd /Volumes/DPC/work/plant-code/instanced-mesh && npm start

# 验证文件存在
ls -lh public/bundles/instanced-5107/

# 验证 JSON 格式
jq . public/bundles/instanced-5107/manifest.json
jq . public/bundles/instanced-5107/geometry_manifest.json

# 重新复制文件（如果需要）
cp /Volumes/DPC/work/plant-code/gen-model-fork/output/instanced-5107/* \
   public/bundles/instanced-5107/
```

## 访问 URL

- 主页面: http://localhost:5173/examples/aios-prepack-loader.html?bundle=instanced-5107
- 诊断工具: http://localhost:5173/examples/debug-loader.html
- 旧数据集: http://localhost:5173/examples/aios-prepack-loader.html?bundle=21491_18946_mm











