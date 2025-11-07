# MM 单位模型对比

## 导出命令

### 原始导出（mm -> dm）
```bash
cd /Volumes/DPC/work/plant-code/gen-model-fork
cargo run --bin aios-database -- \
  --export-instanced-refnos 21491/18946 \
  --export-source-unit mm \
  --export-target-unit dm \
  --verbose
```

输出位置: `output/instanced/21491_18946/`
- 单位转换: `mm -> dm (因子: 0.010000)`
- 包围盒大小: `1.5 x 50.3 x 8.6`
- 包围盒中心: `1163.5, 7451.8, 496.3`

### 新导出（mm -> mm，无单位转换）
```bash
cd /Volumes/DPC/work/plant-code/gen-model-fork
cargo run --bin aios-database -- \
  --export-instanced-refnos 21491/18946 \
  --export-source-unit mm \
  --export-target-unit mm \
  --verbose \
  --export-output output/instanced/21491_18946_mm
```

输出位置: `output/instanced/21491_18946_mm/`
- 单位转换: `无转换 (mm)`
- 包围盒大小: **应该与原始 GLB 一致** `~316.0 x 6100.0 x 981.0`
- 包围盒中心: **应该与原始 GLB 一致** `~116280.0, 745710.0, 49580.5`

### 原始 GLB
文件: `/Volumes/DPC/work/plant-code/gen-model-fork/output/火车卸车鹤管_B1.glb`
- Mesh 数量: 59
- 三角形数: 3,062
- 顶点数: 2,983
- 包围盒大小: `316.0 x 6100.0 x 981.0`
- 包围盒中心: `116280.0, 745710.0, 49580.5`

## 使用新导出的模型

### 1. 等待导出完成
查看导出状态：
```bash
ls -la /Volumes/DPC/work/plant-code/gen-model-fork/output/instanced/21491_18946_mm/
```

### 2. 复制到 public 目录
```bash
cp -r /Volumes/DPC/work/plant-code/gen-model-fork/output/instanced/21491_18946_mm \
     /Volumes/DPC/work/plant-code/instanced-mesh/public/bundles/21491_18946_mm
```

### 3. 修改前端加载路径
在 `aios-prepack-loader.ts` 中修改：
```typescript
// 原来
const manifestUrl = '/bundles/21491_18946/manifest.json';
const baseUrl = '/bundles/21491_18946/';

// 改为
const manifestUrl = '/bundles/21491_18946_mm/manifest.json';
const baseUrl = '/bundles/21491_18946_mm/';
```

### 4. 或者在对比页面使用
修改 `examples/compare-glb.html` 中的路径：
```javascript
const prepackStats = await analyzePrepack(
  '/bundles/21491_18946_mm/manifest.json',  // 使用新路径
  '/bundles/21491_18946_mm/'
);
```

## 预期对比结果

使用 mm -> mm 导出后，Instanced Prepack 应该与原始 GLB 完全一致：

| 项目 | Instanced Prepack (mm) | Original GLB | 差异 |
|------|------------------------|--------------|------|
| 包围盒大小 | ~316 x 6100 x 981 | 316 x 6100 x 981 | ✅ ~0 |
| 包围盒中心 | ~116280, 745710, 49580 | 116280, 745710, 49580 | ✅ ~0 |
| 三角形数 | 3,062 | 3,062 | ✅ 相同 |
| 场景尺度 | 1:1 | 1:1 | ✅ 一致 |

## 问题分析

### 之前的问题（mm -> dm）
- **尺度错误**: 100倍差异（因子 0.01）
- **包围盒太小**: 1.5 x 50.3 x 8.6（应该是 150 x 5030 x 860）
- **原因**: 单位转换因子被错误应用，导致模型缩小了

### 解决方案
- **使用 mm -> mm**: 不进行单位转换
- **前端不需要修正**: unitConversionFactor = 1.0，矩阵修正不生效
- **结果**: 与原始 GLB 完全一致

## 后续步骤

1. ✅ 合并 only-csg 分支
2. ⏳ 等待导出完成（当前正在进行）
3. ⏳ 复制文件到 public/bundles
4. ⏳ 更新前端加载路径
5. ⏳ 刷新对比页面验证结果
6. ⏳ 确认两个模型完全一致

## 注意事项

- **默认单位**: 以后导出时默认使用 `mm -> mm`（无转换）
- **配置建议**: 在 `ExportConfig::default()` 中确保 `source_unit` 和 `target_unit` 都是 `"mm"`
- **前端兼容**: 前端加载器已支持两种格式（有转换和无转换）





