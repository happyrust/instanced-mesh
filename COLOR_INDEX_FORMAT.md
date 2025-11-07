# 颜色索引格式更新说明

## 更新内容

将实例数据格式从**直接存储颜色**改为**颜色索引**方式，减少数据冗余。

## 格式变更

### 旧格式
```json
{
  "version": 1,
  "generated_at": "2025-11-07T03:00:00Z",
  "components": [
    {
      "refno": "21491_18957",
      "noun": "VALV",
      "instances": [
        {
          "geo_hash": "2",
          "matrix": [...],
          "geo_index": 0,
          "color": [0.12, 0.32, 0.72, 1.0],  // ❌ 每个实例都存储完整颜色
          "uniforms": {...}
        }
      ]
    }
  ]
}
```

### 新格式
```json
{
  "version": 1,
  "generated_at": "2025-11-07T03:00:00Z",
  "colors": [                              // ✅ 颜色调色板（全局）
    [0.65, 0.66, 0.68, 1.0],              // [0] FLAN - stainless_flange_bolts
    [0.12, 0.32, 0.72, 1.0],              // [1] VALV - painted_valve_blue
    [0.75, 0.76, 0.78, 1.0],              // [2] TEE  - 默认
    [0.78, 0.79, 0.80, 1.0]               // [3] TUBI - stainless_pipe_main
  ],
  "components": [
    {
      "refno": "21491_18957",
      "noun": "VALV",
      "instances": [
        {
          "geo_hash": "2",
          "matrix": [...],
          "geo_index": 0,
          "color_index": 1,                // ✅ 只存储索引（4 字节）
          "uniforms": {...}
        }
      ]
    }
  ]
}
```

## 优势

### 1. 文件大小优化
- **旧格式**: 每个实例存储 4 个浮点数（16 字节）
- **新格式**: 每个实例存储 1 个整数（4 字节）
- **节省**: 每个实例减少 12 字节
- **示例**: 59 个实例节省 ~708 字节

### 2. 数据一致性
- 颜色集中管理，修改颜色只需修改调色板
- 避免颜色值不一致的问题

### 3. 加载性能
- 减少 JSON 解析时间
- 减少网络传输数据量

## 颜色来源

颜色从 `assets/material/plant_pipeline_materials.json` 加载：

| Noun | Material | Base Color |
|------|----------|------------|
| VALV | painted_valve_blue | [0.12, 0.32, 0.72, 1.0] - 蓝色 |
| FLAN | stainless_flange_bolts | [0.65, 0.66, 0.68, 1.0] - 深灰 |
| TUBI | stainless_pipe_main | [0.78, 0.79, 0.80, 1.0] - 浅灰 |
| TEE | stainless_pipe_main | [0.78, 0.79, 0.80, 1.0] - 浅灰 |
| REDU | stainless_pipe_main | [0.78, 0.79, 0.80, 1.0] - 浅灰 |

## 代码更新

### 后端 (Rust)

**`src/fast_model/export_model/export_instanced.rs`**:
- 添加 `colors` 字段到 `InstanceManifest`
- `InstanceEntry` 中 `color: [f32; 4]` 改为 `color_index: usize`
- `build_instance_manifest` 函数收集唯一颜色，创建调色板

### 前端 (TypeScript)

**`examples/aios-prepack-loader.ts`**:
- 更新 `InstanceManifest` 接口，添加 `colors` 字段
- 更新 `InstanceEntry` 接口，`color` 改为 `color_index`
- 加载时从调色板获取颜色：`colorPalette[instance.color_index]`

## 使用示例

### 导出
```bash
cd /Volumes/DPC/work/plant-code/gen-model-fork
cargo build --bin aios-database
target/debug/aios-database \
  --export-instanced-refnos 21491/18946 \
  --export-source-unit mm \
  --export-target-unit mm \
  --verbose
```

### 加载
```typescript
const loader = new AiosInstancedPrepackLoader(scene, true);
await loader.loadBundle(manifestUrl, baseUrl);

// 颜色会自动从调色板中获取
const meshes = loader.getInstancedMeshes();
```

## 验证

```bash
# 检查颜色调色板
cat output/instanced/21491_18946/instances.json | \
  python3 -c "import sys, json; data = json.load(sys.stdin); \
  print('颜色调色板:'); \
  for i, c in enumerate(data['colors']): print(f'  [{i}] = {c}')"
```

## 向后兼容

如果旧版本的 loader 加载新格式会：
- ❌ 缺少 `instance.color` 字段
- ✅ 可以添加兼容代码检测 `color_index` 或 `color` 字段



