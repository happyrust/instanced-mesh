# 压缩基准测试页面设置指南

## 🚀 快速开始

### 方法 1: 使用 Vite Dev Server (推荐)

1. **确保在项目根目录**
```bash
cd /Volumes/DPC/work/plant-code/instanced-mesh
```

2. **启动 Vite 服务器**
```bash
npm run dev
```

3. **访问测试页面**
```
http://localhost:5173/examples/compression-benchmark.html
```

4. **测试数据路径**
   - 如果数据在 `public/` 目录下，使用: `/bundles/21491_18946_mm/instances.json`
   - 如果数据在项目根目录，使用: `/public/bundles/21491_18946_mm/instances.json`

### 方法 2: 使用 Python HTTP Server

如果遇到 CORS 或路径问题，可以使用简单的 HTTP 服务器：

```bash
cd /Volumes/DPC/work/plant-code/instanced-mesh
python3 -m http.server 8080
```

然后访问:
```
http://localhost:8080/examples/compression-benchmark.html
```

测试数据路径使用:
```
/public/bundles/21491_18946_mm/instances.json
```

### 方法 3: 使用 Node.js http-server

```bash
# 安装 (如果没有)
npm install -g http-server

# 启动服务器
http-server -p 8080 --cors

# 访问
open http://localhost:8080/examples/compression-benchmark.html
```

---

## 🔧 常见问题修复

### 问题 1: CORS 错误

**错误信息**:
```
Access to script has been blocked by CORS policy
```

**解决方案 A**: 使用 `<script>` 而不是 `<script type="module">`
- ✅ 已修复：页面现在使用普通脚本标签

**解决方案 B**: 启用 CORS 的服务器
```bash
# Python
python3 -m http.server 8080 --bind 0.0.0.0

# Node.js
http-server -p 8080 --cors
```

**解决方案 C**: 配置 Vite (如果使用 Vite)
```javascript
// vite.config.js
export default {
  server: {
    cors: true,
    fs: {
      allow: ['..']
    }
  }
}
```

---

### 问题 2: `runBenchmark is not defined`

**原因**: 脚本未正确加载或作用域问题

**解决方案**:
1. 确保使用 `<script>` 而不是 `<script type="module">`
2. 确保函数定义在全局作用域 (`window.runBenchmark`)
3. 查看浏览器控制台的完整错误信息

**验证**:
```javascript
// 在浏览器控制台运行
console.log(typeof runBenchmark);  // 应该显示 "function"
```

---

### 问题 3: 找不到测试数据

**错误信息**:
```
Failed to load resource: 404 Not Found
```

**解决方案**: 确认数据文件路径

1. **检查文件是否存在**:
```bash
ls -la /Volumes/DPC/work/plant-code/instanced-mesh/public/bundles/21491_18946_mm/instances.json
```

2. **根据服务器类型调整路径**:

| 服务器 | 工作目录 | URL 路径 |
|--------|---------|----------|
| Vite dev server | 项目根 | `/bundles/...` (自动映射 public) |
| Python http.server | 项目根 | `/public/bundles/...` |
| http-server | 项目根 | `/public/bundles/...` |

3. **测试路径**:
```javascript
// 在浏览器控制台
fetch('/bundles/21491_18946_mm/instances.json')
  .then(r => r.ok ? console.log('✅ 找到文件') : console.log('❌ 404'))

// 或者
fetch('/public/bundles/21491_18946_mm/instances.json')
  .then(r => r.ok ? console.log('✅ 找到文件') : console.log('❌ 404'))
```

---

### 问题 4: CompressionStream 不支持

**错误信息**:
```
CompressionStream is not defined
```

**原因**: 浏览器版本过旧

**最低要求**:
- Chrome/Edge 80+
- Firefox 113+
- Safari 16.4+

**检查浏览器支持**:
```javascript
console.log('CompressionStream:', typeof CompressionStream);
console.log('DecompressionStream:', typeof DecompressionStream);
```

**解决方案**: 更新浏览器到最新版本

---

## 🎯 完整测试步骤

### Step 1: 启动服务器

```bash
cd /Volumes/DPC/work/plant-code/instanced-mesh
npm run dev
```

### Step 2: 访问页面

```
http://localhost:5173/examples/compression-benchmark.html
```

### Step 3: 配置测试

1. 测试数据 URL 输入框中输入:
   ```
   /bundles/21491_18946_mm/instances.json
   ```

2. 迭代次数设置为 `5`

### Step 4: 运行测试

点击 "开始测试" 按钮

### Step 5: 查看结果

- 📊 查看对比表格
- 📈 查看性能指标
- 💡 查看推荐方案
- 📝 查看控制台日志

---

## 📊 预期结果

成功运行后，你应该看到类似这样的结果：

```
┌─────────────────────────┬──────────────┬──────────────┬─────────────┐
│ 方案                    │ 压缩后大小   │ 压缩率       │ 解码时间    │
├─────────────────────────┼──────────────┼──────────────┼─────────────┤
│ 二进制格式 (无压缩)     │    70.24 KB  │       42.0%  │    1.52 ms  │ ⭐ 最快
│ JSON (无压缩)           │   168.00 KB  │      100.0%  │    6.23 ms  │
│ Gzip                    │    22.15 KB  │       13.2%  │   20.45 ms  │
│ 二进制 + Gzip           │    16.08 KB  │       10.0%  │   12.34 ms  │ ⭐ 最小
└─────────────────────────┴──────────────┴──────────────┴─────────────┘
```

---

## 🐛 调试技巧

### 1. 打开浏览器开发者工具

- **Chrome/Edge**: `F12` 或 `Cmd+Option+I` (Mac)
- **Firefox**: `F12` 或 `Cmd+Option+K` (Mac)

### 2. 查看网络请求

1. 切换到 "Network" 标签
2. 勾选 "Preserve log"
3. 运行测试
4. 查看 `instances.json` 的请求状态

### 3. 查看控制台日志

页面会输出详细的测试日志：

```
📥 加载测试数据...
✅ 数据加载完成: 168.00 KB

⏳ 测试方案 1: JSON (无压缩)...
  JSON (无压缩): 解码 6.23ms, 大小 168.00KB

⏳ 测试方案 2: 二进制格式 (无压缩)...
  二进制格式 (无压缩): 解码 1.52ms, 大小 70.24KB

...
```

### 4. 手动测试编解码

在浏览器控制台运行：

```javascript
// 加载数据
const data = await fetch('/bundles/21491_18946_mm/instances.json')
  .then(r => r.json());

console.log('✅ 数据加载成功');
console.log('Components:', data.components.length);
console.log('Tubings:', data.tubings.length);

// 测试 JSON 编解码
console.time('JSON');
const json = JSON.parse(JSON.stringify(data));
console.timeEnd('JSON');

// 测试 Gzip
console.time('Gzip');
const blob = new Blob([JSON.stringify(data)]);
const compressed = await new Response(
  blob.stream().pipeThrough(new CompressionStream('gzip'))
).blob();
console.log('压缩后大小:', compressed.size, 'bytes');
const decompressed = await new Response(
  compressed.stream().pipeThrough(new DecompressionStream('gzip'))
).text();
const result = JSON.parse(decompressed);
console.timeEnd('Gzip');
```

---

## 📞 需要帮助？

如果仍然遇到问题：

1. **检查浏览器版本**: 需要 Chrome 80+ 或 Firefox 113+
2. **清除缓存**: `Cmd+Shift+R` (Mac) 或 `Ctrl+Shift+R` (Windows)
3. **查看完整错误信息**: 在控制台截图完整的错误堆栈
4. **验证文件路径**: 确认 JSON 文件确实存在

---

## ✅ 验证清单

- [ ] 服务器已启动 (Vite/Python/http-server)
- [ ] 浏览器版本符合要求 (Chrome 80+)
- [ ] 测试数据文件存在且路径正确
- [ ] 没有 CORS 错误
- [ ] 控制台没有 JavaScript 错误
- [ ] 可以成功加载并解析 JSON 数据

完成所有检查后，点击 "开始测试" 即可！🚀





















