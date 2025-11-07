# Instanced 预打包导出流程说明

本文档记录当前分支新增的实例预打包（几何/实例分离）导出能力，以及后续扩展规划，便于测试与集成。

## 1. 功能概述

`InstancedPrepackExporter` 会在离线阶段把几何与实例数据拆分成三类 JSON：

| 文件 | 说明 |
| ---- | ---- |
| `manifest.json` | 顶层清单，记录导出版本、生成时间、几何/实例清单路径、单位换算及统计摘要 |
| `geometry_manifest.json` | 唯一几何列表。包含 `geoHash`、源 `.mesh` 路径、顶点/三角数、包围盒、已记录的 LOD 信息（当前仅 baseline 占位） |
| `instances.json` | 实例信息。按构件和管路分组，保存对应 `geoHash`、世界矩阵（含单位换算）、实例索引等 |

目前输出内容用于打通流程骨架，后续将补充：

- 多级 LOD 元信息（不同细节级别、面数、推荐距离等）
- Draco/meshopt 压缩几何的引用与参数
- 自定义 Uniform/颜色等扩展字段

## 2. 命令调用示例

```bash
cargo run -- \
  --mode export \
  --format instanced \
  --refnos 1234_5678 \
  --verbose
```

- `--format instanced` / `prepack` / `instanced-prepack` 均可触发新导出器。
- 若未传 `--output`，默认输出到 `output/instanced/<refno>`，文件树示例：

```
output/instanced/1234_5678/
│ manifest.json
│ geometry_manifest.json
│ instances.json
```

### manifest 字段说明（节选）

```json
{
  "version": "0.1.0",
  "generated_at": "2025-01-14T12:34:56Z",
  "geometry_manifest": "geometry_manifest.json",
  "instance_manifest": "instances.json",
  "unit_conversion": "mm -> dm (因子: 0.1)",
  "stats": {
    "refno_count": 1,
    "unique_geometries": 42,
    "component_instances": 128,
    "tubing_instances": 64,
    "total_instances": 192
  }
}
```

## 3. 前端加载约定（初稿）

1. 读取 `manifest.json` → 解出 `geometry_manifest.json`、`instances.json` 路径。
2. 为每个 `GeometryEntry` 创建/缓存基础几何（后续可关联已压缩的 glTF/GLB 数据）。
3. 遍历 `instances.json`，按照 `geoHash` 归类，写入 `InstancedMesh2`，使用 `matrix` 直接填充。
4. 预留 LOD & BVH：
   - `geometry_manifest.lods` 后续会追加多个层级；
   - `BoundingBox` 可用于在前端直接做包围体/碰撞体初始化。

## 4. 后续扩展计划

1. **几何扩展**：导出阶段生成 Draco 压缩 glTF/GLB，补全 `lods`、`boundingSphere` 等字段。
2. **实例扩展**：在 `InstanceEntry` 中加入颜色、Uniform 值、业务属性（如系统、状态），对应 `InstancedMesh2` 的纹理/Uniform 管线。
3. **校验脚本**：新增测试命令比对压缩前后几何误差、LOD 面数与包围盒，以确保生成质量。
4. **文档补充**：待前端加载模块完成后，补充 end-to-end 使用说明与性能评估。

## 5. 注意事项

- 目前导出器仍使用原始 `.mesh` 作为几何源文件引用，后续会替换为统一的压缩资产。
- `InstancedPrepackExporter` 已遵守单位换算设置，前端解析时无需重复转换。
- CLI 流程暂不支持 `--dbno` 全库模式；若有需要，可在生成脚本中循环调用。
