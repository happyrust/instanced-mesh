# AIOS Instanced Prepack Bundle 格式规范

## 📋 概述

AIOS Instanced Prepack Bundle 是一种用于高效渲染大量重复几何体的数据格式。它将几何体与实例数据分离，通过几何去重和实例化渲染实现显著的性能提升。

## 📂 文件结构

一个完整的 bundle 包含以下文件：

```
bundle_directory/
├── manifest.json              # 顶层清单文件
├── geometry.glb              # 几何库（GLB格式，包含所有唯一几何体）
├── geometry_manifest.json     # 几何清单（描述每个几何体的元数据）
└── instances.json             # 实例清单（描述所有实例的变换和属性）
```

## 📄 文件格式详解

### 1. manifest.json - 顶层清单

**用途**: 提供 bundle 的元信息和文件引用

**格式**:
```json
{
  "version": "0.1.0",                    // Bundle 格式版本
  "generated_at": "2025-11-06T19:26:23Z", // ISO 8601 时间戳
  "geometry_manifest": "geometry_manifest.json",  // 几何清单文件名
  "instance_manifest": "instances.json",           // 实例清单文件名
  "geometry_asset": "geometry.glb",                // 几何库文件名（可选）
  "unit_conversion": "mm -> dm (因子: 0.010000)",  // 单位转换说明
  "stats": {                                       // 统计信息
    "refno_count": 1,                              // 输入参考号数量
    "descendant_count": 15,                        // 子孙节点数量
    "unique_geometries": 10,                       // 唯一几何体数量
    "component_instances": 49,                     // 元件实例数量
    "tubing_instances": 10,                        // 管道实例数量
    "total_instances": 59,                         // 总实例数量
    "export_duration_ms": 136                      // 导出耗时（毫秒）
  }
}
```

**字段说明**:
- `version`: Bundle 格式版本号，用于兼容性检查
- `generated_at`: 生成时间（ISO 8601 格式）
- `geometry_manifest`: 几何清单文件的相对路径
- `instance_manifest`: 实例清单文件的相对路径
- `geometry_asset`: 几何库 GLB 文件的相对路径（如果存在）
- `unit_conversion`: 单位转换信息，说明坐标已从源单位转换到目标单位
- `stats`: 导出统计信息，用于快速了解 bundle 规模

---

### 2. geometry.glb - 几何库

**用途**: 包含所有去重后的唯一几何体数据

**格式**: 标准 GLB 2.0 格式

**结构**:
- 每个唯一几何体对应 GLB 中的一个 mesh/node
- `mesh_index` 和 `node_index` 在 `geometry_manifest.json` 中定义
- 所有几何体的顶点数据已按 `unit_conversion` 完成单位转换

**示例结构**:
```
geometry.glb
├── Scene
│   ├── Node 0 (geo_hash: "1")
│   │   └── Mesh 0
│   ├── Node 1 (geo_hash: "12174770843391538079")
│   │   └── Mesh 1
│   └── ...
```

---

### 3. geometry_manifest.json - 几何清单

**用途**: 描述每个唯一几何体的元数据和索引信息

**格式**:
```json
{
  "version": 1,
  "generated_at": "2025-11-06T19:26:23Z",
  "geometries": [
    {
      "geo_hash": "1",                              // 几何体哈希值（唯一标识）
      "asset": {
        "file": "geometry.glb",                     // 几何文件路径
        "mesh_index": 0,                            // GLB 中的 mesh 索引
        "node_index": 0,                            // GLB 中的 node 索引
        "node_name": "1"                            // 节点名称（通常等于 geo_hash）
      },
      "vertex_count": 24,                           // 顶点数量
      "triangle_count": 12,                         // 三角形数量
      "bounding_box": {                            // 轴对齐包围盒（可选）
        "min": [-0.005, -0.005, -0.005],
        "max": [0.005, 0.005, 0.005]
      },
      "bounding_sphere": {                          // 包围球（可选）
        "center": [0.0, 0.0, 0.0],
        "radius": 0.008660255
      },
      "nouns": ["VALV"],                            // 使用该几何体的构件类型列表
      "lods": [                                     // LOD 级别列表
        {
          "level": 0,                               // LOD 级别（0=baseline）
          "detail": "baseline",                     // 细节描述
          "triangle_count": 12                      // 该级别的三角形数量
        }
      ]
    }
  ]
}
```

**字段说明**:
- `geo_hash`: 几何体的唯一标识符，用于关联实例数据
- `asset`: 几何体在 GLB 文件中的位置信息
- `vertex_count`: 顶点数量
- `triangle_count`: 三角形数量
- `bounding_box`: 轴对齐包围盒，用于视锥剔除和碰撞检测
- `bounding_sphere`: 包围球，用于快速距离计算
- `nouns`: 使用该几何体的所有构件类型（如 ["VALV", "EQUI"]）
- `lods`: LOD 级别列表（当前版本仅包含 baseline，未来可扩展）

---

### 4. instances.json - 实例清单

**用途**: 描述所有实例的变换矩阵、颜色和属性

**格式**:
```json
{
  "version": 1,
  "generated_at": "2025-11-06T19:26:23Z",
  "components": [                                  // 元件实例组
    {
      "refno": "21491_18957",                      // 参考号
      "noun": "VALV",                              // 构件类型
      "name": null,                                // 名称（可选）
      "instances": [                               // 该元件的所有几何实例
        {
          "geo_hash": "2",                         // 关联的几何体哈希
          "matrix": [                              // 4x4 变换矩阵（列主序）
            8.872152e-8, 1.4885, 0.0, 0.0,
            -1.4885, 8.872152e-8, 0.0, 0.0,
            0.0, 0.0, 0.20000002, 0.0,
            1162.8, 7475.1006, 494.58902, 1.0
          ],
          "geo_index": 0,                          // 几何体在 geometry_manifest 中的索引
          "color": [0.85, 0.85, 0.85, 1.0],       // RGBA 颜色（0-1范围）
          "uniforms": {                            // 自定义 Uniform 数据（可选）
            "noun": "VALV",
            "refno": "21491_18957"
          }
        }
      ]
    }
  ],
  "tubings": [                                     // 管道实例组
    {
      "refno": "21491_18946",
      "name": "/火车卸车鹤管/B1",
      "instances": [
        {
          "geo_hash": "12562008135281616973",
          "matrix": [...],
          "geo_index": 2,
          "color": [0.25, 0.65, 0.98, 1.0],
          "uniforms": {
            "noun": "TUBI",
            "refno": "21491_18946"
          }
        }
      ]
    }
  ]
}
```

**字段说明**:
- `components`: 元件实例组列表，按 refno 分组
- `tubings`: 管道实例组列表，按 refno 分组
- `refno`: 参考号（已去除前导斜杠）
- `noun`: 构件类型（如 VALV、PIPE、EQUI）
- `name`: 构件名称（可选）
- `instances`: 该构件/管道的所有几何实例
- `geo_hash`: 关联的几何体哈希值
- `matrix`: 4x4 变换矩阵（列主序，16 个元素），已完成单位转换
- `geo_index`: 几何体在 `geometry_manifest.geometries` 数组中的索引
- `color`: RGBA 颜色值（0-1 范围），默认根据 noun 自动分配
- `uniforms`: 自定义 shader uniform 数据（可选）

**矩阵格式**:
矩阵采用列主序（Column-Major）存储，16 个元素按以下顺序排列：
```
[m00, m10, m20, m30,  // 第一列
 m01, m11, m21, m31,  // 第二列
 m02, m12, m22, m32,  // 第三列
 m03, m13, m23, m33]  // 第四列（平移）
```

在 Three.js 中使用：
```typescript
const matrix = new Matrix4();
matrix.fromArray(instance.matrix); // 自动处理列主序
```

---

## 🔄 加载流程

### 步骤 1: 加载 manifest.json
```typescript
const manifest = await fetch('manifest.json').then(r => r.json());
```

### 步骤 2: 加载几何库 GLB
```typescript
const gltfLoader = new GLTFLoader();
const geometryGltf = await gltfLoader.loadAsync(manifest.geometry_asset);
```

### 步骤 3: 加载几何清单
```typescript
const geometryManifest = await fetch(manifest.geometry_manifest).then(r => r.json());
```

### 步骤 4: 加载实例清单
```typescript
const instanceManifest = await fetch(manifest.instance_manifest).then(r => r.json());
```

### 步骤 5: 提取几何体
```typescript
// 从 GLB scene 中提取几何体，按 mesh_index 建立映射
const geometryMap = new Map<number, BufferGeometry>();
let meshIndex = 0;
geometryGltf.scene.traverse((child) => {
  if (child instanceof Mesh && child.geometry) {
    geometryMap.set(meshIndex++, child.geometry);
  }
});
```

### 步骤 6: 按 geo_hash 分组实例
```typescript
const instancesByGeoHash = new Map<string, InstanceEntry[]>();

// 处理元件实例
for (const component of instanceManifest.components) {
  for (const instance of component.instances) {
    const list = instancesByGeoHash.get(instance.geo_hash) || [];
    list.push(instance);
    instancesByGeoHash.set(instance.geo_hash, list);
  }
}

// 处理管道实例
for (const tubing of instanceManifest.tubings) {
  for (const instance of tubing.instances) {
    const list = instancesByGeoHash.get(instance.geo_hash) || [];
    list.push(instance);
    instancesByGeoHash.set(instance.geo_hash, list);
  }
}
```

### 步骤 7: 创建 InstancedMesh2
```typescript
for (const [geoHash, instances] of instancesByGeoHash) {
  // 查找几何体定义
  const geometryEntry = geometryManifest.geometries.find(g => g.geo_hash === geoHash);
  if (!geometryEntry) continue;

  // 获取几何体
  const geometry = geometryMap.get(geometryEntry.asset.mesh_index);
  if (!geometry) continue;

  // 创建材质（根据 noun 选择颜色）
  const color = getColorForNoun(geometryEntry.nouns[0]);
  const material = new MeshStandardMaterial({ color });

  // 创建 InstancedMesh2
  const instancedMesh = new InstancedMesh2(geometry, material, {
    capacity: instances.length,
  });

  // 添加实例
  instancedMesh.addInstances(instances.length, (obj, index) => {
    const instance = instances[index];
    const matrix = new Matrix4();
    matrix.fromArray(instance.matrix);
    obj.matrix.copy(matrix);
    
    // 应用颜色
    obj.color = new Color().fromArray(instance.color);
  });

  // 计算 BVH（可选，用于加速视锥剔除和射线检测）
  instancedMesh.computeBVH();

  // 添加到场景
  scene.add(instancedMesh);
}
```

---

## 🎨 颜色方案

默认颜色根据 `noun` 类型自动分配：

| Noun | 颜色 (RGB) | 说明 |
|------|-----------|------|
| PIPE, TUBI | `[0.25, 0.65, 0.98]` | 蓝色 |
| BRAN, BRANCH | `[0.76, 0.38, 0.94]` | 紫色 |
| EQUI | `[0.95, 0.75, 0.2]` | 金色 |
| VALV | `[0.85, 0.85, 0.85]` | 浅灰 |
| FLAN, GASK, TEE, REDU | `[0.65, 0.65, 0.65]` | 灰色 |
| STRU, FRAME | `[0.65, 0.65, 0.65]` | 灰色 |
| 其他 | `[0.85, 0.85, 0.85]` | 默认浅灰 |

颜色值在 `instances.json` 的 `InstanceEntry.color` 字段中提供，可直接使用。

---

## 📊 数据组织原则

### 几何去重
- 相同 `geo_hash` 的几何体只存储一次
- 多个实例共享同一个几何体，通过变换矩阵区分位置

### 实例分组
- **元件实例**: 按 `refno` 分组，每个元件可能包含多个几何实例
- **管道实例**: 按 `refno` 分组，每个管道段对应一个几何实例

### 单位转换
- 所有坐标数据（顶点、矩阵）已完成单位转换
- 转换信息记录在 `manifest.unit_conversion` 中
- 前端加载时无需再次转换

---

## 🔧 扩展性

### LOD 支持（未来）
`geometry_manifest.json` 中的 `lods` 字段已预留多级 LOD 接口：
```json
"lods": [
  {
    "level": 0,
    "detail": "baseline",
    "triangle_count": 12
  },
  {
    "level": 1,
    "detail": "medium",
    "triangle_count": 6,
    "distance": 50.0  // 未来可添加距离阈值
  }
]
```

### Uniform 扩展
`instances.json` 中的 `uniforms` 字段支持自定义 shader 数据：
```json
"uniforms": {
  "noun": "VALV",
  "refno": "21491_18957",
  "temperature": 120.5,      // 未来可扩展
  "pressure": 3.2,            // 未来可扩展
  "status": "open"            // 未来可扩展
}
```

---

## 📝 版本历史

- **0.1.0** (当前): 初始版本
  - 支持几何去重
  - 支持元件和管道实例
  - 基础颜色方案
  - 单位转换支持

---

## 🔗 相关文档

- [Instanced Prepack Guide](../docs/guides/INSTANCED_PREPACK_GUIDE.md)
- [InstancedMesh2 API 文档](https://agargaro.github.io/instanced-mesh)



























