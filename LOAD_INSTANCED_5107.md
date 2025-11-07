# 加载 instanced-5107 数据集

## 快速使用

### 方式 1：使用 URL 参数（推荐）

直接在浏览器中访问：

```
http://localhost:5173/examples/aios-prepack-loader.html?bundle=instanced-5107
```

### 方式 2：修改默认值

在 `examples/aios-prepack-loader.ts` 第 551 行，修改默认 bundle 名称：

```typescript
const bundleName = urlParams.get('bundle') || 'instanced-5107';
```

### 方式 3：加载其他数据集

加载旧数据集：
```
http://localhost:5173/examples/aios-prepack-loader.html?bundle=21491_18946_mm
```

## 数据集信息

### instanced-5107
- 位置: `/public/bundles/instanced-5107/`
- 源数据: `gen-model-fork/output/instanced-5107/`
- 数据库: 21491
- 实例总数: 16537
- 唯一几何体: 119
- 元件数: 4285
- 管道数: 484
- SITE 数: 8
- 单位: mm (无转换)

### 21491_18946_mm (旧数据)
- 位置: `/public/bundles/21491_18946_mm/`
- 单管道测试数据

## 文件结构

```
public/bundles/instanced-5107/
├── manifest.json              # 主清单文件（多数据库格式）
├── geometry_manifest.json     # 几何体清单
├── geometry.glb              # 几何体库
└── instances_21491.json      # 实例数据（数据库 21491）
```

## 开发命令

启动开发服务器：
```bash
cd /Volumes/DPC/work/plant-code/instanced-mesh
npm start
```

然后访问：http://localhost:5173/examples/aios-prepack-loader.html?bundle=instanced-5107

## 更新数据

如果需要更新数据集，从 `gen-model-fork/output/instanced-5107/` 复制新文件：

```bash
cp /Volumes/DPC/work/plant-code/gen-model-fork/output/instanced-5107/* \
   /Volumes/DPC/work/plant-code/instanced-mesh/public/bundles/instanced-5107/
```

## 特性

- ✅ 支持多数据库格式
- ✅ URL 参数动态切换数据集
- ✅ 实例颜色索引（颜色调色板）
- ✅ 名称索引（名称表）
- ✅ SITE 层级结构
- ✅ 元件选中和高亮
- ✅ BVH 加速的射线检测
- ✅ 自动场景包围盒计算
- ✅ 矩阵修正（单位转换）

