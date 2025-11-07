# Instanced Prepack 格式完整功能说明

## ✅ 已实现功能

### 1. 单位转换系统
- ✅ 后端支持 `--export-source-unit` 和 `--export-target-unit` 参数
- ✅ 前端自动解析 `unit_conversion` 字段
- ✅ 矩阵编码修正（处理旋转/缩放与平移的分离转换）
- ✅ 验证通过：与 GLB 模型完全一致

### 2. 颜色索引系统
- ✅ 后端从 `plant_pipeline_materials.json` 加载材质配置
- ✅ 创建颜色调色板（`colors` 数组）
- ✅ 实例使用 `color_index` 引用颜色
- ✅ 前端从调色板获取颜色并应用

### 3. 名称索引系统
- ✅ 后端创建名称调色板（`names` 数组）
- ✅ 实例使用 `name_index` 引用名称
- ✅ 命名规则：`{NOUN}_{REFNO}` 或使用原始 name
- ✅ 管道支持多段命名：`TUBI_21491_18946_1_0`

### 4. 射线检测和选中
- ✅ 点击模型可选中实例
- ✅ 显示实例名称、ID、颜色、位置
- ✅ 黄色高亮选中的实例
- ✅ 支持取消选中并恢复原色

### 5. 视图控制
- ✅ 自动 Fit to View（填满视口）
- ✅ 动态调整控制器范围（基于场景大小）
- ✅ 无限制缩放（适应大场景）
- ✅ 移除雾效果
- ✅ 优化相机和灯光范围

## 数据格式

### instances.json 结构

```json
{
  "version": 1,
  "generated_at": "2025-11-07T03:43:17Z",
  
  "colors": [                              // 颜色调色板
    [0.65, 0.66, 0.68, 1.0],              // [0] FLAN
    [0.12, 0.32, 0.72, 1.0],              // [1] VALV - 蓝色
    [0.75, 0.76, 0.78, 1.0],              // [2] TEE
    [0.78, 0.79, 0.80, 1.0]               // [3] TUBI - 浅灰
  ],
  
  "names": [                               // 名称调色板
    "FLAN_21491_18972",                   // [0]
    "VALV_21491_18968",                   // [1]
    "FLAN_21491_18970",                   // [2]
    "REDU_21491_18967",                   // [3]
    ...
    "TUBI_21491_18946_1_0",               // [11]
    "TUBI_21491_18946_1_1",               // [12]
    ...
  ],
  
  "components": [{
    "refno": "21491_18957",
    "noun": "VALV",
    "name": null,
    "instances": [{
      "geo_hash": "2",
      "matrix": [0.000008872152, 148.84999, ...],
      "geo_index": 0,
      "color_index": 1,      // → colors[1] = [0.12, 0.32, 0.72]
      "name_index": 9,       // → names[9] = "VALV_21491_18957"
      "uniforms": {
        "noun": "VALV",
        "refno": "21491_18957"
      }
    }]
  }],
  
  "tubings": [{
    "refno": "21491_18946",
    "name": "TUBI_21491_18946_1",
    "instances": [{
      "geo_hash": "t_2",
      "matrix": [48.0, 0.0, ...],
      "geo_index": 0,
      "color_index": 3,      // → colors[3] = [0.78, 0.79, 0.80]
      "name_index": 11,      // → names[11] = "TUBI_21491_18946_1_0"
      "uniforms": {...}
    }]
  }]
}
```

## 数据优化效果

| 项目 | 旧格式 | 新格式 | 节省 |
|------|--------|--------|------|
| **颜色数据** | 59 × 16 字节 = 944 字节 | 4 × 16 + 59 × 4 = 300 字节 | ~644 字节 (68%) |
| **名称数据** | 59 × 20 字节 = 1180 字节 | 21 × 20 + 59 × 4 = 656 字节 | ~524 字节 (44%) |
| **总节省** | - | - | **~1168 字节** |

## 使用示例

### 导出模型

```bash
cd /Volumes/DPC/work/plant-code/gen-model-fork
cargo build --bin aios-database

target/debug/aios-database \
  --export-instanced-refnos 21491/18946 \
  --export-source-unit mm \
  --export-target-unit mm \
  --verbose

# 输出: output/instanced/21491_18946/
#   - manifest.json
#   - geometry_manifest.json
#   - instances.json
#   - geometry.glb
```

### 前端加载

```typescript
// 1. 创建加载器
const loader = new AiosInstancedPrepackLoader(scene, true);

// 2. 加载 bundle
await loader.load(manifestUrl, baseUrl);

// 3. 获取加载的 meshes
const meshes = loader.getInstancedMeshes();

// 4. 查询实例名称
const name = loader.getInstanceName(mesh, instanceId);
console.log(`选中: ${name}`);
```

### 选中功能

点击模型任意位置:
```
🎯 选中实例:
   名称: VALV_21491_18957
   Instance ID: 3
   Mesh: geo_hash=2
   颜色: [0.12, 0.32, 0.72, 1.00]
   位置: (116280.0, 747510.0, 49200.0)
```

## API 文档

### AiosInstancedPrepackLoader

#### 方法

- `load(manifestUrl, baseUrl)` - 加载 bundle
- `getInstancedMeshes()` - 获取所有 InstancedMesh2
- `getInstanceName(mesh, instanceId)` - 获取实例名称
- `getGeometryManifest()` - 获取几何清单
- `getInstanceManifest()` - 获取实例清单

#### 属性

- `stats` - 加载统计信息
  - `loadedGeometries` - 已加载几何体数
  - `loadedInstances` - 已加载实例数
  - `totalTriangles` - 总三角形数
  - `uniqueGeometries` - 唯一几何体数
  - `totalInstances` - 总实例数

## 测试

访问 http://localhost:5173/examples/aios-prepack-loader.html

**预期效果**:
- ✅ 场景自动适配视图
- ✅ 可自由缩放和旋转
- ✅ 阀门显示蓝色，管道显示灰色
- ✅ 点击任意部件显示名称和信息
- ✅ 选中部件高亮显示（黄色）

## 控制台输出示例

```
开始加载 AIOS Instanced Prepack Bundle...
📦 创建 InstancedMesh2: geo_hash=2
   - 几何体: 324 顶点, 608 三角形
   - 实例数: 36
   使用颜色调色板: 4 种颜色
   ✅ 已设置 36 个实例的矩阵和颜色
...
✅ 加载完成！
   - 成功加载 10/10 个几何体
   - 成功加载 59/59 个实例
   - 总三角形数: 3,062
   
场景大小: 316.0 x 6100.0 x 981.0
场景中心: 116280.0, 745710.0, 49580.5
相机距离: 9950.2

📐 Fit to View:
   场景对角线: 6186.5
   相机距离: 9950.2
   控制器范围: 61.9 - 61864.5
地面大小: 9279.7 x 9279.7
```

## 技术特性

- ✅ GPU Instancing - 高性能渲染
- ✅ BVH 空间索引 - 快速射线检测
- ✅ 颜色索引 - 减少 68% 颜色数据
- ✅ 名称索引 - 减少 44% 名称数据
- ✅ 材质配置 - 使用 PBR 颜色标准
- ✅ 单位转换 - mm/dm 自动转换
- ✅ 实例选中 - 交互式查询



