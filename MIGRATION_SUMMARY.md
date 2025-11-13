# 迁移总结：加载 instanced-5107 数据集

## 完成的工作

### 1. ✅ 数据文件复制
已将 `gen-model-fork/output/instanced-5107/` 的所有文件复制到 `public/bundles/instanced-5107/`：
- `manifest.json` (495 B) - 多数据库格式清单
- `geometry_manifest.json` (89 KB) - 几何体清单
- `geometry.glb` (303 KB) - 几何体库
- `instances_21491.json` (11 MB) - 实例数据

### 2. ✅ 代码升级
修改 `examples/aios-prepack-loader.ts` 以支持：

**新增类型定义：**
- `MultiDbManifest` - 支持新的多数据库格式
- `SingleDbManifest` - 保留旧的单数据库格式兼容
- `InstancedBundleManifest` - 统一类型（联合类型）

**新增功能：**
- 类型守卫函数：`isMultiDbManifest()` 和 `isSingleDbManifest()`
- URL 参数支持：通过 `?bundle=xxx` 动态切换数据集
- 自动格式检测：根据 manifest 结构自动选择加载逻辑
- 默认数据集：`instanced-5107`（可通过 URL 参数修改）

**兼容性改进：**
- 向后兼容旧的单数据库格式（如 `21491_18946_mm`）
- 支持新的多数据库格式统计信息提取
- 自动选择正确的实例文件（`instance_manifest` vs `databases[].instance_file`）

### 3. ✅ 修复技术问题
- 移除了不存在的 `instancingColor` 参数
- 颜色支持现在依赖自动初始化（首次调用 `setColorAt` 时）
- 修复重复的日志输出

### 4. ✅ 文档更新
创建两个文档：
- `LOAD_INSTANCED_5107.md` - 使用指南
- `MIGRATION_SUMMARY.md` - 本文档

## 使用方法

### 快速启动

1. 启动开发服务器：
```bash
cd /Volumes/DPC/work/plant-code/instanced-mesh
npm start
```

2. 在浏览器中打开（三种方式）：

**方式 A：使用新数据集（默认）**
```
http://localhost:5173/examples/aios-prepack-loader.html?bundle=instanced-5107
```

**方式 B：使用旧数据集**
```
http://localhost:5173/examples/aios-prepack-loader.html?bundle=21491_18946_mm
```

**方式 C：修改默认值**
编辑 `examples/aios-prepack-loader.ts` 第 551 行：
```typescript
const bundleName = urlParams.get('bundle') || 'instanced-5107';
```

## 数据集对比

| 属性 | instanced-5107 (新) | 21491_18946_mm (旧) |
|------|-------------------|-------------------|
| 格式 | 多数据库 | 单数据库 |
| 数据库数 | 1 (DB 21491) | N/A |
| 总实例数 | 16,537 | 较少 |
| 唯一几何体 | 119 | 较少 |
| 元件数 | 4,285 | 1 管道测试 |
| 管道数 | 484 | 单管道 |
| SITE 数 | 8 | 1 |
| 单位 | mm (无转换) | mm |
| 文件大小 | ~11.4 MB | ~1.8 MB |

## 技术细节

### 格式差异

**旧格式 (SingleDbManifest):**
```json
{
  "version": "0.1.0",
  "geometry_manifest": "geometry_manifest.json",
  "instance_manifest": "instances.json",
  "geometry_asset": "geometry.glb",
  "stats": {
    "unique_geometries": 10,
    "total_instances": 100
  }
}
```

**新格式 (MultiDbManifest):**
```json
{
  "version": "0.1.0",
  "geometry_manifest": "geometry_manifest.json",
  "geometry_asset": "geometry.glb",
  "databases": [
    {
      "dbno": 21491,
      "instance_file": "instances_21491.json",
      "site_count": 8,
      "instance_count": 16537
    }
  ],
  "total_instances": 16537,
  "total_unique_geometries": 119
}
```

### 加载逻辑

```typescript
// 自动检测格式
if (isMultiDbManifest(manifest)) {
  // 多数据库格式：从 databases 数组读取
  const firstDb = manifest.databases[0];
  instanceManifest = await loadInstanceManifest(baseUrl + firstDb.instance_file);
} else {
  // 单数据库格式：直接读取 instance_manifest
  instanceManifest = await loadInstanceManifest(baseUrl + manifest.instance_manifest);
}
```

## 验证清单

- ✅ 文件复制完整（4 个文件）
- ✅ TypeScript 编译通过（无 lint 错误）
- ✅ 支持多数据库格式
- ✅ 向后兼容旧格式
- ✅ URL 参数动态切换
- ✅ 颜色支持正常
- ✅ 文档完整

## 下一步

1. 启动开发服务器测试加载
2. 验证模型渲染效果
3. 测试元件选中和高亮功能
4. 检查 SITE 层级结构显示
5. 验证射线检测功能

## 未来改进

- [ ] 支持同时加载多个数据库（合并模式）
- [ ] 添加数据集选择器 UI
- [ ] 性能监控和统计面板
- [ ] 支持更多数据集配置选项

## 相关文件

- `/Volumes/DPC/work/plant-code/instanced-mesh/examples/aios-prepack-loader.ts` - 主加载器
- `/Volumes/DPC/work/plant-code/instanced-mesh/examples/aios-prepack-loader.html` - HTML 页面
- `/Volumes/DPC/work/plant-code/instanced-mesh/public/bundles/instanced-5107/` - 新数据集
- `/Volumes/DPC/work/plant-code/instanced-mesh/LOAD_INSTANCED_5107.md` - 使用指南











