#!/bin/bash

# 复制 mm 单位的 bundle 到 public 目录并更新前端加载器

echo "📦 复制 mm 单位的 Instanced Prepack Bundle..."

SOURCE_DIR="/Volumes/DPC/work/plant-code/gen-model-fork/output/instanced/21491_18946_mm"
TARGET_DIR="/Volumes/DPC/work/plant-code/instanced-mesh/public/bundles/21491_18946_mm"

if [ ! -d "$SOURCE_DIR" ]; then
    echo "❌ 源目录不存在: $SOURCE_DIR"
    echo "请先运行导出命令："
    echo "cd /Volumes/DPC/work/plant-code/gen-model-fork"
    echo "cargo run --bin aios-database -- --export-instanced-refnos 21491/18946 --export-source-unit mm --export-target-unit mm --verbose --export-output output/instanced/21491_18946_mm"
    exit 1
fi

# 检查必要文件
echo "检查必要文件..."
REQUIRED_FILES="manifest.json geometry_manifest.json instances.json geometry.glb"
for file in $REQUIRED_FILES; do
    if [ ! -f "$SOURCE_DIR/$file" ]; then
        echo "❌ 缺少文件: $file"
        exit 1
    fi
done

echo "✅ 所有必要文件存在"

# 创建目标目录
mkdir -p "$TARGET_DIR"

# 复制文件
echo "复制文件到 $TARGET_DIR ..."
cp -r "$SOURCE_DIR"/* "$TARGET_DIR/"

echo "✅ 文件复制完成"

# 显示统计信息
echo ""
echo "📊 文件信息："
ls -lh "$TARGET_DIR"

# 检查 manifest 内容
echo ""
echo "📄 Manifest 信息："
cat "$TARGET_DIR/manifest.json" | grep -E "version|unit_conversion|total_instances|unique_geometries" | head -10

echo ""
echo "✅ 完成！现在可以在浏览器中访问："
echo "   http://localhost:5173/examples/aios-prepack-loader.html"
echo ""
echo "💡 提示：需要修改 aios-prepack-loader.ts 中的路径："
echo "   const manifestUrl = '/bundles/21491_18946_mm/manifest.json';"
echo "   const baseUrl = '/bundles/21491_18946_mm/';"



