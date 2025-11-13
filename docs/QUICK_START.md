# AIOS Instanced Prepack Bundle - 快速开始

## 📦 文件结构

```
bundle_directory/
├── manifest.json              # 顶层清单
├── geometry.glb              # 几何库（GLB格式）
├── geometry_manifest.json     # 几何清单
└── instances.json             # 实例清单
```

## 🚀 快速使用

### 1. 复制文件到项目

将 bundle 文件复制到 `public/bundles/` 目录：

```bash
cp -r output/instanced/21491_18946 public/bundles/
```

### 2. 使用加载器

```typescript
import { AiosInstancedPrepackLoader } from './examples/aios-prepack-loader';

const loader = new AiosInstancedPrepackLoader(scene, true);
await loader.load('/bundles/21491_18946/manifest.json', '/bundles/21491_18946/');
```

### 3. 访问示例

启动开发服务器：

```bash
npm run start
```

访问：`http://localhost:5173/examples/aios-prepack-loader.html`

## 📚 完整文档

详细格式规范请参考：[AIOS_INSTANCED_PREPACK_FORMAT.md](./docs/AIOS_INSTANCED_PREPACK_FORMAT.md)



























